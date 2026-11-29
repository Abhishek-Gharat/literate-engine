import { directionForTool } from '../services/dependencySemantics.js'

const PATH_ARRAY_TOOLS = new Set(['search_repository', 'list_repository_files', 'inspect_folder', 'find_symbol', 'get_architecture_issues'])
const GRAPH_ACTION_TYPES = new Set(['highlight_nodes', 'highlight_edges', 'isolate_subgraph', 'focus_node', 'expand_folder', 'collapse_folder', 'change_graph_view', 'restore_graph_view'])

function cleanPaths(value, field) {
  if (!Array.isArray(value)) return { ok: false, error: `${field} must be an array` }
  const paths = value.map((item) => (typeof item === 'string' ? item : item?.path || item?.id)).filter(Boolean).map(String)
  return { ok: true, paths: [...new Set(paths)] }
}

function base(tool, context, input) {
  return {
    tool,
    projectId: context.projectId || context.run?.projectId || null,
    runId: context.run?.id || null,
    targetPath: input?.path || input?.nodeId || null,
    direction: directionForTool(tool),
    direct: [],
    transitive: [],
    depths: [],
    references: [],
    errors: [],
  }
}

function statusFor(paths, emptyReason) {
  if (!paths.length) return { status: 'valid_empty', hasEvidence: true, emptyReason }
  return { status: 'valid_non_empty', hasEvidence: true, emptyReason: null }
}

export function normalizeToolEvidence(entry = {}, context = {}, input = {}) {
  const tool = entry.tool || 'unknown'
  const output = entry.output
  const result = base(tool, context, input)

  if (!entry.ok) {
    return {
      ...result,
      status: 'unavailable_evidence',
      hasEvidence: false,
      emptyReason: 'tool_failed',
      errors: [entry.error || 'tool failed'],
      analysisComplete: false,
    }
  }
  if (!output || typeof output !== 'object') {
    return {
      ...result,
      status: 'malformed_tool_response',
      hasEvidence: false,
      emptyReason: 'invalid_output',
      errors: ['Tool output is not a structured object'],
      analysisComplete: false,
    }
  }

  result.targetPath = input.path || input.nodeId || output.path || output.sourceId || output.target || null
  result.analysisComplete = !output.truncated && !output.error
  if (output.error) result.errors.push(String(output.error))

  if (tool === 'get_direct_imports') {
    if (!Object.prototype.hasOwnProperty.call(output, 'imports')) {
      return { ...result, status: 'missing_output_field', hasEvidence: false, emptyReason: 'missing_imports', errors: [...result.errors, 'Missing imports field'], analysisComplete: false }
    }
    const parsed = cleanPaths(output.imports, 'imports')
    if (!parsed.ok) return { ...result, status: 'malformed_tool_response', hasEvidence: false, emptyReason: 'invalid_imports', errors: [...result.errors, parsed.error], analysisComplete: false }
    return { ...result, direct: parsed.paths, references: parsed.paths, ...statusFor(parsed.paths, 'no_direct_imports') }
  }

  if (tool === 'get_direct_dependents') {
    if (!Object.prototype.hasOwnProperty.call(output, 'dependents')) {
      return { ...result, status: 'missing_output_field', hasEvidence: false, emptyReason: 'missing_dependents', errors: [...result.errors, 'Missing dependents field'], analysisComplete: false }
    }
    const parsed = cleanPaths(output.dependents, 'dependents')
    if (!parsed.ok) return { ...result, status: 'malformed_tool_response', hasEvidence: false, emptyReason: 'invalid_dependents', errors: [...result.errors, parsed.error], analysisComplete: false }
    return { ...result, direct: parsed.paths, references: parsed.paths, ...statusFor(parsed.paths, 'no_direct_dependents') }
  }

  if (tool === 'get_blast_radius') {
    if (!Object.prototype.hasOwnProperty.call(output, 'ordered')) {
      return { ...result, status: 'missing_output_field', hasEvidence: false, emptyReason: 'missing_ordered', errors: [...result.errors, 'Missing ordered field'], analysisComplete: false }
    }
    if (!Array.isArray(output.ordered)) {
      return { ...result, status: 'malformed_tool_response', hasEvidence: false, emptyReason: 'invalid_ordered', errors: [...result.errors, 'ordered must be an array'], analysisComplete: false }
    }
    const ordered = output.ordered.map((item) => ({ id: String(item?.id || ''), depth: Number(item?.depth || 0) })).filter((item) => item.id)
    const direct = ordered.filter((item) => item.depth === 1).map((item) => item.id)
    const transitive = ordered.filter((item) => item.depth > 1).map((item) => item.id)
    result.targetPath = output.sourceId || result.targetPath
    result.direction = 'impact'
    return {
      ...result,
      direct,
      transitive,
      depths: ordered,
      references: ordered.map((item) => item.id),
      ...statusFor(ordered, 'no_impact_paths'),
      analysisComplete: result.analysisComplete && !output.truncated,
    }
  }

  if (tool === 'get_transitive_dependencies') {
    if (!Object.prototype.hasOwnProperty.call(output, 'ordered')) {
      return { ...result, status: 'missing_output_field', hasEvidence: false, emptyReason: 'missing_ordered', errors: [...result.errors, 'Missing ordered field'], analysisComplete: false }
    }
    if (!Array.isArray(output.ordered)) {
      return { ...result, status: 'malformed_tool_response', hasEvidence: false, emptyReason: 'invalid_ordered', errors: [...result.errors, 'ordered must be an array'], analysisComplete: false }
    }
    const ordered = output.ordered.map((item) => ({ id: String(item?.id || ''), depth: Number(item?.depth || 0) })).filter((item) => item.id)
    return {
      ...result,
      transitive: ordered.map((item) => item.id),
      depths: ordered,
      references: ordered.map((item) => item.id),
      ...statusFor(ordered, 'no_transitive_dependencies'),
    }
  }

  if (tool === 'find_dependency_path') {
    if (!Object.prototype.hasOwnProperty.call(output, 'path')) {
      return { ...result, status: 'missing_output_field', hasEvidence: false, emptyReason: 'missing_path', errors: [...result.errors, 'Missing path field'], analysisComplete: false }
    }
    if (output.path !== null && !Array.isArray(output.path)) {
      return { ...result, status: 'malformed_tool_response', hasEvidence: false, emptyReason: 'invalid_path', errors: [...result.errors, 'path must be an array or null'], analysisComplete: false }
    }
    const path = Array.isArray(output.path) ? output.path.map(String) : []
    return {
      ...result,
      transitive: path,
      depths: path.map((id, depth) => ({ id, depth })),
      references: path,
      ...statusFor(path, 'no_dependency_path'),
    }
  }

  if (tool === 'inspect_file') {
    if (output.error) return { ...result, status: 'unavailable_evidence', hasEvidence: false, emptyReason: output.error, analysisComplete: false }
    if (!Array.isArray(output.imports) || !Array.isArray(output.importedBy)) {
      return { ...result, status: 'malformed_tool_response', hasEvidence: false, emptyReason: 'invalid_inspect_file', errors: [...result.errors, 'imports/importedBy must be arrays'], analysisComplete: false }
    }
    const refs = [...new Set([...output.imports, ...output.importedBy].map(String))]
    return {
      ...result,
      direct: output.imports.map(String),
      references: refs,
      ...statusFor(refs, 'no_file_relationships'),
      sourceAvailable: Boolean(output.sourceAvailable),
    }
  }

  if (PATH_ARRAY_TOOLS.has(tool)) {
    const parsed = cleanPaths(output, tool)
    if (!parsed.ok) return { ...result, status: 'malformed_tool_response', hasEvidence: false, emptyReason: 'invalid_array', errors: [...result.errors, parsed.error], analysisComplete: false }
    return { ...result, references: parsed.paths, ...statusFor(parsed.paths, 'empty_result') }
  }

  if (tool === 'get_repository_summary') {
    if (!output.stats || !Number.isFinite(output.nodeCount)) {
      return { ...result, status: 'malformed_tool_response', hasEvidence: false, emptyReason: 'invalid_summary', errors: [...result.errors, 'Missing summary fields'], analysisComplete: false }
    }
    return { ...result, status: 'valid_non_empty', hasEvidence: true, emptyReason: null }
  }

  if (GRAPH_ACTION_TYPES.has(output.type)) {
    return { ...result, status: 'valid_non_empty', hasEvidence: true, emptyReason: null }
  }

  return { ...result, status: 'malformed_tool_response', hasEvidence: false, emptyReason: 'unrecognized_tool_output', errors: [...result.errors, 'Unrecognized tool output schema'], analysisComplete: false }
}
