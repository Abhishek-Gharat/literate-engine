import { shareSchemaReady, tenantSchemaReady } from '../db/authQueries.js'
import { getAnalysisRun, getProject } from '../db/queries.js'
import { isAuthenticatedMode } from '../auth/config.js'
import { NotFoundError, ServiceUnavailableError } from '../errors/ApiError.js'

export function ownerFrom(req) {
  return req.auth?.userId || null
}

export function requireTenantSchema(req, _res, next) {
  if (!isAuthenticatedMode()) return next()
  if (!tenantSchemaReady()) {
    return next(new ServiceUnavailableError('TENANT_SCHEMA_NOT_READY', 'Tenant storage is not initialized.'))
  }
  return next()
}

export function requireShareSchema(req, _res, next) {
  if (!isAuthenticatedMode()) return next()
  if (!shareSchemaReady()) {
    return next(new ServiceUnavailableError('SHARE_SCHEMA_NOT_READY', 'Share storage is not initialized.'))
  }
  return next()
}

export function assertProjectAccess(req, projectId) {
  const owner = ownerFrom(req)
  const project = getProject(projectId, owner)
  if (!project) throw new NotFoundError('PROJECT_NOT_FOUND', 'Project not found.')
  return project
}

export function assertRunAccess(req, runId) {
  const owner = ownerFrom(req)
  const run = getAnalysisRun(runId, owner)
  if (!run) throw new NotFoundError('RUN_NOT_FOUND', 'Run not found.')
  return run
}
