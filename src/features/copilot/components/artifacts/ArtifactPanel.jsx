import { saveArtifact } from '../../services/copilotApi.js'
import { exportArtifact } from './artifactExport.js'

export default function ArtifactPanel({ artifacts = [], activeId, onOpen, onClose }) {
  return (
    <div className="rc-artifact-panel">
      <div className="rc-panel-heading">
        <span>Artifacts</span>
        {activeId && <button type="button" onClick={onClose}>Close</button>}
      </div>
      <div className="rc-artifact-list">
        {artifacts.map((artifact) => (
          <div key={artifact.id} className={`rc-artifact-item${artifact.id === activeId ? ' is-active' : ''}`}>
            <button type="button" onClick={() => onOpen?.(artifact.id)}>
              <span className="rc-artifact-item-type">{artifact.type.replace(/_/g, ' ')}</span>
              <span className="rc-artifact-item-title">{artifact.title}</span>
              <span className="rc-artifact-item-revision">r{artifact.revision || 1}</span>
            </button>
            <button
              type="button"
              className="rc-artifact-rename"
              aria-label={`Rename ${artifact.title}`}
              onClick={async () => {
                const title = window.prompt('Artifact title', artifact.title)
                if (title) await saveArtifact({ ...artifact, title, revision: (artifact.revision || 1) + 1 })
              }}
            >✎</button>
            <button
              type="button"
              className="rc-artifact-export"
              aria-label={`Export ${artifact.title}`}
              onClick={() => exportArtifact(artifact)}
            >↧</button>
          </div>
        ))}
        {!artifacts.length && <p className="rc-history-empty">No artifacts generated yet.</p>}
      </div>
    </div>
  )
}
