import { isAuthMode } from './runtimeConfig.js'
import { mutationHeaders } from './csrfHeaders.js'

async function request(path, options = {}) {
  const response = await fetch(`/api/shares${path}`, {
    ...options,
    credentials: 'include',
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.error?.message || data.message || 'Share request failed.')
    error.code = data.error?.code || data.code || 'SHARE_REQUEST_FAILED'
    error.status = response.status
    throw error
  }
  return data
}

function requireAuthenticated() {
  if (!isAuthMode()) throw new Error('Sharing is available only in authenticated mode.')
}

export async function createShare({ runId, expiry = '7d' }) {
  requireAuthenticated()
  return request('', {
    method: 'POST',
    headers: await mutationHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ runId, expiry }),
  })
}

export function listShares(runId = null) {
  requireAuthenticated()
  const query = runId ? `?runId=${encodeURIComponent(runId)}` : ''
  return request(query)
}

export async function revokeShare(shareId) {
  requireAuthenticated()
  return request(`/${encodeURIComponent(shareId)}`, {
    method: 'DELETE',
    headers: await mutationHeaders({ 'Content-Type': 'application/json' }),
    body: '{}',
  })
}

export async function resolveShare(token, signal = undefined) {
  const response = await fetch(`/api/share/${encodeURIComponent(token)}`, {
    headers: { Accept: 'application/json' },
    signal,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.error?.message || data.message || 'This share link is unavailable.')
    error.code = data.error?.code || data.code || 'SHARE_UNAVAILABLE'
    error.status = response.status
    throw error
  }
  return data.run
}
