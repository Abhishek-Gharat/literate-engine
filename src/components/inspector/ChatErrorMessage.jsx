import React from 'react'

export default function ChatErrorMessage({ error, onRetry }) {
  return (
    <div role="alert" style={{
      padding: '10px 12px',
      background: 'var(--bg-surface)',
      border: '1px solid var(--border-light)',
      borderRadius: '8px',
      color: 'var(--status-error)',
      fontSize: '12px'
    }}>
      <span>{error}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          data-testid="ai-error-retry"
          style={{ marginLeft: 10, border: '1px solid var(--border-default)', borderRadius: 6, background: 'transparent', color: 'var(--accent-default)', fontSize: 10, padding: '3px 8px', cursor: 'pointer' }}
        >Retry</button>
      )}
    </div>
  )
}
