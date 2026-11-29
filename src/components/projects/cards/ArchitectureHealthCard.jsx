import { Button } from '../../ui'

const RING_RADIUS = 44
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

/**
 * Prominent dark focal Bento card displaying the deterministic Architecture Health
 * score, circular progress ring, grade, and cycle summary.
 */
export function ArchitectureHealthCard({ healthInfo, issueCount = 0, onViewIssues }) {
  const score = healthInfo ? Math.max(0, Math.min(100, Number(healthInfo.score) || 0)) : null
  const dashOffset = score !== null ? RING_CIRCUMFERENCE * (1 - score / 100) : RING_CIRCUMFERENCE
  const ringColor = score === null
    ? '#4D6478'
    : score >= 85
      ? '#5EEAD4'
      : score >= 65
        ? '#FBBF24'
        : '#F87171'

  return (
    <section className="rv-bento-card rv-bento-health" aria-label="Architecture Health">
      <div className="rv-bento-card__head">
        <span className="rv-bento-eyebrow rv-bento-eyebrow--inverse">Architecture Health</span>
        {healthInfo && (
          <span className="rv-bento-health-pill" style={{ color: ringColor, borderColor: `${ringColor}55` }}>
            Grade {healthInfo.grade}
          </span>
        )}
      </div>

      {healthInfo ? (
        <>
          <div className="rv-bento-health-ring-wrap">
            <svg className="rv-bento-health-ring" width="116" height="116" viewBox="0 0 116 116" aria-hidden="true">
              <circle
                cx="58"
                cy="58"
                r={RING_RADIUS}
                fill="none"
                stroke="rgba(241, 245, 249, 0.14)"
                strokeWidth="9"
              />
              <circle
                cx="58"
                cy="58"
                r={RING_RADIUS}
                fill="none"
                stroke={ringColor}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 58 58)"
              />
            </svg>
            <div className="rv-bento-health-center">
              <strong className="rv-bento-health-grade" style={{ color: ringColor }}>{healthInfo.grade}</strong>
              <span className="rv-bento-health-score">{healthInfo.score}/100</span>
            </div>
          </div>

          <div className="rv-bento-health-body">
            <p className="rv-bento-health-summary">
              {healthInfo.cyclesCount === 0
                ? 'Clean DAG — no import cycles detected in this snapshot.'
                : `${healthInfo.cyclesCount} import cycle${healthInfo.cyclesCount === 1 ? '' : 's'} detected in dependency graph.`}
            </p>
            <span className="rv-bento-health-note">
              Deterministic static score from base 100 minus cycle, unresolved-import, and dead-export penalties.
            </span>
          </div>

          {onViewIssues && (
            <div className="rv-bento-health-footer">
              <Button variant="secondary" size="sm" className="rv-bento-health-btn" onClick={onViewIssues}>
                Inspect Issues ({issueCount})
              </Button>
            </div>
          )}
        </>
      ) : (
        <div className="rv-bento-health-body">
          <strong className="rv-bento-health-grade" style={{ color: '#F1F5F9' }}>Ready</strong>
          <p className="rv-bento-health-summary">No snapshot loaded yet.</p>
        </div>
      )}
    </section>
  )
}

export default ArchitectureHealthCard
