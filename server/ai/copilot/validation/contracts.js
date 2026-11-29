export function canonicalPath(value) {
  if (typeof value !== 'string') return null
  const normalized = value.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^[A-Za-z]:\//, '').replace(/^\/+/, '')
  const segments = normalized.split('/').filter(Boolean)
  if (!segments.length || segments.includes('..') || segments.some((segment) => segment.includes(':'))) return null
  return segments.join('/')
}

export function validateToolCall(tool, input = {}) {
  if (!tool || typeof tool.id !== 'string') return { valid: false, error: 'Unknown tool.' }
  for (const field of tool.required || []) {
    if (input[field] === undefined || input[field] === null || input[field] === '') {
      return { valid: false, error: `Missing required argument: ${field}` }
    }
  }
  const args = { ...input }
  if ((tool.schema || {}).path && args.path !== undefined) {
    const path = canonicalPath(args.path)
    if (!path) return { valid: false, error: 'Invalid canonical repository path.' }
    args.path = path
  }
  if ((tool.schema || {}).limit && args.limit !== undefined) {
    const limit = Number(args.limit)
    if (!Number.isFinite(limit) || limit < 1 || limit > tool.schema.limit) {
      return { valid: false, error: 'Invalid limit.' }
    }
    args.limit = Math.floor(limit)
  }
  return { valid: true, args }
}

export function validateWorkflowDefinition(definition) {
  if (!definition || typeof definition !== 'object' || !Array.isArray(definition.steps) || !definition.steps.length) {
    return { valid: false, error: 'Workflow definition requires steps.' }
  }
  if (definition.steps.length > 40) return { valid: false, error: 'Too many workflow steps.' }
  for (const step of definition.steps) {
    if (!step || typeof step.id !== 'string' || typeof step.tool !== 'string') {
      return { valid: false, error: 'Each step requires an id and tool.' }
    }
    if (step.input !== undefined && (typeof step.input !== 'object' || Array.isArray(step.input))) {
      return { valid: false, error: 'Step inputs must be objects.' }
    }
  }
  return { valid: true }
}

export function validateChangeProposal(proposal) {
  return Boolean(proposal && typeof proposal === 'object' && Array.isArray(proposal.files))
}
