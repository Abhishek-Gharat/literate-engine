import { useState, useRef, useEffect } from 'react'
import ChatTab from '../inspector/ChatTab'
import InfoTab from '../inspector/InfoTab'
import ApiKeyInput from '../inspector/ApiKeyInput'

const TYPE_COLORS = {
  root: 'var(--node-root)',
  component: 'var(--node-component)',
  hook: 'var(--node-hook)',
  page: 'var(--node-page)',
  ghost: 'var(--node-external)'
}

export default function NodeInspector({
  node,
  messages,
  loading,
  error,
  apiKey,
  impact,
  showImpact,
  onToggleImpact,
  onSendMessage,
  onClearChat,
  onApiKeyChange,
  onClose,
  issues = [],
  onSelectNodeByPath,
}) {
  const [input, setInput] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [tab, setTab] = useState('info')
  const [collapsed, setCollapsed] = useState(true)
  const [lastNode, setLastNode] = useState(null)
  const bottomRef = useRef(null)

  const color = node ? (TYPE_COLORS[node.nodeType] || 'var(--node-root)') : 'var(--node-root)'

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Expand the panel when a new node is selected (render-time adjustment
  // instead of an effect, to avoid cascading renders)
  if (node !== lastNode) {
    setLastNode(node)
    if (node) setCollapsed(false)
  }

  const handleSend = (text) => {
    const msg = text || input.trim()
    if (!msg || loading) return
    setInput('')
    onSendMessage(msg)
    setTab('chat')
  }

  const handleQuickSend = (text) => {
    handleSend(text)
  }

  const handleClose = () => {
    setCollapsed(true)
    onClose()
  }

  // ── COLLAPSED (HIDDEN) ──
  if (collapsed) {
    return null
  }

  // ── EXPANDED FLOATING PANEL ──
  return (
    <div style={{
      position: 'fixed',
      bottom: '20px',
      left: '50%',
      transform: 'translateX(-50%)',
      maxWidth: '420px',
      width: 'calc(100% - 40px)',
      zIndex: 1000,
      background: 'var(--glass-bg)',
      border: '1px solid var(--glass-border)',
      borderRadius: '16px',
      boxShadow: '0 12px 32px -8px var(--border-medium)',
      display: 'flex',
      flexDirection: 'column',
      maxHeight: '60vh',
      overflow: 'hidden'
    }}>
      {/* Header */}
      <div style={{
        height: '44px',
        flexShrink: 0,
        borderBottom: '1px solid var(--border-default)',
        padding: '0 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{
            width: '22px', height: '22px',
            background: 'var(--bg-hover)',
            borderRadius: '6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '11px'
          }}>✦</div>
          <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-primary)' }}>
            AI Assistant
          </span>
          <button
            onClick={() => setShowKey(s => !s)}
            style={{
              background: 'none', border: 'none',
              color: 'var(--text-muted)', cursor: 'pointer', fontSize: '11px',
              padding: '2px 6px'
            }}
            title="API Key"
          >🔑</button>
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          {messages.length > 0 && (
            <button
              onClick={onClearChat}
              title="Clear chat"
              style={{
                background: 'none', border: 'none',
                color: 'var(--text-muted)', cursor: 'pointer', fontSize: '13px'
              }}
              onMouseEnter={e => e.currentTarget.style.color = 'var(--status-error)'}
              onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
            >🗑</button>
          )}
          <button
            onClick={handleClose}
            style={{
              background: 'none', border: 'none',
              color: 'var(--text-muted)', cursor: 'pointer', fontSize: '20px',
              lineHeight: '1'
            }}
          >×</button>
        </div>
      </div>

      {/* API Key (expandable) */}
      {showKey && (
        <div style={{ padding: '8px 16px', borderBottom: '1px solid var(--border-default)', flexShrink: 0 }}>
          <ApiKeyInput
            apiKey={apiKey}
            onKeyChange={onApiKeyChange}
          />
        </div>
      )}

      {/* Node Context Chip */}
      {node && (
        <div style={{
          padding: '8px 16px',
          borderBottom: '1px solid var(--border-default)',
          flexShrink: 0
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '6px 12px',
            background: 'var(--bg-hover)',
            border: '1px solid var(--border-default)',
            borderRadius: '20px'
          }}>
            <div style={{
              width: '6px', height: '6px',
              borderRadius: '50%', background: color,
              flexShrink: 0
            }} />
            <code style={{
              fontSize: '12px', color: color,
              fontFamily: "'JetBrains Mono', monospace", flex: 1,
              overflow: 'hidden', textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}>{node.label}</code>
            <span style={{ fontSize: '10px', color: 'var(--text-muted)', flexShrink: 0 }}>
              {node.imports?.length || 0}↓ {node.importedBy?.length || 0}↑
            </span>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div style={{
        display: 'flex',
        borderBottom: '1px solid var(--border-default)',
        flexShrink: 0
      }}>
        {['chat', 'info'].map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{
              flex: 1,
              padding: '8px',
              background: 'none',
              border: 'none',
              borderBottom: `2px solid ${tab === t ? 'var(--accent-default)' : 'transparent'}`,
              color: tab === t ? 'var(--text-primary)' : 'var(--text-muted)',
              cursor: 'pointer',
              fontSize: '11px',
              fontWeight: tab === t ? '600' : '400',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              transition: 'all 0.2s'
            }}
          >{t === 'chat' ? '💬 Chat' : '📋 Info'}</button>
        ))}
      </div>

      {/* Content */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: '0' }}>
        {tab === 'chat' ? (
          <ChatTab
            messages={messages}
            loading={loading}
            error={error}
            input={input}
            hasNode={Boolean(node)}
            onInputChange={setInput}
            onSend={() => handleSend()}
            onClear={onClearChat}
            onQuickSend={handleQuickSend}
          />
        ) : (
          <InfoTab
            node={node}
            impact={impact}
            showImpact={showImpact}
            onToggleImpact={onToggleImpact}
            issues={issues}
            onSelectNodeByPath={onSelectNodeByPath}
            onSwitchToChat={(prompt) => {
              setTab('chat')
              if (prompt) {
                setTimeout(() => handleSend(prompt), 50)
              }
            }}
          />
        )}
      </div>

      <style>{`
        @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0} }
        @keyframes bounce { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-4px)} }
      `}</style>
    </div>
  )
}
