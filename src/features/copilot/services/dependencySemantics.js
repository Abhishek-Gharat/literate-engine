import { resolveFile } from '../services/contextEngine.js'

const PATH_PATTERN = /[`"]?([A-Za-z0-9_./-]+\.(?:jsx?|tsx?|mjs|cjs|css|json|md|ts))[`"]?/i

export function classifyDependencyIntent(question = '', nodes = []) {
  const text = String(question || '')
  const match = text.match(PATH_PATTERN)
  const candidate = match?.[1] || null
  const resolved = candidate ? resolveFile(candidate, nodes) : { status: 'unresolved', node: null, matches: [] }
  const targetPath = resolved.status === 'resolved' ? resolved.node.id : null
  const lower = text.toLowerCase()

  let direction = 'unknown'
  let confidence = 0
  const cues = []

  const add = (cue, nextDirection, weight) => {
    cues.push(cue)
    direction = nextDirection
    confidence = Math.max(confidence, weight)
  }

  if (/what (?:does|is)\b.{0,60}\bimport/i.test(lower) || /direct imports? of/i.test(lower) || /imports? of\b/i.test(lower)) {
    add('imports_of', 'imports', 0.95)
  }
  if (/what (?:directly )?imports\b/i.test(lower) || /imported by\b/i.test(lower) || /dependents? of\b/i.test(lower) || /what uses\b/i.test(lower) || /who uses\b/i.test(lower)) {
    add('imported_by', 'imported_by', 0.95)
  }
  if (/what (?:files? )?(?:does|do|is|are)\b.{0,60}\bdepend(?:s)? on\b/i.test(lower) || /dependencies of\b/i.test(lower)) {
    add('imports', 'imports', 0.9)
  }
  if (/dependents?\b/i.test(lower) || /affected\b/i.test(lower)) {
    add('dependents', 'dependents', 0.85)
  }
  if (/\b(break|blast radius|impact|what changes if|changes if|modified)\b/i.test(lower)) {
    add('impact', 'impact', 0.9)
  }

  return {
    targetPath,
    candidate,
    direction,
    confidence,
    cues,
    status: resolved.status,
    matches: resolved.matches.map((node) => node.id),
    verified: Boolean(targetPath && direction !== 'unknown'),
  }
}

export function directionForTool(toolId) {
  if (toolId === 'get_direct_imports') return 'imports'
  if (toolId === 'get_direct_dependents') return 'imported_by'
  if (toolId === 'get_blast_radius') return 'impact'
  if (toolId === 'find_dependency_path') return 'path'
  return 'context'
}
