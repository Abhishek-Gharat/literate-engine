import React from 'react'

/**
 * RunDetailActionHint - Action hint section
 */
export default function RunDetailActionHint() {
  return (
    <div
      data-testid="run-detail-action-hint"
      style={{
        padding: '16px',
        background: 'var(--primary-muted)',
        borderRadius: '8px',
        border: '1px solid var(--color-primary-border)',
        textAlign: 'center'
      }}
    >
      <div style={{ fontSize: '13px', color: 'var(--accent-default)', fontWeight: '500', marginBottom: '4px' }}>
        Click "View Graph" to open visualization
      </div>
      <div style={{ fontSize: '12px', color: 'var(--accent-default)' }}>
        Explore the component dependency graph
      </div>
    </div>
  )
}
