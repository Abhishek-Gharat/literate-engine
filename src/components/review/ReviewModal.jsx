import React from 'react'
import ApiKeyInput from '../inspector/ApiKeyInput'

/**
 * Minimal markdown renderer for model output.
 * Supports ## / ### headings, bullets, numbered items, **bold**, `code`.
 * Builds React elements directly — no innerHTML, so output is XSS-safe.
 */
function renderInline(text, keyPrefix) {
  const parts = []
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g
  let last = 0
  let match
  let i = 0
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index))
    const token = match[0]
    if (token.startsWith('**')) {
      parts.push(<strong key={`${keyPrefix}-b${i}`}>{token.slice(2, -2)}</strong>)
    } else {
      parts.push(
        <code key={`${keyPrefix}-c${i}`} style={{
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: '0.92em',
          background: 'var(--bg-hover)',
          padding: '1px 5px',
          borderRadius: '4px',
          color: 'var(--text-primary)'
        }}>{token.slice(1, -1)}</code>
      )
    }
    last = match.index + token.length
    i += 1
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

function ReportBody({ report }) {
  const blocks = []
  const lines = report.split('\n')
  let bullets = []

  const flushBullets = (key) => {
    if (bullets.length === 0) return
    blocks.push(
      <ul key={key} style={{ margin: '6px 0', paddingLeft: '20px' }}>
        {bullets.map((item, i) => (
          <li key={i} style={{ color: 'var(--text-primary)', fontSize: '13px', lineHeight: '1.65', marginBottom: '4px' }}>
            {renderInline(item, `${key}-${i}`)}
          </li>
        ))}
      </ul>
    )
    bullets = []
  }

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trimEnd()
    const key = `l${idx}`

    if (/^#{2,3}\s+/.test(line)) {
      flushBullets(`${key}-u`)
      blocks.push(
        <h3 key={key} style={{
          fontSize: '13px',
          fontWeight: '700',
          textTransform: 'uppercase',
          letterSpacing: '0.8px',
          color: 'var(--text-primary)',
          borderBottom: '1px solid var(--border-default)',
          paddingBottom: '6px',
          marginTop: '18px',
          marginBottom: '8px'
        }}>
          {line.replace(/^#{2,3}\s+/, '')}
        </h3>
      )
      return
    }

    if (/^[-*]\s+/.test(line)) {
      bullets.push(line.replace(/^[-*]\s+/, ''))
      return
    }

    flushBullets(`${key}-u`)

    if (line.trim() === '') {
      blocks.push(<div key={key} style={{ height: '6px' }} />)
      return
    }

    blocks.push(
      <p key={key} style={{ margin: '6px 0', color: 'var(--text-primary)', fontSize: '13px', lineHeight: '1.65' }}>
        {renderInline(line, key)}
      </p>
    )
  })

  flushBullets('tail')
  return <div>{blocks}</div>
}

/**
 * ReviewModal - One-click AI architecture review of the current graph.
 */
export default function ReviewModal({
  apiKey,
  onApiKeyChange,
  report,
  validation = null,
  reviewMeta = null,
  loading,
  error,
  onGenerate,
  onRetry,
  onOpenCopilot,
  onClose
}) {
  const hasKey = Boolean(apiKey)

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        background: 'rgba(19, 36, 46, 0.28)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}
    >
      <div style={{
        width: 'min(720px, 100%)',
        maxHeight: '86vh',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-default)',
        borderRadius: '10px',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxShadow: '0 18px 44px rgba(27, 32, 40, 0.16)'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 18px',
          borderBottom: '1px solid var(--border-default)',
          flexShrink: 0
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{
              width: '22px',
              height: '22px',
              background: 'var(--color-primary-muted)',
              border: '1px solid var(--color-primary-border)',
              borderRadius: '6px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--color-primary)'
            }}>
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="4" cy="4" r="2" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="12" cy="8" r="2" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="4" cy="12" r="2" stroke="currentColor" strokeWidth="1.5" />
                <path d="M5.8 5.2 10.2 7.2M5.8 10.8 10.2 8.8" stroke="currentColor" strokeWidth="1.3" />
              </svg>
            </span>
            <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
              AI Architecture Review
            </span>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {hasKey && !loading && (
              <button
                onClick={() => onGenerate()}
                data-testid="review-regenerate"
                style={{
                  fontSize: '12px',
                  fontWeight: '600',
                  padding: '6px 12px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-light)',
                  borderRadius: '7px',
                  color: 'var(--text-primary)',
                  cursor: 'pointer'
                }}
              >↻ Regenerate</button>
            )}
            {onOpenCopilot && (
              <button
                onClick={() => {
                  onClose()
                  onOpenCopilot('Continue this architecture review in Copilot and propose next steps')
                }}
                style={{
                  fontSize: '12px',
                  fontWeight: '600',
                  padding: '6px 12px',
                  background: 'var(--color-primary-muted)',
                  border: '1px solid var(--color-primary-border)',
                  borderRadius: '7px',
                  color: 'var(--color-primary)',
                  cursor: 'pointer'
                }}
              >Open in Copilot</button>
            )}
            <button
              onClick={onClose}
              data-testid="review-close"
              style={{
                width: '30px',
                height: '30px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-light)',
                borderRadius: '8px',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                fontSize: '15px',
                lineHeight: 1
              }}
            >×</button>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
          {!hasKey ? (
            <div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '13px', lineHeight: '1.6', marginTop: 0 }}>
                Add your OpenRouter API key to generate architecture reviews. Keys are masked by default.
                The digest may include canonical paths and source excerpts; review the consent text before sending.
              </p>
              <ApiKeyInput
                apiKey={apiKey}
                onKeyChange={onApiKeyChange}
              />
            </div>
          ) : loading ? (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '14px',
              padding: '60px 0'
            }}>
              <span style={{
                width: '34px',
                height: '34px',
                border: '3px solid var(--border-default)',
                borderTopColor: 'var(--accent-default)',
                borderRadius: '50%',
                animation: 'spin 1s linear infinite'
              }} />
              <span style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
                Reviewing your architecture…
              </span>
            </div>
          ) : error ? (
            <div style={{ textAlign: 'center', padding: '32px 0' }}>
              <div style={{ fontSize: '26px', marginBottom: '10px' }}>⚠️</div>
              <div style={{ color: 'var(--status-error)', fontSize: '13px', marginBottom: '16px' }}>{error}</div>
              <button
                onClick={() => onGenerate()}
                data-testid="review-retry"
                style={{
                  padding: '8px 16px',
                  background: 'var(--accent-default)',
                  border: 'none',
                  borderRadius: '7px',
                  color: 'var(--bg-surface)',
                  fontWeight: '700',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >Retry</button>
            </div>
          ) : report ? (
            <>
              {(reviewMeta?.actualModel || reviewMeta?.model) && (
                <div data-testid="review-model-used" style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
                  Model: {reviewMeta.actualModel || reviewMeta.model}
                </div>
              )}
              {reviewMeta?.truncated && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--status-warning)', marginBottom: 8 }}>
                  <span>{reviewMeta.warning || 'Response truncated.'}</span>
                  <button type="button" onClick={onRetry} style={{ border: '1px solid var(--border-default)', borderRadius: 6, background: 'transparent', color: 'var(--accent-default)', fontSize: 10, padding: '3px 8px', cursor: 'pointer' }}>Retry</button>
                </div>
              )}
              {validation && (validation.invalidRefs.length > 0 || validation.warnings.length > 0) && (
                <div data-testid="review-grounding-warning" style={{ fontSize: '11px', color: 'var(--status-warning)', marginBottom: '10px' }}>
                  {validation.invalidRefs.length > 0 && `Unverified paths: ${validation.invalidRefs.join(', ')}. `}
                  {validation.warnings.join('. ')}
                </div>
              )}
              <ReportBody report={report} />
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: '32px 0' }}>
              <button
                onClick={() => onGenerate()}
                data-testid="review-start"
                style={{
                  padding: '9px 18px',
                  background: 'var(--color-primary)',
                  border: 'none',
                  borderRadius: '6px',
                  color: '#ffffff',
                  fontWeight: '600',
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                Generate review
              </button>
            </div>
          )}
        </div>

        <style>{`
          @keyframes spin { to { transform: rotate(360deg) } }
        `}</style>
      </div>
    </div>
  )
}
