import { Badge } from '../../ui'

/**
 * Detailed Bento card showing deterministic health factors, counts, and penalties.
 */
export function HealthBreakdownCard({ healthInfo }) {
  const breakdown = healthInfo?.breakdown || []
  const maxPenalty = Math.max(1, ...breakdown.map((b) => Math.max(0, Number(b.penalty) || 0)))

  return (
    <section className="rv-bento-card rv-bento-breakdown" aria-label="Health breakdown">
      <div className="rv-bento-card__head">
        <div>
          <span className="rv-bento-eyebrow">Health Breakdown</span>
          <p className="rv-overview__meta-note" style={{ margin: '2px 0 0' }}>
            Base 100 · penalties deducted deterministically
          </p>
        </div>
        {healthInfo && (
          <span className="rv-overview__section-score">{healthInfo.score}/100</span>
        )}
      </div>

      {breakdown.length > 0 ? (
        <div className="rv-breakdown">
          {breakdown.map((item) => {
            const penalty = Math.max(0, Number(item.penalty) || 0)
            const variant = item.status === 'good' ? 'success' : item.status === 'warn' ? 'warning' : 'error'
            const statusColor = item.status === 'good'
              ? 'var(--color-status-success)'
              : item.status === 'warn'
                ? 'var(--color-status-warning)'
                : 'var(--color-status-error)'
            return (
              <div key={item.id} className="rv-signal">
                <div className="rv-signal__top">
                  <span className="rv-overview__signal-label">{item.label}</span>
                  <span className="rv-signal__right">
                    {penalty > 0 && (
                      <span className="rv-overview__penalty" style={{ color: statusColor }}>
                        −{penalty} pts
                      </span>
                    )}
                    <Badge variant={variant}>{item.status.toUpperCase()}</Badge>
                  </span>
                </div>

                <div className="rv-meter">
                  <div
                    className="rv-meter__fill"
                    style={{
                      width: penalty > 0 ? `${Math.round((penalty / maxPenalty) * 100)}%` : '0%',
                      background: penalty > 0 ? statusColor : 'var(--color-border-subtle)',
                    }}
                  />
                </div>

                <div className="rv-overview__signal-detail">
                  <strong className="rv-overview__signal-value">{item.value}</strong>
                  {' · '}{item.detail}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <p className="rv-overview__meta-note">
          Health breakdown factors are computed when a snapshot with AST node metrics is available.
        </p>
      )}
    </section>
  )
}

export default HealthBreakdownCard
