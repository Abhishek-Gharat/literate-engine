import { canonicalPath } from '../schemas/validation.js'
import {
  ARCHITECTURE_EDGE_KINDS,
  ARCHITECTURE_NODE_KINDS,
  isDependencyEdgeKind,
  validateArchitectureProposal,
} from '../schemas/architectureProposal.js'
import { createGraphProposalArtifact } from '../state/artifactFactory.js'

const MAX_JSON_CANDIDATES = 8
const REFUSAL_PATTERNS = [
  /\bnot answerable\b/i,
  /\bcannot (?:generate|produce|modify|refactor|provide|complete)\b[^.\n]{0,120}\b(?:source|unavailable|missing|without)\b/i,
  /\bsource[_\s-]*available\s*=\s*false\b/i,
  /\bsource (?:code )?(?:is )?(?:unavailable|missing|not available)\b/i,
  /\binsufficient (?:source )?evidence\b/i,
]

function cleanToken(value) {
  return String(value ?? '')
    .replace(/`/g, '')
    .replace(/^[*_]+|[*_]+$/g, '')
    .replace(/[.;,]+$/, '')
    .trim()
}

function normalizePath(value) {
  const path = canonicalPath(cleanToken(value))
  if (!path || /[*?<>|"'`]/.test(path)) return null
  return path
}

function isPathLike(value) {
  const path = normalizePath(value)
  return Boolean(path && (path.includes('/') || /\.[cm]?[jt]sx?$/.test(path)))
}

function slug(value) {
  return cleanToken(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'module'
}

function stringList(value) {
  if (Array.isArray(value)) return value.map(cleanToken).filter(Boolean)
  if (typeof value === 'string' && value.trim()) return [value.trim()]
  return []
}

function parseJsonCandidates(text) {
  const source = String(text || '')
  const fenced = [...source.matchAll(/```(?:json)?\s*\n([\s\S]*?)```/gi)].map((match) => match[1])
  const results = []
  const seen = new Set()
  for (const candidateSource of [...fenced, source]) {
    for (let start = 0; start < candidateSource.length && results.length < MAX_JSON_CANDIDATES; start += 1) {
      if (candidateSource[start] !== '{') continue
      let depth = 0
      let inString = false
      let escaped = false
      for (let index = start; index < candidateSource.length; index += 1) {
        const char = candidateSource[index]
        if (inString) {
          if (escaped) escaped = false
          else if (char === '\\') escaped = true
          else if (char === '"') inString = false
          continue
        }
        if (char === '"') {
          inString = true
          continue
        }
        if (char === '{') depth += 1
        if (char === '}') depth -= 1
        if (depth !== 0) continue
        try {
          const value = JSON.parse(candidateSource.slice(start, index + 1))
          if (value && typeof value === 'object' && !Array.isArray(value)) {
            const key = JSON.stringify(value)
            if (!seen.has(key)) {
              seen.add(key)
              results.push(value)
            }
          }
        } catch {
          break
        }
        start = index
        break
      }
    }
  }
  return results
}

function isArchitectureCandidate(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return false
  const raw = json.architectureProposal || json.proposal || json
  const hasNodes = ['nodes', 'modules', 'proposedNodes'].some((key) => Array.isArray(raw[key]))
  const hasEdges = ['edges', 'proposedEdges', 'relationships', 'links'].some((key) => Array.isArray(raw[key]))
  return hasNodes && hasEdges
}

function endpointOf(edge) {
  if (edge && typeof edge === 'object') {
    return {
      source: edge.source ?? edge.from ?? edge.src ?? '',
      target: edge.target ?? edge.to ?? edge.dst ?? edge.dest ?? '',
    }
  }
  return { source: '', target: '' }
}

function addAlias(map, alias, id) {
  const key = cleanToken(alias).toLowerCase()
  if (!key || !id) return
  if (!map.has(key)) map.set(key, id)
}

function buildContext(options = {}) {
  const knownNodes = new Set()
  for (const node of options.contextNodes || []) {
    const id = normalizePath(typeof node === 'string' ? node : (node?.id || node?.path || node?.canonicalPath))
    if (id) knownNodes.add(id)
  }

  const verifiedEdges = []
  const seenEdges = new Set()
  const addVerifiedEdge = (source, target) => {
    const from = normalizePath(source)
    const to = normalizePath(target)
    if (!from || !to || from === to) return
    const key = `${from}>${to}`
    if (seenEdges.has(key)) return
    seenEdges.add(key)
    verifiedEdges.push({ source: from, target: to })
  }
  for (const edge of options.contextEdges || options.verifiedEdges || []) {
    const endpoints = endpointOf(edge)
    addVerifiedEdge(endpoints.source, endpoints.target)
  }
  for (const record of options.evidenceRecords || []) {
    const target = normalizePath(record?.targetPath)
    if (!target) continue
    for (const item of stringList(record?.direct)) {
      const path = normalizePath(item)
      if (!path) continue
      if (record.direction === 'imports') addVerifiedEdge(target, path)
      if (record.direction === 'imported_by') addVerifiedEdge(path, target)
    }
  }

  return {
    knownNodes,
    verifiedEdges,
    verifiedEdgeSet: new Set(verifiedEdges.map((edge) => `${edge.source}>${edge.target}`)),
    aliasMap: new Map(),
    nodeMap: new Map(),
    sourceAvailable: Boolean(options.sourceAvailable ?? (Array.isArray(options.files) && options.files.length > 0)),
    files: Array.isArray(options.files) ? options.files : [],
  }
}

function normalizeNodeEntry(entry, context) {
  let rawId = ''
  let rawLabel = ''
  let rawLayer = null
  let rawKind = ''
  let rawStatus = ''
  let rawDescription = ''
  let filesRaw = []

  if (typeof entry === 'string') {
    rawId = entry.trim()
    rawLabel = rawId.split('/').pop() || rawId
  } else if (entry && typeof entry === 'object') {
    rawId = cleanToken(entry.id ?? entry.path ?? entry.canonicalPath ?? entry.name ?? entry.key)
    rawLabel = cleanToken(entry.label ?? entry.name ?? entry.title ?? rawId.split('/').pop() ?? rawId)
    rawLayer = entry.layer ?? entry.level ?? entry.order ?? null
    rawKind = cleanToken(entry.kind ?? entry.type ?? entry.nodeType)
    rawStatus = cleanToken(entry.status ?? entry.state)
    rawDescription = cleanToken(entry.description ?? entry.summary)
    filesRaw = stringList(entry.files ?? entry.file ?? entry.paths ?? entry.path ?? entry.canonicalPath)
  } else {
    return { node: null, reason: 'malformed_node_entry' }
  }

  const files = []
  const invalidFiles = []
  for (const rawFile of filesRaw) {
    const path = normalizePath(rawFile)
    if (path) files.push(path)
    else invalidFiles.push(rawFile)
  }

  let id = null
  if (isPathLike(rawId)) id = normalizePath(rawId)
  else if (files.length === 1) id = files[0]
  else id = normalizePath(`${rawStatus === 'existing' ? 'existing' : 'proposed'}/${slug(rawId || rawLabel || 'module')}`)
  if (!id) return { node: null, reason: 'invalid_canonical_path' }

  const explicitProposed = /^(proposed|new|added)$/i.test(rawStatus)
  const explicitExisting = /^(existing|current)$/i.test(rawStatus)
  const isExisting = explicitExisting || (!explicitProposed && (context.knownNodes.has(id) || (files.length > 0 && files.every((file) => context.knownNodes.has(file)))))
  const normalizedKind = rawKind.toLowerCase().replace(/\s+/g, '_')
  const kind = ARCHITECTURE_NODE_KINDS.has(normalizedKind)
    ? normalizedKind
    : (isExisting ? 'existing_module' : (files.length ? 'proposed_module' : 'conceptual_layer'))
  const layer = Number.isFinite(Number(rawLayer)) && rawLayer !== null && rawLayer !== '' ? Number(rawLayer) : null

  const node = {
    id,
    canonicalPath: context.knownNodes.has(id) ? id : null,
    label: rawLabel || id.split('/').pop() || id,
    kind,
    status: isExisting ? 'existing' : 'proposed',
    isExisting,
    layer,
    files,
    moduleId: rawId || null,
    description: rawDescription,
  }
  const aliases = [rawId, rawLabel, rawLabel.replace(/\s+layer$/i, ''), id, id.split('/').pop(), ...files, ...files.map((file) => file.split('/').pop())]
  return { node, aliases, invalidFiles }
}

function resolveEndpoint(value, context) {
  const token = cleanToken(value)
  if (!token) return null
  const key = token.toLowerCase()
  if (context.aliasMap.has(key)) return context.aliasMap.get(key)
  const path = normalizePath(token)
  if (!path) return null
  if (context.aliasMap.has(path.toLowerCase())) return context.aliasMap.get(path.toLowerCase())
  if (context.knownNodes.has(path)) return path
  return null
}

function normalizeEdgeEntry(rawEdge, context) {
  let source = ''
  let target = ''
  let rawKind = ''
  let description = ''

  if (typeof rawEdge === 'string') {
    const match = rawEdge.match(/^\s*([^=->]+?)\s*(?:->|=>)\s*([^=->]+?)\s*$/)
    if (!match) return { edge: null, reason: 'malformed_edge_string' }
    source = match[1]
    target = match[2]
    rawKind = 'depends_on'
  } else if (Array.isArray(rawEdge) && rawEdge.length >= 2) {
    source = rawEdge[0]
    target = rawEdge[1]
    rawKind = rawEdge[2] || 'depends_on'
  } else if (rawEdge && typeof rawEdge === 'object') {
    const endpoints = endpointOf(rawEdge)
    source = endpoints.source
    target = endpoints.target
    rawKind = cleanToken(rawEdge.kind ?? rawEdge.type ?? rawEdge.relationship ?? rawEdge.relation) || 'depends_on'
    description = cleanToken(rawEdge.description ?? rawEdge.explanation ?? rawEdge.reason)
  } else {
    return { edge: null, reason: 'malformed_edge_entry' }
  }

  const normalizedSource = resolveEndpoint(source, context)
  const normalizedTarget = resolveEndpoint(target, context)
  if (!normalizedSource || !normalizedTarget) return { edge: null, reason: 'unknown_edge_endpoint' }
  if (normalizedSource === normalizedTarget) return { edge: null, reason: 'self_loop_rejected' }

  const kind = cleanToken(rawKind).toLowerCase().replace(/\s+/g, '_')
  if (!ARCHITECTURE_EDGE_KINDS.has(kind)) return { edge: null, reason: `unsupported_relationship:${kind || '?'}` }

  return { edge: { source: normalizedSource, target: normalizedTarget, kind, description } }
}

function statementEndpoints(description, context) {
  const text = cleanToken(description)
  if (!text) return null
  const usesPattern = text.match(/^(.+?)\s+(?:depends\s+on|imports?|uses|consumes|calls|requires)\s+(.+?)$/i)
  if (usesPattern) {
    const dependent = resolveEndpoint(usesPattern[1], context)
    const dependency = resolveEndpoint(usesPattern[2], context)
    return dependent && dependency ? { dependent, dependency } : null
  }
  const usedByPattern = text.match(/^(.+?)\s+is\s+(?:used|consumed|imported)\s+by\s+(.+?)$/i)
  if (usedByPattern) {
    const dependency = resolveEndpoint(usedByPattern[1], context)
    const dependent = resolveEndpoint(usedByPattern[2], context)
    return dependent && dependency ? { dependent, dependency } : null
  }
  return null
}

function repairEdgeDirection(edge, context) {
  if (!isDependencyEdgeKind(edge.kind)) return { edge }

  const forward = context.verifiedEdgeSet.has(`${edge.source}>${edge.target}`)
  const reverse = context.verifiedEdgeSet.has(`${edge.target}>${edge.source}`)
  if (forward && !reverse) return { edge }
  if (reverse && !forward) {
    return {
      edge: { ...edge, source: edge.target, target: edge.source },
      repair: { source: edge.source, target: edge.target, kind: edge.kind, reason: 'verified_dependency_direction' },
    }
  }

  const statement = statementEndpoints(edge.description, context)
  if (statement) {
    if (statement.dependent === edge.target && statement.dependency === edge.source) {
      return {
        edge: { ...edge, source: edge.target, target: edge.source },
        repair: { source: edge.source, target: edge.target, kind: edge.kind, reason: 'description_contradiction' },
      }
    }
    if (statement.dependent === edge.source && statement.dependency === edge.target) return { edge }
    return { edge: null, reason: 'ambiguous_relationship_semantics' }
  }

  const sourceLayer = context.nodeMap.get(edge.source)?.layer
  const targetLayer = context.nodeMap.get(edge.target)?.layer
  if (Number.isFinite(sourceLayer) && Number.isFinite(targetLayer) && sourceLayer < targetLayer) {
    return {
      edge: { ...edge, source: edge.target, target: edge.source },
      repair: { source: edge.source, target: edge.target, kind: edge.kind, reason: 'layer_dependency_direction' },
    }
  }
  if (forward && reverse) return { edge: null, reason: 'ambiguous_dependency_direction' }
  return { edge }
}

function normalizeProposal(raw, context) {
  const nodeSources = raw.nodes ?? raw.modules ?? raw.proposedNodes ?? raw.layers ?? []
  const edgeSources = raw.edges ?? raw.proposedEdges ?? raw.relationships ?? raw.links ?? []
  const rawNodes = Array.isArray(nodeSources) ? nodeSources.slice(0, 120) : []
  const rawEdges = Array.isArray(edgeSources) ? edgeSources.slice(0, 240) : []

  const rejectedNodes = []
  const duplicateNodes = []
  const invalidFiles = []
  for (const entry of rawNodes) {
    const result = normalizeNodeEntry(entry, context)
    if (!result.node) {
      rejectedNodes.push({ entry, reason: result.reason })
      continue
    }
    invalidFiles.push(...result.invalidFiles.map((file) => ({ node: result.node.id, file })))
    if (!context.nodeMap.has(result.node.id)) {
      context.nodeMap.set(result.node.id, result.node)
    } else {
      duplicateNodes.push({ id: result.node.id, entry })
    }
    for (const alias of result.aliases || []) addAlias(context.aliasMap, alias, result.node.id)
  }

  const proposedNodes = [...context.nodeMap.values()]
  if (!proposedNodes.length) return null

  const rejectedEdges = []
  const semanticRepairs = []
  const seenEdges = new Set()
  const proposalEdges = []
  for (const rawEdge of rawEdges) {
    const normalized = normalizeEdgeEntry(rawEdge, context)
    if (!normalized.edge) {
      rejectedEdges.push({ edge: rawEdge, reason: normalized.reason })
      continue
    }
    for (const endpoint of [normalized.edge.source, normalized.edge.target]) {
      if (context.nodeMap.has(endpoint)) continue
      if (!context.knownNodes.has(endpoint)) {
        rejectedEdges.push({ edge: rawEdge, reason: 'unknown_edge_endpoint' })
        break
      }
      context.nodeMap.set(endpoint, {
        id: endpoint,
        canonicalPath: endpoint,
        label: endpoint.split('/').pop() || endpoint,
        kind: 'existing_module',
        status: 'existing',
        isExisting: true,
        layer: null,
        files: [endpoint],
        moduleId: null,
        description: 'Referenced from the analyzed snapshot.',
      })
    }
    if (!context.nodeMap.has(normalized.edge.source) || !context.nodeMap.has(normalized.edge.target)) continue

    const repaired = repairEdgeDirection(normalized.edge, context)
    if (!repaired.edge) {
      rejectedEdges.push({ edge: rawEdge, reason: repaired.reason })
      continue
    }
    if (repaired.repair) semanticRepairs.push(repaired.repair)
    const signature = `${repaired.edge.source}->${repaired.edge.target}:${repaired.edge.kind}`
    if (seenEdges.has(signature)) continue
    seenEdges.add(signature)
    proposalEdges.push(repaired.edge)
  }

  const finalNodes = [...context.nodeMap.values()]
  const validationWarnings = []
  if (rejectedNodes.length) validationWarnings.push(`Ignored ${rejectedNodes.length} invalid proposed node(s).`)
  if (invalidFiles.length) validationWarnings.push(`Ignored ${invalidFiles.length} invalid file reference(s).`)
  if (rejectedEdges.length) validationWarnings.push(`Rejected ${rejectedEdges.length} invalid or unsupported edge(s).`)
  if (semanticRepairs.length) validationWarnings.push(`Corrected ${semanticRepairs.length} dependency edge(s) to dependent -> dependency direction.`)

  return {
    proposalNodes: finalNodes,
    proposalEdges,
    rejectedNodes,
    duplicateNodes,
    rejectedEdges,
    invalidFiles,
    semanticRepairs,
    validationWarnings,
  }
}

function safeNarrative(value, sourceAvailable) {
  if (!sourceAvailable) return ''
  let text = String(value || '').replace(/```json[\s\S]*?```/gi, '').trim()
  if (!text || /^\{[\s\S]*\}$/.test(text)) return ''
  if (text.length > 3500) text = `${text.slice(0, 3500).trimEnd()}…`
  return text
}

function buildConversationText(proposal, normalized, context, rawAnswer) {
  const lines = []
  const edges = context.verifiedEdges.slice(0, 10)
  const currentChain = edges.length
    ? edges.map((edge) => `\`${edge.source}\` → \`${edge.target}\``).join(', ')
    : 'No verified dependency edges were available.'
  const proposed = proposal.proposedNodes.filter((node) => !node.isExisting)
  const proposedFiles = [...new Set(proposed.flatMap((node) => node.files || []))]
  const serviceNode = proposed.find((node) => /service/i.test(`${node.label} ${node.id} ${(node.files || []).join(' ')}`)) || proposed[0]

  lines.push('### Current architecture (verified)')
  lines.push(`- Snapshot contains ${context.knownNodes.size} file(s) and ${context.verifiedEdges.length} verified dependency relationship(s).`)
  lines.push(`- Verified direction (dependent → dependency): ${currentChain}.`)
  lines.push(context.sourceAvailable
    ? '- Source excerpts are available for this snapshot; claims below remain limited to the analyzed files.'
    : '- Source code is unavailable in this snapshot, so implementation details such as business logic, caching or error handling cannot be verified.')

  lines.push('', '### Recommendation')
  if (serviceNode) {
    lines.push(`Introduce \`${serviceNode.id}\` as a service boundary between UI/hooks and API access. Based on the dependency graph, this could separate business logic from API access **if** that logic exists or is expected to grow.`)
  } else {
    lines.push('Keep the current module boundaries and make only the smallest dependency changes listed in the proposal. No additional layer is introduced without evidence that it is needed.')
  }
  if (!context.sourceAvailable) {
    lines.push('Because source code is unavailable, I cannot verify whether the current API layer actually mixes business logic; source inspection is required before treating that as a defect.')
  }

  const narrative = safeNarrative(rawAnswer?.answer || rawAnswer?.explanation || proposal.explanation, context.sourceAvailable)
  if (narrative) {
    lines.push('', narrative)
  }

  lines.push('', '### Trade-offs')
  lines.push(proposedFiles.length
    ? `- Adds ${proposedFiles.length} proposed file(s): ${proposedFiles.map((file) => `\`${file}\``).join(', ')}.`
    : '- Reuses existing files; no new source file is proposed.')
  lines.push('- Adds one indirection between consumers and API access; keep the service thin unless source inspection shows a real need.')
  lines.push('- The proposal is not applied to source files and does not change the analyzed snapshot.')

  const steps = proposal.migrationSteps.length
    ? proposal.migrationSteps
    : [
        ...(proposedFiles.length ? [`Create ${proposedFiles.map((file) => `\`${file}\``).join(', ')} after inspecting current source.`] : []),
        'Update dependents to import the proposed boundary instead of reaching past it.',
        'Verify with the existing test suite and compare the resulting dependency graph.',
      ]
  lines.push('', '### Migration steps')
  steps.slice(0, 12).forEach((step, index) => lines.push(`${index + 1}. ${cleanToken(step)}`))

  const assumptions = [...proposal.assumptions, ...(context.sourceAvailable ? [] : ['Source inspection is required before implementing any proposed file or behavior.'])]
  lines.push('', '### Assumptions and limitations')
  assumptions.slice(0, 8).forEach((assumption) => lines.push(`- ${cleanToken(assumption)}`))
  normalized.semanticRepairs.slice(0, 4).forEach((repair) => {
    lines.push(`- Corrected edge \`${repair.source}\` → \`${repair.target}\` (${repair.reason}).`)
  })
  lines.push('', 'An interactive proposal artifact has been added to this conversation. The original repository graph remains unchanged.')

  return lines.join('\n')
}

export function wantsRawArchitectureJson(question = '') {
  return /\b(raw json|json only|return only json|as json|schema)\b/i.test(String(question || ''))
}

export function analyzeArchitectureProposalFromAnswer(answer = '', refs = {}, options = {}) {
  const text = String(answer || '')
  const candidates = parseJsonCandidates(text).filter(isArchitectureCandidate)
  candidates.sort((left, right) => {
    const size = (json) => {
      const raw = json.architectureProposal || json.proposal || json
      return (raw.nodes || raw.modules || raw.proposedNodes || []).length + (raw.edges || raw.proposedEdges || []).length
    }
    return size(right) - size(left)
  })
  const json = candidates[0] || null

  if (!json) {
    const refusal = REFUSAL_PATTERNS.some((pattern) => pattern.test(text))
    return {
      status: refusal ? 'refusal_output' : 'no_architecture_output',
      reason: refusal ? 'refusal_without_proposal' : 'missing_architecture_json',
      proposal: null,
      artifact: null,
      conversationText: '',
      semanticRepairs: [],
      validationWarnings: [],
    }
  }

  const raw = json.architectureProposal || json.proposal || json
  const context = buildContext(options)
  const normalized = normalizeProposal(raw, context)
  const invalidReason = !normalized
    ? 'no_valid_nodes'
    : normalized.duplicateNodes.length
      ? 'duplicate_node_identities'
      : normalized.invalidFiles.length
        ? 'invalid_file_reference'
        : normalized.rejectedEdges.length
          ? normalized.rejectedEdges[0].reason
          : null
  if (invalidReason) {
    return {
      status: 'invalid_provider_output',
      reason: invalidReason,
      proposal: null,
      artifact: null,
      conversationText: '',
      semanticRepairs: normalized?.semanticRepairs || [],
      validationWarnings: normalized?.validationWarnings || [],
    }
  }

  const proposal = {
    id: cleanToken(raw.id) || `proposal-${Date.now()}`,
    version: 1,
    title: cleanToken(raw.title) || 'Proposed architecture',
    objective: cleanToken(raw.objective) || 'User-directed architecture proposal',
    explanation: cleanToken(raw.explanation || raw.summary) || 'Generated from the analyzed repository context.',
    proposedNodes: normalized.proposalNodes,
    proposedEdges: normalized.proposalEdges,
    addedElements: Array.isArray(raw.addedElements)
      ? stringList(raw.addedElements)
      : normalized.proposalNodes.filter((node) => !node.isExisting).map((node) => node.id),
    removedElements: stringList(raw.removedElements),
    modifiedElements: Array.isArray(raw.modifiedElements)
      ? stringList(raw.modifiedElements)
      : normalized.proposalNodes.filter((node) => node.isExisting).map((node) => node.id),
    relatedSourceFiles: stringList(raw.relatedSourceFiles).map(normalizePath).filter(Boolean),
    migrationSteps: stringList(raw.migrationSteps),
    assumptions: stringList(raw.assumptions),
    risks: stringList(raw.risks).length ? stringList(raw.risks) : ['Proposal is not applied to source files.'],
    verifiedExistingEdges: context.verifiedEdges,
    sourceAvailability: context.sourceAvailable ? 'source_available' : 'metadata_only',
    rejectedNodes: [...normalized.rejectedNodes, ...normalized.duplicateNodes],
    rejectedEdges: normalized.rejectedEdges,
    invalidFiles: normalized.invalidFiles,
    semanticRepairs: normalized.semanticRepairs,
    validationWarnings: normalized.validationWarnings,
    validationStatus: normalized.semanticRepairs.length || normalized.validationWarnings.length ? 'needs_review' : 'validated',
    revision: Number(raw.revision || 1),
  }

  const validation = validateArchitectureProposal(proposal, {
    validNodeIds: new Set(proposal.proposedNodes.map((node) => node.id)),
  })
  if (!validation.valid) {
    return {
      status: 'invalid_provider_output',
      reason: validation.errors[0],
      proposal: null,
      artifact: null,
      conversationText: '',
      semanticRepairs: normalized.semanticRepairs,
      validationWarnings: normalized.validationWarnings,
    }
  }

  return {
    status: 'successful_generation',
    reason: 'valid_architecture_proposal',
    proposal,
    artifact: createGraphProposalArtifact(proposal, refs),
    conversationText: buildConversationText(proposal, normalized, context, raw),
    semanticRepairs: normalized.semanticRepairs,
    validationWarnings: normalized.validationWarnings,
  }
}
