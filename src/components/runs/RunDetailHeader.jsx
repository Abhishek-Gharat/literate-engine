import React, { useEffect, useState } from 'react'
import { isAuthMode } from '../../services/runtimeConfig.js'
import { createShare, listShares, revokeShare } from '../../services/sharesApi.js'

async function copyToClipboard(value) {
  try {
    await navigator.clipboard.writeText(value)
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = value
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
  }
}

export default function RunDetailHeader({ runId, createdAt }) {
  const [copied, setCopied] = useState(false)
  const [expiry, setExpiry] = useState('7d')
  const [shares, setShares] = useState([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const authenticated = isAuthMode()

  useEffect(() => {
    if (!authenticated || !runId) return undefined
    let current = true
    listShares(runId)
      .then((data) => {
        if (current) setShares(data.shares || [])
      })
      .catch(() => {
        if (current) setShares([])
      })
    return () => {
      current = false
    }
  }, [authenticated, runId])

  const refreshShares = async () => {
    const data = await listShares(runId)
    setShares(data.shares || [])
  }

  const handleCreateShare = async () => {
    setBusy(true)
    setMessage('')
    try {
      const { share } = await createShare({ runId, expiry })
      await copyToClipboard(`${window.location.origin}/share/${share.token}`)
      setCopied(true)
      setMessage('Private link copied. The token is shown only once.')
      await refreshShares()
      setTimeout(() => setCopied(false), 2000)
    } catch (error) {
      setMessage(error.message || 'Could not create a share link.')
    } finally {
      setBusy(false)
    }
  }

  const handleRevoke = async (shareId) => {
    setBusy(true)
    setMessage('')
    try {
      await revokeShare(shareId)
      setMessage('Share link revoked.')
      await refreshShares()
    } catch (error) {
      setMessage(error.message || 'Could not revoke the share link.')
    } finally {
      setBusy(false)
    }
  }

  const handleCopyLink = async () => {
    await copyToClipboard(`${window.location.origin}/share/${runId}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  const activeShares = shares.filter((share) => !share.revoked_at && new Date(share.expires_at) > new Date())

  return (
    <div
      style={{
        padding: '20px',
        borderBottom: '1px solid var(--border-default)',
        background: 'var(--bg-surface)'
      }}
    >
      <div
        style={{
          fontSize: '11px',
          color: 'var(--accent-default)',
          fontWeight: '600',
          textTransform: 'uppercase',
          letterSpacing: '1px',
          marginBottom: '6px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8
        }}
      >
        <span>Run Details</span>
        {authenticated ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <select
              value={expiry}
              onChange={(event) => setExpiry(event.target.value)}
              data-testid="share-expiry"
              style={{ fontSize: 10, padding: '2px 4px', border: '1px solid var(--border-default)', borderRadius: 5, background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
            >
              <option value="1h">1 hour</option>
              <option value="7d">7 days</option>
              <option value="30d">30 days</option>
            </select>
            <button
              onClick={handleCreateShare}
              disabled={busy}
              data-testid="create-share-link"
              title="Create a private, revocable read-only link"
              style={{
                background: 'var(--color-primary-muted)',
                border: '1px solid var(--color-primary-border)',
                borderRadius: '5px',
                color: 'var(--accent-default)',
                fontSize: '10px',
                fontWeight: '600',
                padding: '2px 8px',
                cursor: busy ? 'not-allowed' : 'pointer'
              }}
            >{busy ? 'Working…' : 'Create link'}</button>
          </div>
        ) : (
          <button
            onClick={handleCopyLink}
            data-testid="copy-share-link"
            title="Copy a read-only link: anyone with the link can view this run's graph and stats"
            style={{
              background: copied ? 'var(--primary-muted)' : 'var(--bg-hover)',
              border: `1px solid ${copied ? 'var(--color-primary-border)' : 'var(--border-default)'}`,
              borderRadius: '5px',
              color: copied ? 'var(--status-success)' : 'var(--text-secondary)',
              fontSize: '10px',
              fontWeight: '600',
              padding: '2px 8px',
              cursor: 'pointer'
            }}
          >{copied ? '✓ Link copied' : '🔗 Share'}</button>
        )}
      </div>
      <div
        data-testid="run-detail-id"
        style={{
          fontSize: '14px',
          color: 'var(--text-primary)',
          fontWeight: '600',
          fontFamily: 'monospace',
          wordBreak: 'break-all',
          letterSpacing: '0.5px'
        }}
      >
        {runId}
      </div>
      <div
        data-testid="run-detail-date"
        style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '8px' }}
      >
        {createdAt}
      </div>
      {authenticated && (
        <div style={{ marginTop: 12, fontSize: 11, color: 'var(--text-secondary)' }}>
          <div data-testid="active-share-count">{activeShares.length} active share link{activeShares.length === 1 ? '' : 's'}</div>
          {message && <div data-testid="share-message" style={{ marginTop: 6 }}>{message}</div>}
          {activeShares.map((share) => (
            <div key={share.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
              <span style={{ fontFamily: 'monospace', fontSize: 10 }}>{share.id.slice(0, 8)}</span>
              <span>expires {new Date(share.expires_at).toLocaleDateString()}</span>
              <button
                type="button"
                onClick={() => handleRevoke(share.id)}
                disabled={busy}
                data-testid="revoke-share"
                style={{ border: 0, background: 'transparent', color: 'var(--status-error)', fontSize: 10, cursor: busy ? 'not-allowed' : 'pointer' }}
              >Revoke</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
