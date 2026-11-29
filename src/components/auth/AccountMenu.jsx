import { useState } from 'react'
import { ChevronDown, LogOut } from 'lucide-react'

export default function AccountMenu({ user, provider, onLogout }) {
  const [open, setOpen] = useState(false)
  const label = user?.displayName || user?.email || 'Account'
  const initial = label.slice(0, 1).toUpperCase()

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        data-testid="account-menu"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          border: '1px solid var(--border-default)',
          borderRadius: 8,
          background: 'var(--bg-surface)',
          color: 'var(--text-primary)',
          padding: '5px 8px',
          fontSize: 12,
          cursor: 'pointer',
        }}
      >
        <span style={{
          width: 20,
          height: 20,
          borderRadius: '50%',
          background: 'var(--color-primary-muted)',
          color: 'var(--accent-default)',
          display: 'grid',
          placeItems: 'center',
          fontWeight: 600,
        }}>{initial}</span>
        <span>{user?.email || 'Signed in'}</span>
        <ChevronDown size={12} />
      </button>
      {open && (
        <div style={{
          position: 'absolute',
          right: 0,
          top: 'calc(100% + 6px)',
          width: 220,
          zIndex: 60,
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-default)',
          borderRadius: 10,
          padding: 10,
          boxShadow: '0 12px 28px rgba(27, 32, 40, 0.10)',
        }}>
          <div style={{ fontSize: 12, fontWeight: 600 }}>{label}</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{provider || 'identity provider'}</div>
          <button
            type="button"
            data-testid="sign-out-button"
            onClick={() => { setOpen(false); onLogout() }}
            style={{
              marginTop: 10,
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              border: 0,
              borderRadius: 6,
              background: 'transparent',
              color: 'var(--text-primary)',
              padding: '8px 6px',
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            <LogOut size={13} /> Sign out
          </button>
        </div>
      )}
    </div>
  )
}
