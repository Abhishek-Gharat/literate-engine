import React, { useState } from 'react'
import { COLORS, TYPOGRAPHY, BORDER_RADIUS } from '../../styles/constants.js'
import ApiKeyInput from '../inspector/ApiKeyInput.jsx'
import { AnimateTabs, AnimateCopyButton } from '../ui/animate'

export default function RefactorModal({
  issue,
  plan,
  planMeta = null,
  validationWarnings = [],
  loading,
  error,
  apiKey,
  onApiKeyChange,
  onRegenerate,
  onRetry,
  onClose,
}) {
  const [activeTab, setActiveTab] = useState('diffs') // 'diffs' | 'strategy' | 'patch'
  const [showKeyConfig, setShowKeyConfig] = useState(false)

  if (!issue) return null

  const handleDownloadPatch = () => {
    if (!plan?.patch) return
    const blob = new Blob([plan.patch], { type: 'text/x-diff;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const targetName = (issue.source || issue.node?.id || 'refactor').replace(/[^a-zA-Z0-9]/g, '_')
    link.download = `reactviz-fix-${targetName}.patch`
    link.href = url
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const issueTitle =
    issue.type === 'cycle'
      ? `Circular Dependency: ${issue.source} ↔ ${issue.target}`
      : issue.type === 'god_component' || issue.type === 'most_connected'
      ? `Decompose God Component: ${issue.node?.data?.label || issue.node?.id}`
      : `Refactor Target: ${issue.node?.data?.label || issue.node?.id}`

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(19, 36, 46, 0.28)',
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '880px',
          maxHeight: '90vh',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-default)',
          borderRadius: '10px',
          boxShadow: '0 18px 44px rgba(27, 32, 40, 0.16)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: 'var(--text-primary)',
          fontFamily: TYPOGRAPHY.fontFamily.sans,
        }}
      >
        {/* ── HEADER ── */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-default)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg-surface)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'var(--primary-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '16px',
              }}
            >
              ✨
            </span>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ fontSize: '15px', fontWeight: '600', margin: 0 }}>
                  AI Architecture Refactor & Patch Generator
                </h2>
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: '700',
                    textTransform: 'uppercase',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    background: plan?.isOffline ? 'var(--bg-hover)' : 'var(--primary-muted)',
                    border: '1px solid var(--border-light)',
                    color: plan?.isOffline ? 'var(--text-secondary)' : 'var(--status-success)',
                  }}
                >
                  {plan?.isOffline ? '⚡ Instant AST Rule Engine' : (planMeta?.actualModel || planMeta?.model || 'OpenRouter AI')}
                </span>
              </div>
              <div
                style={{
                  fontSize: '12px',
                  color: 'var(--text-secondary)',
                  marginTop: '2px',
                  fontFamily: TYPOGRAPHY.fontFamily.mono,
                }}
              >
                {issueTitle}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {plan?.patch && (
              <>
                <button
                  onClick={handleDownloadPatch}
                  style={{
                    padding: '6px 12px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-light)',
                    borderRadius: '6px',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    transition: 'all 0.15s',
                  }}
                  title="Download unified git patch file"
                >
                  <span>⬇</span> Download .patch
                </button>
                <AnimateCopyButton
                  textToCopy={plan.patch}
                  label="Copy Patch"
                  copiedLabel="Copied Patch!"
                />
              </>
            )}

            <button
              onClick={() => setShowKeyConfig((v) => !v)}
              style={{
                padding: '6px',
                background: 'transparent',
                border: '1px solid var(--border-default)',
                borderRadius: '6px',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                fontSize: '13px',
              }}
              title="Configure OpenRouter API Key"
            >
              ⚙
            </button>

            <button
              onClick={onClose}
              style={{
                width: '28px',
                height: '28px',
                background: 'transparent',
                border: 'none',
                borderRadius: '6px',
                color: 'var(--text-muted)',
                fontSize: '18px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              ×
            </button>
          </div>
        </div>

        {/* ── API KEY CONFIG ACCORDION ── */}
        {showKeyConfig && (
          <div
            style={{
              padding: '12px 20px',
              background: 'var(--bg-surface)',
              borderBottom: '1px solid var(--border-default)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
            }}
          >
            <div style={{ flex: 1, maxWidth: '480px' }}>
              <ApiKeyInput
                apiKey={apiKey}
                onKeyChange={onApiKeyChange}
              />
            </div>
            <button
              onClick={onRegenerate}
              disabled={loading}
              style={{
                padding: '6px 14px',
                background: 'var(--bg-hover)',
                border: '1px solid var(--border-light)',
                borderRadius: '6px',
                color: 'var(--text-primary)',
                fontSize: '12px',
                fontWeight: '600',
                cursor: loading ? 'not-allowed' : 'pointer',
              }}
            >
              🔄 Re-run with AI
            </button>
          </div>
        )}

        {/* ── TABS (AnimateTabs from Animate UI) ── */}
        <div
          style={{
            display: 'flex',
            borderBottom: '1px solid var(--border-default)',
            background: 'var(--bg-surface)',
            padding: '8px 20px',
          }}
        >
          <AnimateTabs
            tabs={[
              { id: 'diffs', label: 'Refactored Files', icon: '📄', badge: plan?.files?.length || 0 },
              { id: 'strategy', label: 'Decoupling Strategy', icon: '📐' },
              { id: 'patch', label: 'Unified Git Diff', icon: '⚡' },
            ]}
            activeTab={activeTab}
            onChange={setActiveTab}
            layoutId="refactor-modal-active-tab-pill"
          />
        </div>

        {/* ── BODY ── */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px' }}>
          {loading && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '60px 0',
                gap: '12px',
              }}
            >
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  border: '3px solid var(--border-default)',
                  borderTopColor: 'var(--accent-default)',
                  borderRadius: '50%',
                  animation: 'spin 0.8s linear infinite',
                }}
              />
              <style>{`@keyframes spin { 100% { transform: rotate(360deg); } }`}</style>
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                Analyzing AST and synthesizing architectural decoupling patch...
              </div>
            </div>
          )}

          {!loading && error && (
            <div
              style={{
                padding: '16px',
                background: 'var(--bg-hover)',
                border: '1px solid var(--border-light)',
                borderRadius: '8px',
                color: 'var(--status-error)',
                fontSize: '13px',
              }}
            >
              <strong>Error:</strong> {error}
            </div>
          )}

          {!loading && plan && (
            <>
              {planMeta?.truncated && (
                <div data-testid="refactor-truncation-warning" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--status-warning)', marginBottom: 10 }}>
                  <span>{planMeta.warning || 'Response truncated.'}</span>
                  <button type="button" onClick={onRetry} style={{ border: '1px solid var(--border-default)', borderRadius: 6, background: 'transparent', color: 'var(--accent-default)', fontSize: 10, padding: '3px 8px', cursor: 'pointer' }}>Retry</button>
                </div>
              )}
              {validationWarnings.length > 0 && (
                <div data-testid="refactor-grounding-warning" style={{ fontSize: '11px', color: 'var(--status-warning)', marginBottom: '10px', lineHeight: '1.55' }}>
                  {validationWarnings.join('. ')}
                </div>
              )}
              {plan?.offlineNotice && (
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '10px' }}>{plan.offlineNotice}</div>
              )}
              {/* TAB 1: CODE & REFACTORED FILES */}
              {activeTab === 'diffs' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {plan.files && plan.files.length > 0 ? (
                    plan.files.map((file, idx) => (
                      <div
                        key={idx}
                        style={{
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--border-default)',
                          borderRadius: '8px',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            padding: '8px 14px',
                            background: 'var(--bg-card)',
                            borderBottom: '1px solid var(--border-default)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span
                              style={{
                                fontSize: '10px',
                                fontWeight: '700',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                background: 'var(--primary-muted)',
                                color: file.status === 'created' ? 'var(--status-success)' : 'var(--status-info)',
                                border: '1px solid var(--border-light)',
                                textTransform: 'uppercase',
                              }}
                            >
                              {file.status || 'modified'}
                            </span>
                            <span
                              style={{
                                fontFamily: TYPOGRAPHY.fontFamily.mono,
                                fontSize: '12px',
                                fontWeight: '600',
                                color: 'var(--text-primary)',
                              }}
                            >
                              {file.path}
                            </span>
                          </div>

                          <AnimateCopyButton
                            textToCopy={file.code}
                            label="Copy File"
                            copiedLabel="Copied!"
                          />
                        </div>

                        <pre
                          style={{
                            margin: 0,
                            padding: '14px',
                            fontFamily: "'JetBrains Mono', monospace",
                            fontSize: '12px',
                            lineHeight: '1.5',
                            color: 'var(--text-primary)',
                            overflowX: 'auto',
                            maxHeight: '320px',
                          }}
                        >
                          <code>{file.code}</code>
                        </pre>
                      </div>
                    ))
                  ) : (
                    <div style={{ color: 'var(--text-secondary)', fontSize: '13px', textAlign: 'center', padding: '40px' }}>
                      No new files generated. Review the strategy and patch tabs for recommendations.
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: STRATEGY & DIAGNOSIS */}
              {activeTab === 'strategy' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-default)',
                      borderRadius: '8px',
                      padding: '16px',
                    }}
                  >
                    <h3
                      style={{
                        fontSize: '12px',
                        textTransform: 'uppercase',
                        letterSpacing: '0.8px',
                        color: 'var(--accent-default)',
                        marginTop: 0,
                        marginBottom: '8px',
                        fontWeight: '700',
                      }}
                    >
                      Root Cause Diagnosis
                    </h3>
                    <div
                      style={{
                        fontSize: '13px',
                        color: 'var(--text-primary)',
                        lineHeight: '1.6',
                      }}
                    >
                      {plan.diagnosis}
                    </div>
                  </div>

                  <div
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-default)',
                      borderRadius: '8px',
                      padding: '16px',
                    }}
                  >
                    <h3
                      style={{
                        fontSize: '12px',
                        textTransform: 'uppercase',
                        letterSpacing: '0.8px',
                        color: 'var(--status-info)',
                        marginTop: 0,
                        marginBottom: '12px',
                        fontWeight: '700',
                      }}
                    >
                      Step-by-Step Decoupling Strategy
                    </h3>
                    <div
                      style={{
                        fontSize: '13px',
                        color: 'var(--text-primary)',
                        lineHeight: '1.7',
                        whiteSpace: 'pre-line',
                      }}
                    >
                      {plan.strategy}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: UNIFIED GIT DIFF */}
              {activeTab === 'patch' && (
                <div>
                  <div
                    style={{
                      fontSize: '12px',
                      color: 'var(--text-secondary)',
                      marginBottom: '10px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span>Apply directly with git:</span>
                    <code
                      style={{
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: '11px',
                        background: 'var(--bg-hover)',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        color: 'var(--status-success)',
                      }}
                    >
                      git apply reactviz-fix.patch
                    </code>
                  </div>
                  <pre
                    style={{
                      margin: 0,
                      padding: '16px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-default)',
                      borderRadius: '8px',
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: '12px',
                      lineHeight: '1.5',
                      color: 'var(--text-primary)',
                      overflowX: 'auto',
                      maxHeight: '440px',
                    }}
                  >
                    {plan.patch
                      ? plan.patch.split('\n').map((line, lIdx) => {
                          const isAdd = line.startsWith('+') && !line.startsWith('+++')
                          const isDel = line.startsWith('-') && !line.startsWith('---')
                          const isHdr = line.startsWith('@@') || line.startsWith('---') || line.startsWith('+++')
                          return (
                            <div
                              key={lIdx}
                              style={{
                                color: isAdd ? 'var(--status-success)' : isDel ? 'var(--status-error)' : isHdr ? 'var(--status-info)' : 'var(--text-secondary)',
                                backgroundColor: isAdd ? 'var(--primary-muted)' : isDel ? 'var(--bg-hover)' : 'transparent',
                              }}
                            >
                              {line}
                            </div>
                          )
                        })
                      : 'No patch diff available.'}
                  </pre>
                </div>
              )}
            </>
          )}
        </div>

        {/* ── FOOTER ── */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--border-default)',
            background: 'var(--bg-surface)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '12px',
            color: 'var(--text-secondary)',
          }}
        >
          <span>
            {plan?.isOffline
              ? '⚡ Instant rule-based solution ready to download or copy.'
              : '🤖 Powered by OpenRouter AI architectural analysis.'}
          </span>
          <button
            onClick={onClose}
            style={{
              padding: '6px 14px',
              background: 'var(--bg-hover)',
              border: '1px solid var(--border-light)',
              borderRadius: '6px',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: '500',
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
