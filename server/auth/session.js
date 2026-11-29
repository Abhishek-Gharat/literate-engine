import { getAuthConfig } from './config.js'
import { randomToken, safeEqual, sha256 } from './crypto.js'
import {
  getSessionByHash,
  getUserById,
  insertSession,
  revokeSessionHash,
  touchSession,
  updateSessionCsrf,
} from '../db/authQueries.js'
import { deleteCredential } from '../ai/credentialStore.js'
import { abortForSession } from '../ai/requestRegistry.js'

function invalidateSessionMemory(idHash) {
  deleteCredential(idHash)
  abortForSession(idHash)
}

export function createSession(user, workosSessionId, incomingToken = null) {
  const config = getAuthConfig()
  if (incomingToken) {
    revokeSessionHash(sha256(incomingToken))
    invalidateSessionMemory(sha256(incomingToken))
  }
  const token = randomToken(32)
  const csrfToken = randomToken(32)
  insertSession({
    idHash: sha256(token),
    userId: user.id,
    csrfHash: sha256(csrfToken),
    workosSessionId,
    idleMinutes: config.idleMinutes,
    absoluteHours: config.absoluteHours,
  })
  return { token, csrfToken }
}

export function resolveSession(token) {
  if (!token) return { session: null, reason: 'missing' }
  const config = getAuthConfig()
  const idHash = sha256(token)
  const session = getSessionByHash(idHash)
  if (!session) {
    invalidateSessionMemory(idHash)
    return { session: null, reason: 'invalid' }
  }
  if (session.user_status !== 'active' || !getUserById(session.user_id)) {
    revokeSessionHash(idHash)
    invalidateSessionMemory(idHash)
    return { session: null, reason: 'suspended' }
  }
  if (session.revoked_at) {
    invalidateSessionMemory(idHash)
    return { session: null, reason: 'revoked' }
  }
  const now = Date.now()
  if (new Date(session.absolute_expires_at).getTime() <= now) {
    revokeSessionHash(idHash)
    invalidateSessionMemory(idHash)
    return { session: null, reason: 'expired' }
  }
  if (new Date(session.idle_expires_at).getTime() <= now) {
    revokeSessionHash(idHash)
    invalidateSessionMemory(idHash)
    return { session: null, reason: 'expired' }
  }
  touchSession(idHash, config.idleMinutes)
  return { session, reason: null }
}

export function issueCsrfToken(token) {
  const csrfToken = randomToken(32)
  updateSessionCsrf(sha256(token), sha256(csrfToken))
  return csrfToken
}

export function verifyCsrfToken(session, cookieToken, headerToken) {
  if (!session || !cookieToken || !headerToken) return false
  if (!safeEqual(cookieToken, headerToken)) return false
  return safeEqual(sha256(headerToken), session.csrf_hash)
}

export function revokeSession(token) {
  if (!token) return
  revokeSessionHash(sha256(token))
  invalidateSessionMemory(sha256(token))
}
