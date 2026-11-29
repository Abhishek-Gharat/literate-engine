import { useEffect, useRef, useState } from 'react'
import { Sparkles, Copy, Check, CornerDownRight, ExternalLink, FileCode2, GitFork, ChevronRight } from 'lucide-react'
import MessageRenderer from './MessageRenderer.jsx'
import ToolProgress from './ToolProgress.jsx'
import GraphActionCard from '../actions/GraphActionCard.jsx'

function isInvalidStructuredPlaceholder(content = '', previousUserText = '') {
  const trimmed = String(content || '').trim()
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return false
  if (/\b(?:return\s+json|json\s+only|raw\s+json)\b/i.test(String(previousUserText || ''))) return false
  try {
    const parsed = JSON.parse(trimmed)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false
    const entries = Object.entries(parsed)
    if (!entries.length) return true
    return entries.every(([key, value]) => /^[\s,.:;_-]*$/.test(key) || value === 'placeholder')
  } catch {
    return false
  }
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className="rc-copy-button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text || '')
          setCopied(true)
          setTimeout(() => setCopied(false), 1200)
        } catch {
          setCopied(false)
        }
      }}
      title="Copy answer"
      aria-label="Copy answer"
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
    </button>
  )
}

export default function ConversationView({
  messages = [],
  loading = false,
  error = '',
  providerLimit = null,
  onDismissProviderLimit,
  persistenceError = '',
  onDismissPersistenceError,
  messageMeta = {},
  artifacts = [],
  conversationTitle = 'New conversation',
  scopeLabel = 'Repository',
  suggestions = [],
  onRetry,
  onFollowUp,
  onOpenArtifact,
  onApplyGraphAction,
  appliedActions = null,
}) {
  const endRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, loading])

  const defaultSuggestions = suggestions.length > 0 ? suggestions : [
    'Review this architecture and identify the most important improvements',
    'Highlight dependency cycles and blast radius hubs in this codebase',
    'Propose a layered architecture refactor for this repository',
  ]

  return (
    <div className="rc-thread-wrap">
      <div className="rc-thread-head">
        <span className="rc-thread-dot" />
        <span className="rc-thread-title">{conversationTitle}</span>
        <div className="rc-thread-spacer" />
        <span className="rc-thread-scope">{scopeLabel}</span>
      </div>

      <div className="rc-conversation" role="log" aria-live="polite">
        <div className="rc-thread-inner">
          {!messages.length && !loading && (
            <div className="rc-conversation-empty">
              <div className="rc-empty-spark"><Sparkles size={20} /></div>
              <h1>Understand your codebase.</h1>
              <p>Explore dependencies, trace blast radius depths, inspect re-render risks, or generate an export-only architecture refactor grounded in your analyzed snapshot.</p>
              <div className="rc-empty-suggestions">
                {defaultSuggestions.map((prompt) => (
                  <button key={prompt} type="button" onClick={() => onFollowUp?.(prompt)}>
                    <span>{prompt}</span>
                    <ChevronRight size={14} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((message, messageIndex) => {
            const meta = messageMeta[message.id] || {}
            const messageArtifacts = artifacts.filter((artifact) => artifact.messageId === message.id)
            const prevUser = messageIndex > 0 && messages[messageIndex - 1]?.role === 'user' ? messages[messageIndex - 1].content : ''
            const invalidPlaceholder = message.role === 'assistant' && !messageArtifacts.length && isInvalidStructuredPlaceholder(message.content, prevUser)
            if (message.role === 'user') {
              return (
                <article key={message.id || `user-${message.content?.slice(0, 16)}`} className="rc-msg-user" data-role="user">
                  {message.content}
                </article>
              )
            }
            return (
              <article key={message.id || `assistant-${message.content?.slice(0, 16)}`} className="rc-msg-ai" data-role="assistant">
                <div className="rc-ai-label">
                  <span className="rc-ai-icon"><Sparkles size={13} /></span>
                  <strong>Copilot</strong>
                  {message.actualModel && (
                    <span className="rc-ai-model-tag">
                      · {message.actualModel.split('/').pop()}
                      {message.requestedModel && message.actualModel !== message.requestedModel ? ` (from ${message.requestedModel.split('/').pop()})` : ''}
                    </span>
                  )}
                </div>

                <ToolProgress runs={meta.toolRuns || []} summary={meta.executionSummary} />

                {!message.content && loading && (
                  <div className="rc-typing"><i /><i /><i /></div>
                )}

                {invalidPlaceholder ? (
                  <div className="rc-error-card" role="status">
                    <div>
                      <strong>Invalid structured response</strong>
                      <p>The persisted model payload from an earlier run was invalid placeholder JSON, so no diagram was created.</p>
                    </div>
                  </div>
                ) : (
                  message.content && <MessageRenderer content={message.content} />
                )}

                {message.warning && <p className="rc-notice">{message.warning}</p>}
                {message.modelNotice && <p className="rc-notice">{message.modelNotice}</p>}
                {message.validation?.warnings?.length > 0 && (
                  <p className="rc-notice">{message.validation.warnings.slice(0, 3).join(' ')}</p>
                )}
                {meta.codeProposalNotice && <p className="rc-notice">{meta.codeProposalNotice}</p>}

                {messageArtifacts.length > 0 && (
                  <div className="rc-message-artifacts">
                    {messageArtifacts.map((artifact) => (
                      <button key={artifact.id} type="button" className="rc-artifact-card-btn" onClick={() => onOpenArtifact?.(artifact.id)}>
                        <span className="rc-artifact-tile-icon">
                          {artifact.type === 'code_proposal' ? <FileCode2 size={16} /> : <GitFork size={16} />}
                        </span>
                        <span className="rc-artifact-card-text">
                          <strong>{artifact.title}</strong>
                          <span>
                            {artifact.type === 'architecture_diagram'
                              ? `${(artifact.content?.proposedNodes || []).length} modules · ${(artifact.content?.proposedEdges || []).length} dependencies · click to inspect`
                              : `${artifact.type.replace(/_/g, ' ')} · click to inspect`}
                          </span>
                        </span>
                        <ExternalLink size={14} />
                      </button>
                    ))}
                  </div>
                )}

                {(meta.graphActions || []).map((action, index) => (
                  <GraphActionCard
                    key={`${action.type}-${index}`}
                    action={action}
                    onApply={onApplyGraphAction}
                    applied={typeof appliedActions === 'function'
                      ? Boolean(appliedActions(action))
                      : Boolean(appliedActions && appliedActions.has(`${action.type}:${JSON.stringify(action.input || {})}`))}
                  />
                ))}

                <div className="rc-msg-actions">
                  <CopyButton text={message.content} />
                  {!loading && (
                    <button
                      type="button"
                      className="rc-msg-followup-btn"
                      onClick={() => onFollowUp?.('Explain the blast radius and refactoring steps in more detail.')}
                    >
                      <CornerDownRight size={12} /> New follow-up
                    </button>
                  )}
                </div>
              </article>
            )
          })}

          {persistenceError && (
            <div className="rc-error" role="alert" data-testid="copilot-persistence-error">
              <span>{persistenceError}</span>
              {onDismissPersistenceError && <button type="button" onClick={onDismissPersistenceError}>Dismiss</button>}
            </div>
          )}

          {providerLimit && (
            <div className="rc-error rc-rate-limit" role="alert" data-testid="copilot-rate-limit">
              <span>
                <strong>{providerLimit.scope === 'account' ? 'Account quota exhausted' : providerLimit.scope === 'provider' ? 'Provider rate limit reached' : 'Model rate limit reached'}</strong>
                {providerLimit.model ? ` · ${providerLimit.model}` : ''}
                {providerLimit.resetAt ? ` · resets ${new Date(providerLimit.resetAt).toLocaleTimeString()}` : ''}
                <br />
                {providerLimit.displayMessage || 'The provider could not complete this request.'}
              </span>
              <button type="button" onClick={onRetry}>Retry</button>
              {onDismissProviderLimit && <button type="button" onClick={onDismissProviderLimit}>Dismiss</button>}
            </div>
          )}

          {error && !providerLimit && (
            <div className="rc-error" role="alert">
              <span>{error}</span>
              <button type="button" onClick={onRetry}>Retry</button>
            </div>
          )}

          {loading && messages.at(-1)?.role === 'user' && (
            <div className="rc-msg-ai">
              <div className="rc-ai-label">
                <span className="rc-ai-icon"><Sparkles size={13} /></span>
                <strong>Copilot</strong>
              </div>
              <div className="rc-typing"><i /><i /><i /></div>
            </div>
          )}

          {!loading && messages.length > 0 && (
            <div className="rc-followups">
              <button type="button" onClick={() => onFollowUp?.('Show the direct dependents of the selected file')}>Show dependents</button>
              <button type="button" onClick={() => onFollowUp?.('Highlight dependency cycles in this codebase')}>Highlight cycles</button>
              <button type="button" onClick={() => onFollowUp?.('Propose a layered architecture for this repository')}>Propose structure</button>
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>
    </div>
  )
}
