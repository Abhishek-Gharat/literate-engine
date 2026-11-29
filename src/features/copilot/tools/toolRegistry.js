import { TOOL_PERMISSIONS, TOOL_SIDES, GRAPH_ACTION_TYPES } from '../constants/index.js'
import { validateToolCall } from '../schemas/validation.js'
import {
  searchRepository,
  inspectFile,
  findSymbol,
  getDirectImports,
  getDirectDependents,
  getTransitiveDependencies,
  getBlastRadiusFor,
  findDependencyPath,
  getArchitectureIssues,
  getRepositorySummary,
} from '../services/contextEngine.js'

function tool({ id, description, required = [], schema = {}, permission, handler }) {
  return { id, description, required, schema, permission, sideEffect: TOOL_SIDES[permission], handler }
}

const graphAction = (type, input) => ({ kind: 'graph_action', type, input })

export const TOOLS = [
  tool({
    id: 'search_repository',
    description: 'Search canonical paths and available source excerpts.',
    required: ['query'],
    schema: { limit: 50 },
    permission: TOOL_PERMISSIONS.read,
    handler: (context, args) => searchRepository(context, args.query, args.limit || 20),
  }),
  tool({
    id: 'list_repository_files',
    description: 'List files in the analyzed snapshot.',
    schema: { limit: 100 },
    permission: TOOL_PERMISSIONS.read,
    handler: (context, args) => context.nodes.slice(0, args.limit || 100).map((node) => ({ path: node.id, label: node.data?.label || node.label || node.id })),
  }),
  tool({
    id: 'inspect_file',
    description: 'Inspect a canonical file path, imports and bounded source excerpt.',
    required: ['path'],
    schema: { path: true },
    permission: TOOL_PERMISSIONS.read,
    handler: (context, args) => inspectFile(context, args.path),
  }),
  tool({
    id: 'inspect_folder',
    description: 'List files beneath a canonical folder path.',
    required: ['path'],
    schema: { path: true, limit: 100 },
    permission: TOOL_PERMISSIONS.read,
    handler: (context, args) => {
      const prefix = String(args.path).replace(/\/$/, '') + '/'
      return context.nodes.filter((node) => node.id.startsWith(prefix)).slice(0, args.limit || 100).map((node) => node.id)
    },
  }),
  tool({
    id: 'find_symbol',
    description: 'Find a declared symbol in available source.',
    required: ['symbol'],
    permission: TOOL_PERMISSIONS.read,
    handler: (context, args) => findSymbol(context, args.symbol, args.path),
  }),
  tool({
    id: 'get_direct_imports',
    description: 'Get direct imports of a file.',
    required: ['path'],
    schema: { path: true },
    permission: TOOL_PERMISSIONS.read,
    handler: (context, args) => getDirectImports(context, args.path),
  }),
  tool({
    id: 'get_direct_dependents',
    description: 'Get files that directly import a file.',
    required: ['path'],
    schema: { path: true },
    permission: TOOL_PERMISSIONS.read,
    handler: (context, args) => getDirectDependents(context, args.path),
  }),
  tool({
    id: 'get_transitive_dependencies',
    description: 'Get bounded transitive dependencies with depth.',
    required: ['path'],
    schema: { path: true },
    permission: TOOL_PERMISSIONS.read,
    handler: (context, args) => getTransitiveDependencies(context, args.path),
  }),
  tool({
    id: 'get_blast_radius',
    description: 'Get direct and transitive dependents with depth.',
    required: ['path'],
    schema: { path: true },
    permission: TOOL_PERMISSIONS.read,
    handler: (context, args) => getBlastRadiusFor(context, args.path),
  }),
  tool({
    id: 'find_dependency_path',
    description: 'Find a bounded dependency path between two files.',
    required: ['from', 'to'],
    permission: TOOL_PERMISSIONS.read,
    handler: (context, args) => findDependencyPath(context, args.from, args.to),
  }),
  tool({
    id: 'get_architecture_issues',
    description: 'List detected static analysis issues.',
    schema: { limit: 50 },
    permission: TOOL_PERMISSIONS.read,
    handler: (context, args) => getArchitectureIssues(context, args.limit || 25),
  }),
  tool({
    id: 'get_repository_summary',
    description: 'Summarize analysis metadata and source availability.',
    permission: TOOL_PERMISSIONS.read,
    handler: (context) => getRepositorySummary(context),
  }),
  tool({
    id: 'highlight_nodes',
    description: 'Propose reversible highlighting of validated nodes.',
    required: ['nodeIds'],
    schema: { nodeIds: true },
    permission: TOOL_PERMISSIONS.presentation,
    handler: (_context, args) => graphAction('highlight_nodes', { nodeIds: args.nodeIds.slice(0, 80) }),
  }),
  tool({
    id: 'highlight_edges',
    description: 'Propose reversible highlighting of dependency edges.',
    required: ['edgeIds'],
    schema: { edgeIds: true },
    permission: TOOL_PERMISSIONS.presentation,
    handler: (_context, args) => graphAction('highlight_edges', { edgeIds: args.edgeIds.slice(0, 80) }),
  }),
  tool({
    id: 'isolate_subgraph',
    description: 'Propose isolating a validated node neighborhood.',
    required: ['nodeId'],
    permission: TOOL_PERMISSIONS.presentation,
    handler: (_context, args) => graphAction('isolate_subgraph', { nodeId: args.nodeId }),
  }),
  tool({
    id: 'focus_node',
    description: 'Propose focusing the graph on one validated node.',
    required: ['nodeId'],
    permission: TOOL_PERMISSIONS.presentation,
    handler: (_context, args) => graphAction('focus_node', { nodeId: args.nodeId }),
  }),
  tool({
    id: 'expand_folder',
    description: 'Propose expanding a folder in the graph.',
    required: ['path'],
    schema: { path: true },
    permission: TOOL_PERMISSIONS.presentation,
    handler: (_context, args) => graphAction('expand_folder', { path: args.path }),
  }),
  tool({
    id: 'collapse_folder',
    description: 'Propose collapsing a folder in the graph.',
    required: ['path'],
    schema: { path: true },
    permission: TOOL_PERMISSIONS.presentation,
    handler: (_context, args) => graphAction('collapse_folder', { path: args.path }),
  }),
  tool({
    id: 'change_graph_view',
    description: 'Propose changing graph presentation mode.',
    required: ['view'],
    permission: TOOL_PERMISSIONS.presentation,
    handler: (_context, args) => graphAction('change_graph_view', { view: args.view === 'component' ? 'component' : 'folder' }),
  }),
  tool({
    id: 'restore_graph_view',
    description: 'Propose restoring the saved graph presentation state.',
    permission: TOOL_PERMISSIONS.presentation,
    handler: () => graphAction('restore_graph_view', {}),
  }),
]

const byId = new Map(TOOLS.map((entry) => [entry.id, entry]))

export function getTool(id) {
  return byId.get(id) || null
}

export function listTools({ permission = null } = {}) {
  return TOOLS
    .filter((entry) => !permission || entry.permission === permission)
    .map((entry) => ({
      id: entry.id,
      description: entry.description,
      required: entry.required,
      schema: entry.schema,
      permission: entry.permission,
      sideEffect: entry.sideEffect,
    }))
}

export function executeTool(id, input, context = {}, options = {}) {
  const definition = getTool(id)
  if (!definition) return { ok: false, error: `Unknown tool: ${id}` }
  const validation = validateToolCall(definition, input, options.nodeIds || [])
  if (!validation.valid) return { ok: false, error: validation.error }
  if (definition.permission === TOOL_PERMISSIONS.persist || definition.permission === TOOL_PERMISSIONS.external) {
    return { ok: false, error: 'This action requires explicit approval and an authorized write adapter.' }
  }
  try {
    const output = definition.handler(context, validation.args)
    return { ok: true, tool: id, permission: definition.permission, sideEffect: definition.sideEffect, output }
  } catch (error) {
    return { ok: false, tool: id, error: error?.message || 'Tool execution failed.' }
  }
}

export function isGraphAction(result) {
  return Boolean(result?.ok && result.output?.kind === 'graph_action' && GRAPH_ACTION_TYPES.includes(result.output.type))
}
