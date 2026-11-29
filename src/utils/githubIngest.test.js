import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseGithubUrl, filterGithubTree, ingestGithubRepository } from './githubIngest.js'

const response = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
})

const tree = (paths, truncated = false) => ({
  truncated,
  tree: paths.map(path => ({ type: 'blob', path, size: 10 })),
})

test('parseGithubUrl accepts owner/repo and rejects malformed input', () => {
  assert.deepEqual(parseGithubUrl('https://github.com/reduxjs/redux'), { owner: 'reduxjs', repo: 'redux' })
  assert.deepEqual(parseGithubUrl('https://github.com/facebook/react.git/tree/main'), { owner: 'facebook', repo: 'react' })
  assert.throws(() => parseGithubUrl('not-a-url'))
})

test('filterGithubTree filters extensions, directories and reports truncation', () => {
  const result = filterGithubTree(tree([
    'src/a.js', 'src/deep/b.tsx', 'docs/readme.md', 'node_modules/x.js', 'src/x.min.js',
  ]), { directory: 'src/', maxFiles: 10 })
  assert.deepEqual(result.files.map(f => f.path), ['src/a.js', 'src/deep/b.tsx'])
  assert.equal(result.discovered, 2)
  assert.equal(filterGithubTree(tree(['a.js'], true)).truncated, true)
})

test('filterGithubTree applies an explicit file limit and marks the result limited', () => {
  const result = filterGithubTree(tree(['a.js', 'b.js', 'c.js']), { maxFiles: 2 })
  assert.equal(result.files.length, 2)
  assert.equal(result.limited, true)
  assert.equal(resultpartial(result), true)
})

function resultpartial(result) {
  return result.limited || result.truncated
}

test('ingestGithubRepository pins all downloads to a commit revision', async () => {
  const calls = []
  const fetchImpl = async (url) => {
    calls.push(url)
    if (url.endsWith('/repos/o/r')) return response({ default_branch: 'main' })
    if (url.includes('/commits/main')) return response({ sha: 'abc123' })
    if (url.includes('/git/trees/abc123')) return response(tree(['src/app.js']))
    if (url.includes('raw.githubusercontent.com/o/r/abc123/src/app.js')) return response('export default 1')
    return response('', 404)
  }
  const { fileData, report } = await ingestGithubRepository({ url: 'https://github.com/o/r', fetchImpl })
  assert.equal(fileData.length, 1)
  assert.equal(fileData[0].path, 'src/app.js')
  assert.equal(report.revision, 'abc123')
  assert.equal(report.revisionPinned, true)
  assert.equal(report.partial, false)
  assert.ok(calls.some(u => u.includes('raw.githubusercontent.com/o/r/abc123/')))
})

test('ingestGithubRepository reports partial results and failures separately', async () => {
  const fetchImpl = async (url) => {
    if (url.endsWith('/repos/o/r')) return response({ default_branch: 'main' })
    if (url.includes('/commits/main')) return response({ sha: 'abc' })
    if (url.includes('/git/trees/abc')) return response(tree(['src/a.js', 'src/b.js', 'src/c.js']))
    if (url.includes('src/a.js')) return response('a')
    return response('', 404)
  }
  const progress = []
  const { report } = await ingestGithubRepository({
    url: 'https://github.com/o/r', maxFiles: 2, fetchImpl,
    onProgress: (p) => progress.push(p),
  })
  assert.equal(report.discovered, 3)
  assert.equal(report.selected, 3)
  assert.equal(report.downloaded, 1)
  assert.equal(report.failed, 1)
  assert.equal(report.partial, true)
  assert.ok(progress.some(p => p.phase === 'done'))
})

test('ingestGithubRepository surfaces rate limits and cancellation', async () => {
  await assert.rejects(
    ingestGithubRepository({ url: 'https://github.com/o/r', fetchImpl: async () => response({}, 403) }),
    /rate limit/i,
  )
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(
    ingestGithubRepository({ url: 'https://github.com/o/r', signal: controller.signal, fetchImpl: async () => response({}) }),
    /cancelled/i,
  )
})
