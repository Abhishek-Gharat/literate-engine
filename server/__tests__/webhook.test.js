import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHmac } from 'node:crypto'

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reactviz-webhook-'))
const dbPath = path.join(tempDir, 'reactviz.db')
const webhookSecret = 'synthetic-webhook-secret'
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
process.env.WORKOS_WEBHOOK_SECRET = webhookSecret

const { runMigrations } = await import('../db/migrations.js')
const { createApp } = await import('../app.js')
const { getDatabase, closeDatabase } = await import('../db/init.js')
const { upsertUser } = await import('../db/authQueries.js')

runMigrations(dbPath)
const app = createApp()
const server = app.listen(0)
await new Promise((resolve) => server.once('listening', resolve))
const base = `http://127.0.0.1:${server.address().port}`

function signedEvent(id, eventName, userId, secret = webhookSecret, skewMs = 0) {
  const body = JSON.stringify({ id, event: eventName, data: { id: userId } })
  const timestamp = String(Date.now() + skewMs)
  const signature = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')
  return { body, signature: `t=${timestamp},v1=${signature}` }
}

async function postWebhook(payload) {
  return fetch(`${base}/api/webhooks/workos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'WorkOS-Signature': payload.signature },
    body: payload.body,
  })
}

test('WorkOS webhook signature verification and idempotent suspension', async () => {
  const db = getDatabase()
  const user = upsertUser({ externalSubject: 'mock:userA', provider: 'mock', email: 'usera@example.test', displayName: 'User A' })
  const userId = user.id
  const event = signedEvent('evt_1', 'user.suspended', userId)
  const first = await postWebhook(event)
  assert.equal(first.status, 200)
  assert.equal((await first.json()).action, 'suspended')

  const storedUser = db.prepare('SELECT status FROM users WHERE id = ?').get(userId)
  assert.equal(storedUser.status, 'suspended')

  const replay = await postWebhook(event)
  assert.equal(replay.status, 200)
  assert.equal((await replay.json()).duplicate, true)

  const invalid = await postWebhook(signedEvent('evt_2', 'user.suspended', userId, 'wrong-secret'))
  assert.equal(invalid.status, 400)

  const stale = await postWebhook(signedEvent('evt_3', 'user.suspended', userId, webhookSecret, -10 * 60 * 1000))
  assert.equal(stale.status, 400)
})

after(() => {
  server.close()
  closeDatabase()
  fs.rmSync(tempDir, { recursive: true, force: true })
})
