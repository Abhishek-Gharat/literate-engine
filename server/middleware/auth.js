import { getAuthConfig, isAuthenticatedMode } from '../auth/config.js'
import { readCsrfToken, readSessionToken } from '../auth/cookies.js'
import { resolveSession, verifyCsrfToken } from '../auth/session.js'
import { authTablesReady } from '../db/authQueries.js'
import { ForbiddenError, ServiceUnavailableError, UnauthorizedError } from '../errors/ApiError.js'

const reasonCodes = {
  missing: 'SESSION_MISSING',
  invalid: 'SESSION_INVALID',
  revoked: 'SESSION_REVOKED',
  expired: 'SESSION_EXPIRED',
  suspended: 'ACCOUNT_SUSPENDED',
}

export function requireAuth(req, _res, next) {
  if (!isAuthenticatedMode()) {
    req.auth = null
    return next()
  }
  if (!authTablesReady()) {
    return next(new ServiceUnavailableError('AUTH_NOT_INITIALIZED', 'Authentication is not initialized.'))
  }
  const config = getAuthConfig()
  const token = readSessionToken(req, config.cookieName)
  const { session, reason } = resolveSession(token)
  if (!session) {
    return next(new UnauthorizedError(reasonCodes[reason] || 'SESSION_INVALID', 'Authentication is required.'))
  }
  req.auth = {
    userId: session.user_id,
    email: session.email,
    displayName: session.display_name,
    sessionToken: token,
    session,
  }
  return next()
}

export function requireCsrf(req, _res, next) {
  if (!isAuthenticatedMode() || ['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  const config = getAuthConfig()
  const origin = req.headers.origin
  if (origin && origin !== config.allowedOrigin) {
    return next(new ForbiddenError('ORIGIN_REJECTED', 'Cross-origin mutations are not allowed.'))
  }
  const cookieToken = readCsrfToken(req, config.csrfCookieName)
  const headerToken = req.headers['x-csrf-token']
  if (!verifyCsrfToken(req.auth?.session, cookieToken, headerToken)) {
    return next(new ForbiddenError('CSRF_INVALID', 'A valid CSRF token is required.'))
  }
  return next()
}

export function blockTenantData(_req, _res, next) {
  if (!isAuthenticatedMode()) return next()
  return next(new ForbiddenError('TENANT_ENFORCEMENT_PENDING', 'Project and run access is disabled until tenant enforcement is implemented.'))
}
