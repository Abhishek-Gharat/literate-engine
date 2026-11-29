import { Router } from 'express'
import { BadRequestError } from '../errors/ApiError.js'
import { ownerFrom, requireShareSchema } from '../middleware/authorization.js'
import {
  SHARE_EXPIRY_OPTIONS,
  createShareGrant,
  listShareGrants,
  revokeShareGrant,
} from '../db/shareQueries.js'

const router = Router()
router.use(requireShareSchema)

router.post('/', (req, res, next) => {
  try {
    const { runId, expiry } = req.body || {}
    if (typeof runId !== 'string' || !runId) throw new BadRequestError('A runId is required.')
    const selectedExpiry = expiry || '7d'
    if (!SHARE_EXPIRY_OPTIONS[selectedExpiry]) throw new BadRequestError('Invalid share expiry option.')
    const share = createShareGrant({ runId, expiry: selectedExpiry, ownerUserId: ownerFrom(req) })
    res.set('Cache-Control', 'no-store')
    return res.status(201).json({ share })
  } catch (error) {
    return next(error)
  }
})

router.get('/', (req, res, next) => {
  try {
    const runId = typeof req.query.runId === 'string' && req.query.runId ? req.query.runId : null
    const shares = listShareGrants({ ownerUserId: ownerFrom(req), runId })
    res.set('Cache-Control', 'no-store')
    return res.status(200).json({ shares })
  } catch (error) {
    return next(error)
  }
})

router.delete('/:id', (req, res, next) => {
  try {
    const result = revokeShareGrant({ shareId: req.params.id, ownerUserId: ownerFrom(req) })
    res.set('Cache-Control', 'no-store')
    return res.status(200).json(result)
  } catch (error) {
    return next(error)
  }
})

export default router
