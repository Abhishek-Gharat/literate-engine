import { mutationHeaders } from '../../../services/csrfHeaders.js'
import { isAuthMode } from '../../../services/runtimeConfig.js'

const memory = {
  conversations: new Map(),
  messages: new Map(),
  artifacts: new Map(),
  workflows: new Map(),
}

const API_ROOT = '/api/copilot'

function id(prefix) {
  const value = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return `${prefix}-${value}`
}

function now() {
  return new Date().toISOString()
}

async function request(path, options = {}) {
  const response = await fetch(`${API_ROOT}${path}`, {
    credentials: 'include',
    ...options,
    headers: { ...mutationHeaders(options.headers || {}), ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const message = payload?.error?.message || payload?.message || `Copilot request failed (${response.status}).`
    const error = new Error(message)
    error.status = response.status
    error.code = payload?.error?.code || payload?.code || 'COPILOT_API_ERROR'
    throw error
  }
  return payload || {}
}

function mustFailLoudly(error) {
  return isAuthMode() || Boolean(error?.status)
}

const ASSISTANT_ONLY_META = new Set([
  'toolRuns',
  'evidenceRecords',
  'graphActions',
  'artifactRefs',
  'changeProposalRefs',
  'planningDiagnostics',
  'executionSummary',
  'executionMode',
])

function safeMetadata(role, metadata) {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return {}
  const result = {}
  for (const [key, value] of Object.entries(metadata)) {
    if (role !== 'assistant' && ASSISTANT_ONLY_META.has(key)) continue
    if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
      result[key] = value
      continue
    }
    if (Array.isArray(value)) {
      result[key] = value.slice(0, 50)
      continue
    }
    if (typeof value === 'object') {
      try {
        result[key] = JSON.parse(JSON.stringify(value))
      } catch {
        continue
      }
    }
  }
  try {
    const encoded = JSON.stringify(result)
    return encoded.length > 12000 ? { trimmed: true } : result
  } catch {
    return {}
  }
}

function memoryConversation(seed = {}) {
  const conversation = {
    id: id('conv'),
    title: String(seed.title || 'New conversation').slice(0, 200),
    projectId: seed.projectId || null,
    runId: seed.runId || null,
    model: seed.model || null,
    metadata: seed.metadata || {},
    createdAt: now(),
    updatedAt: now(),
  }
  memory.conversations.set(conversation.id, conversation)
  memory.messages.set(conversation.id, [])
  return conversation
}

export async function listConversations({ projectId = null } = {}) {
  try {
    const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''
    const data = await request(`/conversations${query}`)
    return Array.isArray(data.conversations) ? data.conversations : []
  } catch (error) {
    if (mustFailLoudly(error)) throw error
    return [...memory.conversations.values()].filter((c) => !projectId || c.projectId === projectId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }
}

export async function createConversation(seed = {}) {
  try {
    const data = await request('/conversations', {
      method: 'POST',
      body: JSON.stringify({
        title: seed.title || 'New conversation',
        projectId: seed.projectId || null,
        runId: seed.runId || null,
        model: seed.model || null,
        metadata: seed.metadata || {},
      }),
    })
    return data.conversation
  } catch (error) {
    if (mustFailLoudly(error)) throw error
    return memoryConversation(seed)
  }
}

export async function renameConversation(conversationId, title) {
  const safeTitle = String(title || '').slice(0, 200)
  try {
    const data = await request(`/conversations/${encodeURIComponent(conversationId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: safeTitle }),
    })
    return data.conversation
  } catch (error) {
    if (mustFailLoudly(error)) throw error
    const conversation = memory.conversations.get(conversationId)
    if (conversation) {
      conversation.title = safeTitle
      conversation.updatedAt = now()
    }
    return conversation || null
  }
}

export async function deleteConversation(conversationId) {
  try {
    await request(`/conversations/${encodeURIComponent(conversationId)}`, { method: 'DELETE' })
  } catch (error) {
    if (mustFailLoudly(error)) throw error
    memory.conversations.delete(conversationId)
    memory.messages.delete(conversationId)
  }
  return true
}

export async function listMessages(conversationId) {
  try {
    const data = await request(`/conversations/${encodeURIComponent(conversationId)}/messages`)
    return Array.isArray(data.messages) ? data.messages : []
  } catch (error) {
    if (mustFailLoudly(error)) throw error
    return memory.messages.get(conversationId) || []
  }
}

export async function appendMessage(conversationId, message) {
  const role = message.role === 'user' ? 'user' : 'assistant'
  const record = {
    id: message.id || id('msg'),
    role,
    content: String(message.content || '').slice(0, 20000),
    metadata: safeMetadata(role, message.metadata),
    createdAt: message.createdAt || now(),
  }
  try {
    const data = await request(`/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: 'POST',
      body: JSON.stringify(record),
    })
    return data.message || record
  } catch (error) {
    if (mustFailLoudly(error)) throw error
    const list = memory.messages.get(conversationId) || []
    if (!list.some((item) => item.id === record.id)) list.push(record)
    memory.messages.set(conversationId, list)
    return record
  }
}

export async function listArtifacts({ conversationId = null, projectId = null } = {}) {
  try {
    const params = new URLSearchParams()
    if (conversationId) params.set('conversationId', conversationId)
    if (projectId) params.set('projectId', projectId)
    const data = await request(`/artifacts${params.size ? `?${params.toString()}` : ''}`)
    return Array.isArray(data.artifacts) ? data.artifacts : []
  } catch (error) {
    if (mustFailLoudly(error)) throw error
    return [...memory.artifacts.values()].filter((a) => !conversationId || a.conversationId === conversationId)
  }
}

export async function saveArtifact(artifact) {
  const record = {
    ...artifact,
    id: artifact.id || id('art'),
    revision: Number(artifact.revision || 1),
    createdAt: artifact.createdAt || now(),
    updatedAt: now(),
  }
  try {
    const data = await request(`/artifacts/${encodeURIComponent(record.id)}`, {
      method: 'PUT',
      body: JSON.stringify(record),
    })
    return data.artifact || record
  } catch (error) {
    if (mustFailLoudly(error)) throw error
    memory.artifacts.set(record.id, record)
    return record
  }
}

export async function deleteArtifact(artifactId) {
  try {
    await request(`/artifacts/${encodeURIComponent(artifactId)}`, { method: 'DELETE' })
  } catch (error) {
    if (mustFailLoudly(error)) throw error
    memory.artifacts.delete(artifactId)
  }
  return true
}

export async function createWorkflowRun(record) {
  const run = {
    id: id('wf'),
    key: record.key,
    title: record.title || record.key,
    status: record.status || 'queued',
    currentStep: record.currentStep || null,
    conversationId: record.conversationId || null,
    projectId: record.projectId || null,
    runId: record.runId || null,
    result: record.result || null,
    createdAt: now(),
    updatedAt: now(),
  }
  try {
    const data = await request('/workflow-runs', { method: 'POST', body: JSON.stringify(record) })
    return data.workflowRun || run
  } catch (error) {
    if (mustFailLoudly(error)) throw error
    memory.workflows.set(run.id, run)
    return run
  }
}

export async function updateWorkflowRun(idOrRun, patch = {}) {
  const workflowId = typeof idOrRun === 'string' ? idOrRun : idOrRun?.id
  try {
    const data = await request(`/workflow-runs/${encodeURIComponent(workflowId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
    return data.workflowRun || { id: workflowId, ...patch }
  } catch (error) {
    if (mustFailLoudly(error)) throw error
    const current = memory.workflows.get(workflowId) || { id: workflowId }
    const next = { ...current, ...patch, updatedAt: now() }
    memory.workflows.set(workflowId, next)
    return next
  }
}

export async function listWorkflowRuns({ conversationId = null } = {}) {
  try {
    const query = conversationId ? `?conversationId=${encodeURIComponent(conversationId)}` : ''
    const data = await request(`/workflow-runs${query}`)
    return Array.isArray(data.workflowRuns) ? data.workflowRuns : []
  } catch (error) {
    if (mustFailLoudly(error)) throw error
    return [...memory.workflows.values()].filter((r) => !conversationId || r.conversationId === conversationId)
  }
}

export function copilotApiAvailable() {
  return typeof fetch === 'function'
}
