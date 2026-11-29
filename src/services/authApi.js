const AUTH_BASE = '/api/auth'

async function request(path, options = {}) {
  const response = await fetch(`${AUTH_BASE}${path}`, {
    ...options,
    credentials: 'include',
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.error?.message || data.message || 'Authentication request failed.')
    error.code = data.error?.code || data.code || 'AUTH_REQUEST_FAILED'
    error.status = response.status
    throw error
  }
  return data
}

export function getLoginUrl(returnTo = '/') {
  return `${AUTH_BASE}/login?returnTo=${encodeURIComponent(returnTo)}`
}

export function fetchCurrentUser() {
  return request('/me')
}

export function fetchCsrfToken() {
  return request('/csrf')
}

export async function logoutUser() {
  const { csrfToken } = await fetchCsrfToken()
  return request('/logout', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken || '',
    },
    body: '{}',
  })
}
