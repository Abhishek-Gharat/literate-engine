import { buildRepositoryContext } from '../../../../src/utils/aiContext.js'
import { redactSecrets, isSensitivePath } from '../safety/redaction.js'

function nodeLabel(node) {
  return node?.data?.label || node?.label || node?.id || ''
}

export function buildAuthorizedCopilotContext({ run = null, project = null, nodeId = null, files = [], evidence = '' } = {}) {
  const snapshot = run?.snapshot || {}
  const nodes = Array.isArray(snapshot.nodes) ? snapshot.nodes : []
  const edges = Array.isArray(snapshot.edges) ? snapshot.edges : []
  const node = nodeId ? nodes.find((item) => item.id === nodeId || item.path === nodeId) || null : null
  const safeFiles = Array.isArray(files)
    ? files.slice(0, 100).filter((file) => !isSensitivePath(file?.path || file?.name)).map((file) => ({
        name: String(file?.name || file?.path || 'unspecified').slice(0, 200),
        path: file?.path || null,
        content: redactSecrets(String(file?.content || '').slice(0, 1200)),
      }))
    : []
  const built = buildRepositoryContext({
    node,
    nodes,
    edges,
    depMap: snapshot.depMap && typeof snapshot.depMap === 'object' ? snapshot.depMap : {},
    stats: run?.stats || {},
    issues: Array.isArray(snapshot.issues) ? snapshot.issues : [],
    cyclicEdges: Array.isArray(snapshot.cyclicEdges) ? snapshot.cyclicEdges : [],
    run,
    files: safeFiles,
    budget: 6000,
  })
  return {
    ...built,
    nodes,
    edges,
    depMap: snapshot.depMap && typeof snapshot.depMap === 'object' ? snapshot.depMap : {},
    stats: run?.stats || {},
    issues: Array.isArray(snapshot.issues) ? snapshot.issues : [],
    cyclicEdges: Array.isArray(snapshot.cyclicEdges) ? snapshot.cyclicEdges : [],
    run,
    project,
    files: safeFiles,
    evidence: evidence ? redactSecrets(evidence).slice(0, 6000) : '',
    sourceAvailable: Boolean(safeFiles.length),
  }
}

export function summarizeNodes(nodes = []) {
  return nodes.slice(0, 100).map((node) => ({ id: node.id, label: nodeLabel(node) }))
}
