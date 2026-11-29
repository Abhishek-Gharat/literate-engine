import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reactviz-migrate-'))
const dbPath = path.join(tempDir, 'legacy.db')
const backupPath = path.join(tempDir, 'legacy.backup.db')
const restoredPath = path.join(tempDir, 'restored.db')

const baseline = new Database(dbPath)
baseline.exec(`
  CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    description TEXT
  );
  CREATE TABLE analysis_runs (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    snapshot TEXT NOT NULL,
    stats TEXT NOT NULL,
    unresolved_imports TEXT NOT NULL,
    analysis_errors TEXT NOT NULL
  );
  CREATE INDEX idx_runs_project ON analysis_runs(project_id);
`)
baseline.prepare('INSERT INTO projects (id, name, created_at, updated_at, description) VALUES (?, ?, ?, ?, ?)').run('legacy-project', 'Legacy', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', null)
baseline.prepare('INSERT INTO analysis_runs (id, project_id, created_at, snapshot, stats, unresolved_imports, analysis_errors) VALUES (?, ?, ?, ?, ?, ?, ?)').run('legacy-run', 'legacy-project', '2026-01-01T00:00:00.000Z', '{"nodes":[{"id":"a"}],"edges":[]}', '{}', '[]', '[]')
baseline.close()

const { runMigrations, getMigrationStatus, verifyDatabase, backupDatabase, restoreDatabase } = await import('../db/migrations.js')

test('migrations preserve historical snapshots and are idempotent', () => {
  const first = runMigrations(dbPath)
  assert.deepEqual(first.applied, ['001', '002', '003', '004'])
  assert.deepEqual(first.skipped, [])

  const second = runMigrations(dbPath)
  assert.deepEqual(second.applied, [])
  assert.deepEqual(second.skipped, ['001', '002', '003', '004'])

  const status = getMigrationStatus(dbPath)
  assert.equal(status.currentVersion, '004')
  assert.equal(status.applied.length, 4)

  const check = new Database(dbPath, { readonly: true })
  const run = check.prepare('SELECT snapshot FROM analysis_runs WHERE id = ?').get('legacy-run')
  const users = check.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name = 'users'").get()
  const project = check.prepare('SELECT owner_user_id, name, created_at, updated_at, description FROM projects WHERE id = ?').get('legacy-project')
  const columns = check.prepare('PRAGMA table_info(projects)').all().map((column) => column.name)
  check.close()
  assert.equal(run.snapshot, '{"nodes":[{"id":"a"}],"edges":[]}')
  assert.equal(users.count, 1)
  assert.equal(project.owner_user_id, null)
  assert.equal(project.name, 'Legacy')
  assert.equal(project.created_at, '2026-01-01T00:00:00.000Z')
  assert.ok(columns.includes('owner_user_id') && columns.includes('deleted_at'))
  assert.equal(verifyDatabase(dbPath).ok, true)
})

test('checksum mismatch is rejected', () => {
  const original = getMigrationStatus(dbPath).applied[0].checksum
  const db = new Database(dbPath)
  db.prepare('UPDATE schema_migrations SET checksum = ? WHERE version = ?').run('invalid', '001')
  db.close()
  assert.throws(() => runMigrations(dbPath), /checksum mismatch/)
  const db2 = new Database(dbPath)
  db2.prepare('UPDATE schema_migrations SET checksum = ? WHERE version = ?').run(original, '001')
  db2.close()
})

test('backup and restore verify snapshot integrity', async () => {
  const backup = await backupDatabase(dbPath, backupPath)
  assert.equal(backup.verification.ok, true)
  assert.ok(backup.size > 0)

  const mutable = new Database(dbPath)
  mutable.prepare('DELETE FROM analysis_runs WHERE id = ?').run('legacy-run')
  mutable.close()

  const restored = await restoreDatabase(backupPath, restoredPath)
  assert.equal(restored.verification.ok, true)

  const check = new Database(restoredPath, { readonly: true })
  const run = check.prepare('SELECT snapshot FROM analysis_runs WHERE id = ?').get('legacy-run')
  check.close()
  assert.equal(run.snapshot, '{"nodes":[{"id":"a"}],"edges":[]}')
})

after(() => {
  fs.rmSync(tempDir, { recursive: true, force: true })
})
