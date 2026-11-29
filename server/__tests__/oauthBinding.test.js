import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { sha256 } from '../auth/crypto.js'

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reactviz-oauth-binding-'))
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

const { runMigrations } = await import('../db/migrations.js')
const { createApp } = await import('../app.js')
const { getDatabase, closeDatabase } = await import('../db/init.js')
runMigrations(path.join(tempDir, 'reactviz.db'))

const app = createApp()
const server = app.listen(0)
await new Promise((resolve) => server.once('listening', resolve))
const base = `http://127.0.0.1:${server.address().port}`

function cookiesFrom(response) {
  const result = {}
  for (const entry of response.headers.getSetCookie()) {
    const pair = entry.split(';')[0]
    const index = pair.indexOf('=')
    if (index > -1) result[pair.slice(0, index)] = pair.slice(index + 1)
  }
  return result
}

async function login() {
  const response = await fetch(`${base}/api/auth/login`, { redirect: 'manual' })
  const state = new URL(response.headers.get('location'), base).searchParams.get('state')
  return { state, binding: cookiesFrom(response).reactviz_oauth_state }
}

async function callback(state, binding, code = 'mock:userA:usera@example.test') {
  const cookie = binding ? `reactviz_oauth_state=${binding}` : ''
  return fetch(`${base}/api/auth/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`, {
    redirect: 'manual',
    headers: cookie ? { cookie } : {},
  })
}

test('OAuth state is bound to the initiating browser', async () => {
  const browserA = await login()
  assert.ok(browserA.state && browserA.binding)

  const withoutCookie = await callback(browserA.state, null)
  assert.match(withoutCookie.headers.get('location'), /auth_error=AUTH_STATE_INVALID/)

  const wrongCookie = await callback(browserA.state, 'browser-b-binding')
  assert.match(wrongCookie.headers.get('location'), /auth_error=AUTH_STATE_INVALID/)

  const correct = await callback(browserA.state, browserA.binding)
  assert.equal(correct.headers.get('location'), '/')
  assert.ok(cookiesFrom(correct).reactviz_session)
})

test('concurrent authentication attempts remain isolated and replay is rejected', async () => {
  const a = await login()
  const b = await login()
  const resultA = await callback(a.state, a.binding, 'mock:userA:usera@example.test')
  const resultB = await callback(b.state, b.binding, 'mock:userB:userb@example.test')
  assert.equal(resultA.headers.get('location'), '/')
  assert.equal(resultB.headers.get('location'), '/')
  const replay = await callback(a.state, a.binding, 'mock:userA:usera@example.test')
  assert.match(replay.headers.get('location'), /auth_error=AUTH_STATE_INVALID/)
})

test('expired OAuth state is rejected', async () => {
  const attempt = await login()
  const db = getDatabase()
  db.prepare('UPDATE auth_states SET expires_at = ? WHERE state_hash = ?').run(
    new Date(Date.now() - 1000).toISOString(),
    sha256(attempt.state),
  )
  const result = await callback(attempt.state, attempt.binding)
  assert.match(result.headers.get('location'), /auth_error=AUTH_STATE_INVALID/)
})

after(() => {
  server.close()
  closeDatabase()
  fs.rmSync(tempDir, { recursive: true, force: true })
})
