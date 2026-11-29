import { Button, Badge } from '../../ui'
import { getHealthColor } from '../../../utils/healthScore'

/**
 * Compact Bento card displaying latest snapshot metadata, run count, and run history navigation.
 */
export function SnapshotCard({
  latestRun,
  isViewingHistorical,
  runs = [],
  runCount = 0,
  healthSparkline = [],
  runDiffs = {},
  formatDate,
  getRunHealth,
  onOpenLatestArchitecture,
  onViewRuns,
  onOpenRun,
}) {
  return (
    <section className="rv-bento-card rv-bento-snapshot" aria-label="Latest Snapshot">
      <div className="rv-bento-card__head">
        <span className="rv-bento-eyebrow">
          {isViewingHistorical ? 'Selected Snapshot' : 'Latest Snapshot'}
        </span>
        <Badge variant="neutral">{runCount} {runCount === 1 ? 'run' : 'runs'}</Badge>
      </div>

      <div>
        <h2 className="rv-overview__subtitle">Analysis Run #{latestRun.id.slice(0, 8)}</h2>
        {formatDate(latestRun.createdAt) && (
          <p className="rv-overview__date" style={{ margin: '4px 0 0' }}>
            {formatDate(latestRun.createdAt)}
          </p>
        )}
      </div>

      {healthSparkline.length > 1 && (
        <div className="rv-bento-sparkline">
          <span className="rv-overview__trend-label">Health trend</span>
          <svg width={healthSparkline.length * 14} height={24} style={{ overflow: 'visible' }} aria-label="Health score trend">
            {healthSparkline.map((score, i) => {
              const x = i * 14 + 4
              const y = 20 - Math.round((score / 100) * 16)
              const color = getHealthColor(score)
              return (
                <g key={i}>
                  {i > 0 && (
                    <line
                      x1={(i - 1) * 14 + 4}
                      y1={20 - Math.round((healthSparkline[i - 1] / 100) * 16)}
                      x2={x}
                      y2={y}
                      stroke={color}
                      strokeWidth={1.75}
                    />
                  )}
                  <circle cx={x} cy={y} r={3} fill={color} />
                </g>
              )
            })}
          </svg>
        </div>
      )}

      {runs.length > 1 && (
        <div className="rv-overview__runs" aria-label="Recent runs">
          {runs.slice(1, 4).map((r, idx) => {
            const runHealth = getRunHealth?.(r)
            const diff = runDiffs[r.id]
            return (
              <div key={r.id || idx} className="rv-run">
                <div className="rv-run__info">
                  <span className="rv-overview__run-id">#{r.id.slice(0, 8)}</span>
                  {runHealth !== null && (
                    <Badge variant={runHealth >= 85 ? 'success' : runHealth >= 65 ? 'warning' : 'error'}>
                      {runHealth}/100
                    </Badge>
                  )}
                  {diff && diff.summary !== 'No structural changes' && (
                    <span className="rv-overview__run-date" title={diff.summary}>{diff.summary}</span>
                  )}
                </div>
                <Button variant="ghost" size="sm" onClick={() => onOpenRun?.(r)}>
                  Open
                </Button>
              </div>
            )
          })}
        </div>
      )}

      <div className="rv-bento-snapshot__actions">
        <Button variant="primary" size="sm" onClick={() => onOpenLatestArchitecture?.(latestRun)}>
          Open Architecture
        </Button>
        {runCount > 0 && (
          <Button variant="secondary" size="sm" onClick={onViewRuns}>
            Run History ({runCount})
          </Button>
        )}
      </div>
    </section>
  )
}

export default SnapshotCard
