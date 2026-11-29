const buildMode = typeof import.meta.env !== 'undefined' && import.meta.env.VITE_REACTVIZ_AUTH_MODE === 'authenticated'
  ? 'authenticated'
  : 'local'

let runtime = {
  mode: buildMode,
  provider: null,
  authReady: false,
  tenantReady: false,
  loaded: false,
  backendUnavailable: false,
  cookie: null,
  allowedOrigin: null,
  redirectUri: null,
}

export function getAuthMode() {
  return runtime.mode
}

export function isAuthMode() {
  return runtime.mode === 'authenticated'
}

export function isLocalAnalysisAllowed() {
  return runtime.mode === 'local'
}

export function getRuntimeConfig() {
  return runtime
}

export async function loadRuntimeConfig() {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 3000)
  try {
    const response = await fetch('/api/auth/config', { credentials: 'include', signal: controller.signal })
    if (!response.ok) throw new Error(`config status ${response.status}`)
    const data = await response.json()
    if (buildMode === 'authenticated' && data.mode !== 'authenticated') {
      runtime = { ...runtime, mode: 'authenticated', backendUnavailable: true, loaded: true }
      return runtime
    }
    runtime = {
      mode: data.mode === 'authenticated' ? 'authenticated' : 'local',
      provider: data.provider || null,
      authReady: Boolean(data.authReady),
      tenantReady: Boolean(data.tenantReady),
      loaded: true,
      backendUnavailable: false,
      cookie: data.cookie || null,
      allowedOrigin: data.allowedOrigin || null,
      redirectUri: data.redirectUri || null,
    }
    return runtime
  } catch {
    runtime = { ...runtime, loaded: true, backendUnavailable: buildMode === 'authenticated' }
    return runtime
  } finally {
    clearTimeout(timeout)
  }
}
