import React from 'react'
import { computeHealthScore, scoreToGrade, getHealthColor } from '../../utils/healthScore'
import { prioritizeIssues } from '../../utils/issuePrioritizer'
import { diffRuns } from '../../utils/runDiff'
import { Button, Badge } from '../ui'
import OverviewLayout from './OverviewLayout.jsx'
import ArchitectureHealthCard from './cards/ArchitectureHealthCard.jsx'
import MetricCard from './cards/MetricCard.jsx'
import PriorityFindingsCard from './cards/PriorityFindingsCard.jsx'
import HealthBreakdownCard from './cards/HealthBreakdownCard.jsx'
import SnapshotCard from './cards/SnapshotCard.jsx'
import './overview.css'

/**
 * ProjectOverview - Bento Grid Project Home
 *
 * Preserves all existing repository scoring, issue prioritization, and run-diff logic
 * while delegating structural layout to OverviewLayout and modular Bento cards.
 */
function ProjectOverviewContent({
  project,
  runs = [],
  selectedRun = null,
  onOpenLatestArchitecture,
  onStartNewAnalysis,
  onViewRuns,
  onViewIssues,
  onOpenRun,
  onTryDemo,
}) {
  const latestRun = selectedRun || (runs.length > 0 ? runs[0] : null)
  const isViewingHistorical = Boolean(selectedRun && runs[0] && selectedRun.id !== runs[0].id)
  const runCount = runs.length

  const healthInfo = React.useMemo(() => {
    if (!latestRun) return null

    const stats = latestRun.stats || {}
    let score = typeof stats.healthScore === 'number' ? stats.healthScore : null
    let grade = stats.healthGrade || null
    let cyclesCount = typeof stats.cyclesFound === 'number' ? Math.round(stats.cyclesFound) : 0
    let breakdown = []

    const snapshot = latestRun.snapshot
    if (snapshot?.nodes) {
      try {
        const nodes = snapshot.nodes || []
        const cyclicEdges = snapshot.cyclicEdges || []
        const unresolvedImports = typeof stats.unresolvedImports === 'number'
          ? stats.unresolvedImports
          : (latestRun.unresolvedImports?.length || 0)
        const res = computeHealthScore({
          nodes,
          cyclicEdges,
          unresolvedImports,
          deadExportCount: typeof stats.deadExports === 'number' ? stats.deadExports : 0,
        })
        if (res && typeof res.score === 'number') {
          score = res.score
          grade = res.grade || scoreToGrade(res.score)
          const cyclesSignal = (res.breakdown || []).find((b) => b.id === 'cycles')
          cyclesCount = Number(cyclesSignal?.value) || 0
          breakdown = res.breakdown || []
        }
      } catch {
        // Keep the stats-derived values
      }
    }

    if (score === null) return null

    return {
      score,
      grade: grade || scoreToGrade(score),
      color: getHealthColor(score),
      cyclesCount,
      breakdown,
    }
  }, [latestRun])

  const topIssues = React.useMemo(() => {
    const empty = { critical: 0, high: 0, medium: 0, low: 0, total: 0, list: [] }
    if (!latestRun) return empty
    try {
      const nodes = latestRun.snapshot?.nodes || []
      const edges = latestRun.snapshot?.edges || []
      const cyclicEdges = latestRun.snapshot?.cyclicEdges || []
      const { counts, issues } = prioritizeIssues({
        nodes,
        edges,
        cyclicEdges,
        stats: latestRun.stats || {},
      })
      const list = (issues || []).toSorted((a, b) => (b.priorityScore || 0) - (a.priorityScore || 0))
      return { ...counts, list }
    } catch {
      return empty
    }
  }, [latestRun])

  const formatDate = (isoString) => {
    if (!isoString) return ''
    try {
      const d = new Date(isoString)
      return d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return isoString
    }
  }

  const healthSparkline = React.useMemo(() => (
    runs
      .slice(0, 8)
      .reverse()
      .map((r) => {
        const nodes = r.snapshot?.nodes || []
        const cyclicEdges = r.snapshot?.cyclicEdges || []
        const unresolvedImports = (r.unresolvedImports || []).length
        const res = computeHealthScore({ nodes, cyclicEdges, unresolvedImports })
        return typeof res?.score === 'number' ? res.score : null
      })
      .filter((s) => s !== null)
  ), [runs])

  const runDiffs = React.useMemo(() => {
    const diffs = {}
    for (let i = 1; i < runs.length; i++) {
      const d = diffRuns(runs[i], runs[i - 1])
      if (d) diffs[runs[i - 1].id] = d
    }
    return diffs
  }, [runs])

  const getRunHealth = (r) => {
    const nodes = r.snapshot?.nodes || []
    const cyclicEdges = r.snapshot?.cyclicEdges || []
    const res = computeHealthScore({ nodes, cyclicEdges, unresolvedImports: (r.unresolvedImports || []).length })
    return res?.score ?? null
  }

  const headerCard = (
    <header className="rv-bento-card rv-bento-header">
      <div className="rv-bento-header__top">
        <div style={{ minWidth: 0 }}>
          <div className="rv-bento-header__title-row">
            <h1 className="rv-overview__title">{project.name}</h1>
            {project._demo && <Badge variant="primary">Demo project</Badge>}
          </div>
          <p className="rv-overview__description">
            {project.description || 'React application architecture repository.'}
          </p>
        </div>

        <div className="rv-bento-header__actions">
          {latestRun && (
            <Button variant="primary" size="md" onClick={() => onOpenLatestArchitecture?.(latestRun)}>
              Open Architecture Workspace
            </Button>
          )}
          <Button variant={latestRun ? 'secondary' : 'primary'} size="md" onClick={onStartNewAnalysis}>
            Start New Analysis
          </Button>
          {runCount > 0 && (
            <Button variant="ghost" size="md" onClick={onViewRuns}>
              Runs History ({runCount})
            </Button>
          )}
        </div>
      </div>

      <div className="rv-overview__meta">
        <div>
          <strong className="rv-overview__meta-label">Total Analyses:</strong> {runCount} {runCount === 1 ? 'run' : 'runs'}
        </div>
        {formatDate(project.created_at) && (
          <div>
            <strong className="rv-overview__meta-label">Created:</strong> {formatDate(project.created_at)}
          </div>
        )}
        {formatDate(project.updated_at) && (
          <div>
            <strong className="rv-overview__meta-label">Updated:</strong> {formatDate(project.updated_at)}
          </div>
        )}
        {project.id && !project._demo && (
          <div className="rv-overview__id">ID: {project.id.slice(0, 8)}...</div>
        )}
      </div>
    </header>
  )

  if (!latestRun) {
    return (
      <OverviewLayout
        header={headerCard}
        empty={
          <div className="rv-overview__empty">
            <h2 className="rv-overview__empty-title">No analyses yet for {project.name}</h2>
            <p className="rv-overview__empty-copy">
              Analyze your project&apos;s React code to generate its first interactive dependency DAG, component tree, and architectural health metrics.
            </p>
            <div style={{ display: 'flex', gap: '10px', marginTop: '4px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <Button variant="primary" size="md" onClick={onStartNewAnalysis}>
                Start New Analysis
              </Button>
              {onTryDemo && (
                <Button variant="secondary" size="md" onClick={onTryDemo}>
                  Explore Demo Sandbox
                </Button>
              )}
            </div>
          </div>
        }
      />
    )
  }

  return (
    <OverviewLayout
      header={headerCard}
      health={
        <ArchitectureHealthCard
          healthInfo={healthInfo}
          issueCount={topIssues.total}
          onViewIssues={onViewIssues}
        />
      }
      metrics={
        <>
          <MetricCard
            className="rv-bento-metric--files"
            label="Files Analyzed"
            value={latestRun.stats?.totalFiles ?? latestRun.snapshot?.nodes?.length ?? 0}
            hint="source files parsed"
          />
          <MetricCard
            className="rv-bento-metric--components"
            label="Components"
            value={latestRun.stats?.totalComponents ?? 0}
            tone="success"
            hint={`${latestRun.stats?.totalHooks ?? 0} hooks · ${latestRun.stats?.totalPages ?? 0} pages`}
          />
          <MetricCard
            className="rv-bento-metric--deps"
            label="Dependencies"
            value={latestRun.stats?.totalEdges ?? latestRun.snapshot?.edges?.length ?? 0}
            tone="info"
            hint={`${latestRun.stats?.cyclesFound ?? 0} circular · ${latestRun.stats?.unresolvedImports ?? 0} unresolved`}
          />
        </>
      }
      findings={<PriorityFindingsCard topIssues={topIssues} onViewIssues={onViewIssues} />}
      breakdown={<HealthBreakdownCard healthInfo={healthInfo} />}
      snapshot={
        <SnapshotCard
          latestRun={latestRun}
          isViewingHistorical={isViewingHistorical}
          runs={runs}
          runCount={runCount}
          healthSparkline={healthSparkline}
          runDiffs={runDiffs}
          formatDate={formatDate}
          getRunHealth={getRunHealth}
          onOpenLatestArchitecture={onOpenLatestArchitecture}
          onViewRuns={onViewRuns}
          onOpenRun={onOpenRun}
        />
      }
    />
  )
}

/**
 * Wrapper — keeps the "no project" early return out of the component that
 * calls hooks. Returning early before `useMemo` would change the hook order
 * between renders and crash React when a project is selected or cleared.
 */
export default function ProjectOverview(props) {
  const { project, onTryDemo } = props

  if (!project) {
    return (
      <div className="rv-overview rv-overview--empty">
        <h2 className="rv-overview__empty-title">No Project Selected</h2>
        <p className="rv-overview__empty-copy">
          Select an existing project from the dropdown in the header, or create a new project to get started.
        </p>
        {onTryDemo && (
          <Button variant="primary" size="md" onClick={onTryDemo} style={{ marginTop: 12 }}>
            Explore ShopApp Demo
          </Button>
        )}
      </div>
    )
  }

  return <ProjectOverviewContent {...props} />
}
