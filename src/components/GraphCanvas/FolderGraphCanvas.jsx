import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import {
  ReactFlow, Background, Controls, MiniMap,
  useNodesState, useEdgesState, useReactFlow, ReactFlowProvider,
  MarkerType,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import FolderNode from '../NodeTypes/FolderNode'
import FileNode from '../NodeTypes/FileNode'
import DependencyEdge from '../EdgeTypes/DependencyEdge'
import { buildFolderGraph } from '../../utils/folderGraph.js'
import { exportGraphAsPNG, exportGraphAsSVG, exportAnalysisAsJSON, getGraphSnapshot } from '../../utils/exportUtils.js'

const nodeTypes = { folderNode: FolderNode, fileNode: FileNode }
const edgeTypes = { dependencyEdge: DependencyEdge }
const FIT_VIEW_OPTIONS = { padding: 0.12, minZoom: 0.15, maxZoom: 1.4 }
const EMPTY_STRING_SET = new Set()
const EMPTY_ARRAY = []

function FlowInner({
  initialNodes = EMPTY_ARRAY,
  initialEdges = EMPTY_ARRAY,
  collapsedFolders = EMPTY_STRING_SET,
  onToggleFolder,
  hiddenNodeIds = EMPTY_STRING_SET,
  highlightIds = null,
  filteredNodeIds = null,
  focusNodeId = null,
  searchTerm = '',
  onNodeClick,
  stats,
  cyclicEdges,
  showMinimap = true,
  showControls = false,
  onZoomChange,
  onNodeDoubleClick,
  onShowConnected,
  onIsolate,
  onToggleHidden,
  onInspectImpact,
}, ref) {
  const [nodes, setNodes, onNodesChange] = useNodesState([])
  const [edges, setEdges, onEdgesChange] = useEdgesState([])
  const { fitView, zoomIn, zoomOut, setCenter, flowToScreenPosition, getViewport, setViewport } = useReactFlow()
  const wrapperRef = useRef(null)
  const userMovedRef = useRef(false)
  const lastLayoutInputsRef = useRef(null)
  const onToggleFolderRef = useRef(onToggleFolder)
  onToggleFolderRef.current = onToggleFolder
  const stableToggleFolder = useCallback((dir) => onToggleFolderRef.current?.(dir), [])
  const lastSizeRef = useRef({ width: 0, height: 0 })
  const [canvasAspect, setCanvasAspect] = useState(1.2)
  const [selectedEntity, setSelectedEntity] = useState(null)
  const [toolbarPos, setToolbarPos] = useState(null)
  const [zoomLevel, setZoomLevel] = useState('near')

  const graph = useMemo(() => buildFolderGraph(initialNodes, initialEdges, {
    collapsedFolders,
    hiddenNodeIds,
    canvasAspect,
  }), [initialNodes, initialEdges, collapsedFolders, hiddenNodeIds, canvasAspect])

  useEffect(() => {
    const marker = {
      type: MarkerType.ArrowClosed,
      width: 18,
      height: 18,
      color: 'var(--color-graph-edge)',
    }
    setNodes(graph.nodes.map(n => n.type === 'folderNode'
      ? { ...n, data: { ...n.data, toggleFolder: stableToggleFolder } }
      : n))
    setEdges(graph.edges.map(e => ({
      ...e,
      markerEnd: e.data?.cyclic
        ? { ...marker, color: 'var(--color-graph-edge-cyclic)' }
        : e.data?.impact
          ? { ...marker, color: 'var(--color-graph-edge-hot)' }
          : marker,
    })))
    const prev = lastLayoutInputsRef.current
    const dataChanged = !prev
      || prev.initialNodes !== initialNodes
      || prev.initialEdges !== initialEdges
      || prev.collapsedFolders !== collapsedFolders
      || prev.hiddenNodeIds !== hiddenNodeIds
    lastLayoutInputsRef.current = { initialNodes, initialEdges, collapsedFolders, hiddenNodeIds }

    if (dataChanged) {
      userMovedRef.current = false
      const timer = setTimeout(() => fitView({ ...FIT_VIEW_OPTIONS, duration: 350 }), 120)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [graph, fitView, setNodes, setEdges, stableToggleFolder, initialNodes, initialEdges, collapsedFolders, hiddenNodeIds])

  useEffect(() => {
    const element = wrapperRef.current
    if (!element || typeof ResizeObserver === 'undefined') return undefined
    let timer = null
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      const previous = lastSizeRef.current
      lastSizeRef.current = { width, height }
      const nextAspect = width && height ? +(width / height).toFixed(2) : 1.2
      setCanvasAspect((current) => Math.abs(current - nextAspect) > 0.05 ? nextAspect : current)
      if (!graph.nodes.length || userMovedRef.current) return
      if (Math.abs(width - previous.width) < 8 && Math.abs(height - previous.height) < 8) return
      clearTimeout(timer)
      timer = setTimeout(() => {
        userMovedRef.current = false
        fitView({ ...FIT_VIEW_OPTIONS, duration: 250 })
      }, 160)
    })
    observer.observe(element)
    return () => { observer.disconnect(); clearTimeout(timer) }
  }, [graph.nodes.length, fitView])

  useEffect(() => {
    const query = (searchTerm || '').trim().toLowerCase()
    const searchActive = Boolean(query)
    const impactSet = Array.isArray(highlightIds) && highlightIds.length ? new Set(highlightIds) : null
    const filterSet = Array.isArray(filteredNodeIds) ? new Set(filteredNodeIds) : null
    const effectiveFocusId = impactSet ? null : focusNodeId
    const anyActive = searchActive || Boolean(impactSet) || Boolean(filterSet) || Boolean(effectiveFocusId)

    setNodes(nds => {
      let changed = false
      const next = nds.map(n => {
        if (n.type === 'folderNode') return n
        const matchesSearch = !searchActive ||
          n.id.toLowerCase().includes(query) ||
          String(n.data?.label || '').toLowerCase().includes(query)
        const inImpact = !impactSet || impactSet.has(n.id)
        const inFilter = !filterSet || filterSet.has(n.id)
        const inFocus = !effectiveFocusId || effectiveFocusId === n.id
        const visible = matchesSearch && inImpact && inFilter && inFocus
        const opacity = anyActive ? (visible ? 1 : 0.55) : undefined
        const focused = Boolean(focusNodeId && n.id === focusNodeId)
        const impactHighlighted = Boolean(impactSet && impactSet.has(n.id))
        if (
          n.style?.opacity === opacity
          && Boolean(n.data?.focused) === focused
          && Boolean(n.data?.impactHighlighted) === impactHighlighted
        ) return n
        changed = true
        return {
          ...n,
          style: { ...n.style, opacity, transition: 'opacity 0.18s ease' },
          data: { ...n.data, focused, impactHighlighted },
        }
      })
      return changed ? next : nds
    })

    setEdges(eds => {
      let changed = false
      const next = eds.map(e => {
        const inImpact = !impactSet || (impactSet.has(e.source) && impactSet.has(e.target))
        const inFilter = !filterSet || (filterSet.has(e.source) && filterSet.has(e.target))
        const inFocus = !effectiveFocusId || e.source === effectiveFocusId || e.target === effectiveFocusId
        const dimmed = anyActive && !(inImpact && inFilter && inFocus)
        const impact = Boolean(impactSet && inImpact)
        if (Boolean(e.data?.dimmed) === dimmed && Boolean(e.data?.impact) === impact) return e
        changed = true
        return { ...e, data: { ...e.data, dimmed, impact } }
      })
      return changed ? next : eds
    })
  }, [graph, searchTerm, highlightIds, filteredNodeIds, focusNodeId, setNodes, setEdges])

  useImperativeHandle(ref, () => ({
    fitView: () => {
      userMovedRef.current = false
      fitView({ ...FIT_VIEW_OPTIONS, duration: 350 })
    },
    zoomIn: () => {
      userMovedRef.current = true
      zoomIn?.({ duration: 200 })
    },
    zoomOut: () => {
      userMovedRef.current = true
      zoomOut?.({ duration: 200 })
    },
    focusNode: (nodeId) => {
      const target = nodes.find(n => n.id === nodeId)
      if (target?.position && setCenter) {
        setCenter(target.position.x + 84, target.position.y + 15, { zoom: 1.2, duration: 400 })
      }
    },
    exportPNG: () => exportGraphAsPNG(wrapperRef.current),
    exportSVG: () => exportGraphAsSVG(wrapperRef.current),
    exportJSON: () => exportAnalysisAsJSON(getGraphSnapshot(initialNodes, initialEdges, stats, cyclicEdges)),
    getViewport: () => getViewport?.() || null,
    setViewport: (viewport, options = {}) => {
      if (!setViewport) return
      userMovedRef.current = true
      setViewport(viewport, options)
    },
  }), [fitView, zoomIn, zoomOut, setCenter, getViewport, setViewport, nodes, initialNodes, initialEdges, stats, cyclicEdges])

  const positionToolbar = useCallback((entity) => {
    const node = nodes.find(item => item.id === entity.id)
    const absolute = node?.positionAbsolute || node?.position
    const rect = wrapperRef.current?.getBoundingClientRect()
    if (!absolute || !rect) {
      setToolbarPos(null)
      return
    }
    const screen = flowToScreenPosition({ x: absolute.x + 84, y: absolute.y })
    setToolbarPos({
      left: Math.max(120, Math.min(rect.width - 120, screen.x - rect.left)),
      top: Math.max(34, screen.y - rect.top - 6),
    })
  }, [nodes, flowToScreenPosition])

  const handleNodeClick = useCallback((_, node) => {
    if (node.type === 'folderNode') {
      const entity = { id: node.id, type: 'folder', dir: node.data.dir, label: node.data.label }
      setSelectedEntity(entity)
      positionToolbar(entity)
      onToggleFolder?.(node.data.dir)
      return
    }
    const entity = { id: node.id, type: 'file', label: node.data.displayLabel || node.data.label }
    setSelectedEntity(entity)
    positionToolbar(entity)
    onNodeClick?.(node)
  }, [onNodeClick, onToggleFolder, positionToolbar])

  useEffect(() => {
    const clear = (event) => {
      if (event.key === 'Escape') { setSelectedEntity(null); setToolbarPos(null) }
    }
    window.addEventListener('keydown', clear)
    return () => window.removeEventListener('keydown', clear)
  }, [])

  const activeEntity = selectedEntity && nodes.some(node => node.id === selectedEntity.id) ? selectedEntity : null

  return (
    <div ref={wrapperRef} className="rv-folder-canvas" data-zoom={zoomLevel}>
      {activeEntity && toolbarPos && (
        <div
          className="rv-node-toolbar"
          style={{ left: toolbarPos.left, top: toolbarPos.top }}
          role="toolbar"
          aria-label={`Actions for ${activeEntity.label}`}
          onPointerDown={e => e.stopPropagation()}
        >
          <span className="rv-node-toolbar-label">{activeEntity.label}</span>
          {activeEntity.type === 'file' ? (
            <>
              <button type="button" onClick={onNodeDoubleClick ? () => onNodeDoubleClick({ id: activeEntity.id }) : undefined}>Source</button>
              <button type="button" onClick={() => onShowConnected?.(activeEntity.id)}>Connected</button>
              <button type="button" onClick={() => onInspectImpact?.()}>Impact</button>
              <button type="button" onClick={() => onIsolate?.(activeEntity.id)}>Isolate</button>
              <button type="button" onClick={() => onToggleHidden?.(activeEntity.id)}>Hide</button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => onToggleFolder?.(activeEntity.dir)}>Toggle</button>
              <button type="button" onClick={() => onShowConnected?.(activeEntity.dir)}>Connected</button>
              <button type="button" onClick={() => onIsolate?.(activeEntity.dir)}>Isolate</button>
              <button type="button" onClick={() => onToggleHidden?.(activeEntity.dir)}>Hide</button>
            </>
          )}
          <button type="button" className="rv-node-toolbar-close" onClick={() => { setSelectedEntity(null); setToolbarPos(null) }} aria-label="Dismiss actions">×</button>
        </div>
      )}
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={handleNodeClick}
        onNodeDoubleClick={(_, node) => {
          if (node.type === 'fileNode') onNodeDoubleClick?.(node)
        }}
        onMoveEnd={(event, viewport) => {
          if (event) userMovedRef.current = true
          const zoom = viewport?.zoom
          if (typeof zoom === 'number') {
            setZoomLevel(zoom < 0.55 ? 'far' : zoom < 0.9 ? 'mid' : 'near')
            onZoomChange?.(Math.round(zoom * 100))
          }
        }}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitViewOptions={FIT_VIEW_OPTIONS}
        minZoom={0.15}
        maxZoom={2}
        nodesDraggable={false}
        nodesConnectable={false}
        onlyRenderVisibleElements={nodes.length > 400}
        elementsSelectable
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#c2cbd2" gap={19} size={1} />
        {showControls && <Controls showInteractive={false} position="bottom-left" />}
        {showMinimap && (
          <MiniMap
            position="bottom-left"
            pannable
            zoomable
            style={{ width: 92, height: 54 }}
            nodeColor={n => n.type === 'folderNode' ? '#cbd5db' : n.data?.isProposed ? '#4d987d' : '#5f9ca5'}
            nodeStrokeWidth={0}
            maskColor="rgba(240,243,245,0.75)"
          />
        )}
      </ReactFlow>
    </div>
  )
}

const FlowInnerWithRef = forwardRef(FlowInner)

const FolderGraphCanvas = forwardRef(function FolderGraphCanvas(props, ref) {
  return (
    <ReactFlowProvider>
      <FlowInnerWithRef ref={ref} {...props} />
    </ReactFlowProvider>
  )
})

export default FolderGraphCanvas
