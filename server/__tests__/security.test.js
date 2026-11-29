import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EventEmitter } from 'node:events'
import { requestContext, requestLogger } from '../middleware/requestContext.js'
import { normalizeFilePath, normalizeAnalysisFiles } from '../validation/fileNormalizer.js'

test('request logger never records headers or credentials', () => {
  const req = {
    get: (name) => name === 'x-request-id' ? 'a'.repeat(200) : null,
    method: 'POST',
    path: '/api/auth/callback',
    originalUrl: '/api/auth/callback?code=mock%3Asecret-code&state=one-time-state',
    headers: { authorization: 'Bearer super-secret-token' },
  }
  const res = new EventEmitter()
  res.statusCode = 200
  res.setHeader = () => {}
  const original = console.log
  const lines = []
  console.log = (line) => lines.push(line)
  try {
    requestContext(req, res, () => {})
    requestLogger(req, res, () => {})
    res.emit('finish')
  } finally {
    console.log = original
  }
  const logged = lines.join('\n')
  assert.ok(!logged.includes('super-secret-token'))
  assert.ok(!logged.includes('authorization'))
  assert.ok(!logged.includes('a'.repeat(200)))
  assert.ok(!logged.includes('mock%3Asecret-code'))
  assert.ok(!logged.includes('one-time-state'))
  const entry = JSON.parse(logged.trim().split('\n').at(-1))
  assert.equal(entry.path, '/api/auth/callback')
  assert.ok(entry.requestId.length <= 128)
})

test('normalizeFilePath rejects traversal, null bytes and drive prefixes', () => {
  assert.equal(normalizeFilePath('../src/App.jsx'), null)
  assert.equal(normalizeFilePath('src/../../App.jsx'), null)
  assert.equal(normalizeFilePath('src/\0App.jsx'), 'src/App.jsx')
  assert.equal(normalizeFilePath('C:\\repo\\src\\App.jsx'), 'repo/src/App.jsx')
  assert.equal(normalizeFilePath('src/App.jsx'), 'src/App.jsx')
})

test('normalizeAnalysisFiles rejects malformed, oversized and duplicate entries', () => {
  const result = normalizeAnalysisFiles([
    { path: 'src/App.jsx', content: 'export default 1' },
    { path: 'SRC/App.jsx', content: 'export default 2' },
    { path: '../evil.js', content: 'x' },
    { path: 'src/bad.txt', content: 'x' },
    { path: 'src/empty.js', content: '' },
    { path: 'src/big.js', content: 'x'.repeat(513 * 1024) },
  ])
  assert.equal(result.files.length, 2)
  const codes = result.analysisErrors.map(e => e.code)
  assert.ok(codes.includes('DUPLICATE_FILE_PATH'))
  assert.ok(codes.includes('INVALID_FILE_PATH'))
  assert.ok(codes.includes('UNSUPPORTED_FILE_TYPE'))
  assert.ok(codes.includes('FILE_TOO_LARGE'))
})
