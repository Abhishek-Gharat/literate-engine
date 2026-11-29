import { Badge } from '../../ui'

const SEVERITY_VARIANT = {
  critical: 'error',
  high: 'warning',
  medium: 'warning',
  low: 'primary',
}

/**
 * Wider actionable Bento card displaying highest-priority repository findings.
 */
export function PriorityFindingsCard({ topIssues, onViewIssues }) {
  const list = topIssues?.list || []

  return (
    <section className="rv-bento-card rv-bento-findings" aria-label="Top issues">
      <div className="rv-bento-card__head">
        <span className="rv-bento-eyebrow">Priority Findings</span>
        <div className="rv-bento-chip-row">
          {topIssues.critical > 0 && <Badge variant="error">{topIssues.critical} Critical</Badge>}
          {topIssues.high > 0 && <Badge variant="warning">{topIssues.high} High</Badge>}
          {topIssues.medium > 0 && <Badge variant="warning">{topIssues.medium} Medium</Badge>}
          {topIssues.low > 0 && <Badge variant="primary">{topIssues.low} Low</Badge>}
          <span className="rv-bento-count">{topIssues.total} total</span>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="rv-overview__notice">
          No issues found — the architecture is clean.
        </div>
      ) : (
        <div className="rv-overview__issue-list">
          {list.slice(0, 4).map((issue) => (
            <button
              key={issue.id}
              type="button"
              className="rv-issue"
              onClick={onViewIssues}
              title={issue.reason || issue.title}
            >
              <Badge variant={SEVERITY_VARIANT[issue.severity] || 'primary'}>
                {(issue.severity || 'low').toUpperCase()}
              </Badge>
              <span className="rv-issue__content">
                <span className="rv-issue__title">{issue.title}</span>
                <span className="rv-issue__meta">
                  {issue.category}
                  {issue.affectedCount ? ` · ${issue.affectedCount} module${issue.affectedCount === 1 ? '' : 's'} affected` : ''}
                </span>
              </span>
              <span className="rv-overview__issue-open">Open →</span>
            </button>
          ))}
          {list.length > 4 && (
            <button type="button" className="rv-link" style={{ alignSelf: 'flex-start' }} onClick={onViewIssues}>
              View all {topIssues.total} issues →
            </button>
          )}
        </div>
      )}
    </section>
  )
}

export default PriorityFindingsCard
