import { getDatabase } from './init.js'
import { setUserStatus } from './authQueries.js'
import { auditEvent } from './ownerQueries.js'

export function isEventProcessed(eventId) {
  return Boolean(getDatabase().prepare('SELECT 1 FROM processed_webhook_events WHERE event_id = ?').get(eventId))
}

export function processWorkosEvent(event) {
  const db = getDatabase()
  const run = db.transaction(() => {
    if (db.prepare('SELECT 1 FROM processed_webhook_events WHERE event_id = ?').get(event.id)) {
      return { duplicate: true, action: 'ignored' }
    }
    let action = 'ignored'
    const userId = event.data?.id
    if (event.event === 'user.suspended' && userId) {
      setUserStatus(userId, 'suspended')
      action = 'suspended'
    } else if (event.event === 'user.deleted' && userId) {
      setUserStatus(userId, 'deleted')
      action = 'deleted'
    }
    db.prepare('INSERT INTO processed_webhook_events (event_id, event_type, processed_at, outcome) VALUES (?, ?, ?, ?)').run(
      event.id,
      event.event,
      new Date().toISOString(),
      action,
    )
    auditEvent({
      actorUserId: userId || null,
      action: 'WORKOS_EVENT',
      resourceType: 'user',
      resourceId: userId || 'unknown',
      outcome: action,
      metadata: { eventId: event.id, eventType: event.event },
    })
    return { duplicate: false, action }
  })
  return run()
}
