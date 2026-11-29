import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reactviz-full-workflow-'))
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

const CANARY = 'sk-or-workflow-canary1234567890'

const { runMigrations } = await import('../db/migrations.js')
const { createApp } = await import('../app.js')
const { closeDatabase } = await import('../db/init.js')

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
  const cookies = cookiesFrom(callback)
  const me = await fetch(`${base}/api/auth/me`, { headers: { cookie: cookieHeader(cookies) } })
  return { cookies, user: (await me.json()).user }
}

async function mutation(session, route, method, body) {
  const csrfResponse = await fetch(`${base}/api/auth/csrf`, { headers: { cookie: cookieHeader(session.cookies) } })
  Object.assign(session.cookies, cookiesFrom(csrfResponse))
  const token = (await csrfResponse.json()).csrfToken
  return fetch(`${base}${route}`, {
    method,
    headers: { cookie: cookieHeader(session.cookies), 'Content-Type': 'application/json', Origin: 'http://localhost:5173', 'X-CSRF-Token': token },
    body: JSON.stringify(body),
  })
}

function providerResponse() {
  return new Response(JSON.stringify({
    choices: [{ message: { content: 'The canonical file is `src/entry.js`. Static analysis only.' }, finish_reason: 'stop' }],
    usage: { total_tokens: 20 },
  }), { status: 200, headers: { 'content-type': 'application/json' } })
}

test('full two-user authenticated workflow', async () => {
  const userA = await signIn('userA', 'usera@example.test')
  const userB = await signIn('userB', 'userb@example.test')

  const projectA = await (await mutation(userA, '/api/projects', 'POST', { name: 'Workflow A' })).json()
  const projectB = await (await mutation(userB, '/api/projects', 'POST', { name: 'Workflow B' })).json()

  const analysisA = await mutation(userA, '/api/analysis', 'POST', {
    projectId: projectA.id,
    files: [{ name: 'src/entry.js', content: 'export const value = 1\n' }],
  })
  assert.equal(analysisA.status, 200)
  const runA = (await analysisA.json()).runId
  assert.ok(runA)

  const crossRun = await fetch(`${base}/api/runs/${runA}`, { headers: { cookie: cookieHeader(userB.cookies) } })
  assert.equal(crossRun.status, 404)

  const runsA = await fetch(`${base}/api/projects/${projectA.id}/runs`, { headers: { cookie: cookieHeader(userA.cookies) } })
  assert.equal((await runsA.json()).runs.length, 1)
  const snapshotA = await fetch(`${base}/api/runs/${runA}`, { headers: { cookie: cookieHeader(userA.cookies) } })
  assert.ok((await snapshotA.json()).snapshot.nodes.length > 0)

  const share = await (await mutation(userA, '/api/shares', 'POST', { runId: runA, expiry: '1h' })).json()
  const publicResolve = await fetch(`${base}/api/share/${share.share.token}`)
  assert.equal(publicResolve.status, 200)
  const revoke = await mutation(userA, `/api/shares/${share.share.id}`, 'DELETE', {})
  assert.equal(revoke.status, 200)
  const afterRevoke = await fetch(`${base}/api/share/${share.share.token}`)
  assert.equal(afterRevoke.status, 404)

  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url, options) => {
    if (String(url) !== 'https://openrouter.ai/api/v1/chat/completions') return originalFetch(url, options)
    return providerResponse()
  }
  const credential = await mutation(userA, '/api/ai/credentials', 'POST', { credential: CANARY })
  assert.equal(credential.status, 201)
  for (const workflow of ['chat', 'review', 'refactor']) {
    const response = await mutation(userA, '/api/ai/requests', 'POST', {
      workflow,
      question: workflow === 'chat' ? 'What file is canonical?' : undefined,
      projectId: projectA.id,
      runId: runA,
    })
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.disclosure.sessionOnlyCredential, true)
  }
  const crossProjectAi = await mutation(userA, '/api/ai/requests', 'POST', {
    workflow: 'chat',
    question: 'hello',
    projectId: projectB.id,
  })
  assert.equal(crossProjectAi.status, 404)
  globalThis.fetch = originalFetch

  const removed = await mutation(userA, '/api/ai/credentials', 'DELETE', {})
  assert.equal(removed.status, 200)
  const logout = await mutation(userA, '/api/auth/logout', 'POST', {})
  assert.equal(logout.status, 200)
  const afterLogout = await fetch(`${base}/api/projects`, { headers: { cookie: cookieHeader(userA.cookies) } })
  assert.equal(afterLogout.status, 401)

  const relogin = await signIn('userA', 'usera@example.test')
  const status = await fetch(`${base}/api/ai/credentials`, { headers: { cookie: cookieHeader(relogin.cookies) } })
  assert.equal((await status.json()).configured, false)
  const reloginProjects = await fetch(`${base}/api/projects`, { headers: { cookie: cookieHeader(relogin.cookies) } })
  const reloginBody = await reloginProjects.json()
  assert.equal(reloginBody.projects.length, 1)
  assert.ok(!reloginBody.projects.some((item) => item.id === projectB.id))
})

after(() => {
  server.close()
  closeDatabase()
  fs.rmSync(tempDir, { recursive: true, force: true })
})
