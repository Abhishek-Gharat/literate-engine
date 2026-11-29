export default function AuthScreen({ status, error, provider, onLogin, onRetry }) {
  const loading = status === 'loading'
  const backendDown = error?.code === 'AUTH_BACKEND_UNAVAILABLE'
  const expired = status === 'expired'
  const title = loading
    ? 'Checking your session'
    : backendDown
      ? 'Authentication service unavailable'
      : expired
        ? 'Your session has ended'
        : 'Sign in to ReactViz'

  const message = loading
    ? 'Verifying your authentication state.'
    : backendDown
      ? 'The backend is unavailable. ReactViz will not fall back to local or anonymous data in authenticated mode.'
      : expired
        ? 'Sign in again to continue.'
        : 'ReactViz is available to authenticated users only in this mode.'

  return (
    <div data-testid="auth-screen" style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100vh',
      background: 'var(--bg-main)',
      color: 'var(--text-primary)',
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
    }}>
      <div style={{
        width: 380,
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-default)',
        borderRadius: 12,
        padding: 28,
        boxShadow: '0 12px 32px rgba(27, 32, 40, 0.06)',
      }}>
        <div style={{ fontSize: 13, fontWeight: 600, letterSpacing: '0.08em', color: 'var(--accent-default)' }}>
          REACTVIZ
        </div>
        <h1 style={{ fontSize: 20, margin: '16px 0 8px' }}>{title}</h1>
        <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)', margin: 0 }}>
          {message}
        </p>
        {provider && (
          <div data-testid="auth-provider" style={{ fontSize: 11, marginTop: 12, color: 'var(--text-muted)' }}>
            Identity provider: {provider}
          </div>
        )}
        {error && !loading && (
          <div data-testid="auth-error" style={{
            marginTop: 16,
            padding: '10px 12px',
            borderRadius: 8,
            background: 'var(--bg-input)',
            color: 'var(--text-secondary)',
            fontSize: 12,
          }}>
            {error.message}
          </div>
        )}
        {loading ? (
          <div data-testid="auth-loading" style={{ marginTop: 24, fontSize: 12, color: 'var(--text-muted)' }}>
            Loading…
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8, marginTop: 24 }}>
            <button
              type="button"
              data-testid="auth-sign-in"
              onClick={onLogin}
              disabled={backendDown}
              style={{
                flex: 1,
                border: 0,
                borderRadius: 8,
                padding: '10px 14px',
                background: 'var(--accent-default)',
                color: '#fff',
                fontSize: 13,
                fontWeight: 600,
                cursor: backendDown ? 'not-allowed' : 'pointer',
                opacity: backendDown ? 0.5 : 1,
              }}
            >
              Continue with WorkOS
            </button>
            {backendDown && (
              <button
                type="button"
                onClick={onRetry}
                style={{
                  border: '1px solid var(--border-default)',
                  borderRadius: 8,
                  padding: '10px 14px',
                  background: 'transparent',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                Retry
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
