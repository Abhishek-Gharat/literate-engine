import { COPILOT_LIMITS } from '../constants/index.js'
import { canonicalPath } from '../schemas/validation.js'

function id(prefix) {
  const value = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return `${prefix}-${value}`
}

export function sourceIdentity(text = '') {
  const value = String(text ?? '')
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < value.length; i += 1) {
    const c = value.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0
  }
  return `src-${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`
}

export function splitLines(text) {
  return String(text || '').replace(/\r\n/g, '\n').split('\n')
}

function lcsMatrix(a, b) {
  const rows = a.length + 1
  const cols = b.length + 1
  const matrix = Array.from({ length: rows }, () => new Uint16Array(cols))
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      matrix[i][j] = a[i] === b[j] ? matrix[i + 1][j + 1] + 1 : Math.max(matrix[i + 1][j], matrix[i][j + 1])
    }
  }
  return matrix
}

export function unifiedDiff(original = '', proposed = '', path = 'file') {
  const before = splitLines(original).slice(0, COPILOT_LIMITS.diffLineLimit)
  const after = splitLines(proposed).slice(0, COPILOT_LIMITS.diffLineLimit)
  const matrix = lcsMatrix(before, after)
  const lines = []
  let i = 0
  let j = 0
  let added = 0
  let removed = 0
  while (i < before.length && j < after.length) {
    if (before[i] === after[j]) {
      lines.push({ type: 'context', text: before[i] })
      i += 1
      j += 1
    } else if (matrix[i + 1][j] >= matrix[i][j + 1]) {
      lines.push({ type: 'removed', text: before[i] })
      removed += 1
      i += 1
    } else {
      lines.push({ type: 'added', text: after[j] })
      added += 1
      j += 1
    }
  }
  while (i < before.length) {
    lines.push({ type: 'removed', text: before[i] })
    removed += 1
    i += 1
  }
  while (j < after.length) {
    lines.push({ type: 'added', text: after[j] })
    added += 1
    j += 1
  }
  const truncated = before.length >= COPILOT_LIMITS.diffLineLimit || after.length >= COPILOT_LIMITS.diffLineLimit
  return { path, lines, added, removed, truncated }
}

export function createChangeProposal({
  files = [],
  explanation = '',
  risks = [],
  assumptions = [],
  requiredImports = [],
  sourceType = 'ai_draft',
  proposalStatus = 'successful_generation',
  refs = {},
}) {
  const normalized = files.map((file) => {
    const path = canonicalPath(file.path || file.canonicalPath || '')
    if (!path) return null
    const operation = ['add', 'modify', 'delete'].includes(file.operation) ? file.operation : 'modify'
    const original = operation === 'add' ? '' : String(file.original || '')
    const proposed = operation === 'delete' ? '' : String(file.proposed ?? file.proposedCode ?? file.content ?? file.code ?? '')
    const sourceAvailable = operation === 'add' ? Boolean(file.sourceAvailable !== false) : Boolean(file.sourceAvailable !== false && original.length > 0)
    const originalIdentity = file.originalIdentity || (sourceAvailable && original ? sourceIdentity(original) : null)
    const fileImports = Array.isArray(file.requiredImports) ? file.requiredImports.map((imp) => String(imp).slice(0, 200)).filter(Boolean) : []
    return {
      path,
      canonicalPath: path,
      operation,
      original,
      originalIdentity,
      proposed,
      proposedCode: proposed,
      diff: unifiedDiff(original, proposed, path),
      explanation: String(file.explanation || '').slice(0, 1000),
      sourceAvailable,
      requiredImports: fileImports.slice(0, 40),
      proposalCategory: file.proposalCategory || (operation === 'add' ? 'new_file_generation' : 'modification'),
    }
  }).filter(Boolean)
  const normalizeList = (values, maxLen = 500, maxItems = 20) =>
    (Array.isArray(values) ? values : (typeof values === 'string' && values.trim() ? [values] : []))
      .map((item) => String(item).trim().slice(0, maxLen))
      .filter(Boolean)
      .slice(0, maxItems)
  return {
    id: id('change'),
    status: 'proposed',
    proposalStatus,
    sourceType,
    explanation: String(explanation || '').slice(0, 4000),
    risks: normalizeList(risks, 500, 20),
    assumptions: normalizeList(assumptions, 500, 20),
    requiredImports: normalizeList(requiredImports, 200, 40),
    files: normalized.slice(0, 100),
    writeBoundary: 'export_only',
    createdAt: new Date().toISOString(),
    ...refs,
  }
}

export function generatePatch(proposal) {
  const sections = []
  for (const file of proposal.files || []) {
    sections.push(`diff --git a/${file.path} b/${file.path}`)
    if (file.operation === 'delete') sections.push('deleted file mode 100644')
    if (file.operation === 'add') sections.push('new file mode 100644')
    sections.push(`--- ${file.operation === 'add' ? '/dev/null' : `a/${file.path}`}`)
    sections.push(`+++ ${file.operation === 'delete' ? '/dev/null' : `b/${file.path}`}`)
    for (const line of file.diff?.lines || []) {
      sections.push(`${line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}${line.text}`)
    }
  }
  return `${sections.join('\n')}\n`
}

export function downloadText(filename, content, mime = 'text/plain') {
  try {
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return true
  } catch {
    return false
  }
}

export function createChangeProposalFromPlan(plan, files = [], refs = {}) {
  if (!plan || !Array.isArray(plan.files)) return createChangeProposal({ ...refs })
  const byPath = new Map(files.map((file) => [String(file.path || file.fullPath || file.name).replace(/\\/g, '/'), file.content || '']))
  return createChangeProposal({
    files: plan.files.map((file) => ({
      path: file.path,
      operation: byPath.has(String(file.path).replace(/\\/g, '/')) ? 'modify' : 'add',
      original: byPath.get(String(file.path).replace(/\\/g, '/')) || '',
      proposed: file.code || file.content || '',
      explanation: file.status || '',
      sourceAvailable: byPath.has(String(file.path).replace(/\\/g, '/')),
    })),
    explanation: plan.diagnosis || plan.strategy || '',
    risks: ['Static proposal only; no source files were written.'],
    ...refs,
  })
}
