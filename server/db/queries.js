import { getDatabase } from './init.js'
import { v4 as uuidv4 } from 'uuid'
import { isAuthenticatedMode } from '../auth/config.js'
import { ForbiddenError, NotFoundError } from '../errors/ApiError.js'
import { LIMITS } from '../config/limits.js'

function requireOwner(ownerUserId) {
  if (isAuthenticatedMode() && !ownerUserId) {
    throw new ForbiddenError('OWNER_REQUIRED', 'An authenticated owner is required.')
  }
  return ownerUserId || null
}

function projectMissing(projectId, ownerUserId) {
  if (ownerUserId) return new NotFoundError('PROJECT_NOT_FOUND', 'Project not found.')
  const err = new Error(`Project not found: ${projectId}`)
  err.code = 'PROJECT_NOT_FOUND'
  return err
}

export function createProject(name, description = null, ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  const id = uuidv4()
  const now = new Date().toISOString()

  try {
    const insert = db.transaction(() => {
      if (owner) {
        const count = db.prepare('SELECT COUNT(*) AS count FROM projects WHERE owner_user_id = ? AND deleted_at IS NULL').get(owner).count
        if (count >= LIMITS.maxProjectsPerUser) {
          throw new ForbiddenError('PROJECT_QUOTA_EXCEEDED', 'Project limit reached for this account.')
        }
        db.prepare(`
          INSERT INTO projects (id, owner_user_id, name, created_at, updated_at, description)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(id, owner, name, now, now, description)
      } else {
        db.prepare(`
          INSERT INTO projects (id, name, created_at, updated_at, description)
          VALUES (?, ?, ?, ?, ?)
        `).run(id, name, now, now, description)
      }
    })
    insert()
    return { id, name, created_at: now, updated_at: now, description }
  } catch (error) {
    if (error.message.includes('UNIQUE constraint failed')) {
      const err = new Error('A project with this name already exists.')
      err.code = 'DUPLICATE_PROJECT_NAME'
      throw err
    }
    throw error
  }
}

export function getProject(projectId, ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  if (owner) {
    return db.prepare(`
      SELECT id, name, created_at, updated_at, description
      FROM projects
      WHERE id = ? AND owner_user_id = ? AND deleted_at IS NULL
    `).get(projectId, owner) || null
  }
  return db.prepare(`
    SELECT id, name, created_at, updated_at, description FROM projects WHERE id = ?
  `).get(projectId) || null
}

export function listProjects(ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  if (owner) {
    return db.prepare(`
      SELECT p.id, p.name, p.created_at, p.updated_at, p.description, COUNT(r.id) as runCount
      FROM projects p
      LEFT JOIN analysis_runs r ON p.id = r.project_id
      WHERE p.owner_user_id = ? AND p.deleted_at IS NULL
      GROUP BY p.id
      ORDER BY p.updated_at DESC
    `).all(owner)
  }
  return db.prepare(`
    SELECT p.id, p.name, p.created_at, p.updated_at, p.description, COUNT(r.id) as runCount
    FROM projects p
    LEFT JOIN analysis_runs r ON p.id = r.project_id
    GROUP BY p.id
    ORDER BY p.updated_at DESC
  `).all()
}

export function createAnalysisRun(projectId, snapshot, stats, unresolvedImports, analysisErrors, ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  const id = uuidv4()
  const now = new Date().toISOString()

  const snapshotText = JSON.stringify(snapshot)
  const statsText = JSON.stringify(stats)
  const importsText = JSON.stringify(unresolvedImports)
  const errorsText = JSON.stringify(analysisErrors)

  const persist = db.transaction(() => {
    const project = getProject(projectId, owner)
    if (!project) throw projectMissing(projectId, owner)
    if (owner) {
      const runCount = db.prepare('SELECT COUNT(*) AS count FROM analysis_runs WHERE project_id = ?').get(projectId).count
      if (runCount >= LIMITS.maxRunsPerProject) {
        throw new ForbiddenError('RUN_QUOTA_EXCEEDED', 'Run limit reached for this project.')
      }
      const used = db.prepare(`
        SELECT COALESCE(SUM(LENGTH(r.snapshot)), 0) AS bytes
        FROM analysis_runs r JOIN projects p ON p.id = r.project_id
        WHERE p.owner_user_id = ?
      `).get(owner).bytes
      if (used + snapshotText.length > LIMITS.maxSnapshotBytesPerUser) {
        throw new ForbiddenError('STORAGE_QUOTA_EXCEEDED', 'Stored snapshot limit reached for this account.')
      }
    }

    db.prepare(`
      INSERT INTO analysis_runs (id, project_id, created_at, snapshot, stats, unresolved_imports, analysis_errors)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, projectId, now, snapshotText, statsText, importsText, errorsText)
    db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').run(now, projectId)
    return {
      id,
      projectId,
      createdAt: now,
      snapshot,
      stats,
      unresolvedImports,
      analysisErrors,
    }
  })

  return persist()
}

export function getAnalysisRun(runId, ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  const row = owner
    ? db.prepare(`
        SELECT r.id, r.project_id, r.created_at, r.snapshot, r.stats, r.unresolved_imports, r.analysis_errors
        FROM analysis_runs r
        JOIN projects p ON p.id = r.project_id
        WHERE r.id = ? AND p.owner_user_id = ? AND p.deleted_at IS NULL
      `).get(runId, owner)
    : db.prepare(`
        SELECT id, project_id, created_at, snapshot, stats, unresolved_imports, analysis_errors
        FROM analysis_runs
        WHERE id = ?
      `).get(runId)

  if (!row) return null

  try {
    return {
      id: row.id,
      projectId: row.project_id,
      createdAt: row.created_at,
      snapshot: JSON.parse(row.snapshot),
      stats: JSON.parse(row.stats),
      unresolvedImports: JSON.parse(row.unresolved_imports),
      analysisErrors: JSON.parse(row.analysis_errors),
    }
  } catch {
    return null
  }
}

export function getAnalysisRunForShare(runId) {
  const row = getDatabase().prepare(`
    SELECT id, project_id, created_at, snapshot, stats, unresolved_imports, analysis_errors
    FROM analysis_runs
    WHERE id = ?
  `).get(runId)
  if (!row) return null

  try {
    return {
      id: row.id,
      projectId: row.project_id,
      createdAt: row.created_at,
      snapshot: JSON.parse(row.snapshot),
      stats: JSON.parse(row.stats),
      unresolvedImports: JSON.parse(row.unresolved_imports),
      analysisErrors: JSON.parse(row.analysis_errors),
    }
  } catch {
    return null
  }
}

export function listAnalysisRuns(projectId, ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  const project = getProject(projectId, owner)
  if (!project) throw projectMissing(projectId, owner)

  const rows = owner
    ? db.prepare(`
        SELECT r.id, r.project_id, r.created_at, r.stats, r.unresolved_imports, r.analysis_errors
        FROM analysis_runs r
        JOIN projects p ON p.id = r.project_id
        WHERE r.project_id = ? AND p.owner_user_id = ? AND p.deleted_at IS NULL
        ORDER BY r.created_at DESC
      `).all(projectId, owner)
    : db.prepare(`
        SELECT id, project_id, created_at, stats, unresolved_imports, analysis_errors
        FROM analysis_runs
        WHERE project_id = ?
        ORDER BY created_at DESC
      `).all(projectId)

  return rows.map(row => ({
    id: row.id,
    projectId: row.project_id,
    createdAt: row.created_at,
    stats: JSON.parse(row.stats),
    unresolvedImports: JSON.parse(row.unresolved_imports),
    analysisErrors: JSON.parse(row.analysis_errors),
  }))
}
