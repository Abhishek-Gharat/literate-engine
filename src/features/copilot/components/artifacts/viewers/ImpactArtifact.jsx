export default function ImpactArtifact({ artifact, onShowOnGraph, onExport }) {
  const content = artifact.content || {}
  const ordered = Array.isArray(content.ordered) ? content.ordered : []
  const source = content.sourceId || 'Unknown source'
  return (
    <div className="rc-impact-artifact">
      <p className="rc-artifact-type">Source file</p>
      <p><code>{source}</code></p>
      <div className="rc-impact-stats">
        <span>Direct <strong>{content.directCount ?? 0}</strong></span>
        <span>Indirect <strong>{content.indirectCount ?? 0}</strong></span>
        <span>Maximum depth <strong>{content.maxDepth ?? 0}</strong></span>
      </div>
      {ordered.length ? (
        <ul>
          {ordered.slice(0, 200).map((item, index) => (
            <li key={`${item.id}-${index}`} data-depth={item.depth}>
              <code>{item.id}</code>
              <span>depth {item.depth}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rc-artifact-empty">No affected files were found in the analyzed snapshot.</p>
      )}
      <div className="rc-proposal-edits">
        <button type="button" onClick={() => onShowOnGraph?.(artifact)}>Show on graph</button>
        <button type="button" onClick={() => onExport?.(artifact)}>Export</button>
      </div>
    </div>
  )
}
