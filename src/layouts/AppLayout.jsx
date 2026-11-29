/**
 * Pure layout shell for ReactViz.
 * Owns only structural slot placement (header, viewport body, status bar, modals).
 * All business state, routing, and API orchestration remain outside this component.
 */
export function AppLayout({
  header = null,
  statusBar = null,
  overlays = null,
  children,
}) {
  return (
    <div className="rv-app-frame">
      {header}
      <div className="rv-app-body">
        {children}
      </div>
      {statusBar}
      {overlays}
    </div>
  )
}

export default AppLayout
