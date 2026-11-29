import React, { useState } from 'react'
import { compareRuns, getPreviousRun } from '../../utils/runComparison'
import GraphDiffModal from './GraphDiffModal'
import EvolutionModal from './EvolutionModal'

function formatDate(dateStr) {
  if (!dateStr) return 'Unknown'
  try {
    const date = new Date(dateStr)
    return date.toLocaleDateString([], {
      month: 'short',
      day: 'numeric'
    })
  } catch {
    return 'Unknown'
  }
}

export default function RunComparisonPanel({ runs, currentRun, selectedProject }) {
  const [showDetails, setShowDetails] = useState(false)
  const [showGraphDiff, setShowGraphDiff] = useState(false)
  const [showEvolution, setShowEvolution] = useState(false)

  if (!currentRun || !selectedProject) {
    return null
  }

  const previousRun = getPreviousRun(runs, currentRun.id, selectedProject.id)

  // First run - minimal compact state
  if (!previousRun) {
    return (
      <div style={{
        padding: '12px 16px',
        borderBottom: '1px solid var(--border-default)',
        background: 'var(--bg-surface)'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '14px' }}>📊</span>
            <span style={{
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--accent-default)'
            }}>
              First Run
            </span>
            <span style={{
              fontSize: '11px',
              color: 'var(--text-muted)'
            }}>
              Compare changes after next analysis
            </span>
          </div>
        </div>
      </div>
    )
  }

  const comparison = compareRuns(currentRun, previousRun)

  if (!comparison) {
    return (
      <div style={{
        padding: '12px 16px',
        borderBottom: '1px solid var(--border-default)',
        background: 'var(--bg-surface)'
      }}>
        <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
          Unable to compare runs
        </span>
      </div>
    )
  }

  const { fileChanges, metricChanges, cycleChanges } = comparison

  // Check what changed
  const hasFileChanges = fileChanges.added.length > 0 || fileChanges.removed.length > 0
  const hasComponentChanges = metricChanges.totalComponents !== 0
  const hasCycleChanges = cycleChanges.new.length > 0 || cycleChanges.resolved.length > 0

  // Build compact summary
  const summaries = []

  // Files summary
  if (hasFileChanges) {
    const parts = []
    if (fileChanges.added.length > 0) parts.push(`+${fileChanges.added.length}`)
    if (fileChanges.removed.length > 0) parts.push(`-${fileChanges.removed.length}`)
    summaries.push({
      label: 'Files',
      value: parts.join(' / '),
      color: fileChanges.added.length > fileChanges.removed.length ? 'var(--status-success)' : 'var(--status-error)'
    })
  }

  // Components summary
  if (hasComponentChanges) {
    const change = metricChanges.totalComponents
    summaries.push({
      label: 'Components',
      value: change > 0 ? `+${change}` : `${change}`,
      color: change > 0 ? 'var(--status-success)' : 'var(--status-error)'
    })
  }

  // Health score summary
  const healthChange = metricChanges.healthScore
  if (typeof healthChange === 'number' && healthChange !== 0) {
    summaries.push({
      label: 'Health',
      value: healthChange > 0 ? `+${healthChange}` : `${healthChange}`,
      color: healthChange > 0 ? 'var(--status-success)' : 'var(--status-error)'
    })
  }

  // Circular deps summary
  if (hasCycleChanges) {
    if (cycleChanges.new.length > 0) {
      summaries.push({
        label: 'Cycles',
        value: `${cycleChanges.new.length} new`,
        color: 'var(--status-error)'
      })
    } else if (cycleChanges.resolved.length > 0) {
      summaries.push({
        label: 'Cycles',
        value: `${cycleChanges.resolved.length} resolved`,
        color: 'var(--status-success)'
      })
    }
  }

  // No changes
  if (summaries.length === 0) {
    summaries.push({
      label: 'Changes',
      value: 'None',
      color: 'var(--text-secondary)'
    })
  }

  return (
    <div style={{
      borderBottom: '1px solid var(--border-default)',
      background: 'var(--bg-surface)'
    }}>
      {/* Compact header row */}
      <div style={{
        padding: '10px 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '8px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '13px' }}>📊</span>
          <span style={{
            fontSize: '11px',
            color: 'var(--text-muted)',
            marginRight: '8px'
          }}>
            vs {formatDate(comparison.previousRunDate)}
          </span>
          
          {/* Summary badges */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {summaries.map((s, i) => (
              <span key={i} style={{
                fontSize: '11px',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '4px',
                background: 'var(--bg-surface)',
                color: s.color,
                border: '1px solid var(--border-light)'
              }}>
                {s.label}: {s.value}
              </span>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={() => setShowEvolution(true)}
            data-testid="evolution-button"
            style={{
              fontSize: '11px',
              fontWeight: '600',
              color: 'var(--status-info)',
              background: 'var(--primary-muted)',
              border: '1px solid var(--color-primary-border)',
              cursor: 'pointer',
              padding: '4px 10px',
              borderRadius: '4px',
              transition: 'all 150ms'
            }}
            onMouseEnter={(e) => { e.target.style.background = 'var(--primary-muted)' }}
            onMouseLeave={(e) => { e.target.style.background = 'var(--primary-muted)' }}
          >
            ⏱ Evolution
          </button>
          <button
            onClick={() => setShowGraphDiff(true)}
            data-testid="graph-diff-button"
            style={{
              fontSize: '11px',
              fontWeight: '600',
              color: 'var(--accent-default)',
              background: 'var(--primary-muted)',
              border: '1px solid var(--color-primary-border)',
              cursor: 'pointer',
              padding: '4px 10px',
              borderRadius: '4px',
              transition: 'all 150ms'
            }}
            onMouseEnter={(e) => { e.target.style.background = 'var(--primary-muted)' }}
            onMouseLeave={(e) => { e.target.style.background = 'var(--primary-muted)' }}
          >
            ⚡ Graph Diff
          </button>
          <button
            onClick={() => setShowDetails(!showDetails)}
          style={{
            fontSize: '11px',
            color: 'var(--text-secondary)',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: '4px 8px',
            borderRadius: '4px',
            transition: 'color 150ms'
          }}
          onMouseEnter={(e) => e.target.style.color = 'var(--accent-default)'}
          onMouseLeave={(e) => e.target.style.color = 'var(--text-secondary)'}
        >
          {showDetails ? 'Hide details' : 'Show details'}
        </button>
        </div>
      </div>

      {/* Graph diff overlay */}
      {showGraphDiff && (
        <GraphDiffModal
          previousRun={previousRun}
          currentRun={currentRun}
          onClose={() => setShowGraphDiff(false)}
        />
      )}

      {/* Evolution overlay */}
      {showEvolution && (
        <EvolutionModal
          runs={runs.filter(r => r.projectId === selectedProject.id)}
          onClose={() => setShowEvolution(false)}
        />
      )}

      {/* Expanded details */}
      {showDetails && (
        <div style={{
          padding: '12px 16px',
          borderTop: '1px solid var(--border-default)',
          background: 'var(--bg-surface)'
        }}>
          {/* File changes */}
          {(fileChanges.added.length > 0 || fileChanges.removed.length > 0) && (
            <DetailSection>
              <DetailLabel>Files</DetailLabel>
              {fileChanges.added.length > 0 && (
                <DetailItem color="var(--status-success)">
                  +{fileChanges.added.length} added
                </DetailItem>
              )}
              {fileChanges.removed.length > 0 && (
                <DetailItem color="var(--status-error)">
                  -{fileChanges.removed.length} removed
                </DetailItem>
              )}
            </DetailSection>
          )}

          {/* Metrics */}
          {(metricChanges.totalComponents !== 0 ||
            metricChanges.totalHooks !== 0 ||
            metricChanges.totalContexts !== 0 ||
            typeof healthChange === 'number') && (
            <DetailSection>
              <DetailLabel>Structure</DetailLabel>
              {typeof healthChange === 'number' && (
                <DetailItem color={healthChange > 0 ? 'var(--status-success)' : 'var(--status-error)'}>
                  Health: {healthChange > 0 ? '+' : ''}{healthChange}
                </DetailItem>
              )}
              {metricChanges.totalComponents !== 0 && (
                <DetailItem color={metricChanges.totalComponents > 0 ? 'var(--status-success)' : 'var(--status-error)'}>
                  Components: {metricChanges.totalComponents > 0 ? '+' : ''}{metricChanges.totalComponents}
                </DetailItem>
              )}
              {metricChanges.totalHooks !== 0 && (
                <DetailItem color={metricChanges.totalHooks > 0 ? 'var(--status-success)' : 'var(--status-error)'}>
                  Hooks: {metricChanges.totalHooks > 0 ? '+' : ''}{metricChanges.totalHooks}
                </DetailItem>
              )}
            </DetailSection>
          )}

          {/* Cycles */}
          {(cycleChanges.new.length > 0 || cycleChanges.resolved.length > 0) && (
            <DetailSection>
              <DetailLabel>Circular Dependencies</DetailLabel>
              {cycleChanges.new.length > 0 && (
                <DetailItem color="var(--status-error)">
                  {cycleChanges.new.length} new cycle{cycleChanges.new.length > 1 ? 's' : ''}
                </DetailItem>
              )}
              {cycleChanges.resolved.length > 0 && (
                <DetailItem color="var(--status-success)">
                  {cycleChanges.resolved.length} resolved
                </DetailItem>
              )}
            </DetailSection>
          )}

          {/* No significant changes */}
          {!hasFileChanges && !hasComponentChanges && !hasCycleChanges && (
            <div style={{
              fontSize: '12px',
              color: 'var(--text-secondary)',
              textAlign: 'center',
              padding: '8px'
            }}>
              No significant changes detected
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function DetailSection({ children }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      marginBottom: '8px',
      ':last-child': { marginBottom: 0 }
    }}>
      {children}
    </div>
  )
}

function DetailLabel({ children }) {
  return (
    <span style={{
      fontSize: '11px',
      fontWeight: 600,
      color: 'var(--text-muted)',
      textTransform: 'uppercase',
      letterSpacing: '0.5px',
      minWidth: '80px'
    }}>
      {children}
    </span>
  )
}

function DetailItem({ children, color }) {
  return (
    <span style={{
      fontSize: '12px',
      color: color || 'var(--text-primary)'
    }}>
      {children}
    </span>
  )
}
