import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { getDatabase } from './init.js'
import { getAnalysisRun, getAnalysisRunForShare } from './queries.js'
import { auditEvent } from './ownerQueries.js'
import { BadRequestError, ForbiddenError, NotFoundError } from '../errors/ApiError.js'
import { LIMITS } from '../config/limits.js'

export const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/
export const SHARE_EXPIRY_OPTIONS = { '1h': 1, '7d': 168, '30d': 720 }

function now(offsetMs = 0) {
  return new Date(Date.now() + offsetMs).toISOString()
}

export function generateShareToken() {
  return randomBytes(32).toString('base64url')
}

export function hashShareToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

export function isValidShareToken(token) {
  return typeof token === 'string' && SHARE_TOKEN_PATTERN.test(token)
}

export function createShareGrant({ runId, ownerUserId, expiry = '7d', actorUserId = ownerUserId }) {
  if (!ownerUserId) throw new NotFoundError('RUN_NOT_FOUND', 'Run not found.')
  const hours = SHARE_EXPIRY_OPTIONS[expiry]
  if (!hours) throw new BadRequestError('Invalid share expiry option.')

  const db = getDatabase()
  const create = db.transaction(() => {
    const run = getAnalysisRun(runId, ownerUserId)
    if (!run) throw new NotFoundError('RUN_NOT_FOUND', 'Run not found.')
    const active = db.prepare(`
      SELECT COUNT(*) AS count FROM share_links
      WHERE resource_type = 'run' AND resource_id = ? AND revoked_at IS NULL AND expires_at > ?
    `).get(runId, now()).count
    if (active >= LIMITS.maxSharesPerRun) {
      throw new ForbiddenError('SHARE_QUOTA_EXCEEDED', 'Active share limit reached for this run.')
    }
    const token = generateShareToken()
    const id = randomUUID()
    const createdAt = now()
    const expiresAt = now(hours * 60 * 60 * 1000)
    db.prepare(`
      INSERT INTO share_links (id, resource_type, resource_id, token_hash, created_by, permission, expires_at, created_at)
      VALUES (?, 'run', ?, ?, ?, 'read_snapshot', ?, ?)
    `).run(id, runId, hashShareToken(token), ownerUserId, expiresAt, createdAt)
    auditEvent({
      actorUserId,
      action: 'CREATE_SHARE_GRANT',
      resourceType: 'run',
      resourceId: runId,
      outcome: 'SUCCESS',
      metadata: { shareId: id, expiry },
    })
    return { id, token, resourceType: 'run', resourceId: runId, createdAt, expiresAt }
  })
  return create()
}

export function listShareGrants({ ownerUserId, runId = null }) {
  if (!ownerUserId) throw new NotFoundError('RUN_NOT_FOUND', 'Run not found.')
  const db = getDatabase()
  if (runId) {
    const run = getAnalysisRun(runId, ownerUserId)
    if (!run) throw new NotFoundError('RUN_NOT_FOUND', 'Run not found.')
    return db.prepare(`
      SELECT id, resource_type, resource_id, created_at, expires_at, revoked_at, last_used_at
      FROM share_links
      WHERE created_by = ? AND resource_type = 'run' AND resource_id = ?
      ORDER BY created_at DESC
    `).all(ownerUserId, runId)
  }
  return db.prepare(`
    SELECT id, resource_type, resource_id, created_at, expires_at, revoked_at, last_used_at
    FROM share_links
    WHERE created_by = ?
    ORDER BY created_at DESC
  `).all(ownerUserId)
}

export function revokeShareGrant({ shareId, ownerUserId, actorUserId = ownerUserId }) {
  if (!ownerUserId) throw new NotFoundError('SHARE_NOT_FOUND', 'Share not found.')
  const db = getDatabase()
  const revoke = db.transaction(() => {
    const grant = db.prepare(`
      SELECT s.id, s.resource_id, s.revoked_at
      FROM share_links s
      JOIN analysis_runs r ON r.id = s.resource_id
      JOIN projects p ON p.id = r.project_id
      WHERE s.id = ? AND s.resource_type = 'run' AND s.created_by = ? AND p.owner_user_id = ?
    `).get(shareId, ownerUserId, ownerUserId)
    if (!grant) throw new NotFoundError('SHARE_NOT_FOUND', 'Share not found.')
    if (!grant.revoked_at) {
      db.prepare('UPDATE share_links SET revoked_at = ? WHERE id = ?').run(now(), shareId)
      auditEvent({
        actorUserId,
        action: 'REVOKE_SHARE_GRANT',
        resourceType: 'run',
        resourceId: grant.resource_id,
        outcome: 'SUCCESS',
        metadata: { shareId },
      })
    }
    return { id: shareId, revoked: true }
  })
  return revoke()
}

export function resolveShareGrant(token) {
  if (!isValidShareToken(token)) return null
  const db = getDatabase()
  const resolve = db.transaction(() => {
    const grant = db.prepare(`
      SELECT s.id, s.resource_id, s.expires_at, s.revoked_at
      FROM share_links s
      JOIN analysis_runs r ON r.id = s.resource_id
      JOIN projects p ON p.id = r.project_id
      WHERE s.token_hash = ? AND s.resource_type = 'run'
        AND s.revoked_at IS NULL AND s.expires_at > ?
        AND p.owner_user_id IS NOT NULL AND p.deleted_at IS NULL
    `).get(hashShareToken(token), now())
    if (!grant) return null
    db.prepare('UPDATE share_links SET last_used_at = ? WHERE id = ?').run(now(), grant.id)
    return getAnalysisRunForShare(grant.resource_id)
  })
  return resolve()
}
