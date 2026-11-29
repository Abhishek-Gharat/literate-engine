export default function GraphProposalArtifact({ artifact, onRevise, onShowOnGraph, onExport }) {
  const proposal = artifact.content || {}
  const nodes = proposal.proposedNodes || []
  const edges = proposal.proposedEdges || []
  const proposedFiles = [...new Set(nodes.filter((node) => !node.isExisting).flatMap((node) => node.files || []))]
  return (
    <div className="rc-proposal-artifact">
      <div className="rc-proposal-edits">
        <button type="button" onClick={() => {
          const id = window.prompt('Module id to rename')
          if (!id) return
          const label = window.prompt('New label')
          if (label) onRevise?.({ renameNode: { id, label } })
        }}>Rename module</button>
        <button type="button" onClick={() => {
          const source = window.prompt('Source module id')
          if (!source) return
          const target = window.prompt('Target module id')
          if (target) onRevise?.({ addEdge: { source, target } })
        }}>Add dependency</button>
        <button type="button" onClick={() => {
          const index = window.prompt('Dependency index to remove (0-based)')
          if (index !== null && index !== '') onRevise?.({ removeEdge: index })
        }}>Remove dependency</button>
        <button type="button" onClick={() => onShowOnGraph?.(artifact)}>Show on graph</button>
        <button type="button" onClick={() => onExport?.(artifact)}>Export</button>
      </div>
      <p className="rc-proposal-legend">
        <span><i className="rc-legend-existing" /> existing</span>
        <span><i className="rc-legend-proposed" /> proposed</span>
        <span>→ dependent to dependency</span>
      </p>
      <p>{proposal.explanation || 'No explanation supplied.'}</p>
      <div className="rc-proposal-stats">
        <span>Nodes <strong>{nodes.length}</strong></span>
        <span>Proposed <strong>{nodes.filter((node) => !node.isExisting).length}</strong></span>
        <span>Edges <strong>{edges.length}</strong></span>
        <span>Removed <strong>{(proposal.removedElements || []).length}</strong></span>
      </div>
      <ul>
        {nodes.slice(0, 100).map((node) => (
          <li key={node.id}>
            <code>{node.id}</code>
            {node.label && node.label !== node.id ? ` — ${node.label}` : ''}
            {node.isExisting ? ' (existing)' : ' (proposed)'}
            {Number.isFinite(node.layer) ? ` · layer ${node.layer}` : ''}
          </li>
        ))}
      </ul>
      {proposedFiles.length > 0 && (
        <p className="rc-notice">Proposed new files: {proposedFiles.map((file) => <code key={file}>{file}</code>).join(', ')}</p>
      )}
      {edges.length > 0 && (
        <p className="rc-notice">Dependencies: {edges.slice(0, 12).map((edge) => `${edge.source} → ${edge.target}`).join(' · ')}</p>
      )}
      {(proposal.migrationSteps || []).length > 0 && (
        <ol>{(proposal.migrationSteps || []).slice(0, 12).map((step, index) => <li key={index}>{step}</li>)}</ol>
      )}
      {(proposal.assumptions || []).length > 0 && (
        <ul>{(proposal.assumptions || []).slice(0, 8).map((item, index) => <li key={index}>{item}</li>)}</ul>
      )}
      {(proposal.validationWarnings || []).length > 0 && <p className="rc-notice">{proposal.validationWarnings.join(' ')}</p>}
      {(proposal.risks || []).length > 0 && <p className="rc-notice">{proposal.risks.join(' ')}</p>}
      {(proposal.limitations || []).length > 0 && <p className="rc-notice">{proposal.limitations.join(' ')}</p>}
    </div>
  )
}
