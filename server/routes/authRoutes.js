import { Router } from 'express'
import { getAuthConfig, isValidReturnTo, cookieOptions, csrfCookieOptions } from '../auth/config.js'
import { decryptSecret, encryptSecret, randomToken, sha256 } from '../auth/crypto.js'
import { readOauthBinding, readSessionToken } from '../auth/cookies.js'
import { createMockProvider } from '../auth/providers/mock.js'
import { createWorkOSProvider } from '../auth/providers/workos.js'
import { createSession, issueCsrfToken, revokeSession } from '../auth/session.js'
import {
  authTablesReady,
  tenantSchemaReady,
  consumeAuthState,
  createAuthState,
  upsertUser,
} from '../db/authQueries.js'
import { BadRequestError, ServiceUnavailableError } from '../errors/ApiError.js'
import { requireAuth, requireCsrf } from '../middleware/auth.js'
import { authFlowRateLimit } from '../middleware/globalRateLimit.js'

const router = Router()

function providerFor(config) {
  return config.provider === 'mock' ? createMockProvider(config) : createWorkOSProvider(config)
}

function noStore(res) {
  res.set('Cache-Control', 'no-store')
}

function authUnavailable(res) {
  noStore(res)
  res.status(503).json({ code: 'AUTH_NOT_INITIALIZED', message: 'Authentication is not initialized.' })
}

function errorRedirect(res, config, code) {
  noStore(res)
  res.redirect(`${config.allowedOrigin}/?auth_error=${encodeURIComponent(code)}`)
}

router.get('/config', (req, res) => {
  const config = getAuthConfig()
  noStore(res)
  res.json({
    mode: config.mode,
    provider: config.mode === 'authenticated' ? config.provider : null,
    authReady: config.mode === 'authenticated' ? authTablesReady() : false,
    tenantReady: config.mode === 'authenticated' ? tenantSchemaReady() : false,
    cookie: { secure: config.cookieSecure, sameSite: config.cookieSameSite },
    allowedOrigin: config.allowedOrigin,
    redirectUri: config.redirectUri,
  })
})

router.get('/login', authFlowRateLimit, async (req, res, next) => {
  try {
    const config = getAuthConfig()
    if (config.mode !== 'authenticated') return res.status(404).json({ code: 'NOT_FOUND' })
    if (!authTablesReady() || !tenantSchemaReady()) return authUnavailable(res)
    const returnTo = typeof req.query.returnTo === 'string' ? req.query.returnTo : '/'
    if (!isValidReturnTo(returnTo, config)) throw new BadRequestError('Invalid redirect destination.')
    const state = randomToken(24)
    const provider = providerFor(config)
    const { url, codeVerifier } = await provider.createAuthorizationUrl({ state, redirectUri: config.redirectUri })
    const browserBinding = randomToken(24)
    createAuthState({
      stateHash: sha256(state),
      verifierEncrypted: encryptSecret(codeVerifier, config.stateKey),
      browserBindingHash: sha256(browserBinding),
      returnTo,
      redirectUri: config.redirectUri,
    })
    res.cookie(config.oauthStateCookieName, browserBinding, { ...cookieOptions(config), maxAge: 10 * 60 * 1000 })
    noStore(res)
    return res.redirect(url)
  } catch (error) {
    return next(error)
  }
})

router.get('/callback', authFlowRateLimit, async (req, res) => {
  try {
    const config = getAuthConfig()
    if (config.mode !== 'authenticated') return res.status(404).json({ code: 'NOT_FOUND' })
    if (!authTablesReady() || !tenantSchemaReady()) return authUnavailable(res)
    const browserBinding = readOauthBinding(req, config.oauthStateCookieName)
    res.clearCookie(config.oauthStateCookieName, { path: '/' })
    if (req.query.error || !req.query.code || !req.query.state) {
      return errorRedirect(res, config, 'AUTH_CALLBACK_INVALID')
    }
    const stateRow = consumeAuthState(
      sha256(String(req.query.state)),
      browserBinding ? sha256(browserBinding) : null,
    )
    if (!stateRow) return errorRedirect(res, config, 'AUTH_STATE_INVALID')
    const codeVerifier = decryptSecret(stateRow.verifier_encrypted, config.stateKey)
    const identity = await providerFor(config).authenticate({
      code: String(req.query.code),
      codeVerifier,
    })
    const user = upsertUser(identity)
    if (user.status !== 'active') return errorRedirect(res, config, 'ACCOUNT_SUSPENDED')
    const incomingToken = readSessionToken(req, config.cookieName)
    const session = createSession(user, identity.workosSessionId, incomingToken)
    res.cookie(config.cookieName, session.token, cookieOptions(config))
    res.cookie(config.csrfCookieName, session.csrfToken, csrfCookieOptions(config))
    noStore(res)
    return res.redirect(stateRow.return_to)
  } catch {
    return errorRedirect(res, getAuthConfig(), 'AUTH_CALLBACK_FAILED')
  }
})

router.get('/me', requireAuth, (req, res) => {
  const config = getAuthConfig()
  noStore(res)
  if (!req.auth) return res.json({ mode: 'local', authenticated: false, user: null })
  return res.json({
    mode: 'authenticated',
    authenticated: true,
    provider: config.provider,
    user: {
      id: req.auth.userId,
      email: req.auth.email,
      displayName: req.auth.displayName,
    },
  })
})

router.get('/csrf', requireAuth, (req, res) => {
  const config = getAuthConfig()
  if (!req.auth) return res.json({ csrfToken: null })
  const csrfToken = issueCsrfToken(req.auth.sessionToken)
  res.cookie(config.csrfCookieName, csrfToken, csrfCookieOptions(config))
  noStore(res)
  return res.json({ csrfToken })
})

router.post('/logout', requireAuth, requireCsrf, async (req, res, next) => {
  try {
    const config = getAuthConfig()
    const logoutUrl = await providerFor(config).getLogoutUrl(req.auth.session.workos_session_id)
    revokeSession(req.auth.sessionToken)
    res.clearCookie(config.cookieName, { path: '/' })
    res.clearCookie(config.csrfCookieName, { path: '/' })
    noStore(res)
    return res.json({ logoutUrl })
  } catch (error) {
    return next(error)
  }
})

export default router
