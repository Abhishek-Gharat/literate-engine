import { classifyDependencyIntent, directionForTool } from './dependencySemantics.js'
import { collectEvidenceFacts } from '../schemas/evidence.js'

const PATH_PATTERN = /[A-Za-z0-9_./-]+\.(?:jsx?|tsx?|mjs|cjs|css|json|md|ts)/i
const ALL_PATHS = /[A-Za-z0-9_./-]+\.(?:jsx?|tsx?|mjs|cjs|css|json|md|ts)/gi
const REFERENCE_CUE = /\b(that|this|it|those|these|previous|earlier|your answer|in your answer|what about|show|only|dependencies|dependents|imports)\b/i
const REPOSITORY_TASK_CUE = /\b(architecture|layered|feature-based|restructure|redesign|propose\b[^.\n]{0,60}\b(?:architecture|structure|refactor|layout)|repository\s+(?:summary|review|overview|health|structure)|(?:this|current|the)\s+(?:repository|codebase|project|repo)|folder\s+structure|cycles?|health\s+score)\b/i
const TRANSFORM_CUE = /\b(explain|rephrase|simplify|simpler|plain\s+english|break\s+(?:that|this|it)\s+down|what\s+does\s+(?:that|this|it)\s+mean|tl;?dr)\b/i
const PRONOUN_CUE = /\b(that|this|it|those|these|previous|earlier|above|again)\b/i

export function isRepositoryWideRequest(question = '') {
  const text = String(question || '').trim()
  if (!text || PATH_PATTERN.test(text)) return false
  if (TRANSFORM_CUE.test(text) && PRONOUN_CUE.test(text)) return false
  return REPOSITORY_TASK_CUE.test(text)
}

export function isContextualTransform(question = '') {
  const text = String(question || '').trim()
  if (!text) return false
  return TRANSFORM_CUE.test(text) && (PRONOUN_CUE.test(text) || !PATH_PATTERN.test(text))
}

function backtickPaths(text = '') {
  return [...String(text).matchAll(/`([^`\n]+)`/g)]
    .map((match) => match[1].trim())
    .filter((value) => PATH_PATTERN.test(value))
}

function resolveKnown(value, nodes) {
  const candidate = String(value || '').replace(/[`.,]+$/, '')
  const match = candidate.match(PATH_PATTERN)
  if (!match) return null
  const exact = nodes.find((node) => node?.id === match[0] || node?.path === match[0])
  if (exact) return exact.id || exact.path
  const suffix = nodes.find((node) => String(node?.id || node?.path || '').endsWith(`/${match[0].split('/').pop()}`))
  return suffix ? (suffix.id || suffix.path) : null
}

function inferDirection(question = '') {
  const text = String(question || '').toLowerCase()
  if (/what (?:does|is)\b.{0,60}\bimport|direct imports? of|imports? of\b/.test(text)) return 'imports'
  if (/what (?:directly )?imports\b|imported by|dependents? of|what uses\b|who uses\b/.test(text)) return 'imported_by'
  if (/depth\b|indirect|transitive|impact|blast radius|break|modified\b/.test(text)) return 'impact'
  if (/dependents?\b|\bdepend(?:s|ing)?\s+on\b|affected\b/.test(text)) return 'dependents'
  if (/\bdependencies\b/.test(text)) return 'imports'
  return 'unknown'
}

function recordIsValid(record, refs) {
  if (!record || !record.targetPath) return false
  if (record.status === 'missing_output_field' || record.status === 'malformed_tool_response' || record.status === 'unavailable_evidence') return false
  if (record.projectId && refs.projectId && record.projectId !== refs.projectId) return false
  if (record.runId && refs.runId && record.runId !== refs.runId) return false
  return record.analysisComplete !== false
}

function recordAnswers(record, { path, direction, question, projectId = null, runId = null }) {
  if (!recordIsValid(record, { projectId, runId })) return false
  if (record.targetPath !== path) return false
  const toolDirection = directionForTool(record.tool)
  if (direction === 'imports') return toolDirection === 'imports'
  if (direction === 'imported_by') return toolDirection === 'imported_by'
  if (direction === 'dependents') return toolDirection === 'imported_by' || toolDirection === 'impact'
  if (direction === 'impact') return toolDirection === 'impact'
  if (/\b(indirect|transitive|depth|all|every)\b/i.test(question)) {
    return Boolean(record.transitive?.length || record.depths?.length)
  }
  return record.status === 'valid_empty' || record.hasEvidence
}

export function resolveFollowUpReference({
  question = '',
  historyEntries = [],
  previousRecords = [],
  nodes = [],
  projectId = null,
  runId = null,
} = {}) {
  const intent = classifyDependencyIntent(question, nodes)
  const direction = intent.direction !== 'unknown' ? intent.direction : inferDirection(question)
  if (intent.verified) {
    return {
      path: intent.targetPath,
      direction,
      verified: true,
      source: 'question',
      candidates: [],
      ambiguous: false,
      reuseRecord: null,
      needsIntentClarification: direction === 'unknown',
      isTransform: false,
      transformRecords: [],
      previousAssistant: null,
    }
  }
  if (isRepositoryWideRequest(question)) {
    return {
      path: null,
      direction: 'unknown',
      verified: false,
      source: 'repository_scope',
      candidates: [],
      ambiguous: false,
      reuseRecord: null,
      needsIntentClarification: false,
      isTransform: false,
      transformRecords: [],
      previousAssistant: null,
    }
  }
  if (!REFERENCE_CUE.test(question) && !isContextualTransform(question)) {
    return { path: null, direction, verified: false, source: 'none', candidates: [], ambiguous: false, reuseRecord: null, needsIntentClarification: false, isTransform: false, transformRecords: [], previousAssistant: null }
  }

  const assistant = [...historyEntries].reverse().find((entry) => entry?.role === 'assistant' && entry.content)
  const user = [...historyEntries].reverse().find((entry) => entry?.role === 'user' && entry.content)
  const records = [...previousRecords].reverse()
  const isTransform = isContextualTransform(question)
  if (isTransform && (records.length > 0 || assistant?.content)) {
    const validRecords = records.filter((record) => recordIsValid(record, { projectId, runId }))
    const recentRecord = validRecords[0] || null
    const recentTarget = recentRecord?.targetPath || null
    const transformRecords = recentRecord ? [recentRecord] : []
    return {
      path: recentTarget,
      direction: transformRecords[0] ? directionForTool(transformRecords[0].tool) : direction,
      verified: Boolean(recentTarget),
      source: 'transform_followup',
      candidates: recentTarget ? [recentTarget] : [],
      ambiguous: false,
      reuseRecord: null,
      needsIntentClarification: false,
      isTransform: true,
      transformRecords,
      previousAssistant: assistant?.content || null,
    }
  }
  const markers = assistant?.content?.match(/(?:direct relationships|direct imports|direct dependents|directly affected|indirectly affected|imports|dependents|affected)\s*:/i)
  const markerIndex = markers ? assistant.content.indexOf(markers[0]) : -1
  const assistantPaths = backtickPaths(assistant?.content || '')
  const preferredAssistant = markerIndex >= 0 ? assistantPaths.filter((path) => assistant.content.indexOf(path) > markerIndex) : []

  const candidates = []
  const addCandidate = (value, source, weight) => {
    const path = resolveKnown(value, nodes)
    if (!path) return
    const existing = candidates.find((item) => item.path === path)
    if (existing) existing.weight = Math.max(existing.weight, weight)
    else candidates.push({ path, source, weight })
  }
  preferredAssistant.slice(0, 3).forEach((path) => addCandidate(path, 'assistant_answer', 4))
  records.flatMap((record) => record?.direct || []).slice(0, 5).forEach((path) => addCandidate(path, 'previous_evidence', 3))
  backtickPaths(user?.content || '').slice(0, 3).forEach((path) => addCandidate(path, 'previous_question', 2))
  assistantPaths.slice(0, 3).forEach((path) => addCandidate(path, 'assistant_answer', 1))
  records.slice(0, 5).forEach((record) => addCandidate(record?.targetPath, 'previous_evidence', 1))

  candidates.sort((left, right) => right.weight - left.weight)
  const top = candidates[0]
  if (!top) {
    return { path: null, direction, verified: false, source: 'none', candidates: [], ambiguous: false, reuseRecord: null }
  }
  const ties = candidates.filter((item) => item.weight === top.weight)
  if (ties.length > 1 && !/\b(that|this|it|those|these)\b/i.test(question)) {
    return { path: null, direction, verified: false, source: 'ambiguous', candidates: ties.map((item) => item.path), ambiguous: true, reuseRecord: null }
  }

  const reuseRecord = records.find((record) => recordAnswers(record, { path: top.path, direction, question, projectId, runId })) || null
  return {
    path: top.path,
    direction,
    verified: true,
    source: top.source,
    candidates: candidates.slice(0, 5).map((item) => item.path),
    ambiguous: false,
    reuseRecord,
    facts: collectEvidenceFacts(records.filter((record) => record?.targetPath === top.path)),
  }
}
