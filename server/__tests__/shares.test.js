import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reactviz-shares-'))
const dbPath = path.join(tempDir, 'reactviz.db')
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

async function signIn(userId, email) {
  const login = await fetch(`${base}/api/auth/login`, { redirect: 'manual' })
  const state = new URL(login.headers.get('location'), base).searchParams.get('state')
  const binding = cookiesFrom(login).reactviz_oauth_state
  const callback = await fetch(
    `${base}/api/auth/callback?code=${encodeURIComponent(`mock:${userId}:${email}`)}&state=${encodeURIComponent(state)}`,
    { redirect: 'manual', headers: { cookie: `reactviz_oauth_state=${binding}` } },
  )
  const me = await fetch(`${base}/api/auth/me`, { headers: { cookie: cookieHeader(cookiesFrom(callback)) } })
  return { cookies: cookiesFrom(callback), user: (await me.json()).user }
}

async function mutation(session, route, method, body, skipCsrf = false) {
  let token = null
  if (!skipCsrf) {
    const response = await fetch(`${base}/api/auth/csrf`, { headers: { cookie: cookieHeader(session.cookies) } })
    Object.assign(session.cookies, cookiesFrom(response))
    token = (await response.json()).csrfToken
  }
  const headers = { cookie: cookieHeader(session.cookies), 'Content-Type': 'application/json', Origin: 'http://localhost:5173' }
  if (token) headers['X-CSRF-Token'] = token
  return fetch(`${base}${route}`, { method, headers, body: JSON.stringify(body) })
}

async function createProject(session, name) {
  const response = await mutation(session, '/api/projects', 'POST', { name })
  assert.equal(response.status, 201)
  return response.json()
}

async function createRun(session, projectId) {
  const response = await mutation(session, '/api/analysis', 'POST', {
    projectId,
    files: [{ name: 'src/share-check.js', content: 'export const share = true\n' }],
  })
  assert.equal(response.status, 200)
  return (await response.json()).runId
}

async function createShare(session, runId, expiry = '7d') {
  const response = await mutation(session, '/api/shares', 'POST', { runId, expiry })
  return response
}

test('secure snapshot sharing authorization and sanitized resolution', async () => {
  const userA = await signIn('userA', 'usera@example.test')
  const userB = await signIn('userB', 'userb@example.test')
  const projectA = await createProject(userA, 'Share Owner')
  const runA = await createRun(userA, projectA.id)

  const created = await createShare(userA, runA)
  assert.equal(created.status, 201)
  const { share } = await created.json()
  assert.match(share.token, /^[A-Za-z0-9_-]{43}$/)
  assert.equal(share.resourceType, 'run')
  assert.equal(share.resourceId, runA)

  const listed = await fetch(`${base}/api/shares`, { headers: { cookie: cookieHeader(userA.cookies) } })
  assert.equal(listed.status, 200)
  const listBody = await listed.json()
  assert.equal(listBody.shares.length, 1)
  assert.ok(!JSON.stringify(listBody).includes(share.token))
  assert.ok(!JSON.stringify(listBody).includes('token_hash'))

  const resolved = await fetch(`${base}/api/share/${share.token}`)
  assert.equal(resolved.status, 200)
  assert.equal(resolved.headers.get('cache-control'), 'no-store')
  const publicDto = (await resolved.json()).run
  assert.equal(publicDto.id, runA)
  assert.ok(Array.isArray(publicDto.snapshot.nodes))
  assert.ok(publicDto.stats && typeof publicDto.stats === 'object')
  for (const banned of ['projectId', 'owner', 'email', 'apiKey', 'sessionToken', 'source']) {
    assert.ok(!JSON.stringify(publicDto).includes(banned))
  }

  const crossCreate = await createShare(userB, runA)
  assert.equal(crossCreate.status, 404)
  assert.equal((await crossCreate.json()).error.code, 'RUN_NOT_FOUND')

  const crossList = await fetch(`${base}/api/shares?runId=${runA}`, { headers: { cookie: cookieHeader(userB.cookies) } })
  assert.equal(crossList.status, 404)

  const crossRevoke = await mutation(userB, `/api/shares/${share.id}`, 'DELETE', {})
  assert.equal(crossRevoke.status, 404)

  const anonymousCreate = await fetch(`${base}/api/shares`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ runId: runA }),
  })
  assert.equal(anonymousCreate.status, 401)

  const noCsrf = await mutation(userA, '/api/shares', 'POST', { runId: runA }, true)
  assert.equal(noCsrf.status, 403)
  assert.equal((await noCsrf.json()).error.code, 'CSRF_INVALID')

  const invalidToken = await fetch(`${base}/api/share/not-a-valid-token`)
  assert.equal(invalidToken.status, 404)

  const shareAsApiAuth = await fetch(`${base}/api/runs/${runA}`, { headers: { authorization: `Bearer ${share.token}` } })
  assert.equal(shareAsApiAuth.status, 401)

  const db = getDatabase()
  db.prepare(`
    INSERT INTO projects (id, owner_user_id, name, created_at, updated_at, description)
    VALUES ('legacy-share-project', NULL, 'Legacy Share', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', NULL)
  `).run()
  db.prepare(`
    INSERT INTO analysis_runs (id, project_id, created_at, snapshot, stats, unresolved_imports, analysis_errors)
    VALUES ('legacy-share-run', 'legacy-share-project', '2026-01-01T00:00:00.000Z', '{}', '{}', '[]', '[]')
  `).run()
  const legacyShare = await createShare(userA, 'legacy-share-run')
  assert.equal(legacyShare.status, 404)

  const expiryShare = await createShare(userA, runA, '1h')
  assert.equal(expiryShare.status, 201)
  const expiryBody = await expiryShare.json()
  db.prepare('UPDATE share_links SET expires_at = ? WHERE id = ?').run('2020-01-01T00:00:00.000Z', expiryBody.share.id)
  const expired = await fetch(`${base}/api/share/${expiryBody.share.token}`)
  assert.equal(expired.status, 404)

  const revoke = await mutation(userA, `/api/shares/${share.id}`, 'DELETE', {})
  assert.equal(revoke.status, 200)
  const revokedResolve = await fetch(`${base}/api/share/${share.token}`)
  assert.equal(revokedResolve.status, 404)
  const revokedList = await fetch(`${base}/api/shares`, { headers: { cookie: cookieHeader(userA.cookies) } })
  assert.equal((await revokedList.json()).shares.some((item) => item.id === share.id && !item.revoked_at), false)
})

after(() => {
  server.close()
  closeDatabase()
  fs.rmSync(tempDir, { recursive: true, force: true })
})
