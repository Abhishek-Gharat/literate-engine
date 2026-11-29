import React from 'react'

/**
 * RunDetailSummary - Analysis summary section
 * 
 * @param {Object} props
 * @param {Object} props.stats - Run statistics
 * @param {boolean} props.hasSnapshot - Whether snapshot exists
 * @param {string} props.insight - Generated insight text
 */
export default function RunDetailSummary({ stats, hasSnapshot, insight }) {
  const totalFiles = stats?.totalFiles || 0
  const totalComponents = stats?.totalComponents || 0

  return (
    <div style={{ marginBottom: '24px' }}>
      <div
        style={{
          fontSize: '11px',
          color: 'var(--accent-default)',
          fontWeight: '600',
          textTransform: 'uppercase',
          letterSpacing: '1px',
          marginBottom: '12px'
        }}
      >
        Analysis Summary
      </div>
      <div
        data-testid="run-detail-summary"
        style={{
          padding: '16px',
          background: 'var(--bg-card)',
          borderRadius: '8px',
          border: '1px solid var(--border-default)'
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '12px',
            marginBottom: '12px'
          }}
        >
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '2px' }}>Files</div>
            <div style={{ fontSize: '18px', color: 'var(--text-primary)', fontWeight: '600' }}>{totalFiles}</div>
          </div>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '2px' }}>Components</div>
            <div style={{ fontSize: '18px', color: 'var(--text-primary)', fontWeight: '600' }}>{totalComponents}</div>
          </div>
        </div>
        <div
          style={{
            padding: '8px 12px',
            background: hasSnapshot ? 'var(--primary-muted)' : 'var(--bg-hover)',
            borderRadius: '6px',
            border: hasSnapshot ? '1px solid var(--color-primary-border)' : '1px solid var(--border-default)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            marginBottom: '10px'
          }}
        >
          <span style={{ fontSize: '10px', color: hasSnapshot ? 'var(--status-success)' : 'var(--text-secondary)' }}>
            {hasSnapshot ? '✓ Snapshot ready' : '— No snapshot'}
          </span>
        </div>
        <div style={{ fontSize: '13px', color: 'var(--accent-default)', fontWeight: '500' }}>
          {insight}
        </div>
      </div>
    </div>
  )
}
