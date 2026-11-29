import React, { useMemo } from 'react'
import { computeHealthScore, getHealthColor } from '../../utils/healthScore.js'

const STATUS_COLORS = {
  good: 'var(--status-success)',
  warn: 'var(--status-warning)',
  bad: 'var(--status-error)'
}

/**
 * RunDetailHealth - Architecture health score section with per-metric breakdown
 *
 * @param {Object} props
 * @param {Object|null} props.run - Run object (uses snapshot when available, cached stats otherwise)
 */
export default function RunDetailHealth({ run }) {
  const health = useMemo(() => {
    const snapshot = run?.snapshot || {}
    const stats = run?.stats || {}
    const nodes = snapshot.nodes || []

    if (nodes.length > 0) {
      const unresolvedImports = typeof stats.unresolvedImports === 'number'
        ? stats.unresolvedImports
        : (run?.unresolvedImports || []).length
      const computed = computeHealthScore({
        nodes,
        cyclicEdges: snapshot.cyclicEdges || [],
        unresolvedImports,
        deadExportCount: typeof stats.deadExports === 'number' ? stats.deadExports : 0,
      })
      if (computed.score !== null) return computed
    }

    if (typeof stats.healthScore === 'number') {
      return {
        score: stats.healthScore,
        grade: stats.healthGrade || null,
        breakdown: [],
        metrics: {}
      }
    }

    return null
  }, [run])

  if (!health) return null

  const color = getHealthColor(health.score)

  return (
    <div style={{ marginBottom: '24px' }}>
      <div
        style={{
          fontSize: '11px',
          color: 'var(--text-muted)',
          fontWeight: '600',
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
          marginBottom: '12px'
        }}
      >
        Architecture Health
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '16px',
          padding: '14px',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-light)',
          borderRadius: '8px',
          marginBottom: health.breakdown.length > 0 ? '12px' : 0
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
          <span style={{ fontSize: '30px', fontWeight: '700', color, lineHeight: 1 }}>
            {health.score}
          </span>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>/ 100</span>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              height: '6px',
              borderRadius: '999px',
              background: 'var(--bg-hover)',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${Math.max(2, Math.min(100, health.score))}%`,
                background: color,
                borderRadius: '999px',
                transition: 'width 400ms ease'
              }}
            />
          </div>
        </div>
        {health.grade && (
          <span
            style={{
              fontSize: '13px',
              fontWeight: '700',
              padding: '4px 10px',
              borderRadius: '6px',
              color,
              border: '1px solid var(--border-light)',
              background: 'var(--primary-muted)'
            }}
          >
            {health.grade}
          </span>
        )}
      </div>

      {health.breakdown.map((item) => (
        <div
          key={item.id}
          title={item.detail}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '7px 2px',
            borderBottom: '1px solid var(--border-default)',
            fontSize: '12px'
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-primary)' }}>
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: STATUS_COLORS[item.status] || 'var(--text-secondary)',
                flexShrink: 0
              }}
            />
            {item.label}
          </span>
          <span style={{ fontFamily: 'monospace', color: 'var(--text-primary)' }}>{item.value}</span>
        </div>
      ))}
    </div>
  )
}
