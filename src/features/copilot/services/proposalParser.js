import { createChangeProposal, sourceIdentity } from '../state/changeProposals.js'
import { canonicalPath } from '../schemas/validation.js'
import { analyzeArchitectureProposalFromAnswer } from './architectureResponse.js'

const REFUSAL_PATTERNS = [
  /\bnot answerable\b/i,
  /\bcannot (?:generate|produce|modify|refactor|provide|complete)\b[^.\n]{0,120}\b(?:source|unavailable|missing|without)\b/i,
  /\bsource[_\s-]*available\s*=\s*false\b/i,
  /\bsource (?:code )?(?:is )?(?:unavailable|missing|not available)\b/i,
  /\binsufficient (?:source )?evidence\b/i,
]

function extractJson(text) {
  if (typeof text !== 'string') return null
  let cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const value = JSON.parse(cleaned.slice(start, end + 1))
    return value && typeof value === 'object' ? value : null
  } catch {
    return null
  }
}

function normalizeProposalPath(raw) {
  const path = canonicalPath(raw)
  if (!path) return null
  if (/\s/.test(path) || /[*?<>|"'`]/.test(path)) return null
  return path
}

function stripCommentsAndWhitespace(code) {
  return String(code || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .trim()
}

function isRefusalOrEmptyCode(code, fileMeta = {}) {
  const text = String(code || '').trim()
  if (!text) return { invalid: true, reason: 'empty_proposed_code' }
  const combinedHint = `${text}\n${fileMeta.explanation || ''}`
  const isInsufficient = /\bsource[_\s-]*available\s*=\s*false\b|\bsource (?:code )?(?:is )?(?:unavailable|missing|not available)\b|\binsufficient (?:source )?evidence\b/i.test(combinedHint)
  const stripped = stripCommentsAndWhitespace(text)
  if (!stripped) {
    return { invalid: true, reason: isInsufficient ? 'insufficient_source_evidence' : 'refusal_or_comments_only' }
  }
  if (REFUSAL_PATTERNS.some((re) => re.test(text))) {
    return { invalid: true, reason: isInsufficient ? 'insufficient_source_evidence' : 'refusal_output' }
  }
  if (/^\/\/\s*TODO\b/i.test(text) && text.split('\n').length <= 2) {
    return { invalid: true, reason: 'placeholder_only' }
  }
  return { invalid: false, reason: null }
}

function normalizeStringList(value) {
  if (Array.isArray(value)) return value.map((item) => String(item || '').trim()).filter(Boolean)
  if (typeof value === 'string' && value.trim()) return [value.trim()]
  return []
}

function fencedBlocks(text) {
  return [...String(text || '').matchAll(/```([\w-]*)\n([\s\S]*?)```/g)].map((match) => ({
    language: (match[1] || '').toLowerCase(),
    code: match[2],
  }))
}

function buildContextLookup(options = {}) {
  const knownNodes = new Set()
  for (const node of options.contextNodes || []) {
    const id = normalizeProposalPath(typeof node === 'string' ? node : (node?.id || node?.path))
    if (id) knownNodes.add(id)
  }
  const sourceByPath = new Map()
  for (const file of options.files || []) {
    const id = normalizeProposalPath(file?.path || file?.fullPath || file?.name)
    if (id && typeof file?.content === 'string' && file.content.length > 0) {
      sourceByPath.set(id, file.content)
    }
  }
  const hasExplicitFiles = Array.isArray(options.files)
  return { knownNodes, sourceByPath, hasExplicitFiles }
}

function normalizeOperation(rawOp, { isExisting }) {
  const op = String(rawOp || '').trim().toLowerCase()
  if (op === 'delete' || op === 'remove') return 'delete'
  if ((op === 'add' || op === 'create' || op === 'new') && !isExisting) return 'add'
  if (isExisting) return 'modify'
  return 'add'
}

export function analyzeCodeProposalFromAnswer(answer = '', refs = {}, options = {}) {
  const { knownNodes, sourceByPath, hasExplicitFiles } = buildContextLookup(options)
  const json = extractJson(answer)
  const files = Array.isArray(json?.files)
    ? json.files
    : Array.isArray(json?.changeProposal?.files)
      ? json.changeProposal.files
      : null

  if (files && files.length) {
    const validFiles = []
    const rejectedFiles = []
    const allImports = new Set(normalizeStringList(json.requiredImports || json.imports))
    const topRisks = normalizeStringList(json.risks)
    const topAssumptions = normalizeStringList(json.assumptions)

    for (const file of files) {
      if (!file || typeof file !== 'object') {
        rejectedFiles.push({ path: null, status: 'invalid_provider_output', reason: 'malformed_file_entry' })
        continue
      }
      const path = normalizeProposalPath(file.canonicalPath || file.path || file.file)
      if (!path) {
        rejectedFiles.push({ path: file.canonicalPath || file.path || null, status: 'invalid_provider_output', reason: 'invalid_canonical_path' })
        continue
      }

      const rawProposed = file.proposedCode ?? file.proposed ?? file.content ?? file.code ?? ''
      if (typeof rawProposed !== 'string') {
        rejectedFiles.push({ path, status: 'invalid_provider_output', reason: 'invalid_proposed_code_type' })
        continue
      }

      const isExisting = knownNodes.has(path)
      const operation = normalizeOperation(file.operation, { isExisting })
      const repoOriginal = sourceByPath.get(path)
      const inlineOriginal = typeof file.original === 'string' && file.original.length > 0 ? file.original : null

      let original = ''
      let originalSourceAvailable = false
      if (operation === 'modify' || operation === 'delete') {
        if (typeof repoOriginal === 'string') {
          original = repoOriginal
          originalSourceAvailable = true
        } else if (!hasExplicitFiles && inlineOriginal !== null) {
          original = inlineOriginal
          originalSourceAvailable = true
        } else if (isExisting) {
          rejectedFiles.push({ path, status: 'insufficient_source_evidence', reason: 'original_source_unavailable' })
          continue
        }
      }

      if (operation !== 'delete') {
        const refusalCheck = isRefusalOrEmptyCode(rawProposed, file)
        if (refusalCheck.invalid) {
          rejectedFiles.push({
            path,
            status: refusalCheck.reason === 'insufficient_source_evidence' ? 'insufficient_source_evidence' : 'invalid_provider_output',
            reason: refusalCheck.reason,
          })
          continue
        }
      }

      if (operation === 'modify' && rawProposed.trim() === original.trim()) {
        rejectedFiles.push({ path, status: 'invalid_provider_output', reason: 'unchanged_empty_diff' })
        continue
      }

      const fileImports = normalizeStringList(file.requiredImports || file.imports)
      fileImports.forEach((imp) => allImports.add(imp))
      normalizeStringList(file.risks).forEach((risk) => topRisks.push(risk))
      normalizeStringList(file.assumptions).forEach((assumption) => topAssumptions.push(assumption))

      validFiles.push({
        path,
        operation,
        original,
        originalIdentity: originalSourceAvailable ? sourceIdentity(original) : null,
        proposed: rawProposed,
        explanation: file.explanation || '',
        sourceAvailable: operation === 'add' ? true : originalSourceAvailable,
        requiredImports: fileImports,
        proposalCategory: operation === 'add' ? 'new_file_generation' : 'modification',
      })
    }

    if (!validFiles.length) {
      const hasInsufficient = rejectedFiles.some((item) => item.status === 'insufficient_source_evidence')
      return {
        status: hasInsufficient ? 'insufficient_source_evidence' : 'invalid_provider_output',
        reason: rejectedFiles[0]?.reason || 'no_valid_code_files',
        rejectedFiles,
        proposal: null,
      }
    }

    const proposal = createChangeProposal({
      files: validFiles,
      explanation: json.explanation || json.diagnosis || 'Generated code proposal.',
      risks: topRisks.length ? [...new Set(topRisks)] : ['Review generated code before applying.'],
      assumptions: [...new Set(topAssumptions)],
      requiredImports: [...allImports],
      sourceType: 'ai_generated',
      proposalStatus: 'successful_generation',
      refs,
    })

    if (!proposal.files.length || proposal.files.every((file) => (file.diff?.added || 0) + (file.diff?.removed || 0) === 0)) {
      return {
        status: 'invalid_provider_output',
        reason: 'empty_diff',
        rejectedFiles,
        proposal: null,
      }
    }

    return {
      status: 'successful_generation',
      reason: validFiles.every((f) => f.operation === 'add') ? 'new_file_generation' : 'modification',
      rejectedFiles,
      proposal,
    }
  }

  if (json) {
    const isInsufficient = /\bsource[_\s-]*available\s*=\s*false\b|\bunavailable\b|\binsufficient\b/i.test(JSON.stringify(json))
    return {
      status: isInsufficient ? 'insufficient_source_evidence' : 'invalid_provider_output',
      reason: 'missing_files_array',
      rejectedFiles: [],
      proposal: null,
    }
  }

  const blocks = fencedBlocks(answer).filter((block) => block.language !== 'json')
  if (!blocks.length) {
    return { status: 'invalid_provider_output', reason: 'no_code_output', rejectedFiles: [], proposal: null }
  }
  const usable = blocks.filter((block) => !isRefusalOrEmptyCode(block.code).invalid).slice(0, 12)
  if (!usable.length) {
    const isInsufficient = blocks.some((block) => isRefusalOrEmptyCode(block.code).reason === 'insufficient_source_evidence')
    return {
      status: isInsufficient ? 'insufficient_source_evidence' : 'invalid_provider_output',
      reason: 'refusal_or_empty_code_block',
      rejectedFiles: [],
      proposal: null,
    }
  }

  const proposal = createChangeProposal({
    files: usable.map((block, index) => ({
      path: `src/generated/generated-${index + 1}.${block.language === 'tsx' ? 'tsx' : 'jsx'}`,
      operation: 'add',
      original: '',
      proposed: block.code.trim(),
      explanation: 'Extracted from the assistant response; canonical path must be reviewed.',
      sourceAvailable: true,
      proposalCategory: 'new_file_generation',
    })),
    explanation: 'Code extracted from assistant response.',
    risks: ['Canonical target paths were inferred from response structure.', 'No source files were written.'],
    sourceType: 'ai_generated',
    proposalStatus: 'successful_generation',
    refs,
  })

  return { status: 'successful_generation', reason: 'fenced_new_file_generation', rejectedFiles: [], proposal }
}

export function parseCodeProposalFromAnswer(answer = '', refs = {}, options = {}) {
  return analyzeCodeProposalFromAnswer(answer, refs, options).proposal
}

export function parseArchitectureProposalFromAnswer(answer = '', refs = {}, options = {}) {
  const result = analyzeArchitectureProposalFromAnswer(answer, refs, options)
  if (!result.proposal) return null
  return { proposal: result.proposal, artifact: result.artifact }
}
