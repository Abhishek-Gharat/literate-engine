import { ARTIFACT_TYPES, COPILOT_VIEWS, CONTEXT_SCOPES, WORKFLOW_STATES } from '../constants/index.js'

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const isString = (value) => typeof value === 'string'
const isId = (value) => isString(value) && value.length > 0 && value.length <= 200 && !/[<>\\]/.test(value)

export function canonicalPath(value) {
  if (!isString(value)) return null
  const normalized = value.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^[A-Za-z]:\//, '').replace(/^\/+/, '')
  const segments = normalized.split('/').filter(Boolean)
  if (!segments.length || segments.includes('..') || segments.some((s) => s.includes(':'))) return null
  return segments.join('/')
}

export function validateToolCall(tool, input, nodeIds = []) {
  if (!isObject(tool) || !isId(tool.id)) return { valid: false, error: 'Unknown tool.' }
  const args = isObject(input) ? input : {}
  if (tool.required?.length) {
    for (const key of tool.required) {
      if (args[key] === undefined || args[key] === null || args[key] === '') {
        return { valid: false, error: `Missing required argument: ${key}` }
      }
    }
  }
  if (tool.schema?.path && args.path !== undefined) {
    const path = canonicalPath(args.path)
    if (!path) return { valid: false, error: 'Invalid canonical repository path.' }
    args.path = path
  }
  if (tool.schema?.nodeIds && Array.isArray(args.nodeIds)) {
    if (nodeIds.length) {
      const known = new Set(nodeIds)
      const unknown = args.nodeIds.filter((id) => !known.has(id))
      if (unknown.length) return { valid: false, error: `Unknown node identifiers: ${unknown.slice(0, 3).join(', ')}` }
    }
  }
  if (tool.schema?.limit && args.limit !== undefined) {
    const limit = Number(args.limit)
    if (!Number.isFinite(limit) || limit < 1 || limit > tool.schema.limit) {
      return { valid: false, error: `Limit must be between 1 and ${tool.schema.limit}.` }
    }
    args.limit = Math.floor(limit)
  }
  return { valid: true, args }
}

export function validateArtifact(artifact) {
  if (!isObject(artifact)) return false
  return isId(artifact.id)
    && isString(artifact.type)
    && ARTIFACT_TYPES.includes(artifact.type)
    && isString(artifact.title)
    && (isString(artifact.content) || isObject(artifact.content))
}

export function validateSession(session) {
  if (!isObject(session)) return null
  return {
    id: isId(session.id) ? session.id : null,
    projectId: session.projectId || null,
    runId: session.runId || null,
    conversationId: session.conversationId || null,
    view: COPILOT_VIEWS.includes(session.view) ? session.view : 'chat',
    contextScope: CONTEXT_SCOPES.includes(session.contextScope) ? session.contextScope : 'repository',
    selectedNodeId: session.selectedNodeId || null,
    activeArtifactId: session.activeArtifactId || null,
    artifactIds: Array.isArray(session.artifactIds) ? session.artifactIds.filter(isId).slice(0, 100) : [],
    workflowRunId: session.workflowRunId || null,
    graphState: isObject(session.graphState) ? session.graphState : {},
    createdAt: isString(session.createdAt) ? session.createdAt : new Date().toISOString(),
  }
}

export function validateWorkflowState(state) {
  return WORKFLOW_STATES.includes(state) ? state : 'draft'
}

export function validateWorkflowDefinition(definition) {
  if (!isObject(definition)) return { valid: false, error: 'Workflow definition must be an object.' }
  if (!isId(definition.key) || !isString(definition.title)) return { valid: false, error: 'Workflow key and title are required.' }
  if (!Array.isArray(definition.steps) || !definition.steps.length || definition.steps.length > 40) {
    return { valid: false, error: 'Workflow requires between 1 and 40 steps.' }
  }
  for (const step of definition.steps) {
    if (!isObject(step) || !isId(step.id) || !isId(step.tool)) {
      return { valid: false, error: 'Each workflow step requires an id and tool.' }
    }
    if (step.input !== undefined && !isObject(step.input)) {
      return { valid: false, error: 'Workflow step inputs must be objects.' }
    }
    if (step.when !== undefined && !isObject(step.when)) {
      return { valid: false, error: 'Workflow conditions must be objects.' }
    }
  }
  return { valid: true, definition }
}

export function validateChangeProposal(proposal) {
  if (!isObject(proposal) || !isId(proposal.id)) return false
  return Array.isArray(proposal.files) && proposal.files.every((file) => isObject(file) && isString(file.path) && isString(file.operation))
}
