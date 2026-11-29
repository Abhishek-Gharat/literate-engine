import React from 'react'

/**
 * RunDetailSnapshot - Snapshot status section
 * 
 * @param {Object} props
 * @param {boolean} props.hasSnapshot - Whether snapshot exists
 */
export default function RunDetailSnapshot({ hasSnapshot }) {
  return (
    <div style={{ marginBottom: '20px' }}>
      <div
        style={{
          fontSize: '11px',
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
          marginBottom: '8px'
        }}
      >
        Snapshot
      </div>
      <div
        data-testid="run-detail-snapshot"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '12px',
          background: hasSnapshot ? 'var(--primary-muted)' : 'var(--bg-hover)',
          borderRadius: '8px',
          border: hasSnapshot ? '1px solid var(--color-primary-border)' : '1px solid var(--border-default)'
        }}
      >
        <span style={{
          width: '24px',
          height: '24px',
          borderRadius: '50%',
          background: hasSnapshot ? 'var(--status-success)' : 'var(--border-medium)',
          color: 'var(--bg-surface)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '12px'
        }}>{hasSnapshot ? '✓' : '—'}</span>
        <span
          style={{
            fontSize: '13px',
            color: hasSnapshot ? 'var(--status-success)' : 'var(--text-secondary)',
            fontWeight: '500'
          }}
        >
          {hasSnapshot ? 'Available' : 'No snapshot'}
        </span>
      </div>
    </div>
  )
}
