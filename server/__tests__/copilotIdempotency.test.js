import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reactviz-copilot-idemp-'))
const dbPath = path.join(tempDir, 'reactviz.db')
process.env.DATA_DIR = tempDir
process.env.REACTVIZ_AUTH_MODE = 'local'

const { runMigrations } = await import('../db/migrations.js')
const { createApp } = await import('../app.js')
const { closeDatabase } = await import('../db/init.js')

runMigrations(dbPath)
const app = createApp()
const server = app.listen(0)
await new Promise((resolve) => server.once('listening', resolve))
const base = `http://127.0.0.1:${server.address().port}`

test('appendCopilotMessage is idempotent within the same conversation and returns 409 conflict on cross-conversation ID reuse', async () => {
  const c1 = await fetch(`${base}/api/copilot/conversations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Conv 1' }),
  }).then((r) => r.json())
  const c2 = await fetch(`${base}/api/copilot/conversations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Conv 2' }),
  }).then((r) => r.json())

  const id = 'a-shared-uuid-check-1'
  const first = await fetch(`${base}/api/copilot/conversations/${c1.conversation.id}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, role: 'assistant', content: 'First save', metadata: { toolRuns: [{ ok: true }] } }),
  })
  assert.equal(first.status, 201)

  // Same logical message saved idempotently
  const second = await fetch(`${base}/api/copilot/conversations/${c1.conversation.id}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, role: 'assistant', content: 'First save', metadata: { executionSummary: 'updated' } }),
  })
  assert.equal(second.status, 201)
  const msgs1 = await fetch(`${base}/api/copilot/conversations/${c1.conversation.id}/messages`).then((r) => r.json())
  assert.equal(msgs1.messages.length, 1)
  assert.equal(msgs1.messages[0].metadata.executionSummary, 'updated')

  // Cross-conversation reuse rejects cleanly with 409 Conflict instead of 500
  const conflict = await fetch(`${base}/api/copilot/conversations/${c2.conversation.id}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, role: 'assistant', content: 'Hijacked' }),
  })
  assert.equal(conflict.status, 409)

  // User message strips assistant-only metadata server-side
  const userPost = await fetch(`${base}/api/copilot/conversations/${c1.conversation.id}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'u-check-1', role: 'user', content: 'Question', metadata: { toolRuns: [{ bad: true }], planningDiagnostics: { a: 1 } } }),
  })
  assert.equal(userPost.status, 201)
  const userBody = await userPost.json()
  assert.deepEqual(userBody.message.metadata, {})
})

after(() => {
  server.close()
  closeDatabase()
  fs.rmSync(tempDir, { recursive: true, force: true })
})
