import React, { useMemo } from 'react'
import { getRerenderRisks } from '../../utils/rerenderRisk.js'

/**
 * RunDetailRisks - React re-render risk section: most-consumed contexts and
 * widely-used components that are not memoized.
 *
 * @param {Object} props
 * @param {Object|null} props.run - Run whose snapshot nodes carry signals
 */
export default function RunDetailRisks({ run }) {
  const risks = useMemo(() => {
    const snapshot = run?.snapshot || {}
    const nodes = snapshot.nodes || []
    if (nodes.length === 0) return null
    return getRerenderRisks(nodes)
  }, [run])

  if (!risks || (risks.contexts.length === 0 && risks.wideUnmemoized.length === 0)) {
    return null
  }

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
        Re-render Risks
      </div>

      {risks.contexts.map((context) => (
        <div
          key={context.name}
          title={`Consumed in: ${context.files.join(', ')}`}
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
            <span style={{
              width: '7px', height: '7px', borderRadius: '50%',
              background: context.consumers >= 5 ? 'var(--accent-default)' : 'var(--accent-bright)',
              flexShrink: 0
            }} />
            <code style={{ fontFamily: "'JetBrains Mono', monospace" }}>{context.name}</code>
            <span style={{ color: 'var(--text-muted)' }}>context</span>
          </span>
          <span style={{ fontFamily: 'monospace', color: 'var(--accent-default)' }}>
            {context.consumers} consumers
          </span>
        </div>
      ))}

      {risks.wideUnmemoized.map((entry) => (
        <div
          key={entry.id}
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
            <span style={{
              width: '7px', height: '7px', borderRadius: '50%',
              background: 'var(--status-warning)', flexShrink: 0
            }} />
            <code style={{ fontFamily: "'JetBrains Mono', monospace" }}>{entry.id}</code>
            <span style={{ color: 'var(--text-muted)' }}>unmemoized</span>
          </span>
          <span style={{ fontFamily: 'monospace', color: 'var(--status-warning)' }}>
            used by {entry.fanIn}
          </span>
        </div>
      ))}
    </div>
  )
}
