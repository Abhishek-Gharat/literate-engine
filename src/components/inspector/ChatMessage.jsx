import React from 'react'

/**
 * ChatMessage - Renders a single chat message (user or assistant)
 * 
 * @param {Object} props
 * @param {Object} props.msg - Message object with role, content, id, streaming
 */
export default function ChatMessage({ msg, onRetry }) {
  if (msg.role === 'user') {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'row-reverse',
        gap: '8px',
        alignItems: 'flex-start'
      }}>
        <div style={{
          maxWidth: '82%',
          padding: '10px 14px',
          background: 'var(--accent-default)',
          borderRadius: '16px 16px 4px 16px'
        }}>
          <span style={{ fontSize: '13px', color: 'var(--bg-surface)', lineHeight: '1.6' }}>
            {msg.content}
          </span>
        </div>
      </div>
    )
  }

  // Assistant message
  return (
    <div style={{
      display: 'flex',
      gap: '8px',
      alignItems: 'flex-start'
    }}>
      <div style={{
        width: '26px',
        height: '26px',
        flexShrink: 0,
        background: 'var(--primary-muted)',
        borderRadius: '6px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '11px',
        marginTop: '2px'
      }}>✦</div>
      <div style={{
        maxWidth: '82%',
        padding: '10px 14px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-default)',
        borderRadius: '4px 16px 16px 16px'
      }}>
        <RenderMessage text={msg.content} />
        {(msg.actualModel || msg.model) && (
          <div data-testid="ai-model-used" style={{ marginTop: 8, fontSize: 10, color: 'var(--text-muted)' }}>
            Model: {msg.actualModel || msg.model}
            {msg.requestedModel && msg.requestedModel !== (msg.actualModel || msg.model) && ` (requested ${msg.requestedModel})`}
          </div>
        )}
        {msg.modelNotice && (
          <div data-testid="ai-model-fallback" style={{ marginTop: 6, fontSize: 10, color: 'var(--status-warning)' }}>
            {msg.modelNotice}
          </div>
        )}
        {msg.truncated && (
          <div data-testid="ai-truncation-warning" style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--status-warning)' }}>
            <span>{msg.warning || 'Response truncated. Retry with a larger output budget.'}</span>
            <button type="button" onClick={onRetry} style={{ border: '1px solid var(--border-default)', borderRadius: 6, background: 'transparent', color: 'var(--accent-default)', fontSize: 10, padding: '3px 8px', cursor: 'pointer' }}>
              Retry
            </button>
          </div>
        )}
        {msg.validation && (msg.validation.invalidRefs.length > 0 || msg.validation.warnings.length > 0) && (
          <div data-testid="ai-grounding-warning" style={{ marginTop: '8px', fontSize: '11px', color: 'var(--status-warning)', lineHeight: '1.5' }}>
            {msg.validation.invalidRefs.length > 0 && `Unverified paths: ${msg.validation.invalidRefs.join(', ')}. `}
            {msg.validation.warnings.join('. ')}
          </div>
        )}
        {msg.streaming && (
          <span style={{
            display: 'inline-block',
            width: '2px',
            height: '14px',
            background: 'var(--accent-default)',
            marginLeft: '2px',
            verticalAlign: 'middle',
            animation: 'blink 1s ease infinite'
          }} />
        )}
      </div>
    </div>
  )
}

/**
 * RenderMessage - Renders message text with markdown-like formatting
 * 
 * @param {Object} props
 * @param {string} props.text - Message text content
 */
function RenderMessage({ text }) {
  if (!text) return null

  return (
    <>
      {text.split('\n').map((line, i) => {
        if (!line.trim()) return <div key={i} style={{ height: '6px' }} />
        const isBullet = /^[-•*]/.test(line.trim())
        const clean = isBullet ? line.replace(/^[-•*]\s*/, '') : line
        const parts = clean.split(/\*\*(.*?)\*\*|`(.*?)`/g)
        return (
          <div key={i} style={{ display: 'flex', gap: '6px', marginBottom: '5px' }}>
            {isBullet && (
              <span style={{ color: 'var(--text-primary)', flexShrink: 0, marginTop: '2px' }}>•</span>
            )}
            <span style={{ fontSize: '13px', lineHeight: '1.7', color: 'var(--text-primary)' }}>
              {parts.map((part, j) => {
                if (j % 3 === 1) return (
                  <strong key={j} style={{ color: 'var(--text-primary)', fontWeight: '500' }}>{part}</strong>
                )
                if (j % 3 === 2) return (
                  <code key={j} style={{
                    background: 'var(--bg-hover)',
                    color: 'var(--text-primary)',
                    padding: '1px 6px',
                    borderRadius: '4px',
                    fontSize: '12px',
                    fontFamily: "'JetBrains Mono', monospace"
                  }}>{part}</code>
                )
                return <span key={j}>{part}</span>
              })}
            </span>
          </div>
        )
      })}
    </>
  )
}
