import React from 'react'

function formatRunDate(value) {
  if (!value) return 'Unknown date'

  try {
    const date = new Date(value)
    return date.toLocaleString([], {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    })
  } catch {
    return 'Unknown date'
  }
}

function getRunStats(run) {
  const stats = run?.stats || {}
  const snapshot = run?.snapshot || {}

  const totalFiles =
    stats.totalFiles ??
    snapshot.totalFiles ??
    snapshot.stats?.totalFiles ??
    0

  const totalComponents =
    stats.totalComponents ??
    snapshot.totalComponents ??
    snapshot.stats?.totalComponents ??
    0

  return { totalFiles, totalComponents }
}

export default function RunHistoryList({
  runs = [],
  selectedRunId,
  loading,
  error,
  onRetry,
  onSelectRun
}) {
  if (loading) {
    return (
      <div data-testid="run-history-loading" style={{ padding: '14px' }}>
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            style={{
              padding: '14px 16px',
              borderBottom: item !== 3 ? '1px solid var(--border-default)' : 'none',
              background: 'var(--bg-surface)'
            }}
          >
            <div
              style={{
                height: '12px',
                width: '42%',
                borderRadius: '6px',
                background: 'var(--bg-hover)',
                marginBottom: '10px'
              }}
            />
            <div
              style={{
                height: '10px',
                width: '60%',
                borderRadius: '6px',
                background: 'var(--bg-hover)'
              }}
            />
          </div>
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <div
        data-testid="run-history-error"
        style={{
          margin: '14px',
          padding: '18px',
          borderRadius: '12px',
          border: '1px solid var(--border-light)',
          background: 'var(--bg-surface)'
        }}
      >
        <div
          style={{
            fontSize: '14px',
            fontWeight: 700,
            color: 'var(--text-primary)',
            marginBottom: '6px'
          }}
        >
          Couldn’t load runs
        </div>
        <div
          style={{
            fontSize: '12px',
            lineHeight: 1.6,
            color: 'var(--status-error)',
            marginBottom: '12px'
          }}
        >
          {error}
        </div>
        <button
          onClick={onRetry}
          data-testid="run-history-retry-button"
          style={{
            padding: '8px 12px',
            borderRadius: '8px',
            border: '1px solid var(--border-light)',
            background: 'var(--bg-hover)',
            color: 'var(--status-error)',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          Retry
        </button>
      </div>
    )
  }

  if (!runs.length) {
    return (
      <div
        data-testid="run-history-empty"
        style={{
          margin: '14px',
          padding: '28px 18px',
          borderRadius: '12px',
          border: '1px dashed var(--border-light)',
          background: 'var(--bg-surface)',
          textAlign: 'center'
        }}
      >
        <div style={{ fontSize: '24px', marginBottom: '10px' }}>🕘</div>
        <div
          style={{
            fontSize: '14px',
            fontWeight: 700,
            color: 'var(--text-primary)',
            marginBottom: '6px'
          }}
        >
          No saved runs yet
        </div>
        <div
          style={{
            fontSize: '12px',
            color: 'var(--text-secondary)',
            lineHeight: 1.6,
            maxWidth: '240px',
            margin: '0 auto'
          }}
        >
          Run an analysis to save a reusable architecture snapshot for this project.
        </div>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {runs.map((run, index) => {
        const isSelected = run.id === selectedRunId
        const { totalFiles, totalComponents } = getRunStats(run)

        return (
          <button
            key={run.id}
            onClick={() => onSelectRun?.(run)}
            data-testid={`run-item-${run.id}`}
            style={{
              width: '100%',
              textAlign: 'left',
              padding: '14px 16px',
              background: isSelected ? 'var(--primary-muted)' : 'var(--bg-surface)',
              border: 'none',
              borderBottom:
                index !== runs.length - 1 ? '1px solid var(--border-default)' : 'none',
              cursor: 'pointer',
              transition: 'all 150ms ease'
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '12px'
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: '13px',
                    fontWeight: 700,
                    color: isSelected ? 'var(--accent-default)' : 'var(--text-primary)',
                    marginBottom: '6px'
                  }}
                >
                  {formatRunDate(run.createdAt)}
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '8px',
                    alignItems: 'center',
                    marginBottom: '8px'
                  }}
                >
                  <span
                    style={{
                      fontSize: '11px',
                      padding: '4px 8px',
                      borderRadius: '999px',
                      background: 'var(--bg-hover)',
                      border: '1px solid var(--border-default)',
                      color: 'var(--text-secondary)'
                    }}
                  >
                    {totalFiles} files
                  </span>

                  <span
                    style={{
                      fontSize: '11px',
                      padding: '4px 8px',
                      borderRadius: '999px',
                      background: 'var(--bg-hover)',
                      border: '1px solid var(--border-default)',
                      color: 'var(--text-secondary)'
                    }}
                  >
                    {totalComponents} comps
                  </span>
                </div>

                <div
                  style={{
                    fontSize: '12px',
                    color: isSelected ? 'var(--accent-default)' : 'var(--text-secondary)',
                    fontWeight: 600
                  }}
                >
                  {isSelected ? 'Selected' : 'Open run'}
                </div>
              </div>

              <div
                style={{
                  flexShrink: 0,
                  marginTop: '2px',
                  fontSize: '16px',
                  color: isSelected ? 'var(--accent-default)' : 'var(--text-muted)'
                }}
              >
                {isSelected ? '✓' : '→'}
              </div>
            </div>
          </button>
        )
      })}
    </div>
  )
}
