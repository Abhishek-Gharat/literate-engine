import React from 'react'
import { formatDate } from '../../utils/format.js'

/**
 * RunHistoryItem - Individual run item component using semantic <li> and <button>
 */
function RunHistoryItem({ run, isSelected, isDisabled, onSelect }) {
  // Defensive: ensure run has required fields
  const runId = run?.id || 'unknown'
  const createdAt = run?.createdAt || ''
  const stats = run?.stats || {}

  const formattedDate = formatDate(createdAt, { fallback: '' })
  const dateLabel =
    formattedDate && formattedDate !== 'Invalid date' ? formattedDate : 'Unknown date'

  const handleClick = () => {
    if (!isDisabled && runId !== 'unknown') {
      onSelect(runId)
    }
  }

  return (
    <li
      data-testid={`run-item-${runId}`}
      style={{
        listStyle: 'none',
        marginBottom: '6px'
      }}
    >
      <button
        type="button"
        onClick={handleClick}
        disabled={isDisabled}
        aria-current={isSelected ? 'true' : undefined}
        data-selected={isSelected ? 'true' : 'false'}
        style={{
          width: '100%',
          padding: '10px 12px',
          borderRadius: '6px',
          cursor: isDisabled ? 'not-allowed' : 'pointer',
          background: isSelected ? 'var(--primary-muted)' : 'var(--bg-surface)',
          border: isSelected ? '1px solid var(--color-primary-border)' : '1px solid var(--border-default)',
          opacity: isDisabled ? 0.5 : 1,
          transition: 'all 0.15s',
          outline: 'none',
          textAlign: 'left',
          color: 'var(--text-primary)',
          fontFamily: 'inherit',
          fontSize: 'inherit'
        }}
        onMouseEnter={e => {
          if (!isDisabled && !isSelected) {
            e.currentTarget.style.borderColor = 'var(--color-primary-border)'
          }
        }}
        onMouseLeave={e => {
          if (!isSelected) {
            e.currentTarget.style.borderColor = 'var(--border-default)'
          }
        }}
      >
        <div style={{
          fontSize: '11px',
          color: 'var(--text-muted)',
          marginBottom: '4px'
        }}>
          {dateLabel}
        </div>
        {stats && (stats.totalFiles > 0 || stats.totalComponents > 0) && (
          <div style={{
            display: 'flex',
            gap: '8px',
            fontSize: '11px',
            color: 'var(--text-muted)'
          }}>
            {stats.totalFiles > 0 && <span>{stats.totalFiles} files</span>}
            {stats.totalComponents > 0 && <span>{stats.totalComponents} comps</span>}
          </div>
        )}
        <div style={{
          fontSize: '11px',
          color: 'var(--text-primary)',
          marginTop: '6px',
          fontWeight: '500'
        }}>
          {isDisabled ? 'Loading...' : isSelected ? 'Selected ✓' : 'Click to load →'}
        </div>
      </button>
    </li>
  )
}

/**
 * RunHistoryList - Displays saved analysis runs with loading, empty, and error states
 */
export default function RunHistoryList({
  runs = [],
  selectedRunId = null,
  loading = false,
  error = null,
  onRetry,
  onSelectRun
}) {
  // Defensive: normalize runs to always be an array
  const runsArray = Array.isArray(runs) ? runs : []
  
  // Filter out invalid runs
  const validRuns = runsArray.filter(run => run && typeof run === 'object' && run.id)

  const handleRetryClick = () => {
    if (onRetry && typeof onRetry === 'function') {
      onRetry()
    }
  }

  const handleSelectRun = (runId) => {
    if (onSelectRun && typeof onSelectRun === 'function' && runId) {
      onSelectRun(runId)
    }
  }

  // Loading state
  if (loading) {
    return (
      <div data-testid="run-history-loading" style={{ padding: '40px 20px', textAlign: 'center' }}>
        <div style={{ color: 'var(--text-muted)', marginBottom: '12px' }}>
          <span style={{ fontSize: '24px' }}>⏳</span>
        </div>
        <div style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
          Loading runs...
        </div>
      </div>
    )
  }

  // Error state
  if (error) {
    const errorMessage = typeof error === 'string' ? error : error?.message || 'Failed to load runs'
    return (
      <div data-testid="run-history-error" style={{ padding: '20px', textAlign: 'center' }}>
        <div style={{ color: 'var(--status-error)', marginBottom: '12px', fontSize: '24px' }}>⚠️</div>
        <div style={{ color: 'var(--status-error)', fontSize: '13px', marginBottom: '12px' }}>
          {errorMessage}
        </div>
        <button
          type="button"
          onClick={handleRetryClick}
          disabled={loading}
          data-testid="run-history-retry-button"
          style={{
            padding: '6px 12px',
            background: 'transparent',
            border: '1px solid var(--border-light)',
            borderRadius: '6px',
            color: 'var(--text-primary)',
            cursor: loading ? 'not-allowed' : 'pointer',
            fontSize: '12px'
          }}
        >
          Retry
        </button>
      </div>
    )
  }

  // Empty state
  if (validRuns.length === 0) {
    return (
      <div
        data-testid="run-history-empty"
        style={{
          padding: '60px 20px',
          textAlign: 'center'
        }}
      >
        <div style={{ fontSize: '32px', marginBottom: '12px' }}>📭</div>
        <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '8px' }}>
          No Runs Yet
        </div>
        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          Analyze files to save your first run
        </div>
      </div>
    )
  }

  // Populated state - semantic list
  return (
    <ul
      data-testid="run-history-list"
      role="list"
      style={{
        padding: '8px',
        margin: 0,
        listStyle: 'none'
      }}
    >
      {validRuns.map(run => (
        <RunHistoryItem
          key={run.id}
          run={run}
          isSelected={selectedRunId === run.id}
          isDisabled={loading}
          onSelect={handleSelectRun}
        />
      ))}
    </ul>
  )
}
