import { Suspense } from 'react'
import { createArtifactRendererRegistry } from './registry.js'

const registry = createArtifactRendererRegistry()

export default function ArtifactViewer({ artifact, onOpenInCanvas, onShowOnGraph, onExport, onRevise }) {
  if (!artifact) {
    return <div className="rc-artifact-empty">Select an artifact to preview it.</div>
  }
  const Renderer = registry[artifact.type] || registry.unknown
  return (
    <section className="rc-artifact-viewer" aria-label={`Artifact ${artifact.title}`}>
      <header>
        <div>
          <span className="rc-artifact-type">{artifact.type.replace(/_/g, ' ')}</span>
          <h3>{artifact.title}</h3>
        </div>
        <div className="rc-artifact-actions">
          <button type="button" onClick={() => onOpenInCanvas?.(artifact)}>Open in canvas</button>
          <button type="button" onClick={() => onExport?.(artifact)}>Export</button>
        </div>
      </header>
      <div className="rc-artifact-body">
        <Suspense fallback={<div className="rc-artifact-empty">Loading preview…</div>}>
          <Renderer
            artifact={artifact}
            onRevise={onRevise}
            onShowOnGraph={onShowOnGraph}
            onExport={onExport}
          />
        </Suspense>
      </div>
      {artifact.validationState && <footer className="rc-artifact-state">State: {artifact.validationState}</footer>}
    </section>
  )
}
