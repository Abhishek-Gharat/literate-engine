import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reactviz-ai-model-'))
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

const { OPENROUTER_MODELS } = await import('../../src/utils/aiProvider.js')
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

async function signIn() {
  const login = await fetch(`${base}/api/auth/login`, { redirect: 'manual' })
  const state = new URL(login.headers.get('location'), base).searchParams.get('state')
  const binding = cookiesFrom(login).reactviz_oauth_state
  const callback = await fetch(
    `${base}/api/auth/callback?code=${encodeURIComponent('mock:userA:usera@example.test')}&state=${encodeURIComponent(state)}`,
    { redirect: 'manual', headers: { cookie: `reactviz_oauth_state=${binding}` } },
  )
  return cookiesFrom(callback)
}

async function mutation(cookies, route, method, body) {
  const csrfResponse = await fetch(`${base}/api/auth/csrf`, { headers: { cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ') } })
  Object.assign(cookies, cookiesFrom(csrfResponse))
  const token = (await csrfResponse.json()).csrfToken
  return fetch(`${base}${route}`, {
    method,
    headers: {
      cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; '),
      'Content-Type': 'application/json',
      Origin: 'http://localhost:5173',
      'X-CSRF-Token': token,
    },
    body: JSON.stringify(body),
  })
}

test('mediated AI honors and discloses the requested model', async () => {
  const cookies = await signIn()
  const credential = await mutation(cookies, '/api/ai/credentials', 'POST', { credential: 'sk-or-modelsynthetic1234567890' })
  assert.equal(credential.status, 201)

  let sentBody = null
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url, options) => {
    if (String(url) !== 'https://openrouter.ai/api/v1/chat/completions') return originalFetch(url, options)
    sentBody = JSON.parse(options.body)
    return new Response(JSON.stringify({
      model: 'provider/actual-model',
      choices: [{ message: { content: 'answer' }, finish_reason: 'length' }],
      usage: { total_tokens: 12 },
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const requested = OPENROUTER_MODELS[1]
  const response = await mutation(cookies, '/api/ai/requests', 'POST', {
    workflow: 'chat',
    question: 'hello',
    model: requested,
    maxTokens: 1200,
  })
  globalThis.fetch = originalFetch
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(sentBody.model, requested)
  assert.equal(sentBody.max_tokens, 1200)
  assert.equal(body.requestedModel, requested)
  assert.equal(body.model, 'provider/actual-model')
  assert.equal(body.disclosure.requestedModel, requested)
  assert.equal(body.truncated, true)

  const invalid = await mutation(cookies, '/api/ai/requests', 'POST', {
    workflow: 'chat',
    question: 'hello',
    model: 'evil/model',
  })
  assert.equal(invalid.status, 400)
})

after(() => {
  server.close()
  closeDatabase()
  fs.rmSync(tempDir, { recursive: true, force: true })
})
