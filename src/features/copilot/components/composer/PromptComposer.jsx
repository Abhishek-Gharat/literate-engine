import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Square } from 'lucide-react'
import ContextSelector from '../context/ContextSelector.jsx'
import ModelSelector from '../context/ModelSelector.jsx'

export default function PromptComposer({
  value = '',
  onChange,
  onSubmit,
  onCancel,
  loading = false,
  scope = 'repository',
  onScopeChange,
  model,
  models = [],
  onModelChange,
  onOpenFull,
  compact = false,
  dark = false,
  placeholder = 'Ask about this codebase…',
}) {
  const textareaRef = useRef(null)
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    const element = textareaRef.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(compact ? 80 : 160, Math.max(compact ? 26 : 42, element.scrollHeight))}px`
  }, [value, compact])

  const submit = () => {
    if (!loading && value.trim()) onSubmit?.(value.trim())
  }

  return (
    <div className={`rc-composer${compact ? ' is-compact' : ''}${dark ? ' is-dark' : ''}${focused ? ' is-focused' : ''}`}>
      <textarea
        ref={textareaRef}
        value={value}
        rows={compact ? 1 : 2}
        placeholder={placeholder}
        aria-label="AI prompt"
        onChange={(event) => onChange?.(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
            event.preventDefault()
            submit()
            return
          }
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            submit()
          }
        }}
      />
      <div className="rc-composer-footer">
        <div className="rc-composer-controls">
          <ContextSelector value={scope} onChange={onScopeChange} />
          <ModelSelector value={model} models={models} onChange={onModelChange} compact />
        </div>
        <div className="rc-composer-actions">
          {compact && onOpenFull ? (
            <button
              type="button"
              className="rc-open-copilot-link"
              onClick={onOpenFull}
              aria-label="Open full Copilot workspace"
            >
              Open Copilot ↗
            </button>
          ) : (
            <span className="rc-shortcut">⌘/Ctrl + Enter</span>
          )}
          {loading ? (
            <button type="button" className="rc-stop-button" onClick={onCancel} aria-label="Stop generation" title="Stop generation">
              <Square size={13} />
            </button>
          ) : (
            <button
              type="button"
              className="rc-send-button"
              onClick={submit}
              disabled={!value.trim()}
              aria-label="Send prompt"
              title="Send prompt"
            >
              <ArrowUp size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
