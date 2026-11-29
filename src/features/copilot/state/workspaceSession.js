import { COPILOT_PATH, COPILOT_VIEWS, CONTEXT_SCOPES } from '../constants/index.js'
import { validateSession } from '../schemas/validation.js'

let fallbackSession = null

function randomId(prefix) {
  const random = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return `${prefix}-${random}`
}

export function createWorkspaceSession(seed = {}) {
  return validateSession({
    id: seed.id || randomId('copilot'),
    projectId: seed.projectId || null,
    runId: seed.runId || null,
    conversationId: seed.conversationId || null,
    view: COPILOT_VIEWS.includes(seed.view) ? seed.view : 'chat',
    contextScope: CONTEXT_SCOPES.includes(seed.contextScope) ? seed.contextScope : 'repository',
    selectedNodeId: seed.selectedNodeId || null,
    activeArtifactId: seed.activeArtifactId || null,
    artifactIds: seed.artifactIds || [],
    workflowRunId: seed.workflowRunId || null,
    graphState: seed.graphState || {},
    createdAt: seed.createdAt || new Date().toISOString(),
  })
}

export function sessionToSearch(session) {
  const params = new URLSearchParams()
  if (session.projectId) params.set('project', session.projectId)
  if (session.runId) params.set('run', session.runId)
  if (session.conversationId) params.set('conversation', session.conversationId)
  params.set('tab', 'architecture')
  params.set('copilot', session.id)
  params.set('view', session.view)
  return params.toString()
}

export function sessionToUrl(session, origin = globalThis.location?.origin || '') {
  return `${origin}${COPILOT_PATH}?${sessionToSearch(session)}`
}

export function sessionFromUrl(search = globalThis.location?.search || '', state = globalThis.history?.state) {
  const params = new URLSearchParams(search)
  if (!params.has('copilot') && !state?.copilotSession) return null
  const raw = state?.copilotSession && state.copilotSession.id === params.get('copilot')
    ? state.copilotSession
    : {
        id: params.get('copilot'),
        projectId: params.get('project'),
        runId: params.get('run'),
        conversationId: params.get('conversation'),
        view: params.get('view') || 'chat',
      }
  return createWorkspaceSession(raw)
}

export function writeSessionHistory(session, { replace = false } = {}) {
  if (!globalThis.history || !globalThis.location) return
  const url = `${COPILOT_PATH}?${sessionToSearch(session)}`
  const state = { ...(globalThis.history.state || {}), copilotSession: session }
  if (replace) globalThis.history.replaceState(state, '', url)
  else globalThis.history.pushState(state, '', url)
}

export function exitSessionHistory(session) {
  if (!globalThis.history || !globalThis.location) return
  const params = new URLSearchParams()
  if (session.projectId) params.set('project', session.projectId)
  if (session.runId) params.set('run', session.runId)
  params.set('tab', 'architecture')
  const state = { ...(globalThis.history.state || {}) }
  delete state.copilotSession
  globalThis.history.pushState(state, '', `${globalThis.location.pathname.replace(COPILOT_PATH, '') || '/'}?${params.toString()}`)
}

export function persistLocalSession(session) {
  if (!session) return
  fallbackSession = session
  try {
    globalThis.sessionStorage?.setItem('reactviz_copilot_session', JSON.stringify({ ...session, createdAt: session.createdAt }))
  } catch {
    fallbackSession = session
  }
}

export function readLocalSession() {
  try {
    const raw = globalThis.sessionStorage?.getItem('reactviz_copilot_session')
    if (raw) return createWorkspaceSession(JSON.parse(raw))
  } catch {
    return fallbackSession ? createWorkspaceSession(fallbackSession) : null
  }
  return fallbackSession ? createWorkspaceSession(fallbackSession) : null
}

export function clearLocalSession() {
  fallbackSession = null
  try {
    globalThis.sessionStorage?.removeItem('reactviz_copilot_session')
  } catch {
    fallbackSession = null
  }
}
