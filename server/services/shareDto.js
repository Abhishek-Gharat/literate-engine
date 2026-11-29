function safeString(value, max = 240) {
  if (typeof value !== 'string') return null
  if (/sk-or-|api[_-]?key|password|credential|session[_-]?token/i.test(value)) return '[redacted]'
  return value.length > max ? `${value.slice(0, max)}…` : value
}

function sanitizeIssue(issue) {
  if (!issue || typeof issue !== 'object') return null
  return {
    id: safeString(issue.id, 80),
    title: safeString(issue.title, 240),
    severity: safeString(issue.severity, 40),
    affectedNodes: Array.isArray(issue.affectedNodes)
      ? issue.affectedNodes.slice(0, 20).map((node) => safeString(node, 200)).filter(Boolean)
      : [],
  }
}

function sanitizeStats(stats) {
  const result = {}
  if (!stats || typeof stats !== 'object') return result
  for (const [key, value] of Object.entries(stats)) {
    if (typeof value === 'number' || typeof value === 'boolean') result[key] = value
  }
  return result
}

function sanitizeImports(items) {
  if (!Array.isArray(items)) return []
  return items.slice(0, 50).map((item) => {
    if (typeof item === 'string') return safeString(item)
    return {
      path: safeString(item?.path || item?.file),
      specifier: safeString(item?.specifier || item?.importPath),
    }
  }).filter((item) => item && Object.values(item).some(Boolean))
}

function sanitizeErrors(items) {
  if (!Array.isArray(items)) return []
  return items.slice(0, 50).map((item) => ({
    code: safeString(item?.code, 80),
    file: safeString(item?.file || item?.path, 200),
    severity: safeString(item?.severity, 40),
  })).filter((item) => Object.values(item).some(Boolean))
}

export function buildSharedRunDto(run) {
  const snapshot = run.snapshot && typeof run.snapshot === 'object' ? run.snapshot : {}
  return {
    id: run.id,
    createdAt: run.createdAt,
    snapshot: {
      nodes: Array.isArray(snapshot.nodes) ? snapshot.nodes : [],
      edges: Array.isArray(snapshot.edges) ? snapshot.edges : [],
      cyclicEdges: Array.isArray(snapshot.cyclicEdges) ? snapshot.cyclicEdges : [],
      depMap: snapshot.depMap && typeof snapshot.depMap === 'object' ? snapshot.depMap : {},
      issues: Array.isArray(snapshot.issues) ? snapshot.issues.slice(0, 50).map(sanitizeIssue).filter(Boolean) : [],
    },
    stats: sanitizeStats(run.stats),
    unresolvedImports: sanitizeImports(run.unresolvedImports),
    analysisErrors: sanitizeErrors(run.analysisErrors),
  }
}
