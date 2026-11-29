const SEMANTIC_TYPES = new Set([
  'repository_summary',
  'markdown_report',
  'folder_structure',
  'dependency_flow',
  'impact_analysis',
  'architecture_diagram',
])

function hash(value) {
  let result = 0
  const text = String(value)
  for (let index = 0; index < text.length; index += 1) {
    result = (result * 31 + text.charCodeAt(index)) | 0
  }
  return Math.abs(result).toString(36)
}

function stableStringify(value) {
  if (value === undefined || typeof value === 'function') return 'null'
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const keys = Object.keys(value).sort()
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`
}

function normalizeArchitectureProposal(content = {}) {
  const stable = { ...content }
  for (const key of ['id', 'revision', 'validationWarnings', 'rejectedNodes', 'rejectedEdges', 'invalidFiles', 'semanticRepairs', 'createdAt', 'updatedAt', 'messageId']) {
    delete stable[key]
  }
  return stableStringify(stable)
}

function normalizeContent(content) {
  if (typeof content === 'string') return content.split('\n').map((line) => line.trim()).filter(Boolean).sort().join('\n')
  return stableStringify(content)
}

export function semanticArtifactId(artifact = {}) {
  if (!SEMANTIC_TYPES.has(artifact.type)) return artifact.id || null
  const scope = `${artifact.conversationId || ''}|${artifact.projectId || ''}|${artifact.runId || ''}|${artifact.metadata?.scope || ''}`
  const content = artifact.type === 'architecture_diagram'
    ? normalizeArchitectureProposal(artifact.content)
    : normalizeContent(artifact.content)
  return `${artifact.type}-${hash(`${scope}|${content}`)}`
}
