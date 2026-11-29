const active = new Map()
const MAX_ACTIVE = 128
const STALE_MS = 60 * 1000

let nextId = 1

export function registerRequest({ sessionHash, generation, controller }) {
  sweepStale()
  if (active.size >= MAX_ACTIVE) {
    const oldest = [...active.entries()].sort((a, b) => a[1].startedAt - b[1].startedAt)[0]
    oldest?.[1].controller.abort()
    active.delete(oldest?.[0])
  }
  const id = `ai-${nextId++}`
  active.set(id, { sessionHash, generation, controller, startedAt: Date.now() })
  return id
}

export function unregisterRequest(id) {
  active.delete(id)
}

export function countForSession(sessionHash) {
  sweepStale()
  let count = 0
  for (const request of active.values()) {
    if (request.sessionHash === sessionHash) count += 1
  }
  return count
}

export function abortForSession(sessionHash, generation = null) {
  const aborted = []
  for (const [id, request] of active) {
    if (request.sessionHash !== sessionHash) continue
    if (generation !== null && request.generation !== generation) continue
    request.controller.abort()
    aborted.push(id)
  }
  for (const id of aborted) active.delete(id)
  return aborted
}

export function clearRequests() {
  for (const request of active.values()) request.controller.abort()
  active.clear()
}

function sweepStale() {
  const cutoff = Date.now() - STALE_MS
  for (const [id, request] of active) {
    if (request.startedAt < cutoff) {
      request.controller.abort()
      active.delete(id)
    }
  }
}
