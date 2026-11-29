import dagre from 'dagre'

const FILE_WIDTH = 168
const FILE_HEIGHT = 30
const FOLDER_PADDING = 16
const FOLDER_HEADER = 28
const FOLDER_GAP = 10

const TYPE_FALLBACK_DIR = {
  root: 'src',
  entry: 'src',
  page: 'src/pages',
  component: 'src/components',
  hook: 'src/hooks',
  context: 'src/context',
  index: 'src',
  ghost: 'external',
}

export function deriveSourcePath(node) {
  const data = node?.data || node || {}
  const candidate = data.filePath || data.path || data.fullPath ||
    (typeof node?.id === 'string' && node.id.includes('/') ? node.id : null)
  if (candidate) return String(candidate).replace(/\\/g, '/').replace(/^\.\//, '')

  const type = data.nodeType || data.type || 'component'
  const name = data.label || node?.id || 'unknown'
  return `${TYPE_FALLBACK_DIR[type] || TYPE_FALLBACK_DIR.component}/${name}`
}

export function directoryOf(path) {
  const parts = String(path || '').split('/').filter(Boolean)
  parts.pop()
  return parts.length ? parts.join('/') : 'src'
}

export function basename(path) {
  const parts = String(path || '').split('/').filter(Boolean)
  return parts[parts.length - 1] || path
}

const TINTS = ['sage', 'sand', 'sky', 'rose', 'slate', 'amber']

export function assignDisplayLabels(graphNodes) {
  const counts = new Map()
  graphNodes.forEach((node) => {
    const base = basename(deriveSourcePath(node))
    counts.set(base, (counts.get(base) || 0) + 1)
  })
  return new Map(graphNodes.map((node) => {
    const parts = deriveSourcePath(node).split('/').filter(Boolean)
    const base = parts[parts.length - 1] || node.id
    const label = counts.get(base) > 1 && parts.length > 1
      ? `${parts[parts.length - 2]}/${base}`
      : base
    return [node.id, label]
  }))
}

export function tintForDirectory(dir) {
  let hash = 0
  for (let i = 0; i < dir.length; i += 1) hash = (hash * 31 + dir.charCodeAt(i)) | 0
  return TINTS[Math.abs(hash) % TINTS.length]
}

function folderId(dir) {
  return `folder:${dir}`
}

function localLayout(entries) {
  const columns = entries.length <= 2 ? 1 : 2
  return entries.map((entry, index) => ({
    ...entry,
    position: {
      x: (index % columns) * (FILE_WIDTH + FOLDER_GAP),
      y: Math.floor(index / columns) * (FILE_HEIGHT + FOLDER_GAP),
    },
  }))
}

export function buildFolderTree(graphNodes) {
  const fileById = new Map()
  const groups = new Map()

  graphNodes.forEach((node) => {
    const sourcePath = deriveSourcePath(node)
    const dir = directoryOf(sourcePath)
    const entry = {
      id: node.id,
      reactId: node.id,
      label: basename(sourcePath),
      sourcePath,
      dir,
      nodeType: node.data?.nodeType || 'component',
      node,
    }
    fileById.set(node.id, entry)
    if (!groups.has(dir)) groups.set(dir, [])
    groups.get(dir).push(entry)
  })

  const folders = Array.from(groups.entries()).map(([dir, files]) => ({
    id: folderId(dir),
    dir,
    label: basename(dir),
    files,
    fileCount: files.length,
    tint: tintForDirectory(dir),
  })).sort((a, b) => a.dir.localeCompare(b.dir))

  return { fileById, groups, folders }
}

/**
 * Convert a flat React Flow graph into a folder-based subflow graph.
 * `collapsedFolders` is a Set of directory paths. `hiddenNodeIds` is a Set of
 * graph node ids to exclude entirely.
 */
export const FAST_LAYOUT_FOLDER_THRESHOLD = 40

function layeredPositions(folders, folderLinks, rankdir, gap) {
  const links = [...folderLinks.keys()].map(key => key.split('|'))
  const incoming = new Map(folders.map(f => [f.id, 0]))
  const outgoing = new Map(folders.map(f => [f.id, []]))
  links.forEach(([from, to]) => {
    incoming.set(to, (incoming.get(to) || 0) + 1)
    const list = outgoing.get(from) || []
    list.push(to)
    outgoing.set(from, list)
  })
  const rank = new Map(folders.map(f => [f.id, 0]))
  const queue = folders.filter(f => incoming.get(f.id) === 0).map(f => f.id)
  const visited = new Set()
  while (queue.length) {
    const id = queue.shift()
    if (visited.has(id)) continue
    visited.add(id)
    for (const to of outgoing.get(id) || []) {
      rank.set(to, Math.max(rank.get(to) || 0, (rank.get(id) || 0) + 1))
      incoming.set(to, incoming.get(to) - 1)
      if (incoming.get(to) === 0) queue.push(to)
    }
  }
  links.forEach(([from, to]) => {
    if (!visited.has(to)) rank.set(to, Math.max(rank.get(to) || 0, (rank.get(from) || 0) + 1))
  })

  const byRank = new Map()
  folders.forEach((folder) => {
    const r = rank.get(folder.id) || 0
    if (!byRank.has(r)) byRank.set(r, [])
    byRank.get(r).push(folder)
  })
  const positions = new Map()
  let primary = 0
  let totalAcross = 0
  const ranks = [...byRank.keys()].sort((a, b) => a - b)
  ranks.forEach((r) => {
    let secondary = 0
    let maxPrimary = 0
    byRank.get(r).forEach((folder) => {
      const width = folder.width
      const height = folder.height
      positions.set(folder.id, {
        x: rankdir === 'TB' ? secondary + width / 2 : primary + width / 2,
        y: rankdir === 'TB' ? primary + height / 2 : secondary + height / 2,
      })
      secondary += (rankdir === 'TB' ? width : height) + gap
      maxPrimary = Math.max(maxPrimary, rankdir === 'TB' ? height : width)
    })
    totalAcross = Math.max(totalAcross, secondary)
    primary += maxPrimary + gap
  })
  const along = Math.max(primary, 1)
  const across = Math.max(totalAcross, 1)
  return {
    positions,
    aspect: rankdir === 'TB' ? across / along : along / across,
  }
}

export function buildFolderGraph(graphNodes, graphEdges, {
  collapsedFolders = new Set(),
  hiddenNodeIds = new Set(),
  canvasAspect = 1.2,
  layout = 'auto',
} = {}) {
  const visibleNodes = graphNodes.filter(n => !hiddenNodeIds.has(n.id))
  const displayLabels = assignDisplayLabels(visibleNodes)
  const { fileById, folders } = buildFolderTree(visibleNodes)
  const visibleEdges = graphEdges.filter(e =>
    !hiddenNodeIds.has(e.source) && !hiddenNodeIds.has(e.target) &&
    fileById.has(e.source) && fileById.has(e.target))

  const folderByDir = new Map(folders.map(f => [f.dir, f]))
  const collapsedDirs = new Set(
    Array.from(collapsedFolders).filter(dir => folderByDir.has(dir)))

  const resolved = (id) => {
    const file = fileById.get(id)
    if (!file) return null
    return collapsedDirs.has(file.dir)
      ? { target: folderId(file.dir), collapsed: true }
      : { target: id, collapsed: false }
  }

  // Lay out children first so each folder box fits its contents exactly.
  const folderLayouts = new Map()
  folders.forEach((folder) => {
    if (collapsedDirs.has(folder.dir)) {
      folder.width = 180
      folder.height = 58
      return
    }
    const laidOut = localLayout(folder.files)
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    laidOut.forEach((entry) => {
      minX = Math.min(minX, entry.position.x)
      minY = Math.min(minY, entry.position.y)
      maxX = Math.max(maxX, entry.position.x + FILE_WIDTH)
      maxY = Math.max(maxY, entry.position.y + FILE_HEIGHT)
    })
    if (!Number.isFinite(minX)) { minX = 0; minY = 0; maxX = 0; maxY = 0 }
    folder.width = Math.max(180, maxX - minX + FOLDER_PADDING * 2)
    folder.height = FOLDER_HEADER + FOLDER_PADDING * 2 + (maxY - minY)
    folderLayouts.set(folder.dir, { laidOut, minX, minY })
  })

  const folderOf = (id) => {
    const file = fileById.get(id)
    return file ? folderId(file.dir) : null
  }
  const folderLinks = new Map()
  visibleEdges.forEach((edge) => {
    const from = folderOf(edge.source)
    const to = folderOf(edge.target)
    if (!from || !to || from === to) return
    const key = `${from}|${to}`
    folderLinks.set(key, (folderLinks.get(key) || 0) + 1)
  })

  // Try both directions and keep the result whose aspect best matches the
  // measured canvas. TB stays preferred on close matches; LR wins on deep,
  // chain-like graphs where TB would waste vertical space.
  const layoutVariant = (rankdir, ranksep, nodesep) => {
    const g = new dagre.graphlib.Graph()
    g.setGraph({ rankdir, ranksep, nodesep, marginx: 40, marginy: 40, align: 'UL' })
    g.setDefaultEdgeLabel(() => ({}))
    folders.forEach((folder) => g.setNode(folder.id, { width: folder.width, height: folder.height }))
    folderLinks.forEach((_, key) => {
      const [from, to] = key.split('|')
      g.setEdge(from, to)
    })
    dagre.layout(g)
    const positions = new Map(folders.map(folder => [folder.id, g.node(folder.id)]))
    const xs = folders.map(f => positions.get(f.id)?.x || 0)
    const ys = folders.map(f => positions.get(f.id)?.y || 0)
    const width = Math.max(...xs, 0) - Math.min(...xs, 0) + Math.max(...folders.map(f => f.width), 0)
    const height = Math.max(...ys, 0) - Math.min(...ys, 0) + Math.max(...folders.map(f => f.height), 0)
    return { positions, aspect: width / Math.max(height, 1) }
  }

  const score = (aspect) => Math.abs(Math.log(aspect / canvasAspect))
  let chosen
  if (layout === 'layered' || (layout === 'auto' && folders.length > FAST_LAYOUT_FOLDER_THRESHOLD)) {
    const fastTopDown = layeredPositions(folders, folderLinks, 'TB', 40)
    const fastLeftRight = layeredPositions(folders, folderLinks, 'LR', 60)
    chosen = score(fastLeftRight.aspect) < score(fastTopDown.aspect) * 0.85 ? fastLeftRight : fastTopDown
  } else {
    const topDown = layoutVariant('TB', 45, 30)
    const leftRight = layoutVariant('LR', 70, 40)
    chosen = score(leftRight.aspect) < score(topDown.aspect) * 0.85 ? leftRight : topDown
  }

  const resultNodes = []
  const edgeCounts = new Map()

  folders.forEach((folder) => {
    const pos = chosen.positions.get(folder.id) || { x: 0, y: 0 }
    const isCollapsed = collapsedDirs.has(folder.dir)
    resultNodes.push({
      id: folder.id,
      type: 'folderNode',
      position: { x: pos.x - folder.width / 2, y: pos.y - folder.height / 2 },
      style: { width: folder.width, height: folder.height },
      selectable: true,
      draggable: false,
      data: {
        dir: folder.dir,
        label: folder.label,
        fileCount: folder.fileCount,
        fileCountLabel: `${folder.fileCount} file${folder.fileCount === 1 ? '' : 's'}`,
        collapsed: isCollapsed,
        tint: folder.tint,
      },
    })
    if (isCollapsed) return

    const { laidOut, minX, minY } = folderLayouts.get(folder.dir)
    const offsetX = FOLDER_PADDING - minX
    const offsetY = FOLDER_HEADER + FOLDER_PADDING - minY

    const children = laidOut.map((entry) => ({
      ...entry.node,
      id: entry.reactId,
      type: 'fileNode',
      parentId: folder.id,
      extent: 'parent',
      position: { x: entry.position.x + offsetX, y: entry.position.y + offsetY },
      data: {
        ...entry.node.data,
        displayLabel: displayLabels.get(entry.id) || entry.label,
        sourcePath: entry.sourcePath,
        folderDir: folder.dir,
      },
    }))
    resultNodes.push(...children)
  })

  const resultEdges = []
  visibleEdges.forEach((edge) => {
    const from = resolved(edge.source)
    const to = resolved(edge.target)
    if (!from || !to || from.target === to.target) return
    const key = `${folderOf(edge.source)}|${folderOf(edge.target)}`
    const count = edgeCounts.get(key) || 0
    edgeCounts.set(key, count + 1)
    const aggregate = folderLinks.get(key) || 1
    resultEdges.push({
      ...edge,
      id: `${edge.id}__folder-${count}`,
      source: from.target,
      target: to.target,
      type: 'dependencyEdge',
      data: {
        ...edge.data,
        cyclic: Boolean(edge.data?.cyclic || edge.animated),
        aggregate: aggregate > 1 ? aggregate : null,
        rerouted: from.collapsed || to.collapsed,
        originalSource: edge.source,
        originalTarget: edge.target,
      },
      animated: Boolean(edge.data?.cyclic || edge.animated),
    })
  })

  return {
    nodes: resultNodes,
    edges: resultEdges,
    folders,
    folderLinks,
  }
}

export const FOLDER_NODE_SIZES = { FILE_WIDTH, FILE_HEIGHT, FOLDER_PADDING, FOLDER_HEADER, FOLDER_GAP }
