import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { spawnSync } from 'node:child_process'
import { encryptSecret, sha256 } from '../auth/crypto.js'

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reactviz-auth-'))
const dbPath = path.join(tempDir, 'reactviz.db')
process.env.DATA_DIR = tempDir
process.env.REACTVIZ_AUTH_MODE = 'authenticated'
process.env.AUTH_PROVIDER = 'mock'
process.env.WORKOS_CLIENT_ID = 'client_test'
process.env.WORKOS_API_KEY = 'sk_test'
process.env.AUTH_REDIRECT_URI = 'http://localhost:4000/api/auth/callback'
process.env.AUTH_LOGOUT_RETURN_TO = 'http://localhost:5173/signed-out'
process.env.AUTH_ALLOWED_FRONTEND_ORIGIN = 'http://localhost:5173'
process.env.AUTH_ALLOWED_RETURN_TO = '/,/architecture'
process.env.AUTH_SESSION_SECRET = 'test-session-secret-0123456789abcdef'
process.env.AUTH_STATE_SECRET = Buffer.alloc(32, 7).toString('base64')
process.env.AUTH_COOKIE_SECURE = 'true'
process.env.AUTH_COOKIE_SAME_SITE = 'lax'
process.env.NODE_ENV = 'development'

const { runMigrations } = await import('../db/migrations.js')
const { createApp } = await import('../app.js')
const { closeDatabase, getDatabase } = await import('../db/init.js')
const { setUserStatus } = await import('../db/authQueries.js')

runMigrations(dbPath)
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

function cookieHeader(cookies) {
  return Object.entries(cookies).map(([key, value]) => `${key}=${value}`).join('; ')
}

async function beginLogin(returnTo = '/architecture', cookie = null) {
  const headers = cookie ? { cookie } : {}
  const response = await fetch(`${base}/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`, {
    redirect: 'manual',
    headers,
  })
  const location = response.headers.get('location') || ''
  const state = new URL(location, base).searchParams.get('state')
  const binding = cookiesFrom(response).reactviz_oauth_state || null
  return { response, state, binding }
}

async function callback(code, state, cookie = null, binding = null) {
  const parts = []
  if (cookie) parts.push(cookie)
  if (binding) parts.push(`reactviz_oauth_state=${binding}`)
  const headers = parts.length ? { cookie: parts.join('; ') } : {}
  return fetch(`${base}/api/auth/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`, {
    redirect: 'manual',
    headers,
  })
}

test('authentication foundation security flows', async () => {
  const configResponse = await fetch(`${base}/api/auth/config`)
  const config = await configResponse.json()
  assert.equal(config.mode, 'authenticated')
  assert.equal(config.provider, 'mock')
  assert.equal(config.authReady, true)

  const anonymous = await fetch(`${base}/api/auth/me`)
  assert.equal(anonymous.status, 401)
  assert.equal((await anonymous.json()).error.code, 'SESSION_MISSING')

  const invalid = await fetch(`${base}/api/auth/me`, { headers: { cookie: 'reactviz_session=not-a-real-session' } })
  assert.equal(invalid.status, 401)
  assert.equal((await invalid.json()).error.code, 'SESSION_INVALID')

  const badRedirect = await fetch(`${base}/api/auth/login?returnTo=${encodeURIComponent('https://evil.test/')}`, { redirect: 'manual' })
  assert.equal(badRedirect.status, 400)

  const login = await beginLogin()
  assert.equal(login.response.status, 302)
  assert.ok(login.state)

  const logs = []
  const originalLog = console.log
  console.log = (...args) => logs.push(args.join(' '))
  const authenticated = await callback('mock:userA:usera@example.test', login.state, null, login.binding)
  console.log = originalLog
  assert.equal(authenticated.status, 302)
  assert.equal(authenticated.headers.get('location'), '/architecture')
  const setCookies = cookiesFrom(authenticated)
  assert.ok(setCookies.reactviz_session)
  assert.ok(setCookies.reactviz_csrf)
  const rawCookies = authenticated.headers.getSetCookie().join('\n')
  assert.match(rawCookies, /HttpOnly/i)
  assert.match(rawCookies, /Secure/i)
  assert.match(rawCookies, /SameSite=Lax/i)
  assert.ok(!logs.some((line) => line.includes('usera@example.test') || line.includes('mock:userA') || line.includes(login.state)))

  const replayed = await callback('mock:userA:usera@example.test', login.state, null, login.binding)
  assert.equal(replayed.status, 302)
  assert.match(replayed.headers.get('location'), /auth_error=AUTH_STATE_INVALID/)

  const wrongState = await callback('mock:userA:usera@example.test', 'definitely-wrong-state')
  assert.equal(wrongState.status, 302)
  assert.match(wrongState.headers.get('location'), /auth_error=AUTH_STATE_INVALID/)

  const pkceLogin = await beginLogin()
  const dbForPkce = getDatabase()
  dbForPkce.prepare('UPDATE auth_states SET verifier_encrypted = ? WHERE state_hash = ?').run(
    encryptSecret('wrong-verifier', Buffer.alloc(32, 7)),
    sha256(pkceLogin.state),
  )
  const pkceRejected = await callback('mock:userA:usera@example.test', pkceLogin.state, null, pkceLogin.binding)
  assert.equal(pkceRejected.status, 302)
  assert.match(pkceRejected.headers.get('location'), /auth_error=AUTH_CALLBACK_FAILED/)

  const cookies = cookieHeader(setCookies)
  const me = await fetch(`${base}/api/auth/me`, { headers: { cookie: cookies } })
  assert.equal(me.status, 200)
  const meBody = await me.json()
  assert.equal(meBody.user.email, 'usera@example.test')

  const noCsrf = await fetch(`${base}/api/auth/logout`, {
    method: 'POST',
    headers: { cookie: cookies, 'Content-Type': 'application/json' },
    body: '{}',
  })
  assert.equal(noCsrf.status, 403)
  assert.equal((await noCsrf.json()).error.code, 'CSRF_INVALID')

  const crossOrigin = await fetch(`${base}/api/auth/logout`, {
    method: 'POST',
    headers: {
      cookie: cookies,
      'Content-Type': 'application/json',
      'X-CSRF-Token': setCookies.reactviz_csrf,
      Origin: 'https://evil.test',
    },
    body: '{}',
  })
  assert.equal(crossOrigin.status, 403)
  assert.equal((await crossOrigin.json()).error.code, 'ORIGIN_REJECTED')

  const blocked = await fetch(`${base}/api/projects`)
  assert.equal(blocked.status, 401)

  const blockedWithSession = await fetch(`${base}/api/projects`, { headers: { cookie: cookies } })
  assert.equal(blockedWithSession.status, 200)
  assert.deepEqual((await blockedWithSession.json()).projects, [])

  const logout = await fetch(`${base}/api/auth/logout`, {
    method: 'POST',
    headers: {
      cookie: cookies,
      'Content-Type': 'application/json',
      'X-CSRF-Token': setCookies.reactviz_csrf,
      Origin: 'http://localhost:5173',
    },
    body: '{}',
  })
  assert.equal(logout.status, 200)
  const afterLogout = await fetch(`${base}/api/auth/me`, { headers: { cookie: cookies } })
  assert.equal(afterLogout.status, 401)
  assert.equal((await afterLogout.json()).error.code, 'SESSION_REVOKED')

  const fixationLogin = await beginLogin('/', cookies)
  const fixationCallback = await callback('mock:userB:userb@example.test', fixationLogin.state, cookies, fixationLogin.binding)
  assert.equal(fixationCallback.status, 302)
  const fixationCookies = cookiesFrom(fixationCallback)
  assert.notEqual(fixationCookies.reactviz_session, setCookies.reactviz_session)
  const oldCookieCheck = await fetch(`${base}/api/auth/me`, { headers: { cookie: cookies } })
  assert.equal(oldCookieCheck.status, 401)

  const db = getDatabase()
  db.prepare('UPDATE sessions SET idle_expires_at = ? WHERE revoked_at IS NULL').run(new Date(Date.now() - 1000).toISOString())
  const expiredCheck = await fetch(`${base}/api/auth/me`, { headers: { cookie: cookieHeader(fixationCookies) } })
  assert.equal(expiredCheck.status, 401)
  assert.equal((await expiredCheck.json()).error.code, 'SESSION_EXPIRED')

  const activeLogin = await beginLogin()
  const activeCallback = await callback('mock:userC:userc@example.test', activeLogin.state, null, activeLogin.binding)
  const activeCookies = cookieHeader(cookiesFrom(activeCallback))
  const activeMe = await fetch(`${base}/api/auth/me`, { headers: { cookie: activeCookies } })
  const activeBody = await activeMe.json()
  setUserStatus(activeBody.user.id, 'suspended')
  const suspendedCheck = await fetch(`${base}/api/auth/me`, { headers: { cookie: activeCookies } })
  assert.equal(suspendedCheck.status, 401)
  assert.equal((await suspendedCheck.json()).error.code, 'ACCOUNT_SUSPENDED')
})

function probeConfig(overrides) {
  const code = "import('./server/auth/config.js').then((m) => { try { m.validateAuthConfig(); console.log('OK') } catch (e) { console.log(e.message) } })"
  const result = spawnSync(process.execPath, ['-e', code], {
    cwd: process.cwd(),
    encoding: 'utf8',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      REACTVIZ_AUTH_MODE: 'authenticated',
      AUTH_PROVIDER: 'workos',
      AUTH_COOKIE_SECURE: 'true',
      AUTH_COOKIE_SAME_SITE: 'lax',
      AUTH_REDIRECT_URI: 'http://localhost:4000/api/auth/callback',
      AUTH_LOGOUT_RETURN_TO: 'http://localhost:5173/signed-out',
      AUTH_ALLOWED_FRONTEND_ORIGIN: 'http://localhost:5173',
      AUTH_ALLOWED_RETURN_TO: '/',
      AUTH_SESSION_SECRET: 'test-session-secret-0123456789abcdef',
      AUTH_STATE_SECRET: Buffer.alloc(32, 7).toString('base64'),
      ...overrides,
    },
  })
  return result.stdout
}

test('production rejects insecure development cookie settings', () => {
  assert.match(probeConfig({ AUTH_COOKIE_SECURE: 'false' }), /AUTH_COOKIE_SECURE=true/)
})

test('production rejects mock authentication', () => {
  assert.match(probeConfig({ AUTH_PROVIDER: 'mock' }), /AUTH_PROVIDER=workos/)
})

test('callback hostname must be consistent with the configured frontend origin', () => {
  assert.match(
    probeConfig({ AUTH_REDIRECT_URI: 'http://127.0.0.1:4000/api/auth/callback' }),
    /AUTH_REDIRECT_URI\(hostname\)/,
  )
})

after(() => {
  server.close()
  closeDatabase()
  fs.rmSync(tempDir, { recursive: true, force: true })
})
