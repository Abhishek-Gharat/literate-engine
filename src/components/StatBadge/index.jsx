import React from 'react'
import { COLORS, TYPOGRAPHY } from '../../styles/constants.js'

/**
 * StatBadge - Displays an elevated statistics chip with icon, color indicator, and label
 */
export default function StatBadge({ label, color, icon, isWarning }) {
  return (
    <span
      style={{
        padding: '4px 11px',
        background: 'var(--primary-muted)',
        border: '1px solid var(--border-light)',
        borderRadius: '999px',
        fontSize: '11.5px',
        color: color,
        fontWeight: '600',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        transition: 'all 0.15s ease',
        userSelect: 'none',
      }}
    >
      <span
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          background: color,
          boxShadow: 'none',
          display: 'inline-block',
          animation: isWarning ? 'pulseGlow 1.5s ease-in-out infinite' : 'none',
        }}
      />
      {icon && <span style={{ fontSize: '12px' }}>{icon}</span>}
      <span style={{ letterSpacing: '0.2px' }}>{label}</span>
    </span>
  )
}

/**
 * StatBadgeList - Displays multiple stat badges in a row
 */
export function StatBadgeList({ items, gap = '8px' }) {
  return (
    <div style={{ display: 'flex', gap, alignItems: 'center', flexWrap: 'wrap' }}>
      {items.map((item, index) => (
        <StatBadge
          key={index}
          label={item.label}
          color={item.color}
          icon={item.icon}
          isWarning={item.isWarning}
        />
      ))}
    </div>
  )
}

/**
 * StatsDisplay - Renders analysis stats as badges
 */
function StatsDisplay({ stats }) {
  if (!stats) return null

  const items = [
    { label: `${stats.totalFiles} files`, color: 'var(--status-info)' },
    { label: `${stats.totalComponents} components`, color: 'var(--status-success)' },
    { label: `${stats.totalHooks} hooks`, color: 'var(--status-error)' },
    stats.cyclesFound > 0
      ? {
          label: `${stats.cyclesFound} cycle${stats.cyclesFound === 1 ? '' : 's'}`,
          color: 'var(--status-error)',
          icon: '⚠',
          isWarning: true,
        }
      : {
          label: 'Clean DAG',
          color: 'var(--status-success)',
          icon: '✓',
        },
  ]

  return <StatBadgeList items={items} />
}

export { StatsDisplay }
