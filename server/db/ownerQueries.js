import { randomUUID } from 'node:crypto'
import { getDatabase } from './init.js'

function now() {
  return new Date().toISOString()
}

export function listLegacyProjects() {
  return getDatabase().prepare(`
    SELECT id, name, created_at, updated_at, description
    FROM projects
    WHERE owner_user_id IS NULL AND deleted_at IS NULL
    ORDER BY created_at DESC
  `).all()
}

export function assignLegacyProjectOwner({ projectId, userId, actorUserId, reason }) {
  if (!projectId || !userId || !actorUserId || !reason) {
    throw new Error('projectId, userId, actorUserId and reason are required')
  }
  const db = getDatabase()
  const assignment = db.transaction(() => {
    const project = db.prepare('SELECT id, owner_user_id FROM projects WHERE id = ?').get(projectId)
    if (!project) throw new Error('PROJECT_NOT_FOUND')
    if (project.owner_user_id && project.owner_user_id !== userId) throw new Error('PROJECT_ALREADY_OWNED')
    if (project.owner_user_id === userId) return { id: projectId, ownerUserId: userId, alreadyAssigned: true }
    db.prepare('UPDATE projects SET owner_user_id = ?, updated_at = ? WHERE id = ? AND owner_user_id IS NULL').run(userId, now(), projectId)
    db.prepare(`
      INSERT INTO audit_events (id, actor_user_id, action, resource_type, resource_id, outcome, metadata, created_at)
      VALUES (?, ?, 'ASSIGN_LEGACY_OWNER', 'project', ?, 'SUCCESS', ?, ?)
    `).run(randomUUID(), actorUserId, projectId, JSON.stringify({ reason, userId }), now())
    return { id: projectId, ownerUserId: userId, alreadyAssigned: false }
  })
  return assignment()
}

export function auditEvent({ actorUserId, action, resourceType, resourceId, outcome, metadata = {} }) {
  getDatabase().prepare(`
    INSERT INTO audit_events (id, actor_user_id, action, resource_type, resource_id, outcome, metadata, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(randomUUID(), actorUserId || null, action, resourceType, resourceId, outcome, JSON.stringify(metadata), now())
}
