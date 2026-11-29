import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { MIGRATION_DEFINITIONS, migrationChecksum, runMigrations, verifyDatabase } from '../db/migrations.js'

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reactviz-migration-rollback-'))
const dbPath = path.join(tempDir, 'reactviz.db')

const setup = new Database(dbPath)
setup.exec(`
  CREATE TABLE schema_migrations (
    version TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    checksum TEXT NOT NULL,
    applied_at TEXT NOT NULL
  );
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
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    external_subject TEXT NOT NULL UNIQUE,
    provider TEXT NOT NULL DEFAULT 'workos',
    email TEXT,
    display_name TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE sessions (
    id_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    csrf_hash TEXT NOT NULL,
    workos_session_id TEXT,
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    idle_expires_at TEXT NOT NULL,
    absolute_expires_at TEXT NOT NULL,
    revoked_at TEXT
  );
  CREATE TABLE auth_states (
    state_hash TEXT PRIMARY KEY,
    verifier_encrypted TEXT NOT NULL,
    return_to TEXT NOT NULL,
    redirect_uri TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT
  );
`)
setup.prepare('INSERT INTO schema_migrations VALUES (?, ?, ?, ?)').run(
  '001',
  'identity_foundation',
  migrationChecksum(MIGRATION_DEFINITIONS[0]),
  '2026-01-01T00:00:00.000Z',
)
setup.pragma('foreign_keys = OFF')
setup.prepare('INSERT INTO analysis_runs VALUES (?, ?, ?, ?, ?, ?, ?)').run(
  'orphan-run',
  'missing-project',
  '2026-01-01T00:00:00.000Z',
  '{}',
  '{}',
  '[]',
  '[]',
)
setup.close()

test('integrity failure rolls back the migration transaction', () => {
  assert.throws(() => runMigrations(dbPath), /Integrity check failed/)

  const db = new Database(dbPath, { readonly: true })
  const versions = db.prepare('SELECT version FROM schema_migrations ORDER BY version').all().map((row) => row.version)
  const columns = db.prepare('PRAGMA table_info(projects)').all().map((column) => column.name)
  const run = db.prepare('SELECT snapshot FROM analysis_runs WHERE id = ?').get('orphan-run')
  db.close()

  assert.deepEqual(versions, ['001'])
  assert.ok(!columns.includes('owner_user_id'))
  assert.equal(run.snapshot, '{}')
})

test('checksum mismatch is rejected without applying later migrations', () => {
  const db = new Database(dbPath)
  db.prepare('DELETE FROM analysis_runs WHERE id = ?').run('orphan-run')
  db.prepare('UPDATE schema_migrations SET checksum = ? WHERE version = ?').run('invalid', '001')
  db.close()
  assert.throws(() => runMigrations(dbPath), /checksum mismatch/)
  const check = new Database(dbPath, { readonly: true })
  const versions = check.prepare('SELECT version FROM schema_migrations ORDER BY version').all().map((row) => row.version)
  check.close()
  assert.deepEqual(versions, ['001'])
})

test('valid rerun succeeds after the database is repaired', () => {
  const db = new Database(dbPath)
  db.prepare('UPDATE schema_migrations SET checksum = ? WHERE version = ?').run(
    migrationChecksum(MIGRATION_DEFINITIONS[0]),
    '001',
  )
  db.close()
  const result = runMigrations(dbPath)
  assert.deepEqual(result.applied, ['002', '003', '004'])
  assert.equal(verifyDatabase(dbPath).ok, true)
})

after(() => {
  fs.rmSync(tempDir, { recursive: true, force: true })
})
