import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reactviz-sharing-gaps-'))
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

const SOURCE_MARKER = 'CANARY_NESTED_SOURCE_77B2'
const CREDENTIAL_MARKER = 'sk-or-canary-nested-1234567890'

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

async function signIn() {
  const login = await fetch(`${base}/api/auth/login`, { redirect: 'manual' })
  const state = new URL(login.headers.get('location'), base).searchParams.get('state')
  const binding = cookiesFrom(login).reactviz_oauth_state
  const callback = await fetch(
    `${base}/api/auth/callback?code=${encodeURIComponent('mock:userA:usera@example.test')}&state=${encodeURIComponent(state)}`,
    { redirect: 'manual', headers: { cookie: `reactviz_oauth_state=${binding}` } },
  )
  const me = await fetch(`${base}/api/auth/me`, { headers: { cookie: cookieHeader(cookiesFrom(callback)) } })
  return { cookies: cookiesFrom(callback), user: (await me.json()).user }
}

async function csrfHeaders(session) {
  const response = await fetch(`${base}/api/auth/csrf`, { headers: { cookie: cookieHeader(session.cookies) } })
  Object.assign(session.cookies, cookiesFrom(response))
  return { cookie: cookieHeader(session.cookies), 'Content-Type': 'application/json', Origin: 'http://localhost:5173', 'X-CSRF-Token': (await response.json()).csrfToken }
}

test('sharing responses redact tokens and sensitive nested fields', async () => {
  const session = await signIn()
  const headers = await csrfHeaders(session)
  const projectResponse = await fetch(`${base}/api/projects`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ name: 'Gap Project' }),
  })
  assert.equal(projectResponse.status, 201)
  const project = await projectResponse.json()

  const db = getDatabase()
  const snapshot = JSON.stringify({
    nodes: [{ id: 'src/app.js' }],
    edges: [],
    cyclicEdges: [],
    depMap: {},
    issues: [{ title: 'Issue', reason: SOURCE_MARKER, source: SOURCE_MARKER }],
  })
  db.prepare(`
    INSERT INTO analysis_runs (id, project_id, created_at, snapshot, stats, unresolved_imports, analysis_errors)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('gap-run', project.id, new Date().toISOString(), snapshot, JSON.stringify({ note: CREDENTIAL_MARKER }), JSON.stringify([{ error: SOURCE_MARKER }]), '[]')
  db.prepare(`
    INSERT INTO analysis_runs (id, project_id, created_at, snapshot, stats, unresolved_imports, analysis_errors)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('malformed-run', project.id, new Date().toISOString(), 'not-json', '{}', '[]', '[]')

  const shareResponse = await fetch(`${base}/api/shares`, {
    method: 'POST',
    headers: await csrfHeaders(session),
    body: JSON.stringify({ runId: 'gap-run', expiry: '7d' }),
  })
  assert.equal(shareResponse.status, 201)
  const { share } = await shareResponse.json()

  const logs = []
  const originalLog = console.log
  console.log = (...args) => logs.push(args.join(' '))
  const resolved = await fetch(`${base}/api/share/${share.token}`)
  console.log = originalLog
  assert.equal(resolved.status, 200)
  assert.equal(resolved.headers.get('cache-control'), 'no-store')
  assert.equal(resolved.headers.get('referrer-policy'), 'no-referrer')
  assert.ok(!logs.join('\n').includes(share.token))
  assert.ok(logs.join('\n').includes('/api/share/:token'))

  const bodyText = JSON.stringify(await resolved.json())
  assert.ok(!bodyText.includes(SOURCE_MARKER))
  assert.ok(!bodyText.includes(CREDENTIAL_MARKER))
  assert.ok(bodyText.includes('src/app.js'))

  const errorResponse = await fetch(`${base}/api/share/not-a-valid-token`)
  assert.equal(errorResponse.status, 404)
  assert.equal(errorResponse.headers.get('cache-control'), 'no-store')

  const malformedShare = await fetch(`${base}/api/shares`, {
    method: 'POST',
    headers: await csrfHeaders(session),
    body: JSON.stringify({ runId: 'malformed-run', expiry: '7d' }),
  })
  assert.equal(malformedShare.status, 404)

  const indexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8')
  assert.match(indexHtml, /name="referrer" content="no-referrer"/)
  const vercel = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8'))
  assert.ok(vercel.headers.some((entry) => entry.headers.some((header) => header.key === 'Referrer-Policy' && header.value === 'no-referrer')))
})

after(() => {
  server.close()
  closeDatabase()
  fs.rmSync(tempDir, { recursive: true, force: true })
})
