import React, { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export default function ApiKeyInput({ apiKey, showKey = false, onKeyChange, onShowKeyToggle, inputTestId }) {
  const [visible, setVisible] = useState(Boolean(showKey))
  const toggle = () => {
    setVisible((value) => !value)
    onShowKeyToggle?.()
  }
  return (
    <div style={{ display: 'flex', gap: '6px', marginBottom: '10px' }}>
      <input
        aria-label="OpenRouter API key"
        data-testid={inputTestId}
        type={visible ? 'text' : 'password'}
        value={apiKey}
        onChange={(event) => onKeyChange?.(event.target.value)}
        placeholder="OpenRouter API key..."
        style={{
          flex: 1,
          padding: '7px 10px',
          background: 'var(--bg-input)',
          border: `1px solid ${apiKey ? 'var(--color-primary-border)' : 'var(--border-default)'}`,
          borderRadius: '8px',
          color: 'var(--text-primary)',
          fontSize: '11px',
          outline: 'none'
        }}
      />
      <button
        type="button"
        aria-label={visible ? 'Hide API key' : 'Show API key'}
        aria-pressed={visible}
        onClick={toggle}
        style={{
          background: 'none',
          border: 'none',
          color: 'var(--text-muted)',
          cursor: 'pointer',
          fontSize: '13px',
          display: 'flex',
          alignItems: 'center',
          padding: '0 4px'
        }}
      >{visible ? <EyeOff size={14} /> : <Eye size={14} />}</button>
    </div>
  )
}
