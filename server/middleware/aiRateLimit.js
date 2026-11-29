import { ipKeyGenerator, rateLimit } from 'express-rate-limit'
import { ApiError } from '../errors/ApiError.js'

function reject(res) {
  const error = new ApiError({ code: 'RATE_LIMIT_EXCEEDED', message: 'Too many AI requests.', status: 429 })
  res.status(429).json({ error: { code: error.code, message: error.message } })
}

export const aiRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.auth?.userId || ipKeyGenerator(req.ip || ''),
  handler: (_req, res) => reject(res),
})

export const credentialRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.auth?.userId || ipKeyGenerator(req.ip || ''),
  handler: (_req, res) => reject(res),
})
