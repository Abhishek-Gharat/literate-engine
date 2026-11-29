import { SOURCE_EXTENSIONS, normalizeIngestPath } from './filePaths.js'

export const GITHUB_DEFAULTS = { maxFiles: 500, concurrency: 8 }

export function parseGithubUrl(url) {
  const match = String(url || '').match(/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?(?:[/?#].*)?$/)
  if (!match) throw new Error('Invalid GitHub URL. Use https://github.com/owner/repo')
  return { owner: match[1], repo: match[2] }
}

export function filterGithubTree(tree, { directory = '', maxFiles = GITHUB_DEFAULTS.maxFiles } = {}) {
  const all = Array.isArray(tree?.tree) ? tree.tree : []
  const prefix = directory ? normalizeIngestPath(directory) : null
  const skipped = /(^|\/)(node_modules|dist|build|coverage)(\/|$)/
  const sources = all.filter(entry =>
    entry?.type === 'blob' &&
    SOURCE_EXTENSIONS.test(entry.path || '') &&
    !skipped.test(entry.path || '') &&
    !/\.min\./.test(entry.path || '')
  )
  const selected = prefix ? sources.filter(entry => (entry.path || '').startsWith(`${prefix}/`)) : sources
  const limit = Math.max(1, Math.min(Number(maxFiles) || GITHUB_DEFAULTS.maxFiles, 5000))
  return {
    discovered: sources.length,
    totalSelected: selected.length,
    limit,
    limited: selected.length > limit,
    truncated: Boolean(tree?.truncated),
    files: selected.slice(0, limit).map(entry => ({ path: entry.path, size: entry.size || 0 })),
  }
}

export async function ingestGithubRepository({
  url,
  directory = '',
  maxFiles = GITHUB_DEFAULTS.maxFiles,
  signal,
  onProgress,
  fetchImpl = fetch,
} = {}) {
  const { owner, repo } = parseGithubUrl(url)
  const api = 'https://api.github.com'
  const request = async (requestUrl, options = {}) => {
    if (signal?.aborted) throw new Error('GitHub import cancelled')
    const response = await fetchImpl(requestUrl, { ...options, signal })
    if (response.status === 403 || response.status === 429) {
      throw new Error('GitHub rate limit reached. Try again later or use local files.')
    }
    if (!response.ok) throw new Error(`GitHub request failed (${response.status})`)
    return response.json()
  }

  const repoData = await request(`${api}/repos/${owner}/${repo}`)
  const branch = repoData?.default_branch
  if (!branch) throw new Error('Repository has no default branch')
  let revision = branch
  let revisionPinned = false
  try {
    const commit = await request(`${api}/repos/${owner}/${repo}/commits/${encodeURIComponent(branch)}`)
    if (commit?.sha) {
      revision = commit.sha
      revisionPinned = true
    }
  } catch {
    revision = branch
  }

  const treeData = await request(`${api}/repos/${owner}/${repo}/git/trees/${revision}?recursive=1`)
  const selection = filterGithubTree(treeData, { directory, maxFiles })
  const files = selection.files
  const results = new Array(files.length)
  let next = 0
  let done = 0

  const download = async (entry) => {
    if (signal?.aborted) throw new Error('GitHub import cancelled')
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${revision}/${entry.path}`
    let response = await fetchImpl(rawUrl, { signal })
    if (response && response.ok) return response.text()
    const apiUrl = `${api}/repos/${owner}/${repo}/contents/${entry.path}?ref=${revision}`
    response = await fetchImpl(apiUrl, { headers: { Accept: 'application/vnd.github.v3+json' }, signal })
    if (!response?.ok) throw new Error(`HTTP ${response?.status || 'unknown'}`)
    const json = await response.json()
    if (typeof atob !== 'function') throw new Error('Base64 decoding unavailable')
    return atob(String(json.content || '').replace(/\s/g, ''))
  }

  const worker = async () => {
    while (next < files.length) {
      const index = next
      next += 1
      const entry = files[index]
      try {
        const content = await download(entry)
        results[index] = {
          ok: true,
          file: { name: entry.path, path: entry.path, fullPath: entry.path, content },
        }
      } catch (error) {
        results[index] = { ok: false, path: entry.path, reason: error?.message || 'download failed' }
      }
      done += 1
      onProgress?.({ phase: 'download', done, total: files.length })
    }
  }

  if (signal?.aborted) throw new Error('GitHub import cancelled')
  await Promise.all(Array.from({ length: Math.min(GITHUB_DEFAULTS.concurrency, files.length) }, worker))

  const fileData = results.filter(r => r?.ok).map(r => r.file)
  const failures = results.filter(r => r && !r.ok).map(r => ({ path: r.path, reason: r.reason }))
  const partial = selection.truncated || selection.limited || failures.length > 0 || Boolean(directory) || !revisionPinned
  const report = {
    owner,
    repo,
    branch,
    revision,
    revisionPinned,
    discovered: selection.discovered,
    selected: selection.totalSelected,
    downloaded: fileData.length,
    failed: failures.length,
    analyzed: fileData.length,
    truncated: selection.truncated,
    partial,
    limits: { maxFiles: selection.limit, directory: directory || null, concurrency: GITHUB_DEFAULTS.concurrency },
    failures: failures.slice(0, 20),
  }
  onProgress?.({ phase: 'done', done: files.length, total: files.length, report })
  return { fileData, report }
}
