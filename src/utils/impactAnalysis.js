/**
 * Impact Analysis Utilities
 * Computes the "blast radius" of a file: every node that transitively
 * imports it, i.e. everything that can break when it changes.
 */

export function computeBlastRadius(sourceId, nodes = []) {
  const safeNodes = Array.isArray(nodes) ? nodes : []
  const byId = new Map()
  const byKey = new Map()

  const addKey = (key, id) => {
    if (!key) return
    const normalized = String(key).toLowerCase()
    if (!byKey.has(normalized)) byKey.set(normalized, new Set())
    byKey.get(normalized).add(id)
  }

  for (const node of safeNodes) {
    if (!node?.id) continue
    const data = {
      id: node.id,
      label: node.data?.label || node.label || node.id,
      imports: node.imports || node.data?.imports || [],
      importedBy: node.importedBy || node.data?.importedBy || [],
    }
    byId.set(node.id, data)
    addKey(node.id, node.id)
    addKey(data.label, node.id)
    addKey(String(data.label).replace(/\.[^/.]+$/, ''), node.id)
    const base = String(node.id).split('/').filter(Boolean).pop() || node.id
    addKey(base, node.id)
    addKey(base.replace(/\.[^/.]+$/, ''), node.id)
  }

  const resolveNode = (key) => {
    if (!key) return { status: 'unresolved', value: key }
    if (byId.has(key)) return { status: 'resolved', node: byId.get(key) }
    const normalized = String(key).toLowerCase()
    const matches = byKey.get(normalized) || byKey.get(normalized.replace(/\.[^/.]+$/, ''))
    if (!matches || matches.size === 0) return { status: 'unresolved', value: key }
    if (matches.size > 1) return { status: 'ambiguous', value: key }
    return { status: 'resolved', node: byId.get([...matches][0]) }
  }

  if (!sourceId) return null
  const rootResult = resolveNode(sourceId)
  if (rootResult.status !== 'resolved') return null

  const canonicalSourceId = rootResult.node.id
  const visited = new Set([canonicalSourceId])
  const queue = [{ id: canonicalSourceId, depth: 0 }]
  const affected = []
  const unresolved = []
  const ambiguous = []

  while (queue.length > 0) {
    const { id, depth } = queue.shift()
    const current = byId.get(id)
    if (!current) continue
    for (const rawDep of current.importedBy) {
      const result = resolveNode(rawDep)
      if (result.status === 'unresolved') {
        unresolved.push(String(rawDep))
        continue
      }
      if (result.status === 'ambiguous') {
        ambiguous.push(String(rawDep))
        continue
      }
      if (visited.has(result.node.id)) continue
      visited.add(result.node.id)
      const entry = { id: result.node.id, depth: depth + 1 }
      affected.push(entry)
      queue.push(entry)
    }
  }

  const ordered = affected
    .map((entry) => ({
      ...entry,
      label: byId.get(entry.id).label,
      weight: byId.get(entry.id).importedBy.length,
    }))
    .sort((a, b) => a.depth - b.depth || b.weight - a.weight || a.label.localeCompare(b.label))
    .map(({ id, label, depth }) => ({ id, label, depth }))

  return {
    sourceId: canonicalSourceId,
    total: affected.length,
    directCount: ordered.filter((entry) => entry.depth === 1).length,
    indirectCount: ordered.filter((entry) => entry.depth > 1).length,
    maxDepth: ordered.reduce((max, entry) => Math.max(max, entry.depth), 0),
    ordered,
    unresolved: [...new Set(unresolved)],
    ambiguous: [...new Set(ambiguous)],
    rootStatus: 'resolved',
  }
}
