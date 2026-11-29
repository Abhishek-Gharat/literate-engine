import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reactviz-auth-closed-'))
process.env.DATA_DIR = tempDir
process.env.REACTVIZ_AUTH_MODE = 'authenticated'
process.env.AUTH_PROVIDER = 'mock'
process.env.AUTH_REDIRECT_URI = 'http://localhost:4000/api/auth/callback'
process.env.AUTH_LOGOUT_RETURN_TO = 'http://localhost:5173/signed-out'
process.env.AUTH_ALLOWED_FRONTEND_ORIGIN = 'http://localhost:5173'
process.env.AUTH_ALLOWED_RETURN_TO = '/'
process.env.AUTH_SESSION_SECRET = 'test-session-secret-0123456789abcdef'
process.env.AUTH_STATE_SECRET = Buffer.alloc(32, 7).toString('base64')
process.env.AUTH_COOKIE_SECURE = 'true'
process.env.AUTH_COOKIE_SAME_SITE = 'lax'

const { createApp } = await import('../app.js')
const { closeDatabase } = await import('../db/init.js')

const app = createApp()
const server = app.listen(0)
await new Promise((resolve) => server.once('listening', resolve))
const base = `http://127.0.0.1:${server.address().port}`

test('authenticated mode fails closed when migrations have not been applied', async () => {
  const configResponse = await fetch(`${base}/api/auth/config`)
  const config = await configResponse.json()
  assert.equal(config.mode, 'authenticated')
  assert.equal(config.authReady, false)

  for (const route of ['/api/auth/me', '/api/projects', '/api/runs/missing', '/api/analysis']) {
    const response = await fetch(`${base}${route}`)
    assert.equal(response.status, 503)
    assert.equal((await response.json()).error.code, 'AUTH_NOT_INITIALIZED')
  }
})

after(() => {
  server.close()
  closeDatabase()
  fs.rmSync(tempDir, { recursive: true, force: true })
})
