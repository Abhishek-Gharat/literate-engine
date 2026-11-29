export const ARCHITECTURE_PROPOSAL_VERSION = 1

export const ARCHITECTURE_EDGE_KINDS = new Set([
  'proposed_dependency',
  'depends_on',
  'imports',
  'uses',
  'calls',
  'layer_dependency',
  'data_flow',
  'renders',
  'provides',
])

export const DEPENDENCY_EDGE_KINDS = new Set([
  'proposed_dependency',
  'depends_on',
  'imports',
  'uses',
  'calls',
  'layer_dependency',
])

export const ARCHITECTURE_NODE_KINDS = new Set([
  'existing_module',
  'proposed_module',
  'conceptual_layer',
  'file_node',
  'folder_node',
])

export function isDependencyEdgeKind(kind) {
  return DEPENDENCY_EDGE_KINDS.has(String(kind || '').trim().toLowerCase())
}

export const ARCHITECTURE_SYSTEM_INSTRUCTION = `
ARCHITECTURE OUTPUT CONTRACT:
Return exactly one JSON object with two top-level keys: "architectureProposal" and "answer". Do not write prose before or after the JSON.

"architectureProposal" must use this canonical shape:
{
  "title": "Short proposal title",
  "objective": "What the proposal improves",
  "explanation": "Evidence-grounded explanation without unverified implementation claims",
  "nodes": [
    {
      "id": "src/hooks/useUsers.js",
      "label": "useUsers.js",
      "files": ["src/hooks/useUsers.js"],
      "layer": 3,
      "kind": "existing_module",
      "status": "existing",
      "description": "Optional role description"
    }
  ],
  "edges": [
    {
      "source": "src/hooks/useUsers.js",
      "target": "src/services/userService.js",
      "kind": "depends_on",
      "description": "Hooks consume the service layer"
    }
  ],
  "migrationSteps": ["Short ordered step"],
  "assumptions": ["Assumption requiring source inspection"],
  "risks": ["Trade-off or risk"]
}

Rules:
- The keys "modules" and "proposedNodes" are accepted aliases for "nodes"; "proposedEdges" is an accepted alias for "edges".
- Every file reference must be a canonical repository-relative path. Proposed files must be clearly marked in "description" as NEW or in "status" as "proposed".
- Existing modules must use verified canonical paths from <repository-context>. Proposed modules may use a canonical file path such as src/services/userService.js or a conceptual id such as proposed/services.
- Dependency edges use dependent -> dependency direction. The dependent module points toward what it imports, uses, consumes or calls. For this repository, the verified direction is src/hooks/useUsers.js -> src/api/users.js -> src/config.js. A service layer would be inserted as src/hooks/useUsers.js -> src/services/userService.js -> src/api/users.js -> src/config.js.
- Use "depends_on", "imports", "uses", "calls" or "layer_dependency" for dependency direction. Use "provides", "data_flow" or "renders" only when the relationship is explicitly not a dependency.
- "answer" must be human-readable Markdown with a concise current-state summary, recommendation, why it may help, trade-offs, assumptions/source limitations and migration steps. Never include raw JSON in "answer".
- If source code is unavailable, distinguish verified dependency facts from inferences. Never claim that a file contains business logic, caching, validation, poor error handling or other implementation defects. Say that source inspection is required.
- Keep recommendations proportional to repository size. Do not add unnecessary layers.
- Preserve the original graph. This is a proposal only; no source files are modified.
`

export const ARCHITECTURE_REPAIR_INSTRUCTION = 'Your previous response was not a valid architecture proposal. Return exactly one JSON object with "architectureProposal" and "answer" using the required canonical contract. No prose outside JSON.'

export function validateArchitectureProposal(proposal = {}, { validNodeIds = null } = {}) {
  const errors = []
  if (!proposal || typeof proposal !== 'object' || Array.isArray(proposal)) return { valid: false, errors: ['missing_architecture_object'] }

  const nodes = Array.isArray(proposal.proposedNodes) ? proposal.proposedNodes : []
  const edges = Array.isArray(proposal.proposedEdges) ? proposal.proposedEdges : []
  if (!nodes.length) errors.push('missing_nodes')
  if (!edges.length && !nodes.some((node) => !node?.isExisting)) errors.push('empty_proposal')

  const ids = new Set()
  for (const node of nodes) {
    if (!node || typeof node !== 'object' || !node.id) {
      errors.push('malformed_node')
      continue
    }
    if (ids.has(node.id)) errors.push(`duplicate_node:${node.id}`)
    ids.add(node.id)
    if (typeof node.label !== 'string' || !node.label.trim()) errors.push(`missing_node_label:${node.id}`)
    if (!Array.isArray(node.files)) errors.push(`missing_node_files:${node.id}`)
    for (const file of node.files || []) {
      if (typeof file !== 'string' || !file.trim() || file.includes('..') || file.includes(':')) {
        errors.push(`invalid_file_reference:${node.id}`)
      }
    }
  }

  const endpoints = validNodeIds || ids
  for (const edge of edges) {
    if (!edge || typeof edge !== 'object') {
      errors.push('malformed_edge')
      continue
    }
    if (!edge.source || !edge.target) errors.push('missing_edge_endpoint')
    if (edge.source === edge.target) errors.push('self_loop')
    if (!endpoints.has(edge.source) || !endpoints.has(edge.target)) errors.push(`unknown_edge_endpoint:${edge.source || '?'}->${edge.target || '?'}`)
    if (!ARCHITECTURE_EDGE_KINDS.has(edge.kind)) errors.push(`unsupported_relationship:${edge.kind || '?'}`)
    if (edge.contradiction) errors.push(`contradictory_dependency:${edge.source}->${edge.target}`)
  }

  return { valid: errors.length === 0, errors: [...new Set(errors)] }
}
