import { useEffect, useRef, useState } from 'react'
import { Plus, PanelLeft, History, Workflow, Settings } from 'lucide-react'

export default function ConversationHistory({
  conversations = [],
  activeId,
  onNew,
  onOpen,
  onRename,
  onDelete,
  onClose,
  onOpenWorkflows,
  onOpenSettings,
}) {
  const [editingId, setEditingId] = useState(null)
  const [draft, setDraft] = useState('')
  const containerRef = useRef(null)

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <aside className="rc-history" ref={containerRef} aria-label="Conversation history">
      <div className="rc-history-head">
        <span>Conversations</span>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Hide history" title="Hide history">
            <PanelLeft size={14} />
          </button>
        )}
      </div>
      <div className="rc-history-body">
        <button type="button" className="rc-history-new-btn" onClick={onNew}>
          <Plus size={14} /> New conversation
        </button>
        <div className="rc-history-subhead">This project</div>
        <div className="rc-history-list">
          {conversations.map((conversation) => (
            <div
              key={conversation.id}
              className={`rc-history-item${conversation.id === activeId ? ' is-active' : ''}`}
            >
              {editingId === conversation.id ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault()
                    onRename?.(conversation.id, draft)
                    setEditingId(null)
                  }}
                >
                  <input
                    autoFocus
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Escape') setEditingId(null) }}
                    aria-label="Conversation title"
                  />
                </form>
              ) : (
                <>
                  <button type="button" onClick={() => onOpen?.(conversation.id)}>
                    <History size={13} className="rc-history-icon" />
                    <span className="rc-history-title">{conversation.title || 'Untitled'}</span>
                  </button>
                  <div className="rc-history-actions">
                    <button
                      type="button"
                      aria-label="Rename conversation"
                      onClick={() => { setEditingId(conversation.id); setDraft(conversation.title || '') }}
                    >✎</button>
                    <button type="button" aria-label="Delete conversation" onClick={() => onDelete?.(conversation.id)}>×</button>
                  </div>
                </>
              )}
            </div>
          ))}
          {!conversations.length && <p className="rc-history-empty">No conversations yet.</p>}
        </div>
      </div>
      {(onOpenWorkflows || onOpenSettings) && (
        <div className="rc-history-foot">
          {onOpenWorkflows && (
            <button type="button" onClick={onOpenWorkflows}>
              <Workflow size={14} /> Workflows
            </button>
          )}
          {onOpenSettings && (
            <button type="button" onClick={onOpenSettings}>
              <Settings size={14} /> Preferences
            </button>
          )}
        </div>
      )}
    </aside>
  )
}
