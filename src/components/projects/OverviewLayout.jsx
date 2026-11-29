/**
 * Pure 12-column Bento Grid layout for ProjectOverview.
 * Owns only grid placement and responsive arrangement via slots so card order
 * or spans can be redesigned without modifying scoring or project logic.
 */
export function OverviewLayout({
  header = null,
  health = null,
  metrics = null,
  findings = null,
  breakdown = null,
  snapshot = null,
  empty = null,
}) {
  return (
    <div className="rv-overview">
      {header}
      {empty || (
        <div className="rv-bento-grid">
          {health}
          {metrics}
          {findings}
          {breakdown}
          {snapshot}
        </div>
      )}
    </div>
  )
}

export default OverviewLayout
