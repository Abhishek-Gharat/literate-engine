import { runAnalysis } from '../services/analysisService.js'
import { validateAnalysisRequest } from '../validation/analysisRequest.js'
import { BadRequestError, NotFoundError } from '../errors/ApiError.js'
import { normalizeAnalysisFiles } from '../validation/fileNormalizer.js'
import { createAnalysisRun, getProject } from '../db/queries.js'
import { ownerFrom } from '../middleware/authorization.js'
import { LIMITS } from '../config/limits.js'

export function analyzeProjectController(req, res, next) {
  try {
    const validation = validateAnalysisRequest(req.body)

    if (!validation.valid) {
      throw new BadRequestError('The analysis request payload is malformed.', validation.errors)
    }

    const owner = ownerFrom(req)
    const projectId = req.body.projectId || null

    if (projectId) {
      const project = getProject(projectId, owner)
      if (!project) {
        throw owner
          ? new NotFoundError('PROJECT_NOT_FOUND', 'Project not found.')
          : new BadRequestError(`Project not found: ${projectId}`)
      }
    }

    const normalized = normalizeAnalysisFiles(validation.files)
    const result = runAnalysis(normalized.files, normalized.analysisErrors)

    // If projectId provided, persist the analysis run
    if (projectId) {
      const snapshotStr = JSON.stringify(result)
      if (snapshotStr.length > LIMITS.maxSnapshotBytes) {
        throw new BadRequestError('Analysis snapshot exceeds the configured size limit.')
      }

      try {
        const run = createAnalysisRun(
          projectId,
          result,
          result.stats,
          result.unresolvedImports,
          result.analysisErrors,
          owner
        )
        return res.status(200).json({ ...result, runId: run.id })
      } catch (error) {
        if (error.code === 'PROJECT_NOT_FOUND' && !owner) {
          throw new BadRequestError(`Project not found: ${projectId}`)
        }
        throw error
      }
    }

    return res.status(200).json(result)
  } catch (error) {
    return next(error)
  }
}
