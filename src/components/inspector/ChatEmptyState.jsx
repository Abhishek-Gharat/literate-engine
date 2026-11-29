import React from 'react'

/**
 * ChatEmptyState - Empty state for chat with quick action chips
 */
export default function ChatEmptyState({ hasNode, onQuickSend }) {
  const quickChips = hasNode ? [
    'What does this file do?',
    'Why does it have so many imports?',
    'What would break if this was removed?',
    'Is this file well structured?',
  ] : [
    'Give me an overview of this project',
    'Which file is most critical?',
    'Are there any architecture problems?',
    'How is state managed?',
  ]

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '12px',
      paddingTop: '10px'
    }}>
      <div style={{ fontSize: '28px' }}>🧠</div>
      <div style={{
        color: 'var(--text-secondary)',
        fontSize: '13px',
        textAlign: 'center',
        lineHeight: '1.6'
      }}>
        {hasNode
          ? 'Ask me anything about this file'
          : 'Ask me anything about your project'
        }
      </div>

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {quickChips.slice(0, 4).map((chip, i) => (
          <button
            key={i}
            onClick={() => onQuickSend(chip)}
            style={{
              padding: '9px 12px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-default)',
              borderRadius: '8px',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              fontSize: '12px',
              textAlign: 'left',
              lineHeight: '1.4',
              transition: 'all 0.15s'
            }}
            onMouseEnter={e => {
              e.currentTarget.style.borderColor = 'var(--border-medium)'
              e.currentTarget.style.color = 'var(--text-primary)'
              e.currentTarget.style.background = 'var(--bg-hover)'
            }}
            onMouseLeave={e => {
              e.currentTarget.style.borderColor = 'var(--border-default)'
              e.currentTarget.style.color = 'var(--text-secondary)'
              e.currentTarget.style.background = 'var(--bg-surface)'
            }}
          >{chip}</button>
        ))}
      </div>
    </div>
  )
}
