import { useEffect, useMemo, useRef } from 'react'
import FolderGraphCanvas from '../../../../components/GraphCanvas/FolderGraphCanvas.jsx'
import GraphCanvas from '../../../../components/GraphCanvas/index.jsx'

export default function GraphPreview({
  nodes = [],
  edges = [],
  cyclicEdges = [],
  viewMode = 'folder',
  highlightIds = null,
  selectedNodeId = null,
  collapsedFolders = undefined,
  hiddenNodeIds = undefined,
  filteredNodeIds = null,
  proposal = null,
  onNodeClick,
  onToggleFolder,
  onShowConnected,
  onIsolate,
  onToggleHidden,
  onZoomChange,
  graphRef,
}) {
  const localRef = useRef(null)
  const effectiveRef = graphRef || localRef

  const existingIds = useMemo(() => new Set(nodes.map((node) => node.id)), [nodes])

  const previewNodes = useMemo(() => {
    if (!proposal?.proposedNodes?.length) return nodes
    const extra = proposal.proposedNodes
      .filter((node) => node?.id && !existingIds.has(node.id))
      .map((node, index) => ({
        id: node.id,
        type: viewMode === 'component' ? 'componentNode' : 'fileNode',
        position: { x: 80 + (index % 4) * 180, y: 80 + Math.floor(index / 4) * 64 },
        data: {
          id: node.id,
          path: node.id,
          label: node.label || node.id.split('/').pop() || node.id,
          displayLabel: node.label || node.id.split('/').pop() || node.id,
          nodeType: 'component',
          isProposed: true,
        },
      }))
    return [...nodes.slice(0, 400), ...extra]
  }, [nodes, existingIds, proposal, viewMode])

  const previewNodeIds = useMemo(() => new Set(previewNodes.map((node) => node.id)), [previewNodes])

  const previewEdges = useMemo(() => {
    if (!proposal?.proposedEdges?.length) return edges
    const extra = proposal.proposedEdges
      .filter((edge) => edge?.source && edge?.target && previewNodeIds.has(edge.source) && previewNodeIds.has(edge.target))
      .map((edge, index) => ({
        id: `proposal-edge-${index}`,
        source: edge.source,
        target: edge.target,
        type: viewMode === 'component' ? 'animatedEdge' : 'dependencyEdge',
        data: { proposed: true },
      }))
    return [...edges, ...extra]
  }, [edges, proposal, previewNodeIds, viewMode])

  const effectiveHighlightIds = useMemo(() => {
    if (Array.isArray(highlightIds) && highlightIds.length) return highlightIds
    if (!proposal?.proposedNodes?.length) return null
    const ids = proposal.proposedNodes.map((node) => node.id).filter((id) => previewNodeIds.has(id))
    return ids.length ? ids : null
  }, [highlightIds, proposal, previewNodeIds])

  useEffect(() => {
    const timer = setTimeout(() => effectiveRef.current?.fitView?.(), 80)
    return () => clearTimeout(timer)
  }, [viewMode, previewNodes.length, proposal?.id, effectiveRef])

  return (
    <div className="rc-graph-preview">
      {viewMode === 'component' ? (
        <GraphCanvas
          ref={effectiveRef}
          initialNodes={previewNodes}
          initialEdges={previewEdges}
          highlightIds={effectiveHighlightIds}
          filteredNodeIds={filteredNodeIds}
          onNodeClick={onNodeClick}
          onZoomChange={onZoomChange}
          stats={null}
          cyclicEdges={cyclicEdges}
        />
      ) : (
        <FolderGraphCanvas
          ref={effectiveRef}
          initialNodes={previewNodes}
          initialEdges={previewEdges}
          collapsedFolders={collapsedFolders}
          onToggleFolder={onToggleFolder}
          hiddenNodeIds={hiddenNodeIds}
          highlightIds={effectiveHighlightIds}
          filteredNodeIds={filteredNodeIds}
          focusNodeId={selectedNodeId}
          onNodeClick={onNodeClick}
          onShowConnected={onShowConnected}
          onIsolate={onIsolate}
          onToggleHidden={onToggleHidden}
          onZoomChange={onZoomChange}
          showControls={false}
          stats={null}
          cyclicEdges={cyclicEdges}
        />
      )}
    </div>
  )
}
