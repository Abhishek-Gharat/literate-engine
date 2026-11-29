import {
  getNodeType,
  parseImportRecords,
  recordsToDepMap,
  resolveImportRecords,
} from '../utils/importParser.js'
import { detectCycles, isCyclicEdge, countCycles } from '../utils/cycleDetector.js'
import { computeHealthScore } from '../utils/healthScore.js'

const SOURCE_EXTENSIONS = /\.(jsx?|tsx?)$/
const CONFIG_FILES = /(^|\/)(tsconfig|jsconfig)\.json$/i

function getFileName(file) {
  return file.path || file.fullPath || file.name
}

function normalizeFile(file) {
  return {
    name: getFileName(file),
    content: typeof file.content === 'string' ? file.content : '',
  }
}

function buildNodes(depMap, fileNames) {
  const allFiles = Object.keys(depMap)
  const allReferenced = new Set(allFiles)

  Object.values(depMap).flat().forEach((target) => {
    allReferenced.add(target)
  })

  return [...allReferenced].sort().map((filename) => {
    const isGhost = !fileNames.includes(filename)

    return {
      id: filename,
      type: getNodeType(filename),
      isGhost,
      imports: depMap[filename] || [],
      importedBy: allFiles.filter((source) => depMap[source]?.includes(filename)),
    }
  })
}

function buildEdges(depMap, cyclicEdges, importRecords) {
  const edgeTypes = importRecords.reduce((types, record) => {
    types.set(`${record.source}__${record.target}`, record.edgeType)
    return types
  }, new Map())

  return Object.entries(depMap).flatMap(([source, targets]) =>
    targets.map((target) => {
      const cyclic = isCyclicEdge(cyclicEdges, source, target)
      const edgeType = edgeTypes.get(`${source}__${target}`) || 'static-import'

      return {
        id: `${source}__${target}`,
        source,
        target,
        type: edgeType,
        importType: edgeType,
        cyclic,
        data: {
          cyclic,
          importType: edgeType,
        },
      }
    })
  )
}

function buildUnresolvedImports(importRecords) {
  return importRecords
    .filter((record) => !record.resolved)
    .map((record) => ({
      source: record.source,
      importPath: record.specifier,
      importType: record.importType,
      resolvedAs: record.target,
    }))
}

function countUniqueCycles(cyclicEdges) {
  return countCycles(cyclicEdges)
}

const EMPTY_NAME_SET = new Set()

/**
 * Build a per-file usage index of imported names from resolved records,
 * propagating usage through re-export barrels until fixpoint so
 * `export { x } from './y'` chains don't produce false dead exports.
 */
function buildExportUsageIndex(resolvedRecords) {
  const usedNames = new Map()
  const fullyUsed = new Set()
  const reexports = []

  const markUsed = (target, name) => {
    if (!target || !name) return
    let set = usedNames.get(target)
    if (!set) {
      set = new Set()
      usedNames.set(target, set)
    }
    set.add(name)
  }

  for (const record of resolvedRecords) {
    if (!record.resolved || !record.target) continue

    if (record.opaque || record.hasNamespace) {
      fullyUsed.add(record.target)
      continue
    }

    if (Array.isArray(record.reexports) && record.reexports.length > 0) {
      for (const entry of record.reexports) {
        reexports.push({ from: record.source, target: record.target, local: entry.local, exported: entry.exported })
      }
      continue
    }

    for (const name of record.importedNames || []) {
      markUsed(record.target, name)
    }
  }

  let changed = true
  while (changed) {
    changed = false
    for (const { from, target, local, exported } of reexports) {
      const sourceSet = usedNames.get(from)
      if (sourceSet?.has(exported) && !(usedNames.get(target)?.has(local))) {
        markUsed(target, local)
        changed = true
      }
    }
  }

  return { usedNames, fullyUsed }
}

function locallyUsedExports(content, names) {
  const withoutDeclarations = String(content || '')
    .replace(/\bexport\s*\{[^}]*\}/g, '')
    .replace(/\bexport\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var)\s+[A-Za-z_$][\w$]*/g, '')
  const result = new Set()
  names.forEach((name) => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    if (new RegExp(`\\b${escaped}\\b`).test(withoutDeclarations)) result.add(name)
  })
  return result
}

function isPublicEntry(node) {
  const type = node.type
  return type === 'root' || type === 'entry' || type === 'page' || type === 'index' ||
    /(^|\/)index\.(jsx?|tsx?)$/.test(node.id)
}

const USE_CONTEXT_RE = /useContext\s*\(\s*([A-Za-z_$][\w$]*)/g
const USE_STATE_RE = /useState\s*[(<]/g

/**
 * Lightweight regex scan for React re-render signals. Not AST-exact, but
 * stable enough for risk scoring and cheap enough to run on every upload.
 */
export function extractReactSignals(content) {
const contextConsumers = [...content.matchAll(USE_CONTEXT_RE)].map((match) => match[1])
  const stateHooks = (content.match(USE_STATE_RE) || []).length
  const memoized =
    /\bmemo\s*\(/.test(content) ||
    /React\.memo\s*\(/.test(content) ||
    /useMemo\s*\(/.test(content)
  const definesContext = /createContext\s*\(/.test(content)
  return { stateHooks, contextConsumers, memoized, definesContext }
}

export function analyzeProject(files, options = {}) {
  const analysisErrors = [...(options.initialAnalysisErrors || [])]
  const sourceFiles = files
    .map((file, index) => {
      const name = getFileName(file)

      if (!name || typeof name !== 'string') {
        analysisErrors.push({
          code: 'INVALID_FILE_NAME',
          message: 'File is missing a valid name or path.',
          index,
        })
        return null
      }

      if (!SOURCE_EXTENSIONS.test(name) && !CONFIG_FILES.test(name)) {
        return null
      }

      if (typeof file.content !== 'string') {
        analysisErrors.push({
          code: 'INVALID_FILE_CONTENT',
          message: 'File content must be a string.',
          file: name,
        })
        return null
      }

      return normalizeFile(file)
    })
    .filter(Boolean)

  const graphFiles = sourceFiles.filter((file) => SOURCE_EXTENSIONS.test(file.name))
  const fileNames = graphFiles.map((file) => file.name)
  const parsed = parseImportRecords(graphFiles)
  analysisErrors.push(...parsed.analysisErrors)

  const resolved = resolveImportRecords(parsed.records, sourceFiles)
  analysisErrors.push(...resolved.analysisErrors)

  const depMap = {
    ...Object.fromEntries(fileNames.map((fileName) => [fileName, []])),
    ...recordsToDepMap(resolved.records),
  }
  const cyclicEdges = detectCycles(depMap)
  const nodes = buildNodes(depMap, fileNames)
  const edges = buildEdges(depMap, cyclicEdges, resolved.records)
  const unresolvedImports = buildUnresolvedImports(resolved.records)

  const contentByName = new Map(sourceFiles.map((file) => [file.name, file.content]))
  for (const node of nodes) {
    const content = contentByName.get(node.id)
    node.signals = content !== undefined
      ? extractReactSignals(content)
      : { stateHooks: 0, contextConsumers: [], memoized: false, definesContext: false }
  }

  const exportUsage = buildExportUsageIndex(resolved.records)
  const exportsByFile = parsed.exports || {}
  for (const node of nodes) {
    if (!contentByName.has(node.id)) {
      node.deadExports = []
      continue
    }
    const exported = exportsByFile[node.id]
    if (!exported || exportUsage.fullyUsed.has(node.id)) {
      node.deadExports = []
      node.exportUsage = {
        external: [],
        local: [],
        public: exported ? [...exported.names] : [],
        uncertain: exported && exportUsage.fullyUsed.has(node.id) ? [...exported.names] : [],
        dead: [],
      }
      continue
    }
    const external = exportUsage.usedNames.get(node.id) || EMPTY_NAME_SET
    const local = locallyUsedExports(contentByName.get(node.id), exported.names)
    const publicExports = isPublicEntry(node) ? new Set(exported.names) : new Set()
    const dead = [...exported.names]
      .filter((name) => !external.has(name) && !local.has(name) && !publicExports.has(name))
      .sort()
    node.exportUsage = {
      external: [...external],
      local: [...local].filter(name => !external.has(name)),
      public: [...publicExports],
      uncertain: [],
      dead,
    }
    node.deadExports = dead
  }
  const totalDeadExports = nodes.reduce((sum, node) => sum + node.deadExports.length, 0)

  let totalStateHooks = 0
  let contextDefinitions = 0
  for (const node of nodes) {
    totalStateHooks += node.signals.stateHooks
    if (node.signals.definesContext) contextDefinitions += 1
  }
  const health = computeHealthScore({
    nodes,
    cyclicEdges,
    unresolvedImports: unresolvedImports.length,
    deadExportCount: totalDeadExports,
  })

  return {
    nodes,
    edges,
    depMap,
    cyclicEdges,
    stats: {
      totalFiles: graphFiles.length,
      totalNodes: nodes.length,
      totalEdges: edges.length,
      totalComponents: nodes.filter((node) => node.type === 'component').length,
      totalHooks: nodes.filter((node) => node.type === 'hook').length,
      totalPages: nodes.filter((node) => node.type === 'page').length,
      totalContexts: nodes.filter((node) => node.type === 'context').length,
      totalStyles: nodes.filter((node) => node.type === 'style').length,
      totalConfigs: files.filter((file) => CONFIG_FILES.test(getFileName(file))).length,
      totalRoutes: nodes.filter((node) => node.type === 'page' || node.type === 'index').length,
      cyclesFound: countUniqueCycles(cyclicEdges),
      unresolvedImports: unresolvedImports.length,
      analysisErrors: analysisErrors.length,
      totalStateHooks,
      contextDefinitions,
      deadExports: totalDeadExports,
      healthScore: health.score,
      healthGrade: health.grade,
    },
    unresolvedImports,
    analysisErrors,
  }
}
