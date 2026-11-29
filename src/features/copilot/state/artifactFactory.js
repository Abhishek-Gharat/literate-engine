import { ARTIFACT_TYPES } from '../constants/index.js'

function id(prefix) {
  const value = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return `${prefix}-${value}`
}

export function createArtifact({ type, title, content, metadata = {}, projectId = null, runId = null, conversationId = null, messageId = null }) {
  if (!ARTIFACT_TYPES.includes(type)) return null
  return {
    id: id('artifact'),
    type,
    title: String(title || type).slice(0, 200),
    content,
    metadata,
    projectId,
    runId,
    conversationId,
    messageId,
    revision: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    validationState: 'draft',
  }
}

export function createImpactArtifact(result, refs = {}) {
  if (!result || result.error) return null
  return createArtifact({
    type: 'impact_analysis',
    title: `Impact · ${result.sourceId}`,
    content: {
      sourceId: result.sourceId,
      directCount: result.directCount,
      indirectCount: result.indirectCount,
      maxDepth: result.maxDepth,
      total: result.total,
      ordered: result.ordered,
      unresolved: result.unresolved || [],
      ambiguous: result.ambiguous || [],
    },
    metadata: { sourceId: result.sourceId, truncated: Boolean(result.truncated) },
    ...refs,
  })
}

export function createRepositorySummaryArtifact(summary, refs = {}) {
  return createArtifact({
    type: 'markdown_report',
    title: 'Repository summary',
    content: [
      `# Repository summary`,
      '',
      `- Files analyzed: ${summary.nodeCount}`,
      `- Dependencies: ${summary.edgeCount}`,
      `- Dependency cycles: ${summary.cycleCount}`,
      `- Source files available: ${summary.sourceFilesAvailable}`,
      `- Analysis run: ${summary.runId || 'live analysis'}`,
      summary.partial ? '- Analysis completeness: partial' : '- Analysis completeness: reported by analyzer',
    ].join('\n'),
    metadata: { source: 'static-analysis' },
    ...refs,
  })
}

export function createFolderStructureArtifact(nodes, refs = {}) {
  const lines = [...nodes.map((node) => node.id)].sort().slice(0, 500)
  return createArtifact({
    type: 'folder_structure',
    title: 'Current folder structure',
    content: lines.join('\n'),
    metadata: { nodeCount: nodes.length, truncated: nodes.length > 500 },
    ...refs,
  })
}

export function createMarkdownReport(title, content, refs = {}) {
  return createArtifact({
    type: 'markdown_report',
    title,
    content: String(content || '').slice(0, 20000),
    metadata: { source: 'static-analysis' },
    ...refs,
  })
}

export function createGraphProposalArtifact(proposal, refs = {}) {
  return createArtifact({
    type: 'architecture_diagram',
    title: proposal.title || 'Proposed architecture',
    content: proposal,
    metadata: { validationState: proposal.validationStatus || 'draft' },
    ...refs,
  })
}

export function reviseGraphProposalArtifact(artifact, patch = {}) {
  if (!artifact || artifact.type !== 'architecture_diagram') return null
  const previous = artifact.content || {}
  const nodes = Array.isArray(previous.proposedNodes) ? previous.proposedNodes : []
  const edges = Array.isArray(previous.proposedEdges) ? previous.proposedEdges : []
  let nextNodes = nodes
  let nextEdges = edges

  if (patch.renameNode) {
    const { id, label } = patch.renameNode
    nextNodes = nodes.map((node) => (node.id === id ? { ...node, label } : node))
  }
  if (patch.addNode && patch.addNode.id) {
    nextNodes = [...nodes, { id: patch.addNode.id, label: patch.addNode.label || patch.addNode.id, kind: 'proposed_module' }]
  }
  if (patch.removeNode) {
    nextNodes = nodes.filter((node) => node.id !== patch.removeNode)
    nextEdges = edges.filter((edge) => edge.source !== patch.removeNode && edge.target !== patch.removeNode)
  }
  if (patch.addEdge && patch.addEdge.source && patch.addEdge.target) {
    nextEdges = [...edges, { source: patch.addEdge.source, target: patch.addEdge.target, kind: 'proposed_dependency' }]
  }
  if (patch.removeEdge) {
    const index = Number(patch.removeEdge)
    nextEdges = edges.filter((_, edgeIndex) => edgeIndex !== index)
  }

  const proposal = {
    ...previous,
    proposedNodes: nextNodes,
    proposedEdges: nextEdges,
    revision: Number(previous.revision || artifact.revision || 1) + 1,
    validationStatus: 'needs_review',
  }
  return {
    ...artifact,
    id: artifact.id,
    content: proposal,
    revision: proposal.revision,
    updatedAt: new Date().toISOString(),
    metadata: { ...(artifact.metadata || {}), validationState: 'needs_review' },
  }
}
