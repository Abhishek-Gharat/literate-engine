import { rateLimit } from 'express-rate-limit'
import { ApiError } from '../errors/ApiError.js'

export const shareRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    const error = new ApiError({
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many share requests.',
      status: 429,
    })
    res.status(429).json({ error: { code: error.code, message: error.message } })
  },
})
