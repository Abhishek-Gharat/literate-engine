import React, { useRef, useState } from 'react'
import ApiKeyInput from '../inspector/ApiKeyInput'
import { useApiKey } from '../../hooks/useApiKey'
import { isAuthMode } from '../../services/runtimeConfig.js'
import SessionCredentialPanel from '../auth/SessionCredentialPanel.jsx'
import ModelSelect from '../auth/ModelSelect.jsx'
import { useModalA11y } from '../../hooks/useModalA11y.js'

const REPO_URL = 'https://github.com/Abhishek-Gharat/literate-engine'
const LOCAL_PROJECTS_KEY = 'reactviz_local_projects'

/**
 * SettingsModal - Application settings: OpenRouter API key, local data
 * management, and about info.
 *
 * Works either controlled (apiKey + onApiKeyChange from App) or standalone
 * (falls back to the persisted key in useApiKey).
 *
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {Function} props.onClose
 * @param {string} [props.apiKey]
 * @param {Function} [props.onApiKeyChange]
 */
export default function SettingsModal({ isOpen, onClose, apiKey, onApiKeyChange, selectedModel, onModelChange, models }) {
  const { apiKey: storedApiKey, handleApiKeyChange: storeApiKey } = useApiKey()
  const [cleared, setCleared] = useState(false)
  const dialogRef = useRef(null)
  useModalA11y(onClose, dialogRef)

  if (!isOpen) return null

  const effectiveApiKey = onApiKeyChange ? (apiKey ?? '') : storedApiKey
  const effectiveApiKeyChange = onApiKeyChange || storeApiKey

  const clearLocalProjects = () => {
    localStorage.removeItem(LOCAL_PROJECTS_KEY)
    setCleared(true)
    setTimeout(() => setCleared(false), 2000)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="settings-modal"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(19, 36, 46, 0.24)',
        display: 'flex',
        alignItems: 'stretch',
        justifyContent: 'flex-end',
        zIndex: 100
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        style={{
          background: 'var(--bg-surface)',
          borderLeft: '1px solid var(--border-default)',
          boxShadow: '-12px 0 32px rgba(27, 32, 40, 0.12)',
          width: 'min(440px, 100vw)',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 18px',
          borderBottom: '1px solid var(--border-default)',
          background: 'var(--bg-surface)',
          flexShrink: 0
        }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
              Preferences
            </h3>
            <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
              Model credentials, local storage, and workspace details
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close settings"
            data-testid="settings-modal-close"
            style={{
              width: '28px',
              height: '28px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-default)',
              borderRadius: '6px',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              fontSize: '14px',
              lineHeight: 1,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >×</button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px' }}>

        {isAuthMode() ? (
          <SessionCredentialPanel selectedModel={selectedModel} onModelChange={onModelChange} models={models} />
        ) : (
          <>
            <section style={{ marginBottom: '20px' }}>
              <div style={{
                fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)',
                textTransform: 'uppercase', letterSpacing: '1.4px',
                marginBottom: '10px'
              }}>AI · OpenRouter API Key</div>
              <ApiKeyInput
                apiKey={effectiveApiKey}
                onKeyChange={effectiveApiKeyChange}
              />
              <ModelSelect value={selectedModel} onChange={onModelChange} models={models} />
              <p style={{ margin: '8px 0 0', fontSize: '11px', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                Keys are masked by default. Source excerpts may be sent to OpenRouter only when you start an AI request.
              </p>
            </section>

            <section style={{ marginBottom: '20px' }}>
              <div style={{
                fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)',
                textTransform: 'uppercase', letterSpacing: '1.4px',
                marginBottom: '10px'
              }}>Data</div>
              <button
                onClick={clearLocalProjects}
                data-testid="clear-local-projects"
                style={{
                  padding: '8px 14px',
                  background: cleared ? 'var(--bg-hover)' : 'var(--bg-input)',
                  border: `1px solid ${cleared ? 'var(--status-success)' : 'var(--status-error)'}`,
                  borderRadius: '6px',
                  color: cleared ? 'var(--status-success)' : 'var(--status-error)',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer'
                }}
              >{cleared ? '✓ Local cache cleared' : 'Clear locally cached projects'}</button>
            </section>
          </>
        )}

        <section>
          <div style={{
            fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)',
            textTransform: 'uppercase', letterSpacing: '1.4px',
            marginBottom: '10px'
          }}>About</div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
            ReactViz v1.0.4 · Analysis Engine<br />
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              data-testid="settings-repo-link"
              style={{ color: 'var(--accent-default)' }}
            >GitHub repository ↗</a>
          </div>
        </section>
        </div>
      </div>
    </div>
  )
}
