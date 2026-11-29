import { PERMISSIONS, assertToolAllowed, classifySideEffect } from '../permissions/toolPermissions.js'
import { validateToolCall } from '../validation/contracts.js'
import { redactSecrets } from '../safety/redaction.js'
import { summarizeNodes } from '../context/authorizedContext.js'

function key(value) {
  return String(value || '').replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase()
}

function resolveFile(context, value) {
  const target = key(value)
  if (!target) return { status: 'empty', node: null }
  const exact = context.nodes.find((node) => key(node.id) === target)
  if (exact) return { status: 'resolved', node: exact }
  const base = target.split('/').pop()
  const matches = context.nodes.filter((node) => key(node.id).split('/').pop() === base)
  if (matches.length === 1) return { status: 'resolved', node: matches[0] }
  if (matches.length > 1) return { status: 'ambiguous', node: null, matches: matches.map((node) => node.id) }
  return { status: 'unresolved', node: null }
}

function dependentsOf(context, id) {
  return context.nodes.filter((node) => {
    const list = node.data?.importedBy || node.importedBy || []
    return list.includes(id)
  }).map((node) => node.id)
}

function blastRadius(context, id) {
  const visited = new Set([id])
  const queue = [{ id, depth: 0 }]
  const ordered = []
  while (queue.length) {
    const current = queue.shift()
    for (const dependent of dependentsOf(context, current.id)) {
      if (visited.has(dependent)) continue
      visited.add(dependent)
      ordered.push({ id: dependent, depth: current.depth + 1 })
      queue.push({ id: dependent, depth: current.depth + 1 })
    }
  }
  return { sourceId: id, total: ordered.length, ordered: ordered.slice(0, 80), truncated: ordered.length > 80 }
}

const TOOLS = [
  {
    id: 'get_repository_summary',
    description: 'Summarize the authorized analysis snapshot.',
    required: [],
    schema: {},
    permission: PERMISSIONS.READ,
    handler: (context) => ({ stats: context.stats, nodeCount: context.nodes.length, edgeCount: context.edges.length, runId: context.run?.id || null }),
  },
  {
    id: 'list_repository_files',
    description: 'List canonical file paths in the authorized snapshot.',
    required: [],
    schema: { limit: 200 },
    permission: PERMISSIONS.READ,
    handler: (context, args) => summarizeNodes(context.nodes).slice(0, args.limit || 100),
  },
  {
    id: 'search_repository',
    description: 'Search canonical paths and redacted source excerpts.',
    required: ['query'],
    schema: { limit: 50 },
    permission: PERMISSIONS.READ,
    handler: (context, args) => {
      const term = key(args.query)
      return context.nodes.filter((node) => key(node.id).includes(term)).slice(0, args.limit || 20).map((node) => {
        const file = context.files.find((item) => key(item.path) === key(node.id))
        return { path: node.id, sourceAvailable: Boolean(file), snippet: file ? redactSecrets(file.content).slice(0, 600) : null }
      })
    },
  },
  {
    id: 'inspect_file',
    description: 'Inspect a canonical file with redacted bounded source.',
    required: ['path'],
    schema: { path: true },
    permission: PERMISSIONS.READ,
    handler: (context, args) => {
      const resolved = resolveFile(context, args.path)
      if (resolved.status !== 'resolved') return { error: resolved.status, path: args.path }
      const file = context.files.find((item) => key(item.path) === key(resolved.node.id))
      return {
        path: resolved.node.id,
        imports: resolved.node.data?.imports || resolved.node.imports || [],
        importedBy: resolved.node.data?.importedBy || resolved.node.importedBy || [],
        source: file ? redactSecrets(file.content) : null,
        sourceAvailable: Boolean(file),
      }
    },
  },
  {
    id: 'get_direct_imports',
    description: 'Get direct imports of a canonical file.',
    required: ['path'],
    schema: { path: true },
    permission: PERMISSIONS.READ,
    handler: (context, args) => {
      const resolved = resolveFile(context, args.path)
      if (resolved.status !== 'resolved') return { error: resolved.status, path: args.path }
      return { path: resolved.node.id, imports: resolved.node.data?.imports || resolved.node.imports || [] }
    },
  },
  {
    id: 'get_direct_dependents',
    description: 'Get direct dependents of a canonical file.',
    required: ['path'],
    schema: { path: true },
    permission: PERMISSIONS.READ,
    handler: (context, args) => {
      const resolved = resolveFile(context, args.path)
      if (resolved.status !== 'resolved') return { error: resolved.status, path: args.path }
      return { path: resolved.node.id, dependents: dependentsOf(context, resolved.node.id) }
    },
  },
  {
    id: 'get_blast_radius',
    description: 'Get bounded transitive dependents by depth.',
    required: ['path'],
    schema: { path: true },
    permission: PERMISSIONS.READ,
    handler: (context, args) => {
      const resolved = resolveFile(context, args.path)
      if (resolved.status !== 'resolved') return { error: resolved.status, path: args.path }
      return blastRadius(context, resolved.node.id)
    },
  },
  {
    id: 'find_dependency_path',
    description: 'Find a bounded dependency path between canonical files.',
    required: ['from', 'to'],
    schema: {},
    permission: PERMISSIONS.READ,
    handler: (context, args) => {
      const start = resolveFile(context, args.from)
      const end = resolveFile(context, args.to)
      if (start.status !== 'resolved' || end.status !== 'resolved') return { error: 'unresolved' }
      const depMap = context.depMap || {}
      const queue = [[start.node.id]]
      const visited = new Set([start.node.id])
      while (queue.length) {
        const path = queue.shift()
        const current = path.at(-1)
        if (current === end.node.id) return { path, depth: path.length - 1 }
        for (const next of depMap[current] || []) {
          if (visited.has(next)) continue
          visited.add(next)
          queue.push([...path, next])
        }
      }
      return { path: null, depth: null }
    },
  },
  {
    id: 'get_architecture_issues',
    description: 'List detected static analysis issues.',
    required: [],
    schema: { limit: 50 },
    permission: PERMISSIONS.READ,
    handler: (context, args) => context.issues.slice(0, args.limit || 25),
  },
]

const byId = new Map(TOOLS.map((tool) => [tool.id, tool]))

export function listCopilotTools() {
  return TOOLS.map((tool) => ({
    id: tool.id,
    description: tool.description,
    required: tool.required,
    schema: tool.schema,
    permission: tool.permission,
    sideEffect: classifySideEffect(tool.permission),
  }))
}

export function executeCopilotTool(id, input = {}, context, options = {}) {
  const definition = byId.get(id)
  if (!definition) return { ok: false, error: `Unknown tool: ${id}` }
  if (!assertToolAllowed(definition.permission, options)) {
    return { ok: false, error: 'Tool execution requires explicit approval.' }
  }
  const validation = validateToolCall(definition, input)
  if (!validation.valid) return { ok: false, error: validation.error }
  try {
    return { ok: true, tool: id, output: definition.handler(context, validation.args) }
  } catch (error) {
    return { ok: false, tool: id, error: error?.message || 'Tool failed.' }
  }
}
