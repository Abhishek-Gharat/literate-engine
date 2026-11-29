import { Folder, GitFork, PanelRight, Maximize2, ZoomIn, ZoomOut } from 'lucide-react'

/**
 * Pure presentational layout for the 3-column Architecture Workspace.
 * Receives explorer, toolbar, canvas, inspector, and AI dock as slots so panel
 * arrangement can be redesigned without modifying graph or analysis logic.
 */
export function ArchitectureLayout({
  diffBanner = null,
  mobilePanel = null,
  onMobilePanelChange,
  leftCollapsed = false,
  rightCollapsed = false,
  leftWidth = 222,
  rightWidth = 270,
  onExpandLeft,
  onExpandRight,
  onStartResize,
  explorer = null,
  toolbar = null,
  canvas = null,
  inspector = null,
  aiDock = null,
  canvasHint = '',
  viewMode = 'folder',
  onViewModeChange,
  zoomPct = 100,
  onZoomOut,
  onZoomIn,
  onFitView,
}) {
  return (
    <div className="rv-workspace">
      {diffBanner}
      <div className="rv-mobile-tabs" role="tablist" aria-label="Architecture view sections">
        <button type="button" className={!mobilePanel ? 'is-active' : ''} onClick={() => onMobilePanelChange?.(null)}>
          <GitFork size={13} /> Map
        </button>
        <button type="button" className={mobilePanel === 'explorer' ? 'is-active' : ''} onClick={() => onMobilePanelChange?.('explorer')}>
          <Folder size={13} /> Files
        </button>
        <button type="button" className={mobilePanel === 'inspector' ? 'is-active' : ''} onClick={() => onMobilePanelChange?.('inspector')}>
          <PanelRight size={13} /> Inspector
        </button>
      </div>

      <div className={`rv-workspace-body ${mobilePanel ? 'has-mobile-panel' : ''}`}>
        {leftCollapsed && mobilePanel !== 'explorer' ? (
          <button
            type="button"
            className="rv-rail rv-rail-left"
            onClick={onExpandLeft}
            title="Show file explorer"
            aria-label="Show file explorer"
          >
            <span>›</span><span className="rv-rail-text">Files</span>
          </button>
        ) : (
          <>
            <aside className={`rv-panel rv-panel-left ${mobilePanel === 'explorer' ? 'is-mobile-open' : ''}`} style={{ width: leftWidth }}>
              {explorer}
            </aside>
            <div className="rv-resizer" onPointerDown={onStartResize?.('left')} role="separator" aria-orientation="vertical" />
          </>
        )}

        <main className="rv-map-region">
          {toolbar}

          <div className="rv-map-canvas">
            {canvas}
          </div>

          <div className="rv-graph-bottom">
            <div className="rv-legend">
              <span><i className="rv-leg-dot is-ok" /> Healthy</span>
              <span><i className="rv-leg-dot is-cycle" /> Cycle</span>
              <span><i className="rv-leg-dot is-warn" /> Finding</span>
              <span className="rv-legend-optional"><i className="rv-leg-dot is-orphan" /> Unused</span>
              <span className="rv-legend-note">{canvasHint}</span>
            </div>

            <div className="rv-bottom-controls">
              <div className="rv-view-switch" role="group" aria-label="Visualization mode">
                <button type="button" className={viewMode === 'folder' ? 'is-active' : ''} onClick={() => onViewModeChange?.('folder')}>Folder</button>
                <button type="button" className={viewMode === 'component' ? 'is-active' : ''} onClick={() => onViewModeChange?.('component')}>Components</button>
              </div>
              <div className="rv-zoom-group">
                <button type="button" className="rv-icon-btn" onClick={onZoomOut} aria-label="Zoom out" title="Zoom out">
                  <ZoomOut size={13} />
                </button>
                <span className="rv-zoom-pct">{zoomPct}%</span>
                <button type="button" className="rv-icon-btn" onClick={onZoomIn} aria-label="Zoom in" title="Zoom in">
                  <ZoomIn size={13} />
                </button>
                <button type="button" className="rv-icon-btn" onClick={onFitView} aria-label="Fit view" title="Fit view">
                  <Maximize2 size={13} />
                </button>
              </div>
            </div>
          </div>

          {aiDock}
        </main>

        {rightCollapsed && mobilePanel !== 'inspector' ? (
          <button
            type="button"
            className="rv-rail rv-rail-right"
            onClick={onExpandRight}
            title="Show inspector"
            aria-label="Show inspector"
          >
            <span className="rv-rail-text">Inspector</span><span>‹</span>
          </button>
        ) : (
          <>
            <div className="rv-resizer" onPointerDown={onStartResize?.('right')} role="separator" aria-orientation="vertical" />
            <aside className={`rv-panel rv-panel-right ${mobilePanel === 'inspector' ? 'is-mobile-open' : ''}`} style={{ width: rightWidth }}>
              {inspector}
            </aside>
          </>
        )}
      </div>
    </div>
  )
}

export default ArchitectureLayout
