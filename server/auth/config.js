const mode = process.env.REACTVIZ_AUTH_MODE === 'authenticated' ? 'authenticated' : 'local'
const provider = process.env.AUTH_PROVIDER === 'mock' ? 'mock' : 'workos'
const isProduction = process.env.NODE_ENV === 'production'

function decodeStateSecret() {
  const value = process.env.AUTH_STATE_SECRET || ''
  try {
    return Buffer.from(value, 'base64')
  } catch {
    return Buffer.alloc(0)
  }
}

export function getAuthConfig() {
  return {
    mode,
    provider,
    isProduction,
    clientId: process.env.WORKOS_CLIENT_ID || null,
    apiKey: process.env.WORKOS_API_KEY || null,
    redirectUri: process.env.AUTH_REDIRECT_URI || null,
    logoutReturnTo: process.env.AUTH_LOGOUT_RETURN_TO || null,
    allowedOrigin: process.env.AUTH_ALLOWED_FRONTEND_ORIGIN || null,
    allowedReturnTo: (process.env.AUTH_ALLOWED_RETURN_TO || '/').split(',').map((item) => item.trim()).filter(Boolean),
    cookieName: 'reactviz_session',
    csrfCookieName: 'reactviz_csrf',
    oauthStateCookieName: 'reactviz_oauth_state',
    cookieSecure: process.env.AUTH_COOKIE_SECURE === 'true',
    cookieSameSite: process.env.AUTH_COOKIE_SAME_SITE === 'none' ? 'none' : 'lax',
    idleMinutes: Number(process.env.AUTH_IDLE_MINUTES || 720),
    absoluteHours: Number(process.env.AUTH_ABSOLUTE_HOURS || 720),
    sessionSecret: process.env.AUTH_SESSION_SECRET || null,
    stateKey: decodeStateSecret(),
  }
}

export function isAuthenticatedMode() {
  return mode === 'authenticated'
}

export function cookieOptions(config) {
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    path: '/',
  }
}

export function csrfCookieOptions(config) {
  return {
    httpOnly: false,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    path: '/',
    maxAge: config.idleMinutes * 60 * 1000,
  }
}

export function validateAuthConfig() {
  if (!isAuthenticatedMode()) return { ok: true, mode: 'local' }
  const config = getAuthConfig()
  const required = ['redirectUri', 'logoutReturnTo', 'allowedOrigin', 'sessionSecret']
  const missing = required.filter((key) => !config[key])
  if (config.provider === 'workos' && (!config.clientId || !config.apiKey)) {
    missing.push('WORKOS_CLIENT_ID', 'WORKOS_API_KEY')
  }
  if (config.stateKey.length !== 32) missing.push('AUTH_STATE_SECRET')
  if (config.sessionSecret && config.sessionSecret.length < 32) missing.push('AUTH_SESSION_SECRET(length)')
  if (isProduction && config.provider === 'mock') missing.push('AUTH_PROVIDER=workos')
  if (isProduction && !config.cookieSecure) missing.push('AUTH_COOKIE_SECURE=true')
  if (config.cookieSameSite === 'none' && !config.cookieSecure) missing.push('AUTH_COOKIE_SECURE for SameSite=None')
  if (config.allowedReturnTo.some((path) => !isValidReturnTo(path, config))) missing.push('AUTH_ALLOWED_RETURN_TO')
  try {
    const redirect = new URL(config.redirectUri)
    const frontend = new URL(config.allowedOrigin)
    const logout = new URL(config.logoutReturnTo)
    if (redirect.pathname !== '/api/auth/callback') missing.push('AUTH_REDIRECT_URI(path)')
    if (redirect.hostname !== frontend.hostname) missing.push('AUTH_REDIRECT_URI(hostname)')
    if (isProduction && redirect.origin !== frontend.origin) missing.push('AUTH_REDIRECT_URI(origin)')
    if (logout.origin !== frontend.origin) missing.push('AUTH_LOGOUT_RETURN_TO(origin)')
  } catch {
    missing.push('AUTH_REDIRECT_URI/AUTH_ALLOWED_FRONTEND_ORIGIN/AUTH_LOGOUT_RETURN_TO')
  }
  if (missing.length) {
    throw new Error(`Authentication configuration invalid: ${missing.join(', ')}`)
  }
  return { ok: true, mode, provider, cookieSecure: config.cookieSecure, sameSite: config.cookieSameSite }
}

export function isValidReturnTo(value, config = getAuthConfig()) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return false
  if (!config.allowedReturnTo.includes(value)) return false
  try {
    const parsed = new URL(value, config.allowedOrigin || 'http://localhost')
    return parsed.origin === (config.allowedOrigin || 'http://localhost') && parsed.pathname === value.split('?')[0]
  } catch {
    return false
  }
}
