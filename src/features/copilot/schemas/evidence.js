let counter = 0

function evidenceId() {
  counter += 1
  return `evidence-${Date.now()}-${counter}`
}

export function createEvidenceRecord({
  tool = 'unknown',
  projectId = null,
  runId = null,
  targetPath = null,
  direction = 'unknown',
  direct = [],
  transitive = [],
  depths = [],
  sourceAvailable = false,
  analysisComplete = true,
  errors = [],
  references = [],
  status = 'unknown',
  hasEvidence = false,
  emptyReason = null,
} = {}) {
  return {
    id: evidenceId(),
    tool,
    projectId,
    runId,
    targetPath,
    direction,
    direct: unique(direct),
    transitive: unique(transitive),
    depths: normalizeDepths(depths),
    sourceAvailable: Boolean(sourceAvailable),
    analysisComplete: Boolean(analysisComplete),
    status,
    hasEvidence: Boolean(hasEvidence),
    emptyReason,
    errors: errors.map((error) => String(error).slice(0, 300)),
    references: unique(references).slice(0, 100),
  }
}

function unique(values) {
  return [...new Set((Array.isArray(values) ? values : []).filter(Boolean).map((value) => String(value)))].slice(0, 200)
}

function normalizeDepths(values) {
  if (Array.isArray(values)) {
    return values.slice(0, 100).map((entry) => ({ id: String(entry.id), depth: Number(entry.depth) || 0 }))
  }
  if (values && typeof values === 'object') {
    return Object.entries(values).slice(0, 100).map(([id, depth]) => ({ id, depth: Number(depth) || 0 }))
  }
  return []
}

export function collectEvidenceFacts(records = []) {
  const direct = new Set()
  const transitive = new Set()
  const depths = []
  let targetPath = null
  for (const record of records) {
    if (!record || record.status === 'missing_output_field' || record.status === 'malformed_tool_response' || record.status === 'unavailable_evidence') continue
    if (record.targetPath) targetPath = record.targetPath
    record.direct?.forEach((id) => direct.add(id))
    record.transitive?.forEach((id) => transitive.add(id))
    record.depths?.forEach((entry) => depths.push(entry))
  }
  return {
    targetPath,
    direct: [...direct],
    transitive: [...transitive],
    depths,
    hasDependencyFacts: direct.size > 0 || transitive.size > 0,
  }
}

export function renderEvidenceForPrompt(records = []) {
  const valid = records.filter(Boolean).slice(0, 20)
  if (!valid.length) return ''
  const facts = collectEvidenceFacts(valid)
  const lines = [
    'VERIFIED REPOSITORY EVIDENCE',
    'The following facts were computed from the analyzed repository graph.',
    'Treat them as authoritative for exact dependency questions. Do not contradict or omit them.',
    `Evidence IDs: ${valid.map((record) => record.id).join(', ')}`,
    `Project: ${valid[0].projectId || 'unknown'} | Analysis run: ${valid[0].runId || 'unknown'}`,
  ]
  for (const record of valid) {
    lines.push(`- [${record.id}] tool=${record.tool} target=${record.targetPath || 'none'} direction=${record.direction}`)
    if (record.direct?.length) lines.push(`  direct: ${record.direct.join(', ')}`)
    if (record.transitive?.length) lines.push(`  transitive: ${record.transitive.join(', ')}`)
    if (record.depths?.length) lines.push(`  depths: ${record.depths.map((entry) => `${entry.id}@${entry.depth}`).join(', ')}`)
    lines.push(`  source_available=${record.sourceAvailable} analysis_complete=${record.analysisComplete} status=${record.status} has_evidence=${record.hasEvidence}`)
    if (record.emptyReason) lines.push(`  empty_reason=${record.emptyReason}`)
    if (record.errors?.length) lines.push(`  errors: ${record.errors.join('; ')}`)
  }
  if (facts.hasDependencyFacts) {
    lines.push('AUTHORITATIVE DEPENDENCY FACTS:')
    if (facts.targetPath) lines.push(`target=${facts.targetPath}`)
    lines.push(`direct=${facts.direct.join(', ') || 'none'}`)
    lines.push(`transitive=${facts.transitive.join(', ') || 'none'}`)
    lines.push(`depth_map=${facts.depths.map((entry) => `${entry.id}@${entry.depth}`).join(', ') || 'none'}`)
  }
  return lines.join('\n')
}

const UNAVAILABLE_PATTERNS = [
  /\b(no|not|don'?t|cannot|can't|unable to|could not|couldn't)\b[^.\n]{0,100}\b(imports?|importers?|dependents?|dependencies|depend(?:s|ing)? on|affected|blast radius|detail(?:ed|s)?)\b/i,
  /\b(imports?|importers?|dependents?|dependencies)\b[^.\n]{0,80}\b(cannot|can't|could not|couldn't|not be determined|unavailable|missing|not detailed)\b/i,
  /\b(actual|source)\s+(code\s+)?(content|files?)\b[^.\n]{0,80}\b(not|isn'?t|unavailable|missing)\b/i,
  /\bunavailable\b[^.\n]{0,60}\b(depend|import|affected)\b/i,
  /\bstructure sample\b/i,
]

export function detectEvidenceContradictions(answer = '', records = []) {
  const facts = collectEvidenceFacts(records)
  const text = String(answer || '')
  const hasUnavailableClaim = UNAVAILABLE_PATTERNS.some((pattern) => pattern.test(text))
  const authoritativeEmpty = records.some((record) => record?.status === 'valid_empty' && record.targetPath)
  if (authoritativeEmpty && hasUnavailableClaim) {
    return ['answer claims verified empty evidence is unavailable']
  }
  if (!facts.hasDependencyFacts) return []
  const contradictions = []
  if (UNAVAILABLE_PATTERNS.some((pattern) => pattern.test(text))) {
    contradictions.push('answer claims dependency information is unavailable')
  }
  for (const path of [...facts.direct, ...facts.transitive]) {
    if (!text.includes(path)) {
      contradictions.push(`answer omits verified path ${path}`)
      break
    }
  }
  if (facts.depths.length && !/\bdepth\b/i.test(text)) {
    contradictions.push('answer omits verified dependency depth')
  }
  return contradictions.slice(0, 5)
}

function codeList(values = []) {
  return values.map((value) => `\`${value}\``).join(', ')
}

export function formatDependencyAnswer(records = [], {
  direction = 'unknown',
  targetPath = null,
  question = '',
} = {}) {
  const facts = collectEvidenceFacts(records)
  const target = targetPath || facts.targetPath || 'the selected file'
  if (/canonical paths only/i.test(String(question))) {
    const paths = [...new Set([...facts.direct, ...facts.transitive])]
    return paths.length ? paths.join('\n') : 'none'
  }

  const lines = []
  const direct = facts.direct
  if (direction === 'imported_by') {
    lines.push(direct.length
      ? `${codeList(direct)} ${direct.length === 1 ? 'is' : 'are'} the only file${direct.length === 1 ? '' : 's'} that directly import${direct.length === 1 ? 's' : ''} \`${target}\`.`
      : `No file directly imports \`${target}\` in the analyzed graph.`)
  } else if (direction === 'imports') {
    lines.push(direct.length
      ? `\`${target}\` directly imports ${codeList(direct)}.`
      : `\`${target}\` has no direct imports in the analyzed graph.`)
  } else if (direction === 'impact' || direction === 'dependents') {
    if (direct.length) lines.push(`Directly affected: ${codeList(direct)}.`)
    if (facts.transitive.length) lines.push(`Indirectly affected: ${codeList(facts.transitive)}.`)
    if (facts.depths.length) lines.push(`Depths: ${facts.depths.map((entry) => `\`${entry.id}\` (depth ${entry.depth})`).join('; ')}.`)
    if (!lines.length) lines.push(`No affected files were found for \`${target}\`.`)
  } else {
    if (direct.length) lines.push(`Direct relationships for \`${target}\`: ${codeList(direct)}.`)
    if (facts.transitive.length) lines.push(`Indirect relationships: ${codeList(facts.transitive)}.`)
    if (!lines.length) lines.push(`No relationships were found for \`${target}\`.`)
  }
  lines.push('Static dependency relationship from the analyzed snapshot; does not prove runtime behavior.')
  return lines.join('\n')
}

export function deterministicAnswerFromEvidence(records = [], question = '', options = {}) {
  const recordDirection = records.find((record) => record?.direction && record.direction !== 'unknown')?.direction || 'unknown'
  const facts = collectEvidenceFacts(records)
  return formatDependencyAnswer(records, {
    direction: options.direction || recordDirection,
    targetPath: options.targetPath || facts.targetPath,
    question,
  })
}

export function answerFollowUpFromEvidence(question = '', records = [], options = {}) {
  const facts = collectEvidenceFacts(records)
  const text = String(question || '')
  const recordDirection = options.direction && options.direction !== 'unknown'
    ? options.direction
    : (records.find((record) => record?.direction && record.direction !== 'unknown')?.direction || 'unknown')
  const target = options.targetPath || facts.targetPath || 'the selected file'
  if (options.plainLanguage) {
    const sourceNote = records.some((record) => record?.sourceAvailable)
      ? 'Based on static import edges in the analyzed snapshot.'
      : 'Based only on static import edges (0 source files available; internal file behavior is unknown).'
    if (recordDirection === 'imports') {
      return facts.direct.length
        ? `In simple terms: \`${target}\` imports ${codeList(facts.direct)}, so it depends on ${facts.direct.length === 1 ? 'that file' : 'those files'}. ${sourceNote}`
        : `In simple terms: \`${target}\` does not directly import any local project files in this snapshot. ${sourceNote}`
    }
    if (recordDirection === 'imported_by' || recordDirection === 'dependents' || recordDirection === 'impact') {
      if (facts.direct.length && facts.transitive.length) {
        return `In simple terms: ${codeList(facts.direct)} directly imports \`${target}\`, and ${codeList(facts.transitive)} depends on it indirectly. Changing \`${target}\` could affect those files. ${sourceNote}`
      }
      if (facts.direct.length) {
        return `In simple terms: ${codeList(facts.direct)} imports \`${target}\`, so changing \`${target}\` could affect ${codeList(facts.direct)}. ${sourceNote}`
      }
      return `In simple terms: no other analyzed file depends on \`${target}\` in this snapshot. ${sourceNote}`
    }
  }
  if (/\bdepth\b/i.test(text)) {
    const match = facts.depths.find((entry) => text.includes(entry.id)) || facts.depths.at(-1)
    if (match) {
      return `\`${match.id}\` is at dependency depth ${match.depth}. Static dependency relationship from the analyzed snapshot; does not prove runtime behavior.`
    }
  }
  return deterministicAnswerFromEvidence(records, text, options)
}

export function enforceGroundedAnswer(answer = '', records = [], question = '') {
  const contradictions = detectEvidenceContradictions(answer, records)
  if (!contradictions.length) return { content: String(answer), corrected: false, reasons: [] }
  return {
    content: deterministicAnswerFromEvidence(records, question),
    corrected: true,
    reasons: contradictions,
  }
}
