import { abortForSession } from './requestRegistry.js'

const MAX_ENTRIES = 256
const CREDENTIAL_TTL_MS = 12 * 60 * 60 * 1000
const CREDENTIAL_PATTERN = /^sk-or-[A-Za-z0-9_-]{16,200}$/

const entries = new Map()
let nextGeneration = 1

export function isValidCredential(value) {
  return typeof value === 'string' && CREDENTIAL_PATTERN.test(value.trim())
}

export function cleanupExpired() {
  const now = Date.now()
  for (const [key, entry] of entries) {
    if (entry.expiresAt > now) continue
    abortForSession(key, entry.generation)
    entries.delete(key)
  }
}

export function setCredential(sessionHash, credential, userId) {
  if (!sessionHash || !isValidCredential(credential)) throw new Error('INVALID_CREDENTIAL')
  cleanupExpired()
  const existing = entries.get(sessionHash)
  if (existing) abortForSession(sessionHash, existing.generation)
  const now = Date.now()
  const entry = {
    credential: credential.trim(),
    userId,
    createdAt: existing?.createdAt || now,
    expiresAt: now + CREDENTIAL_TTL_MS,
    lastUsedAt: null,
    generation: nextGeneration++,
  }
  entries.set(sessionHash, entry)
  while (entries.size > MAX_ENTRIES) {
    const oldest = [...entries.entries()].sort((a, b) => (a[1].lastUsedAt || a[1].createdAt) - (b[1].lastUsedAt || b[1].createdAt))[0]
    abortForSession(oldest[0], oldest[1].generation)
    entries.delete(oldest[0])
  }
  return metadata(entry)
}

export function getCredential(sessionHash) {
  if (!sessionHash) return null
  const entry = entries.get(sessionHash)
  if (!entry) return null
  if (entry.expiresAt <= Date.now()) {
    abortForSession(sessionHash, entry.generation)
    entries.delete(sessionHash)
    return null
  }
  entry.lastUsedAt = Date.now()
  return entry
}

export function getMetadata(sessionHash) {
  const entry = entries.get(sessionHash)
  if (!entry) return null
  if (entry.expiresAt <= Date.now()) {
    abortForSession(sessionHash, entry.generation)
    entries.delete(sessionHash)
    return null
  }
  return metadata(entry)
}

export function getGeneration(sessionHash) {
  return entries.get(sessionHash)?.generation || 0
}

export function deleteCredential(sessionHash) {
  if (!sessionHash) return false
  const entry = entries.get(sessionHash)
  if (entry) abortForSession(sessionHash, entry.generation)
  return entries.delete(sessionHash)
}

export function clearAllCredentials() {
  for (const [key, entry] of entries) abortForSession(key, entry.generation)
  entries.clear()
}

function metadata(entry) {
  return {
    configured: true,
    last4: entry.credential.slice(-4),
    createdAt: new Date(entry.createdAt).toISOString(),
    expiresAt: new Date(entry.expiresAt).toISOString(),
    generation: entry.generation,
  }
}
