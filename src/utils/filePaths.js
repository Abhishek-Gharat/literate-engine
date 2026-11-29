export const SOURCE_EXTENSIONS = /\.(jsx?|tsx?)$/

const UNSAFE_SEGMENT = /(^|\/)\.\.(\/|$)/

export function normalizeIngestPath(value) {
  if (typeof value !== 'string') return null
  const cleaned = value
    .replace(/\\/g, '/')
    .replace(/^[a-zA-Z]:\//, '')
    .replace(/^\/+/, '')
    .replace(/^\.\//, '')
  if (!cleaned || UNSAFE_SEGMENT.test(cleaned) || cleaned.includes(':')) return null
  return cleaned.split('/').filter(Boolean).join('/') || null
}

function hasDirectoryMetadata(file) {
  return Boolean(file && (file.webkitRelativePath || file.fullPath))
}

export function prepareLocalFiles(fileList) {
  const files = Array.from(fileList || []).filter(f => f && typeof f.text === 'function' && SOURCE_EXTENSIONS.test(f.name || ''))
  const anyHasDirectory = files.some(hasDirectoryMetadata)
  const seen = new Set()
  const prepared = []
  const errors = []

  files.forEach((file) => {
    if (!file.size) {
      errors.push({ name: file.name, reason: 'empty file' })
      return
    }
    const source = anyHasDirectory
      ? (file.fullPath || file.webkitRelativePath || file.name)
      : file.name
    const canonicalPath = normalizeIngestPath(source)
    if (!canonicalPath) {
      errors.push({ name: file.name, reason: 'unsafe or invalid path' })
      return
    }
    const path = anyHasDirectory && !hasDirectoryMetadata(file)
      ? `__files__/${canonicalPath}`
      : canonicalPath
    if (seen.has(path)) {
      errors.push({ name: file.name, reason: `duplicate canonical path: ${path}` })
      return
    }
    seen.add(path)
    prepared.push({ file, name: file.name, path })
  })

  const firstSegments = prepared.map(entry => entry.path.split('/')[0])
  const commonRoot = firstSegments.length > 1 && firstSegments.every(segment => segment === firstSegments[0])
    ? firstSegments[0]
    : null
  if (commonRoot && commonRoot !== 'src' && !SOURCE_EXTENSIONS.test(commonRoot)) {
    prepared.forEach((entry) => {
      entry.path = entry.path.slice(commonRoot.length + 1)
      entry.name = entry.path
    })
  }

  return { prepared, errors }
}

async function readEntry(entry, prefix, output) {
  if (!entry) return
  if (entry.isFile) {
    const file = await new Promise((resolve, reject) => entry.file(resolve, reject))
    if (file) {
      Object.defineProperty(file, 'fullPath', { value: `${prefix}${entry.name}`, configurable: true })
      output.push(file)
    }
    return
  }
  if (!entry.isDirectory) return
  const reader = entry.createReader()
  for (;;) {
    const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject))
    if (!batch?.length) break
    for (const child of batch) {
      await readEntry(child, `${prefix}${entry.name}/`, output)
    }
  }
}

export async function collectDroppedFiles(dataTransfer) {
  const output = []
  const entries = Array.from(dataTransfer?.items || [])
    .map(item => item.webkitGetAsEntry?.())
    .filter(Boolean)
  if (!entries.length) return Array.from(dataTransfer?.files || [])
  for (const entry of entries) {
    await readEntry(entry, '', output)
  }
  return output
}

export async function prepareAnalysisFiles(prepared, onProgress) {
  const result = []
  for (let index = 0; index < prepared.length; index += 1) {
    const entry = prepared[index]
    const content = await entry.file.text()
    result.push({ name: entry.path, path: entry.path, fullPath: entry.path, content })
    onProgress?.({ phase: 'read', done: index + 1, total: prepared.length })
  }
  return result
}
