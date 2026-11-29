const LABELS = {
  highlight_nodes: 'Highlight nodes',
  highlight_edges: 'Highlight edges',
  isolate_subgraph: 'Isolate subgraph',
  focus_node: 'Focus node',
  expand_folder: 'Expand folder',
  collapse_folder: 'Collapse folder',
  change_graph_view: 'Change graph view',
  restore_graph_view: 'Restore graph view',
}

export default function GraphActionCard({ action, onApply, applied = false }) {
  if (!action) return null
  const label = LABELS[action.type] || action.type
  return (
    <div className="rc-graph-action">
      <div>
        <span className="rc-graph-action-label">{label}</span>
        <span className="rc-graph-action-detail">
          {action.input?.nodeIds?.length ? `${action.input.nodeIds.length} nodes` : action.input?.nodeId || action.input?.path || action.input?.view || 'Graph presentation'}
        </span>
      </div>
      <button type="button" onClick={() => onApply?.(action)} disabled={applied}>
        {applied ? 'Applied' : 'Apply to graph'}
      </button>
    </div>
  )
}
