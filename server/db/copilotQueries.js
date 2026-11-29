import { randomUUID } from 'node:crypto'
import { getDatabase } from './init.js'
import { getProject, getAnalysisRun } from './queries.js'
import { isAuthenticatedMode } from '../auth/config.js'
import { ForbiddenError, NotFoundError, ConflictError } from '../errors/ApiError.js'

function requireOwner(ownerUserId) {
  if (isAuthenticatedMode() && !ownerUserId) {
    throw new ForbiddenError('OWNER_REQUIRED', 'An authenticated owner is required.')
  }
  return ownerUserId || null
}

function json(value, fallback = {}) {
  try {
    return JSON.parse(value || '') ?? fallback
  } catch {
    return fallback
  }
}

function encode(value) {
  const seen = new WeakSet()
  try {
    return JSON.stringify(value ?? {}, (key, item) => {
      if (typeof item === 'bigint') return item.toString()
      if (item && typeof item === 'object') {
        if (seen.has(item)) return '[Circular]'
        seen.add(item)
      }
      return item
    })
  } catch {
    return '{}'
  }
}

function conversationDto(row) {
  if (!row) return null
  return {
    id: row.id,
    title: row.title,
    projectId: row.project_id,
    runId: row.run_id,
    model: row.model,
    metadata: json(row.metadata),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function messageDto(row) {
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    metadata: json(row.metadata),
    createdAt: row.created_at,
  }
}

function artifactDto(row) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    content: json(row.content, ''),
    metadata: json(row.metadata),
    revision: row.revision,
    validationState: row.validation_state,
    projectId: row.project_id,
    runId: row.run_id,
    conversationId: row.conversation_id,
    messageId: row.message_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function workflowDto(row) {
  return {
    id: row.id,
    key: row.workflow_key,
    title: row.title,
    status: row.status,
    currentStep: row.current_step,
    conversationId: row.conversation_id,
    projectId: row.project_id,
    runId: row.run_id,
    definition: json(row.definition),
    result: json(row.result),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function changeDto(row) {
  return {
    id: row.id,
    status: row.status,
    proposal: json(row.proposal, {}),
    conversationId: row.conversation_id,
    projectId: row.project_id,
    runId: row.run_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function assertResources(projectId, runId, owner) {
  if (projectId && !getProject(projectId, owner)) throw new NotFoundError('PROJECT_NOT_FOUND', 'Project not found.')
  if (runId && !getAnalysisRun(runId, owner)) throw new NotFoundError('RUN_NOT_FOUND', 'Run not found.')
  if (projectId && runId) {
    const run = getAnalysisRun(runId, owner)
    if (run && run.projectId !== projectId) throw new NotFoundError('RUN_NOT_FOUND', 'Run not found.')
  }
}

export function createCopilotConversation(input = {}, ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  const projectId = input.projectId || null
  const runId = input.runId || null
  assertResources(projectId, runId, owner)
  const id = randomUUID()
  const now = new Date().toISOString()
  db.prepare(`
    INSERT INTO copilot_conversations
      (id, owner_user_id, project_id, run_id, title, model, metadata, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    owner,
    projectId,
    runId,
    String(input.title || 'New conversation').slice(0, 200),
    input.model ? String(input.model).slice(0, 200) : null,
    encode(input.metadata || {}),
    now,
    now,
  )
  return conversationDto(db.prepare('SELECT * FROM copilot_conversations WHERE id = ?').get(id))
}

export function getCopilotConversation(conversationId, ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  const row = owner
    ? db.prepare('SELECT * FROM copilot_conversations WHERE id = ? AND owner_user_id = ? AND deleted_at IS NULL').get(conversationId, owner)
    : db.prepare('SELECT * FROM copilot_conversations WHERE id = ? AND deleted_at IS NULL').get(conversationId)
  if (!row) throw new NotFoundError('CONVERSATION_NOT_FOUND', 'Conversation not found.')
  return conversationDto(row)
}

export function listCopilotConversations(ownerUserId = null, { projectId = null, limit = 100 } = {}) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  const clauses = ['deleted_at IS NULL']
  const params = []
  if (owner) { clauses.push('owner_user_id = ?'); params.push(owner) }
  if (projectId) { clauses.push('project_id = ?'); params.push(projectId) }
  params.push(Math.min(200, Math.max(1, Number(limit) || 100)))
  return db.prepare(`SELECT * FROM copilot_conversations WHERE ${clauses.join(' AND ')} ORDER BY updated_at DESC LIMIT ?`).all(...params).map(conversationDto)
}

export function renameCopilotConversation(conversationId, title, ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  getCopilotConversation(conversationId, owner)
  const now = new Date().toISOString()
  db.prepare('UPDATE copilot_conversations SET title = ?, updated_at = ? WHERE id = ?').run(String(title || 'Untitled').slice(0, 200), now, conversationId)
  return getCopilotConversation(conversationId, owner)
}

export function deleteCopilotConversation(conversationId, ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  getCopilotConversation(conversationId, owner)
  db.prepare('UPDATE copilot_conversations SET deleted_at = ?, updated_at = ? WHERE id = ?').run(new Date().toISOString(), new Date().toISOString(), conversationId)
  return true
}

const ASSISTANT_ONLY_META_KEYS = [
  'toolRuns',
  'evidenceRecords',
  'graphActions',
  'artifactRefs',
  'changeProposalRefs',
  'planningDiagnostics',
  'executionSummary',
  'executionMode',
  'codeProposalStatus',
]

function sanitizeMessageMetadata(role, metadata) {
  const source = metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {}
  if (role === 'assistant') return source
  const cleaned = { ...source }
  for (const key of ASSISTANT_ONLY_META_KEYS) delete cleaned[key]
  return cleaned
}

export function appendCopilotMessage(conversationId, input = {}, ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  getCopilotConversation(conversationId, owner)
  const id = input.id && /^[\w-]{1,200}$/.test(input.id) ? input.id : randomUUID()
  const role = input.role === 'assistant' ? 'assistant' : 'user'
  const content = String(input.content || '').slice(0, 20000)
  const metadata = sanitizeMessageMetadata(role, input.metadata)
  const createdAt = input.createdAt && !Number.isNaN(Date.parse(input.createdAt)) ? input.createdAt : new Date().toISOString()

  const persist = db.transaction(() => {
    const existing = db.prepare('SELECT * FROM copilot_messages WHERE id = ?').get(id)
    if (existing) {
      const sameOwner = owner ? existing.owner_user_id === owner : existing.owner_user_id === null
      if (existing.conversation_id !== conversationId || !sameOwner || existing.role !== role) {
        throw new ConflictError('MESSAGE_ID_CONFLICT', 'Message identifier already exists in another conversation or role.')
      }
      const nextMetadata = role === 'assistant'
        ? { ...json(existing.metadata), ...metadata }
        : sanitizeMessageMetadata(role, { ...json(existing.metadata), ...metadata })
      const nextContent = content || existing.content
      db.prepare('UPDATE copilot_messages SET content = ?, metadata = ? WHERE id = ?')
        .run(nextContent, encode(nextMetadata), id)
      db.prepare('UPDATE copilot_conversations SET updated_at = ? WHERE id = ?')
        .run(new Date().toISOString(), conversationId)
      return messageDto(db.prepare('SELECT * FROM copilot_messages WHERE id = ?').get(id))
    }

    const row = db.prepare('SELECT COALESCE(MAX(sequence), 0) + 1 AS next FROM copilot_messages WHERE conversation_id = ?').get(conversationId)
    db.prepare(`
      INSERT INTO copilot_messages (id, conversation_id, owner_user_id, role, content, metadata, sequence, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, conversationId, owner, role, content, encode(metadata), row.next, createdAt)
    db.prepare('UPDATE copilot_conversations SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), conversationId)
    return messageDto(db.prepare('SELECT * FROM copilot_messages WHERE id = ?').get(id))
  })

  return persist()
}

export function listCopilotMessages(conversationId, ownerUserId = null, { limit = 200 } = {}) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  getCopilotConversation(conversationId, owner)
  return db.prepare('SELECT * FROM copilot_messages WHERE conversation_id = ? ORDER BY sequence ASC LIMIT ?')
    .all(conversationId, Math.min(500, Math.max(1, Number(limit) || 200)))
    .map(messageDto)
}

export function saveCopilotArtifact(input = {}, ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  const projectId = input.projectId || null
  const runId = input.runId || null
  assertResources(projectId, runId, owner)
  if (input.conversationId) getCopilotConversation(input.conversationId, owner)
  const id = /^[\w-]{1,200}$/.test(input.id || '') ? input.id : randomUUID()
  const existing = db.prepare('SELECT revision FROM copilot_artifacts WHERE id = ?').get(id)
  const revision = Number(input.revision || (existing?.revision || 0) + 1)
  const now = new Date().toISOString()
  if (existing) {
    db.prepare(`
      UPDATE copilot_artifacts
      SET title = ?, type = ?, content = ?, metadata = ?, revision = ?, validation_state = ?, updated_at = ?, deleted_at = NULL
      WHERE id = ?
    `).run(
      String(input.title || 'Artifact').slice(0, 200),
      String(input.type || 'markdown_report').slice(0, 100),
      encode(input.content ?? ''),
      encode(input.metadata || {}),
      revision,
      String(input.validationState || 'draft').slice(0, 50),
      now,
      id,
    )
  } else {
    db.prepare(`
      INSERT INTO copilot_artifacts
        (id, owner_user_id, conversation_id, project_id, run_id, message_id, type, title, content, metadata, revision, validation_state, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, owner, input.conversationId || null, projectId, runId, input.messageId || null,
      String(input.type || 'markdown_report').slice(0, 100),
      String(input.title || 'Artifact').slice(0, 200),
      encode(input.content ?? ''),
      encode(input.metadata || {}),
      revision,
      String(input.validationState || 'draft').slice(0, 50),
      input.createdAt || now,
      now,
    )
  }
  return artifactDto(db.prepare('SELECT * FROM copilot_artifacts WHERE id = ?').get(id))
}

export function listCopilotArtifacts(ownerUserId = null, { conversationId = null, projectId = null, limit = 100 } = {}) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  const clauses = ['deleted_at IS NULL']
  const params = []
  if (owner) { clauses.push('owner_user_id = ?'); params.push(owner) }
  if (conversationId) { clauses.push('conversation_id = ?'); params.push(conversationId) }
  if (projectId) { clauses.push('project_id = ?'); params.push(projectId) }
  params.push(Math.min(200, Math.max(1, Number(limit) || 100)))
  return db.prepare(`SELECT * FROM copilot_artifacts WHERE ${clauses.join(' AND ')} ORDER BY updated_at DESC LIMIT ?`).all(...params).map(artifactDto)
}

export function deleteCopilotArtifact(artifactId, ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  const row = owner
    ? db.prepare('SELECT id FROM copilot_artifacts WHERE id = ? AND owner_user_id = ? AND deleted_at IS NULL').get(artifactId, owner)
    : db.prepare('SELECT id FROM copilot_artifacts WHERE id = ? AND deleted_at IS NULL').get(artifactId)
  if (!row) throw new NotFoundError('ARTIFACT_NOT_FOUND', 'Artifact not found.')
  db.prepare('UPDATE copilot_artifacts SET deleted_at = ?, updated_at = ? WHERE id = ?').run(new Date().toISOString(), new Date().toISOString(), artifactId)
  return true
}

export function createCopilotWorkflowRun(input = {}, ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  const id = randomUUID()
  const now = new Date().toISOString()
  db.prepare(`
    INSERT INTO copilot_workflow_runs
      (id, owner_user_id, conversation_id, project_id, run_id, workflow_key, title, status, current_step, definition, result, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, owner, input.conversationId || null, input.projectId || null, input.runId || null,
    String(input.key || 'unknown').slice(0, 100),
    String(input.title || input.key || 'Workflow').slice(0, 200),
    String(input.status || 'queued').slice(0, 50),
    input.currentStep ? String(input.currentStep).slice(0, 100) : null,
    encode(input.definition || {}),
    encode(input.result || {}),
    now,
    now,
  )
  return workflowDto(db.prepare('SELECT * FROM copilot_workflow_runs WHERE id = ?').get(id))
}

export function updateCopilotWorkflowRun(workflowId, patch = {}, ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  const existing = owner
    ? db.prepare('SELECT * FROM copilot_workflow_runs WHERE id = ? AND owner_user_id = ?').get(workflowId, owner)
    : db.prepare('SELECT * FROM copilot_workflow_runs WHERE id = ?').get(workflowId)
  if (!existing) throw new NotFoundError('WORKFLOW_RUN_NOT_FOUND', 'Workflow run not found.')
  db.prepare(`
    UPDATE copilot_workflow_runs
    SET status = ?, current_step = ?, result = ?, updated_at = ?
    WHERE id = ?
  `).run(
    String(patch.status || existing.status).slice(0, 50),
    patch.currentStep === undefined ? existing.current_step : (patch.currentStep ? String(patch.currentStep).slice(0, 100) : null),
    encode(patch.result || json(existing.result)),
    new Date().toISOString(),
    workflowId,
  )
  return workflowDto(db.prepare('SELECT * FROM copilot_workflow_runs WHERE id = ?').get(workflowId))
}

export function listCopilotWorkflowRuns(ownerUserId = null, { conversationId = null, limit = 100 } = {}) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  const clauses = ['1 = 1']
  const params = []
  if (owner) { clauses.push('owner_user_id = ?'); params.push(owner) }
  if (conversationId) { clauses.push('conversation_id = ?'); params.push(conversationId) }
  params.push(Math.min(200, Math.max(1, Number(limit) || 100)))
  return db.prepare(`SELECT * FROM copilot_workflow_runs WHERE ${clauses.join(' AND ')} ORDER BY created_at DESC LIMIT ?`).all(...params).map(workflowDto)
}

export function saveCopilotChangeProposal(input = {}, ownerUserId = null) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  const id = /^[\w-]{1,200}$/.test(input.id || '') ? input.id : randomUUID()
  const now = new Date().toISOString()
  db.prepare(`
    INSERT INTO copilot_change_proposals
      (id, owner_user_id, conversation_id, project_id, run_id, status, proposal, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET status = excluded.status, proposal = excluded.proposal, updated_at = excluded.updated_at
  `).run(
    id, owner, input.conversationId || null, input.projectId || null, input.runId || null,
    String(input.status || 'proposed').slice(0, 50),
    encode(input.proposal || {}),
    now,
    now,
  )
  return changeDto(db.prepare('SELECT * FROM copilot_change_proposals WHERE id = ?').get(id))
}

export function listCopilotChangeProposals(ownerUserId = null, { conversationId = null, limit = 50 } = {}) {
  const db = getDatabase()
  const owner = requireOwner(ownerUserId)
  const clauses = ['1 = 1']
  const params = []
  if (owner) { clauses.push('owner_user_id = ?'); params.push(owner) }
  if (conversationId) { clauses.push('conversation_id = ?'); params.push(conversationId) }
  params.push(Math.min(100, Math.max(1, Number(limit) || 50)))
  return db.prepare(`SELECT * FROM copilot_change_proposals WHERE ${clauses.join(' AND ')} ORDER BY created_at DESC LIMIT ?`).all(...params).map(changeDto)
}
