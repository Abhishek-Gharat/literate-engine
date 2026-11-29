import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import Database from 'better-sqlite3'

const MIGRATIONS = [
  {
    version: '001',
    name: 'identity_foundation',
    sql: `
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        external_subject TEXT NOT NULL UNIQUE,
        provider TEXT NOT NULL DEFAULT 'workos',
        email TEXT,
        display_name TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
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

      CREATE TABLE IF NOT EXISTS auth_states (
        state_hash TEXT PRIMARY KEY,
        verifier_encrypted TEXT NOT NULL,
        return_to TEXT NOT NULL,
        redirect_uri TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        used_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
      CREATE INDEX IF NOT EXISTS idx_auth_states_expires ON auth_states(expires_at);
    `,
  },
  {
    version: '002',
    name: 'project_ownership',
    foreignKeys: false,
    sql: `
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        description TEXT
      );

      CREATE TABLE projects_new (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT REFERENCES users(id),
        name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        description TEXT,
        deleted_at TEXT,
        UNIQUE(owner_user_id, name)
      );

      INSERT INTO projects_new (id, owner_user_id, name, created_at, updated_at, description, deleted_at)
      SELECT id, NULL, name, created_at, updated_at, description, NULL FROM projects;

      DROP TABLE projects;
      ALTER TABLE projects_new RENAME TO projects;

      CREATE TABLE IF NOT EXISTS analysis_runs (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        snapshot TEXT NOT NULL,
        stats TEXT NOT NULL,
        unresolved_imports TEXT NOT NULL,
        analysis_errors TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects(owner_user_id);
      CREATE INDEX IF NOT EXISTS idx_runs_project ON analysis_runs(project_id);

      CREATE TABLE IF NOT EXISTS audit_events (
        id TEXT PRIMARY KEY,
        actor_user_id TEXT REFERENCES users(id),
        action TEXT NOT NULL,
        resource_type TEXT NOT NULL,
        resource_id TEXT NOT NULL,
        outcome TEXT NOT NULL,
        metadata TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_audit_actor_time ON audit_events(actor_user_id, created_at);

      ALTER TABLE auth_states ADD COLUMN browser_binding_hash TEXT;
    `,
  },
  {
    version: '003',
    name: 'secure_share_grants',
    sql: `
      CREATE TABLE IF NOT EXISTS share_links (
        id TEXT PRIMARY KEY,
        resource_type TEXT NOT NULL CHECK (resource_type = 'run'),
        resource_id TEXT NOT NULL REFERENCES analysis_runs(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        permission TEXT NOT NULL DEFAULT 'read_snapshot',
        expires_at TEXT NOT NULL,
        revoked_at TEXT,
        created_at TEXT NOT NULL,
        last_used_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_shares_resource ON share_links(resource_type, resource_id);
      CREATE INDEX IF NOT EXISTS idx_shares_creator ON share_links(created_by);
      CREATE INDEX IF NOT EXISTS idx_shares_expiry ON share_links(expires_at);
    `,
  },
  {
    version: '004',
    name: 'webhook_event_idempotency',
    sql: `
      CREATE TABLE IF NOT EXISTS processed_webhook_events (
        event_id TEXT PRIMARY KEY,
        event_type TEXT NOT NULL,
        processed_at TEXT NOT NULL,
        outcome TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_webhook_processed_at ON processed_webhook_events(processed_at);
    `,
  },
  {
    version: '005',
    name: 'copilot_workspace',
    sql: `
      CREATE TABLE IF NOT EXISTS copilot_conversations (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT REFERENCES users(id),
        project_id TEXT,
        run_id TEXT,
        title TEXT NOT NULL,
        model TEXT,
        metadata TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_copilot_conversations_owner ON copilot_conversations(owner_user_id, updated_at);
      CREATE INDEX IF NOT EXISTS idx_copilot_conversations_project ON copilot_conversations(project_id, run_id);

      CREATE TABLE IF NOT EXISTS copilot_messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL REFERENCES copilot_conversations(id) ON DELETE CASCADE,
        owner_user_id TEXT REFERENCES users(id),
        role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        metadata TEXT NOT NULL DEFAULT '{}',
        sequence INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_copilot_messages_conversation ON copilot_messages(conversation_id, sequence);

      CREATE TABLE IF NOT EXISTS copilot_artifacts (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT REFERENCES users(id),
        conversation_id TEXT,
        project_id TEXT,
        run_id TEXT,
        message_id TEXT,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        metadata TEXT NOT NULL DEFAULT '{}',
        revision INTEGER NOT NULL DEFAULT 1,
        validation_state TEXT NOT NULL DEFAULT 'draft',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_copilot_artifacts_owner ON copilot_artifacts(owner_user_id, updated_at);
      CREATE INDEX IF NOT EXISTS idx_copilot_artifacts_conversation ON copilot_artifacts(conversation_id, type);

      CREATE TABLE IF NOT EXISTS copilot_workflow_runs (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT REFERENCES users(id),
        conversation_id TEXT,
        project_id TEXT,
        run_id TEXT,
        workflow_key TEXT NOT NULL,
        title TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft',
        current_step TEXT,
        definition TEXT NOT NULL DEFAULT '{}',
        result TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_copilot_workflow_runs_owner ON copilot_workflow_runs(owner_user_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_copilot_workflow_runs_conversation ON copilot_workflow_runs(conversation_id);

      CREATE TABLE IF NOT EXISTS copilot_change_proposals (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT REFERENCES users(id),
        conversation_id TEXT,
        project_id TEXT,
        run_id TEXT,
        status TEXT NOT NULL DEFAULT 'proposed',
        proposal TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_copilot_change_proposals_owner ON copilot_change_proposals(owner_user_id, created_at);
    `,
  },
]

export const MIGRATION_DEFINITIONS = MIGRATIONS

export function defaultDatabasePath() {
  const dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data')
  return path.join(dataDir, 'reactviz.db')
}

export function migrationChecksum(migration) {
  return crypto.createHash('sha256').update(JSON.stringify(migration)).digest('hex')
}

function openDatabase(dbPath, readonly = false) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  const db = new Database(dbPath, { readonly })
  if (!readonly) {
    db.pragma('journal_mode = WAL')
    db.pragma('foreign_keys = ON')
    db.pragma('busy_timeout = 5000')
  }
  return db
}

function ensureMigrationTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      checksum TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `)
}

export function getMigrationStatus(dbPath = defaultDatabasePath()) {
  const db = openDatabase(dbPath)
  try {
    ensureMigrationTable(db)
    const applied = db.prepare('SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY version').all()
    return {
      database: dbPath,
      currentVersion: applied.length ? applied[applied.length - 1].version : '000',
      availableVersion: MIGRATIONS[MIGRATIONS.length - 1].version,
      applied,
    }
  } finally {
    db.close()
  }
}

export function runMigrations(dbPath = defaultDatabasePath()) {
  const db = openDatabase(dbPath)
  const applied = []
  const skipped = []
  try {
    ensureMigrationTable(db)
    for (const migration of MIGRATIONS) {
      const expected = migrationChecksum(migration)
      const existing = db.prepare('SELECT checksum FROM schema_migrations WHERE version = ?').get(migration.version)
      if (existing) {
        if (existing.checksum !== expected) {
          throw new Error(`Migration checksum mismatch for ${migration.version}`)
        }
        skipped.push(migration.version)
        continue
      }
      const foreignKeysOff = migration.foreignKeys === false
      if (foreignKeysOff) db.pragma('foreign_keys = OFF')
      try {
        const apply = db.transaction(() => {
          db.exec(migration.sql)
          const integrity = db.pragma('integrity_check', { simple: true })
          const foreignKeys = db.pragma('foreign_key_check')
          if (integrity !== 'ok' || foreignKeys.length) {
            throw new Error(`Integrity check failed: integrity=${integrity} foreignKeyViolations=${foreignKeys.length}`)
          }
          db.prepare('INSERT INTO schema_migrations (version, name, checksum, applied_at) VALUES (?, ?, ?, ?)').run(
            migration.version,
            migration.name,
            expected,
            new Date().toISOString(),
          )
        })
        apply()
        applied.push(migration.version)
      } finally {
        if (foreignKeysOff) db.pragma('foreign_keys = ON')
      }
    }
    const integrity = db.pragma('integrity_check', { simple: true })
    const foreignKeys = db.pragma('foreign_key_check')
    if (integrity !== 'ok' || foreignKeys.length) {
      throw new Error(`Integrity check failed: integrity=${integrity} foreignKeyViolations=${foreignKeys.length}`)
    }
    return { database: dbPath, applied, skipped, currentVersion: MIGRATIONS[MIGRATIONS.length - 1].version }
  } catch (error) {
    throw new Error(`Migration failed: ${error.message}`)
  } finally {
    db.close()
  }
}

export function verifyDatabase(dbPath = defaultDatabasePath()) {
  const db = openDatabase(dbPath, true)
  try {
    const integrity = db.pragma('integrity_check', { simple: true })
    const foreignKeys = db.pragma('foreign_key_check')
    const counts = {}
    for (const table of ['projects', 'analysis_runs', 'users', 'sessions', 'auth_states', 'share_links', 'copilot_conversations', 'copilot_messages', 'copilot_artifacts', 'copilot_workflow_runs', 'copilot_change_proposals']) {
      const present = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table)
      counts[table] = present ? db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count : null
    }
    return { database: dbPath, integrity, foreignKeyViolations: foreignKeys.length, counts, ok: integrity === 'ok' && foreignKeys.length === 0 }
  } finally {
    db.close()
  }
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex')
}

export function backupDatabase(dbPath = defaultDatabasePath(), destination) {
  const target = destination || `${dbPath}.backup-${Date.now()}.db`
  fs.mkdirSync(path.dirname(target), { recursive: true })
  const source = openDatabase(dbPath, true)
  return source.backup(target).then(() => {
    source.close()
    const verification = verifyDatabase(target)
    if (!verification.ok) {
      throw new Error('Backup verification failed')
    }
    return { path: target, size: fs.statSync(target).size, sha256: sha256File(target), verification }
  }).catch((error) => {
    source.close()
    throw new Error(`Backup failed: ${error.message}`)
  })
}

export async function restoreDatabase(backupPath, targetPath = defaultDatabasePath()) {
  const verification = verifyDatabase(backupPath)
  if (!verification.ok) {
    throw new Error('Refusing to restore an unverified backup')
  }
  const temp = `${targetPath}.restore-${Date.now()}.tmp`
  fs.copyFileSync(backupPath, temp)
  for (const suffix of ['-wal', '-shm']) {
    const sidecar = `${targetPath}${suffix}`
    if (fs.existsSync(sidecar)) fs.unlinkSync(sidecar)
  }
  fs.renameSync(temp, targetPath)
  return { path: targetPath, verification }
}
