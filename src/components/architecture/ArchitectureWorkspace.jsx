import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import FileExplorer from './FileExplorer'
import InspectorPanel from './InspectorPanel'
import ArchitectureLayout from './ArchitectureLayout'
import FolderGraphCanvas from '../GraphCanvas/FolderGraphCanvas'
import GraphCanvas from '../GraphCanvas'
import { deriveSourcePath, directoryOf, buildFolderTree } from '../../utils/folderGraph.js'

const MIN_LEFT = 190
const MAX_LEFT = 360
const MIN_RIGHT = 240
const MAX_RIGHT = 440

function connectedIds(nodeId, edges) {
  const ids = new Set([nodeId])
  edges.forEach((edge) => {
    if (edge.source === nodeId) ids.add(edge.target)
    if (edge.target === nodeId) ids.add(edge.source)
  })
  return ids
}

export default function ArchitectureWorkspace({
  toolbar,
  nodes = [],
  edges = [],
  cyclicEdges = [],
  stats,
  selectedNode,
  onNodeClick,
  blastRadius,
  highlightIds,
  filteredNodeIds,
  searchTerm = '',
  issues = [],
  messages = [],
  aiLoading,
  aiError,
  aiContextMeta = null,
  onSendMessage,
  onClearChat,
  onCancelAi,
  onRetryAi,
  onRefactorIssue,
  onOpenCopilot,
  onToggleImpact,
  showImpact,
  viewMode = 'folder',
  onViewModeChange,
  canvasRef,
  issuesOverlay = null,
  aiDock = null,
  onStateSnapshot = null,
  restoredState = null,
  diffBanner = null,
  onOpenSource,
  sourceSignal = 0,
  issuesSignal = 0,
}) {
  const initialCollapsed = (() => {
    const base = Array.isArray(restoredState?.collapsedFolders)
      ? restoredState.collapsedFolders
      : buildFolderTree(nodes).folders.filter(f => f.fileCount > 8).map(f => f.dir)
    const next = new Set(base)
    for (const action of restoredState?.graphActions || []) {
      if (action.type === 'expand_folder') next.delete(action.input?.path)
      if (action.type === 'collapse_folder') next.add(action.input?.path)
    }
    return next
  })()

  const initialHidden = (() => {
    const next = new Set(Array.isArray(restoredState?.hiddenNodeIds) ? restoredState.hiddenNodeIds : [])
    for (const action of restoredState?.graphActions || []) {
      if (action.type === 'isolate_subgraph' && action.input?.nodeId) {
        nodes.forEach((node) => { if (node.id !== action.input.nodeId) next.add(node.id) })
      }
    }
    return next
  })()

  const [collapsedFolders, setCollapsedFolders] = useState(initialCollapsed)
  const [hiddenNodeIds, setHiddenNodeIds] = useState(initialHidden)
  const [hiddenDirs, setHiddenDirs] = useState(() => new Set(Array.isArray(restoredState?.hiddenDirs) ? restoredState.hiddenDirs : []))
  const [showExternal, setShowExternal] = useState(() => restoredState?.showExternal ?? true)
  const [showDependencies, setShowDependencies] = useState(() => restoredState?.showDependencies ?? true)
  const [leftWidth, setLeftWidth] = useState(() => Math.max(MIN_LEFT, Math.min(MAX_LEFT, restoredState?.leftWidth ?? 222)))
  const [rightWidth, setRightWidth] = useState(() => Math.max(MIN_RIGHT, Math.min(MAX_RIGHT, restoredState?.rightWidth ?? 270)))
  const [leftCollapsed, setLeftCollapsed] = useState(() => restoredState?.leftCollapsed ?? false)
  const [rightCollapsed, setRightCollapsed] = useState(() => restoredState?.rightCollapsed ?? false)
  const [mobilePanel, setMobilePanel] = useState(null) // null | 'explorer' | 'inspector'
  const [zoomPct, setZoomPct] = useState(100)
  const resizing = useRef(null)
  const panelPreference = useRef(null)
  const inspectorTouched = useRef(null)

  const setPanels = (left, right) => {
    panelPreference.current = { left, right }
    inspectorTouched.current = right
    setLeftCollapsed(left)
    setRightCollapsed(right)
  }

  const [lastSelectionId, setLastSelectionId] = useState(selectedNode?.id)
  const [lastIssuesSignal, setLastIssuesSignal] = useState(issuesSignal)
  if (lastSelectionId !== selectedNode?.id || lastIssuesSignal !== issuesSignal) {
    setLastSelectionId(selectedNode?.id)
    setLastIssuesSignal(issuesSignal)
    if (inspectorTouched.current === null) {
      setRightCollapsed(issuesSignal > 0 ? false : !selectedNode)
    }
  }

  useEffect(() => {
    const apply = () => {
      if (window.innerWidth > 800) setMobilePanel(null)
      if (panelPreference.current) return
      const narrow = window.innerWidth < 1100
      setLeftCollapsed(narrow)
      setRightCollapsed(narrow)
    }
    apply()
    window.addEventListener('resize', apply)
    return () => window.removeEventListener('resize', apply)
  }, [])

  const [lastSearch, setLastSearch] = useState(searchTerm)
  if (lastSearch !== searchTerm) {
    setLastSearch(searchTerm)
    const query = searchTerm.trim().toLowerCase()
    if (query) {
      const matchingDirs = nodes
        .filter(n => n.id.toLowerCase().includes(query) || String(n.data?.label || '').toLowerCase().includes(query))
        .map(n => directoryOf(deriveSourcePath(n)))
      if (matchingDirs.length) {
        setCollapsedFolders(prev => {
          const next = new Set(prev)
          matchingDirs.forEach(dir => next.delete(dir))
          return next
        })
      }
    }
  }

  const [lastNodes, setLastNodes] = useState(nodes)
  if (lastNodes !== nodes) {
    setLastNodes(nodes)
    setCollapsedFolders(new Set(buildFolderTree(nodes).folders.filter(f => f.fileCount > 8).map(f => f.dir)))
    setHiddenNodeIds(new Set())
    setHiddenDirs(new Set())
  }

  const hiddenKey = [...hiddenNodeIds].sort().join('|')
  const ghostKey = showExternal ? '' : nodes.filter(n => n.data?.nodeType === 'ghost').map(n => n.id).sort().join('|')
  const effectiveHidden = useMemo(() => {
    const hidden = new Set(hiddenKey ? hiddenKey.split('|') : [])
    if (ghostKey) ghostKey.split('|').forEach(id => hidden.add(id))
    return hidden
  }, [hiddenKey, ghostKey])

  const effectiveEdges = showDependencies ? edges : []

  const startResize = (side) => (event) => {
    event.preventDefault()
    resizing.current = { side, startX: event.clientX, startLeft: leftWidth, startRight: rightWidth }
    const onMove = (e) => {
      const current = resizing.current
      if (!current) return
      const delta = e.clientX - current.startX
      if (current.side === 'left') {
        setLeftWidth(Math.max(MIN_LEFT, Math.min(MAX_LEFT, current.startLeft + delta)))
      } else {
        setRightWidth(Math.max(MIN_RIGHT, Math.min(MAX_RIGHT, current.startRight - delta)))
      }
    }
    const onUp = () => {
      resizing.current = null
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const toggleFolder = useCallback((dir) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev)
      if (next.has(dir)) next.delete(dir)
      else next.add(dir)
      return next
    })
  }, [])

  const toggleHidden = (target) => {
    const isFile = nodes.some(n => n.id === target)
    if (isFile || target.includes('.')) {
      setHiddenNodeIds((prev) => {
        const next = new Set(prev)
        if (next.has(target)) next.delete(target)
        else next.add(target)
        return next
      })
      return
    }
    const dir = target
    const inDir = nodes
      .filter(n => directoryOf(deriveSourcePath(n)) === dir || directoryOf(deriveSourcePath(n)).startsWith(`${dir}/`))
      .map(n => n.id)
    const hiding = !hiddenDirs.has(dir)
    setHiddenDirs((prev) => {
      const next = new Set(prev)
      if (hiding) next.add(dir)
      else next.delete(dir)
      return next
    })
    setHiddenNodeIds((current) => {
      const ids = new Set(current)
      inDir.forEach(id => hiding ? ids.add(id) : ids.delete(id))
      return ids
    })
  }

  const inDirectory = (target) => nodes
    .filter(n => {
      const dir = directoryOf(deriveSourcePath(n))
      return dir === target || dir.startsWith(`${target}/`)
    })
    .map(n => n.id)

  const showConnected = (target) => {
    const members = nodes.some(n => n.id === target) ? [target] : inDirectory(target)
    const keep = new Set()
    members.forEach(id => connectedIds(id, edges).forEach(connected => keep.add(connected)))
    setHiddenNodeIds(new Set(nodes.filter(n => !keep.has(n.id)).map(n => n.id)))
  }

  const isolate = (target) => {
    const members = new Set(nodes.some(n => n.id === target) ? [target] : inDirectory(target))
    setHiddenNodeIds(new Set(nodes.filter(n => !members.has(n.id)).map(n => n.id)))
  }

  const resetVisibility = useCallback(() => {
    setHiddenNodeIds(new Set())
    setHiddenDirs(new Set())
    setShowExternal(true)
    setShowDependencies(true)
    setCollapsedFolders(new Set())
  }, [])

  const handleSelectNode = useCallback((node) => {
    onNodeClick?.(node)
    canvasRef.current?.focusNode(node.id)
  }, [onNodeClick, canvasRef])

  const canvasProps = {
    initialNodes: nodes,
    initialEdges: effectiveEdges,
    hiddenNodeIds: effectiveHidden,
    highlightIds,
    filteredNodeIds,
    focusNodeId: selectedNode?.id || null,
    searchTerm,
    onNodeClick: handleSelectNode,
    stats,
    cyclicEdges,
  }

  useEffect(() => {
    if (!restoredState?.viewport) return undefined
    const timer = setTimeout(() => canvasRef.current?.setViewport?.(restoredState.viewport, { duration: 0 }), 220)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    const captureState = () => ({
      collapsedFolders: [...collapsedFolders],
      hiddenNodeIds: [...hiddenNodeIds],
      hiddenDirs: [...hiddenDirs],
      showExternal,
      showDependencies,
      leftWidth,
      rightWidth,
      leftCollapsed,
      rightCollapsed,
      viewport: canvasRef.current?.getViewport?.() || null,
    })
    onStateSnapshot?.(captureState)
    return () => {
      onStateSnapshot?.({ ...captureState(), capture: captureState })
    }
  }, [onStateSnapshot, collapsedFolders, hiddenNodeIds, hiddenDirs, showExternal, showDependencies, leftWidth, rightWidth, leftCollapsed, rightCollapsed, canvasRef])

  const canvasHint = effectiveHidden.size > 0
    ? 'Isolated subgraph'
    : Array.isArray(highlightIds) && highlightIds.length
      ? `${highlightIds.length} highlighted modules`
      : 'Arrows point from importer to dependency'

  return (
    <ArchitectureLayout
      diffBanner={diffBanner}
      mobilePanel={mobilePanel}
      onMobilePanelChange={(panel) => {
        if (panel === 'explorer') setPanels(false, rightCollapsed)
        if (panel === 'inspector') setPanels(leftCollapsed, false)
        setMobilePanel(panel)
      }}
      leftCollapsed={leftCollapsed}
      rightCollapsed={rightCollapsed}
      leftWidth={leftWidth}
      rightWidth={rightWidth}
      onExpandLeft={() => setPanels(false, rightCollapsed)}
      onExpandRight={() => setPanels(leftCollapsed, false)}
      onStartResize={startResize}
      toolbar={toolbar}
      canvasHint={canvasHint}
      viewMode={viewMode}
      onViewModeChange={onViewModeChange}
      zoomPct={zoomPct}
      onZoomOut={() => canvasRef.current?.zoomOut?.()}
      onZoomIn={() => canvasRef.current?.zoomIn?.()}
      onFitView={() => canvasRef.current?.fitView?.()}
      aiDock={aiDock}
      explorer={
        <FileExplorer
          nodes={nodes}
          edges={effectiveEdges}
          selectedNodeId={selectedNode?.id}
          onSelectNode={(node) => { handleSelectNode(node); if (window.innerWidth <= 800) setMobilePanel(null) }}
          hiddenNodeIds={effectiveHidden}
          hiddenDirs={hiddenDirs}
          onToggleHidden={toggleHidden}
          onToggleFolder={toggleFolder}
          onExpandAllFolders={() => setCollapsedFolders(new Set())}
          onShowConnected={showConnected}
          onIsolate={isolate}
          onResetVisibility={resetVisibility}
          onCollapse={() => setPanels(true, rightCollapsed)}
          showExternal={showExternal}
          onToggleExternal={setShowExternal}
          showDependencies={showDependencies}
          onToggleDependencies={setShowDependencies}
        />
      }
      canvas={
        <>
          {nodes.length > 1000 && (
            <div className="rv-map-notice-float" title="All analysis results remain intact; expand a folder to inspect its files">
              Large map · folders collapsed
            </div>
          )}
          {issuesOverlay}

          {viewMode === 'folder' ? (
            <FolderGraphCanvas
              ref={canvasRef}
              {...canvasProps}
              collapsedFolders={collapsedFolders}
              onToggleFolder={toggleFolder}
              onNodeDoubleClick={() => onOpenSource?.()}
              onShowConnected={showConnected}
              onIsolate={isolate}
              onToggleHidden={toggleHidden}
              onInspectImpact={onToggleImpact}
              onZoomChange={setZoomPct}
              showControls={false}
            />
          ) : (
            <GraphCanvas
              ref={canvasRef}
              initialNodes={nodes}
              initialEdges={effectiveEdges}
              highlightIds={highlightIds}
              filteredNodeIds={filteredNodeIds}
              onNodeClick={handleSelectNode}
              searchTerm={searchTerm}
              stats={stats}
              cyclicEdges={cyclicEdges}
              onZoomChange={setZoomPct}
            />
          )}
        </>
      }
      inspector={
        <InspectorPanel
          node={selectedNode}
          blastRadius={blastRadius}
          issues={issues}
          messages={messages}
          aiLoading={aiLoading}
          aiError={aiError}
          aiContextMeta={aiContextMeta}
          onSendMessage={onSendMessage}
          onClearChat={onClearChat}
          onCancelAi={onCancelAi}
          onRetryAi={onRetryAi}
          onSelectNodeByPath={(path) => {
            const matched = nodes.find(n => n.id === path || n.data?.label === path || deriveSourcePath(n) === path)
            if (matched) handleSelectNode(matched)
          }}
          onRefactor={onRefactorIssue}
          onOpenCopilot={onOpenCopilot}
          onIsolateNode={isolate}
          showImpact={showImpact}
          onToggleImpact={onToggleImpact}
          onToggleInspector={() => setPanels(leftCollapsed, true)}
          sourceSignal={sourceSignal}
          issuesSignal={issuesSignal}
        />
      }
    />
  )
}
