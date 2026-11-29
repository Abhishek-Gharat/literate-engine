import { randomUUID } from 'node:crypto'

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/

export function requestContext(req, res, next) {
  const inboundId = req.get('x-request-id')
  req.id = inboundId && REQUEST_ID_PATTERN.test(inboundId) ? inboundId : randomUUID()
  res.setHeader('x-request-id', req.id)
  next()
}

function redactPath(path) {
  const value = String(path || '')
  if (value.startsWith('/api/share/')) return '/api/share/:token'
  return value
}

export function requestLogger(req, res, next) {
  const startedAt = Date.now()

  res.on('finish', () => {
    console.log(JSON.stringify({
      requestId: req.id,
      method: req.method,
      path: redactPath(String(req.originalUrl || req.path || '').split('?')[0]),
      status: res.statusCode,
      durationMs: Date.now() - startedAt,
    }))
  })

  next()
}
