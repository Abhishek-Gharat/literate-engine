import { randomUUID } from 'node:crypto'
import { getDatabase } from '../db/init.js'
import { deleteCredential } from '../ai/credentialStore.js'
import { abortForSession } from '../ai/requestRegistry.js'

function now(offsetMs = 0) {
  return new Date(Date.now() + offsetMs).toISOString()
}

export function authTablesReady() {
  const db = getDatabase()
  const rows = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('users','sessions','auth_states')").all()
  return rows.length === 3
}

export function tenantSchemaReady() {
  try {
    const db = getDatabase()
    const projectColumns = db.prepare('PRAGMA table_info(projects)').all().map((column) => column.name)
    const stateColumns = db.prepare('PRAGMA table_info(auth_states)').all().map((column) => column.name)
    return projectColumns.includes('owner_user_id')
      && projectColumns.includes('deleted_at')
      && stateColumns.includes('browser_binding_hash')
  } catch {
    return false
  }
}

export function shareSchemaReady() {
  try {
    const db = getDatabase()
    return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'share_links'").get())
  } catch {
    return false
  }
}

export function upsertUser({ externalSubject, provider, email, displayName }) {
  const db = getDatabase()
  const existing = db.prepare('SELECT * FROM users WHERE external_subject = ?').get(externalSubject)
  if (existing) {
    if (existing.status !== 'active') return { ...existing, suspended: true }
    db.prepare('UPDATE users SET email = ?, display_name = ?, updated_at = ? WHERE id = ?').run(
      email || existing.email,
      displayName || existing.display_name,
      now(),
      existing.id,
    )
    return db.prepare('SELECT * FROM users WHERE id = ?').get(existing.id)
  }
  const id = randomUUID()
  db.prepare(`
    INSERT INTO users (id, external_subject, provider, email, display_name, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'active', ?, ?)
  `).run(id, externalSubject, provider, email || null, displayName || null, now(), now())
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id)
}

export function getUserById(userId) {
  return getDatabase().prepare('SELECT * FROM users WHERE id = ?').get(userId)
}

export function setUserStatus(userId, status) {
  const db = getDatabase()
  const sessionHashes = db.prepare('SELECT id_hash FROM sessions WHERE user_id = ?').all(userId).map((row) => row.id_hash)
  const update = db.transaction(() => {
    db.prepare("UPDATE users SET status = ?, updated_at = ? WHERE id = ?").run(status, now(), userId)
    db.prepare('UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE user_id = ?').run(now(), userId)
  })
  update()
  for (const hash of sessionHashes) {
    deleteCredential(hash)
    abortForSession(hash)
  }
  return getUserById(userId)
}

export function createAuthState({ stateHash, verifierEncrypted, browserBindingHash, returnTo, redirectUri, lifetimeMinutes = 10 }) {
  const db = getDatabase()
  db.prepare('DELETE FROM auth_states WHERE expires_at < ?').run(now())
  db.prepare(`
    INSERT INTO auth_states (state_hash, verifier_encrypted, browser_binding_hash, return_to, redirect_uri, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(stateHash, verifierEncrypted, browserBindingHash, returnTo, redirectUri, now(), now(lifetimeMinutes * 60 * 1000))
}

export function consumeAuthState(stateHash, browserBindingHash) {
  const db = getDatabase()
  const claim = db.transaction(() => {
    const row = db.prepare('SELECT * FROM auth_states WHERE state_hash = ?').get(stateHash)
    if (!row || row.used_at || row.expires_at < now()) return null
    if (!browserBindingHash || !row.browser_binding_hash || row.browser_binding_hash !== browserBindingHash) return null
    const updated = db.prepare('UPDATE auth_states SET used_at = ? WHERE state_hash = ? AND used_at IS NULL').run(now(), stateHash)
    if (updated.changes !== 1) return null
    return row
  })
  return claim()
}

export function insertSession({ idHash, userId, csrfHash, workosSessionId, idleMinutes, absoluteHours }) {
  const db = getDatabase()
  db.prepare(`
    INSERT INTO sessions (id_hash, user_id, csrf_hash, workos_session_id, created_at, last_seen_at, idle_expires_at, absolute_expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    idHash,
    userId,
    csrfHash,
    workosSessionId || null,
    now(),
    now(),
    now(idleMinutes * 60 * 1000),
    now(absoluteHours * 60 * 60 * 1000),
  )
}

export function getSessionByHash(idHash) {
  return getDatabase().prepare(`
    SELECT s.*, u.email, u.display_name, u.status AS user_status
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.id_hash = ?
  `).get(idHash)
}

export function touchSession(idHash, idleMinutes) {
  getDatabase().prepare('UPDATE sessions SET last_seen_at = ?, idle_expires_at = ? WHERE id_hash = ?').run(
    now(),
    now(idleMinutes * 60 * 1000),
    idHash,
  )
}

export function updateSessionCsrf(idHash, csrfHash) {
  getDatabase().prepare('UPDATE sessions SET csrf_hash = ? WHERE id_hash = ?').run(csrfHash, idHash)
}

export function revokeSessionHash(idHash) {
  getDatabase().prepare('UPDATE sessions SET revoked_at = ? WHERE id_hash = ? AND revoked_at IS NULL').run(now(), idHash)
}

export function revokeUserSessions(userId) {
  const db = getDatabase()
  const hashes = db.prepare('SELECT id_hash FROM sessions WHERE user_id = ?').all(userId).map((row) => row.id_hash)
  db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(now(), userId)
  for (const hash of hashes) {
    deleteCredential(hash)
    abortForSession(hash)
  }
}
