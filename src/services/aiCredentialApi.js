import { mutationHeaders } from './csrfHeaders.js'

async function request(path, options = {}) {
  const response = await fetch(`/api/ai${path}`, {
    ...options,
    credentials: 'include',
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.error?.message || data.message || 'Credential request failed.')
    error.code = data.error?.code || data.code || 'CREDENTIAL_REQUEST_FAILED'
    error.status = response.status
    throw error
  }
  return data
}

export function getCredentialStatus() {
  return request('/credentials')
}

export async function setSessionCredential(credential) {
  return request('/credentials', {
    method: 'POST',
    headers: await mutationHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ credential }),
  })
}

export async function removeSessionCredential() {
  return request('/credentials', {
    method: 'DELETE',
    headers: await mutationHeaders({ 'Content-Type': 'application/json' }),
    body: '{}',
  })
}
