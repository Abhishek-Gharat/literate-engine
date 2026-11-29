import { findSymbol, inspectFile, searchRepository } from '../services/contextEngine.js'
import { createGraphProposalArtifact, createMarkdownReport } from '../state/artifactFactory.js'
import { createChangeProposal } from '../state/changeProposals.js'

function unique(values) {
  return [...new Set(values.filter(Boolean))]
}

function folderOf(path) {
  const parts = String(path || '').split('/')
  return parts.length > 1 ? parts.slice(0, -1).join('/') : 'src'
}

export function repositoryExplorer(context, question) {
  const match = question.match(/`([^`]+)`|([\w./-]+\.(?:jsx?|tsx?|css|json|md))/i)
  const query = match?.[1] || match?.[2] || ''
  if (!query) return { capability: 'repository_explorer', files: [], symbols: [] }
  return {
    capability: 'repository_explorer',
    files: searchRepository(context, query, 12),
    symbols: /\b(find|symbol|function|class|const)\b/i.test(question) ? findSymbol(context, query.replace(/\.\w+$/, '')) : [],
  }
}

export function architectureAnalyst(context) {
  const folders = new Map()
  for (const node of context.nodes) {
    const folder = folderOf(node.id)
    if (!folders.has(folder)) folders.set(folder, [])
    folders.get(folder).push(node.id)
  }
  return {
    capability: 'architecture_analyst',
    folders: [...folders.entries()].map(([path, files]) => ({ path, fileCount: files.length, files: files.slice(0, 20) })).slice(0, 40),
    cycles: (context.cyclicEdges || []).slice(0, 20),
    stats: context.stats || {},
  }
}

export function impactAnalyst(context, path) {
  return { capability: 'impact_analyst', target: path, sourceAvailable: Boolean(inspectFile(context, path).source) }
}

export function graphOperator(actions = []) {
  return { capability: 'graph_operator', actions: actions.filter((action) => action?.kind === 'graph_action') }
}

export function architectureDesigner(context, question, refs = {}) {
  const folders = unique(context.nodes.map(folderOf)).slice(0, 30)
  const layered = /\blayer|layered|domain|feature\b/i.test(question)
  const targetFolders = layered
    ? ['src/app', 'src/domain', 'src/features', 'src/shared', 'src/infrastructure']
    : folders.map((folder) => folder.replace(/^src\//, 'src/features/'))
  const nodes = targetFolders.map((path) => ({ id: path, label: path.split('/').pop(), kind: 'proposed_folder' }))
  const edges = nodes.slice(1).map((node, index) => ({ source: nodes[index].id, target: node.id, kind: 'proposed_dependency' }))
  const proposal = {
    id: `proposal-${Date.now()}`,
    objective: question,
    title: 'Proposed architecture',
    explanation: layered
      ? 'Layered module boundaries are proposed from the analyzed folder structure.'
      : 'Feature-oriented module boundaries are proposed from the analyzed folder structure.',
    proposedNodes: nodes,
    proposedEdges: edges,
    addedElements: nodes.map((node) => node.id).filter((path) => !folders.includes(path)),
    removedElements: [],
    modifiedElements: folders.filter((folder) => !targetFolders.includes(folder)),
    relatedSourceFiles: context.nodes.slice(0, 30).map((node) => node.id),
    assumptions: ['Folder grouping uses canonical paths from the analyzed snapshot.', 'No source files were changed.'],
    limitations: ['This is a design proposal, not a verified refactor.', 'Node positions are illustrative.'],
    validationStatus: 'needs_review',
  }
  return { capability: 'architecture_designer', proposal, artifact: createGraphProposalArtifact(proposal, refs) }
}

export function refactoringPlanner(context, issue, refs = {}) {
  const target = issue?.file || issue?.nodeId || issue?.id || ''
  const detail = inspectFile(context, target)
  const steps = [
    'Confirm the issue against current source and tests before editing.',
    target ? `Inspect ${target} and its direct dependents.` : 'Inspect the implicated files and their direct dependents.',
    'Introduce the smallest boundary that removes the detected coupling.',
    'Update imports at canonical paths and review affected dependents.',
    'Validate with the project test suite after applying changes outside ReactViz.',
  ]
  const proposal = createChangeProposal({
    files: detail.source && !detail.error ? [{
      path: detail.path,
      operation: 'modify',
      original: detail.source,
      proposed: detail.source,
      explanation: 'Placeholder proposal; no source transformation was applied.',
      sourceAvailable: true,
    }] : [],
    explanation: steps.join('\n'),
    risks: ['Static analysis does not prove runtime behavior.', 'Patch export does not write files.'],
    ...refs,
  })
  return { capability: 'refactoring_planner', steps, proposal }
}

export function codeGenerator(context, question, refs = {}) {
  const objective = String(question || '').slice(0, 2000)
  const related = repositoryExplorer(context, objective).files.slice(0, 10)
  return {
    capability: 'code_generator',
    status: 'awaiting_provider_output',
    objective,
    relatedFiles: related.map((file) => file.path),
    refs,
  }
}

export function reviewCapability(proposal = {}, context) {
  const known = new Set(context.nodes.map((node) => node.id))
  const unsupported = (proposal.relatedSourceFiles || []).filter((path) => !known.has(path))
  return {
    capability: 'review',
    summary: createMarkdownReport('Change review', [
      '# Change review',
      '',
      `- Proposed nodes: ${(proposal.proposedNodes || []).length}`,
      `- Proposed edges: ${(proposal.proposedEdges || []).length}`,
      `- Unsupported references: ${unsupported.length}`,
      '',
      'Static review only. No runtime verification was performed.',
      unsupported.length ? `Unsupported paths: ${unsupported.slice(0, 10).join(', ')}` : '',
    ].filter(Boolean).join('\n')),
    unsupported,
  }
}
