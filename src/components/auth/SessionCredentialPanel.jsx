import { useEffect, useState } from 'react'
import { getCredentialStatus, removeSessionCredential, setSessionCredential } from '../../services/aiCredentialApi.js'
import ApiKeyInput from '../inspector/ApiKeyInput.jsx'
import ModelSelect from './ModelSelect.jsx'

export default function SessionCredentialPanel({ selectedModel, onModelChange, models }) {
  const [status, setStatus] = useState({ configured: false, last4: null })
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let current = true
    getCredentialStatus()
      .then((data) => {
        if (current) setStatus(data)
      })
      .catch(() => {
        if (current) setStatus({ configured: false, last4: null })
      })
    return () => {
      current = false
    }
  }, [])

  const save = async () => {
    setBusy(true)
    setMessage('')
    try {
      const data = await setSessionCredential(value.trim())
      setStatus(data)
      setValue('')
      setMessage(`Session credential configured (ending ${data.last4}).`)
    } catch (error) {
      setMessage(error.message || 'Could not save the credential.')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    setMessage('')
    try {
      await removeSessionCredential()
      setStatus({ configured: false, last4: null })
      setValue('')
      setMessage('Session credential removed.')
    } catch (error) {
      setMessage(error.message || 'Could not remove the credential.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section style={{ marginBottom: '20px' }} data-testid="session-credential-panel">
      <div style={{
        fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)',
        textTransform: 'uppercase', letterSpacing: '1.4px', marginBottom: '10px'
      }}>AI · Session-only credential</div>
      <p style={{ margin: '0 0 12px', fontSize: '11px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
        Stored only in server memory for this validated session. AI requests are sent to OpenRouter and may include repository paths, statistics and up to 1200 characters of source excerpts. The provider may process and retain that data. Session-only storage does not protect against a fully compromised server process.
      </p>
      <div style={{ fontSize: 12, marginBottom: 10 }}>
        {status.configured ? `Configured (ending ${status.last4})` : 'Not configured'}
      </div>
      <ApiKeyInput apiKey={value} onKeyChange={setValue} inputTestId="session-credential-input" />
      <ModelSelect value={selectedModel} onChange={onModelChange} models={models} />
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <button
          type="button"
          onClick={save}
          disabled={busy || !value.trim()}
          data-testid="save-session-credential"
          style={{
            padding: '7px 12px', border: 0, borderRadius: 7,
            background: 'var(--accent-default)', color: '#fff', fontSize: 12, cursor: busy ? 'not-allowed' : 'pointer'
          }}
        >{busy ? 'Working…' : 'Save'}</button>
        <button
          type="button"
          onClick={remove}
          disabled={busy || !status.configured}
          data-testid="remove-session-credential"
          style={{
            padding: '7px 12px', border: '1px solid var(--border-default)', borderRadius: 7,
            background: 'transparent', color: 'var(--text-secondary)', fontSize: 12, cursor: busy ? 'not-allowed' : 'pointer'
          }}
        >Remove</button>
      </div>
      {message && <div data-testid="session-credential-message" style={{ marginTop: 8, fontSize: 11, color: 'var(--text-muted)' }}>{message}</div>}
    </section>
  )
}
