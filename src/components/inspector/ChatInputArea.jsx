import React from 'react'
import { isAuthMode } from '../../services/runtimeConfig.js'

export default function ChatInputArea({
  input,
  loading,
  contextMeta = null,
  onInputChange,
  onSend
}) {
  return (
    <div style={{
      padding: '10px 14px 14px',
      flexShrink: 0
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        background: 'var(--bg-surface)',
        border: '0.5px solid var(--border-light)',
        borderRadius: '999px',
        padding: '8px 10px 8px 14px',
        width: '100%',
        boxSizing: 'border-box'
      }}>
        <input
          type="text"
          placeholder="What would you like to know?"
          value={input}
          onChange={e => onInputChange(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              onSend()
            }
          }}
          disabled={loading}
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: '13px',
            color: 'var(--text-primary)',
            background: 'transparent',
            border: 'none',
            outline: 'none',
            fontFamily: "'Inter', system-ui, sans-serif"
          }}
        />
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          flexShrink: 0
        }}>
          <button
            aria-label="Send message"
            onClick={onSend}
            disabled={!input.trim() || loading}
            style={{
              width: '30px', height: '30px',
              borderRadius: '50%', flexShrink: 0,
              border: 'none',
              background: !input.trim() || loading ? 'var(--bg-hover)' : 'var(--accent-default)',
              color: !input.trim() || loading ? 'var(--text-muted)' : 'var(--bg-surface)',
              display: 'flex', alignItems: 'center',
              justifyContent: 'center', cursor: !input.trim() || loading ? 'not-allowed' : 'pointer',
              padding: '0', opacity: !input.trim() || loading ? 0.4 : 1
            }}
            onMouseEnter={e => {
              if (input.trim() && !loading) {
                e.currentTarget.style.background = 'var(--accent-default)'
              }
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = !input.trim() || loading ? 'var(--bg-hover)' : 'var(--accent-default)'
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="19" x2="12" y2="5" />
              <polyline points="5 12 12 5 19 12" />
            </svg>
          </button>
        </div>
      </div>
      <div style={{
        textAlign: 'center',
        marginTop: '8px',
        color: 'var(--text-muted)',
        fontSize: '10px'
      }}>
        {contextMeta
          ? `OpenRouter · ${contextMeta.disclosure?.actualModel || contextMeta.model || 'model shown on response'} · ${contextMeta.scope} context${contextMeta.focusId ? ` (${contextMeta.focusId})` : ''} · source ${contextMeta.sourceAvailable ? 'excerpt included (up to 1200 chars)' : 'not included'} · ~${contextMeta.approxTokens} tokens${isAuthMode() ? ' · session-only credential · external provider processing' : ''}${contextMeta.omissions?.length ? ` · omitted: ${contextMeta.omissions.join(', ')}` : ''}`
          : isAuthMode()
            ? 'Context is built from your owned snapshot when you send a question. Provider: OpenRouter, session-only credential, external processing may apply.'
            : 'Context is built from this snapshot when you send a question. Provider: OpenRouter (only in explicit local mode with a configured key).'}
      </div>
    </div>
  )
}
