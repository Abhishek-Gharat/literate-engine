import { Router } from 'express'
import { isAuthenticatedMode } from '../auth/config.js'
import { resolveShareGrant } from '../db/shareQueries.js'
import { NotFoundError } from '../errors/ApiError.js'
import { requireShareSchema } from '../middleware/authorization.js'
import { buildSharedRunDto } from '../services/shareDto.js'

const router = Router()
router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})
router.use(requireShareSchema)

router.get('/:token', (req, res, next) => {
  try {
    if (!isAuthenticatedMode()) throw new NotFoundError('SHARE_NOT_FOUND', 'Share not found.')
    const run = resolveShareGrant(req.params.token)
    if (!run) throw new NotFoundError('SHARE_NOT_FOUND', 'Share not found.')
    res.set('Cache-Control', 'no-store')
    return res.status(200).json({ run: buildSharedRunDto(run) })
  } catch (error) {
    return next(error)
  }
})

export default router
