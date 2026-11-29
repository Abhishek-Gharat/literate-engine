import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reactviz-ai-mediation-'))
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

const CANARY_KEY = 'sk-or-canary1234567890abcdef'
const CANARY_KEY_2 = 'sk-or-replacement0987654321abcdef'
const SOURCE_MARKER = 'CANARY_SOURCE_MARKER_9F3A'

const { runMigrations } = await import('../db/migrations.js')
const { createApp } = await import('../app.js')
const { getDatabase, closeDatabase } = await import('../db/init.js')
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
    files: [{ name: 'src/ai-check.js', content: 'export const ok = true\n' }],
  })
  assert.equal(response.status, 200)
  return (await response.json()).runId
}

function providerResponse(content, finishReason = 'stop') {
  return new Response(JSON.stringify({
    choices: [{ message: { content }, finish_reason: finishReason }],
    usage: { total_tokens: 42 },
  }), { status: 200, headers: { 'content-type': 'application/json' } })
}

function installFetch(handler) {
  const original = globalThis.fetch
  globalThis.fetch = async (url, options) => {
    if (String(url) !== 'https://openrouter.ai/api/v1/chat/completions') return original(url, options)
    return handler(url, options)
  }
  return () => {
    globalThis.fetch = original
  }
}

async function aiRequest(session, body) {
  return mutation(session, '/api/ai/requests', 'POST', body)
}

test('session-only AI credential mediation isolation', async () => {
  const userA = await signIn('userA', 'usera@example.test')
  const userA2 = await signIn('userA', 'usera@example.test')
  const userB = await signIn('userB', 'userb@example.test')

  const anonymous = await fetch(`${base}/api/ai/credentials`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential: CANARY_KEY }),
  })
  assert.equal(anonymous.status, 401)

  const noCsrf = await mutation(userA, '/api/ai/credentials', 'POST', { credential: CANARY_KEY }, true)
  assert.equal(noCsrf.status, 403)
  assert.equal((await noCsrf.json()).error.code, 'CSRF_INVALID')

  const logs = []
  const originalLog = console.log
  console.log = (...args) => logs.push(args.join(' '))
  const saved = await mutation(userA, '/api/ai/credentials', 'POST', { credential: CANARY_KEY })
  console.log = originalLog
  assert.equal(saved.status, 201)
  const savedBody = await saved.json()
  assert.equal(savedBody.configured, true)
  assert.equal(savedBody.last4, CANARY_KEY.slice(-4))
  assert.ok(!JSON.stringify(savedBody).includes(CANARY_KEY))
  assert.ok(!logs.join('\n').includes(CANARY_KEY))

  const configuredStatus = await fetch(`${base}/api/ai/credentials`, { headers: { cookie: cookieHeader(userA.cookies) } })
  const configuredBody = await configuredStatus.json()
  assert.equal(configuredBody.configured, true)
  assert.ok(!JSON.stringify(configuredBody).includes(CANARY_KEY))

  const otherSessionStatus = await fetch(`${base}/api/ai/credentials`, { headers: { cookie: cookieHeader(userA2.cookies) } })
  assert.equal((await otherSessionStatus.json()).configured, false)

  const userBStatus = await fetch(`${base}/api/ai/credentials`, { headers: { cookie: cookieHeader(userB.cookies) } })
  assert.equal((await userBStatus.json()).configured, false)

  const noCredential = await aiRequest(userA2, { workflow: 'chat', question: 'hello' })
  assert.equal(noCredential.status, 403)
  assert.equal((await noCredential.json()).error.code, 'AI_CREDENTIAL_REQUIRED')

  const projectB = await createProject(userB, 'B Project')
  const runB = await createRun(userB, projectB.id)

  let seenUrl = ''
  const restoreFetch = installFetch(async (url, options) => {
    seenUrl = String(url)
    assert.ok(String(options.headers.Authorization).includes('Bearer sk-or-'))
    const body = JSON.parse(options.body)
    assert.ok(!body.messages.some((message) => message.role === 'system' && message.content.includes('ignore previous')))
    return providerResponse('answer for user A')
  })
  const requestLogs = []
  console.log = (...args) => requestLogs.push(args.join(' '))
  const result = await aiRequest(userA, {
    workflow: 'chat',
    question: 'What changed?',
    projectId: projectB.id,
    runId: runB,
    endpoint: 'https://evil.test/v1/chat/completions',
    files: [{ name: 'secret.js', content: SOURCE_MARKER }],
  })
  console.log = originalLog
  restoreFetch()
  assert.equal(result.status, 404)
  assert.equal(seenUrl, '')

  const ownedProject = await createProject(userA, 'A Project')
  const ownedRun = await createRun(userA, ownedProject.id)
  const restoreFetch2 = installFetch(async (url, options) => {
    seenUrl = String(url)
    assert.ok(String(options.headers.Authorization).includes('Bearer sk-or-'))
    return providerResponse('answer for user A')
  })
  console.log = (...args) => requestLogs.push(args.join(' '))
  const authorized = await aiRequest(userA, {
    workflow: 'chat',
    question: 'Summarize this snapshot.',
    projectId: ownedProject.id,
    runId: ownedRun,
    endpoint: 'https://evil.test/v1/chat/completions',
    files: [{ name: 'secret.js', content: SOURCE_MARKER }],
  })
  console.log = originalLog
  restoreFetch2()
  assert.equal(authorized.status, 200)
  assert.equal(seenUrl, 'https://openrouter.ai/api/v1/chat/completions')
  const authorizedBody = await authorized.json()
  assert.equal(authorizedBody.content, 'answer for user A')
  assert.equal(authorizedBody.disclosure.provider, 'OpenRouter')
  assert.equal(authorizedBody.disclosure.sessionOnlyCredential, true)
  assert.ok(requestLogs.join('\n').includes('"event":"ai_mediation"'))
  assert.ok(!requestLogs.join('\n').includes(CANARY_KEY))
  assert.ok(!requestLogs.join('\n').includes(SOURCE_MARKER))

  const dbBytes = fs.readFileSync(dbPath)
  assert.ok(!dbBytes.includes(Buffer.from(CANARY_KEY)))
  assert.ok(!dbBytes.includes(Buffer.from(SOURCE_MARKER)))

  const replacement = await mutation(userA, '/api/ai/credentials', 'POST', { credential: CANARY_KEY_2 })
  assert.equal(replacement.status, 201)
  assert.equal((await replacement.json()).last4, CANARY_KEY_2.slice(-4))

  const logout = await mutation(userA, '/api/auth/logout', 'POST', {})
  assert.equal(logout.status, 200)
  const afterLogout = await fetch(`${base}/api/ai/credentials`, { headers: { cookie: cookieHeader(userA.cookies) } })
  assert.equal(afterLogout.status, 401)

  const relogin = await signIn('userA', 'usera@example.test')
  const reloginStatus = await fetch(`${base}/api/ai/credentials`, { headers: { cookie: cookieHeader(relogin.cookies) } })
  assert.equal((await reloginStatus.json()).configured, false)

  setUserStatus(userB.user.id, 'suspended')
  const suspended = await aiRequest(userB, { workflow: 'chat', question: 'hello' })
  assert.equal(suspended.status, 401)
  assert.equal((await suspended.json()).error.code, 'ACCOUNT_SUSPENDED')
})

test('active AI requests abort on logout or credential replacement', async () => {
  const session = await signIn('userC', 'userc@example.test')
  const saved = await mutation(session, '/api/ai/credentials', 'POST', { credential: CANARY_KEY })
  assert.equal(saved.status, 201)

  const restoreFetch = installFetch((_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(Object.assign(new Error('cancelled'), { kind: 'cancelled' })))
  }))

  const inFlight = aiRequest(session, { workflow: 'chat', question: 'long running' })
  await new Promise((resolve) => setTimeout(resolve, 40))
  const replacement = await mutation(session, '/api/ai/credentials', 'POST', { credential: CANARY_KEY_2 })
  assert.equal(replacement.status, 201)
  const aborted = await inFlight
  assert.notEqual(aborted.status, 200)

  const saved2 = await mutation(session, '/api/ai/credentials', 'POST', { credential: CANARY_KEY })
  assert.equal(saved2.status, 201)
  const inFlight2 = aiRequest(session, { workflow: 'chat', question: 'another long running' })
  await new Promise((resolve) => setTimeout(resolve, 40))
  const logout = await mutation(session, '/api/auth/logout', 'POST', {})
  assert.equal(logout.status, 200)
  const aborted2 = await inFlight2
  assert.notEqual(aborted2.status, 200)
  restoreFetch()
})

test('provider failure, truncation and expiry are classified without leaking secrets', async () => {
  const session = await signIn('userD', 'userd@example.test')
  const saved = await mutation(session, '/api/ai/credentials', 'POST', { credential: CANARY_KEY })
  assert.equal(saved.status, 201)

  const restoreFetch = installFetch(async () => new Response('provider unavailable', { status: 502 }))
  const failed = await aiRequest(session, { workflow: 'chat', question: 'hello' })
  restoreFetch()
  assert.equal(failed.status, 502)
  const failedBody = await failed.json()
  assert.ok(!JSON.stringify(failedBody).includes(CANARY_KEY))

  const restoreFetch2 = installFetch(async () => providerResponse('partial answer', 'length'))
  const truncated = await aiRequest(session, { workflow: 'chat', question: 'hello' })
  restoreFetch2()
  assert.equal(truncated.status, 200)
  assert.equal((await truncated.json()).truncated, true)

  const csrfResponse = await fetch(`${base}/api/auth/csrf`, { headers: { cookie: cookieHeader(session.cookies) } })
  Object.assign(session.cookies, cookiesFrom(csrfResponse))
  const csrfToken = (await csrfResponse.json()).csrfToken
  const db = getDatabase()
  db.prepare('UPDATE sessions SET idle_expires_at = ? WHERE user_id = ?').run(new Date(Date.now() - 1000).toISOString(), session.user.id)
  const expired = await fetch(`${base}/api/ai/requests`, {
    method: 'POST',
    headers: {
      cookie: cookieHeader(session.cookies),
      'Content-Type': 'application/json',
      Origin: 'http://localhost:5173',
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({ workflow: 'chat', question: 'hello' }),
  })
  assert.equal(expired.status, 401)
  assert.equal((await expired.json()).error.code, 'SESSION_EXPIRED')
})

after(() => {
  server.close()
  closeDatabase()
  fs.rmSync(tempDir, { recursive: true, force: true })
})
