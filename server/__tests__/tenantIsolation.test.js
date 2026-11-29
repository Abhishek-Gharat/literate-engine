import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reactviz-tenant-'))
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
const { setUserStatus } = await import('../db/authQueries.js')
const { assignLegacyProjectOwner } = await import('../db/ownerQueries.js')
const { createAnalysisRun } = await import('../db/queries.js')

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
  const body = await me.json()
  return { cookies: cookiesFrom(callback), user: body.user }
}

async function csrf(cookies) {
  const response = await fetch(`${base}/api/auth/csrf`, { headers: { cookie: cookieHeader(cookies) } })
  Object.assign(cookies, cookiesFrom(response))
  return (await response.json()).csrfToken
}

async function mutation(cookies, route, body, extraHeaders = {}) {
  const token = extraHeaders.skipCsrf ? null : await csrf(cookies)
  const headers = { cookie: cookieHeader(cookies), 'Content-Type': 'application/json', Origin: 'http://localhost:5173', ...extraHeaders }
  delete headers.skipCsrf
  if (token) headers['X-CSRF-Token'] = token
  return fetch(`${base}${route}`, { method: 'POST', headers, body: JSON.stringify(body) })
}

async function createProject(session, name) {
  const response = await mutation(session.cookies, '/api/projects', { name })
  assert.equal(response.status, 201)
  return response.json()
}

async function analyze(session, projectId) {
  const response = await mutation(session.cookies, '/api/analysis', {
    projectId,
    files: [{ name: 'src/acceptance.js', content: 'export const value = 1\n' }],
  })
  return response
}

test('two-user owner-scoped isolation', async () => {
  const userA = await signIn('userA', 'usera@example.test')
  const userB = await signIn('userB', 'userb@example.test')

  const projectA = await createProject(userA, 'Shared Name')
  const spoofed = await mutation(userA.cookies, '/api/projects', { name: 'Spoofed', owner_user_id: userB.user.id, userId: userB.user.id })
  assert.equal(spoofed.status, 201)
  const spoofedProject = await spoofed.json()
  const projectB = await createProject(userB, 'Shared Name')

  const listA = await (await fetch(`${base}/api/projects`, { headers: { cookie: cookieHeader(userA.cookies) } })).json()
  const listB = await (await fetch(`${base}/api/projects`, { headers: { cookie: cookieHeader(userB.cookies) } })).json()
  assert.deepEqual(listA.projects.map((p) => p.name).sort(), ['Shared Name', 'Spoofed'])
  assert.deepEqual(listB.projects.map((p) => p.name), ['Shared Name'])
  assert.ok(!listB.projects.some((p) => p.id === projectA.id || p.id === spoofedProject.id))

  const crossProject = await fetch(`${base}/api/projects/${projectA.id}`, { headers: { cookie: cookieHeader(userB.cookies) } })
  assert.equal(crossProject.status, 404)
  assert.equal((await crossProject.json()).error.code, 'PROJECT_NOT_FOUND')

  const runA = await analyze(userA, projectA.id)
  assert.equal(runA.status, 200)
  const runABody = await runA.json()
  assert.ok(runABody.runId)

  const crossAnalyze = await analyze(userA, projectB.id)
  assert.equal(crossAnalyze.status, 404)
  assert.equal((await crossAnalyze.json()).error.code, 'PROJECT_NOT_FOUND')

  const crossRun = await fetch(`${base}/api/runs/${runABody.runId}`, { headers: { cookie: cookieHeader(userB.cookies) } })
  assert.equal(crossRun.status, 404)
  assert.equal((await crossRun.json()).error.code, 'RUN_NOT_FOUND')

  const ownRun = await fetch(`${base}/api/runs/${runABody.runId}`, { headers: { cookie: cookieHeader(userA.cookies) } })
  assert.equal(ownRun.status, 200)

  const listRunsB = await fetch(`${base}/api/projects/${projectB.id}/runs`, { headers: { cookie: cookieHeader(userB.cookies) } })
  assert.deepEqual((await listRunsB.json()).runs, [])

  const db = getDatabase()
  db.prepare(`
    INSERT INTO projects (id, owner_user_id, name, created_at, updated_at, description)
    VALUES ('legacy-project', NULL, 'Legacy', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', NULL)
  `).run()
  db.prepare(`
    INSERT INTO analysis_runs (id, project_id, created_at, snapshot, stats, unresolved_imports, analysis_errors)
    VALUES ('legacy-run', 'legacy-project', '2026-01-01T00:00:00.000Z', '"legacy snapshot"', '{}', '[]', '[]')
  `).run()

  const legacyProject = await fetch(`${base}/api/projects/legacy-project`, { headers: { cookie: cookieHeader(userA.cookies) } })
  assert.equal(legacyProject.status, 404)
  const legacyRun = await fetch(`${base}/api/runs/legacy-run`, { headers: { cookie: cookieHeader(userA.cookies) } })
  assert.equal(legacyRun.status, 404)

  const assignment = assignLegacyProjectOwner({
    projectId: 'legacy-project',
    userId: userA.user.id,
    actorUserId: userA.user.id,
    reason: 'explicit acceptance test',
  })
  assert.equal(assignment.ownerUserId, userA.user.id)
  const auditCount = db.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action = 'ASSIGN_LEGACY_OWNER'").get().count
  assert.equal(auditCount, 1)
  const assignedRun = await fetch(`${base}/api/runs/legacy-run`, { headers: { cookie: cookieHeader(userA.cookies) } })
  assert.equal(assignedRun.status, 200)

  const anonymous = await fetch(`${base}/api/projects`)
  assert.equal(anonymous.status, 401)
  const anonymousRun = await fetch(`${base}/api/runs/${runABody.runId}`)
  assert.equal(anonymousRun.status, 401)

  const missingCsrf = await mutation(userA.cookies, '/api/projects', { name: 'No CSRF' }, { skipCsrf: true })
  assert.equal(missingCsrf.status, 403)
  assert.equal((await missingCsrf.json()).error.code, 'CSRF_INVALID')

  const logout = await mutation(userA.cookies, '/api/auth/logout', {})
  assert.equal(logout.status, 200)
  const afterLogout = await fetch(`${base}/api/projects`, { headers: { cookie: cookieHeader(userA.cookies) } })
  assert.equal(afterLogout.status, 401)

  setUserStatus(userB.user.id, 'suspended')
  const suspended = await fetch(`${base}/api/projects`, { headers: { cookie: cookieHeader(userB.cookies) } })
  assert.equal(suspended.status, 401)
  assert.equal((await suspended.json()).error.code, 'ACCOUNT_SUSPENDED')

  const parallelSessions = [await signIn('userC', 'userc@example.test'), await signIn('userD', 'userd@example.test')]
  const parallelProjects = []
  for (const session of parallelSessions) parallelProjects.push(await createProject(session, 'Parallel'))
  const results = await Promise.all(parallelSessions.map((session, index) => analyze(session, parallelProjects[index].id)))
  assert.ok(results.every((response) => response.status === 200))
  const ids = results.map((response) => response.headers.get('x-request-id'))
  assert.equal(new Set(ids).size, 2)

  const before = db.prepare('SELECT updated_at FROM projects WHERE id = ?').get(projectA.id).updated_at
  assert.throws(() => createAnalysisRun(projectA.id, { broken: 1n }, {}, [], [], userA.user.id))
  const after = db.prepare('SELECT updated_at FROM projects WHERE id = ?').get(projectA.id).updated_at
  assert.equal(before, after)
  const failedRuns = db.prepare('SELECT COUNT(*) AS count FROM analysis_runs WHERE project_id = ?').get(projectA.id).count
  assert.equal(failedRuns, 1)
})

after(() => {
  server.close()
  closeDatabase()
  fs.rmSync(tempDir, { recursive: true, force: true })
})
