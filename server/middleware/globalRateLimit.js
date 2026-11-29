import { ipKeyGenerator, rateLimit } from 'express-rate-limit'
import { ApiError } from '../errors/ApiError.js'

function reject(res, message) {
  const error = new ApiError({ code: 'RATE_LIMIT_EXCEEDED', message, status: 429 })
  res.status(429).json({ error: { code: error.code, message: error.message } })
}

export const globalRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.auth?.userId || ipKeyGenerator(req.ip || ''),
  skip: (req) => req.path === '/health' || req.path === '/',
  handler: (_req, res) => reject(res, 'Too many API requests.'),
})

export const authRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip || ''),
  handler: (_req, res) => reject(res, 'Too many authentication requests.'),
})

export const authFlowRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip || ''),
  handler: (_req, res) => reject(res, 'Too many authentication attempts.'),
})
