import { COPILOT_PATH } from '../constants/index.js'
import { sessionToSearch } from '../state/workspaceSession.js'

export function copilotHref(session) {
  return `${COPILOT_PATH}?${sessionToSearch(session)}`
}

export function architectureHref(session = {}) {
  const params = new URLSearchParams()
  if (session.projectId) params.set('project', session.projectId)
  if (session.runId) params.set('run', session.runId)
  params.set('tab', 'architecture')
  return `/?${params.toString()}`
}

export function isCopilotPath(pathname = globalThis.location?.pathname || '') {
  return pathname === COPILOT_PATH
}
