import { fetchCsrfToken } from './authApi.js'
import { isAuthMode } from './runtimeConfig.js'

let cachedToken = null
let pending = null

export async function mutationHeaders(headers = {}) {
  if (!isAuthMode()) return headers
  if (!cachedToken) {
    if (!pending) {
      pending = fetchCsrfToken()
        .then((data) => {
          cachedToken = data.csrfToken || ''
          return cachedToken
        })
        .finally(() => {
          pending = null
        })
    }
    await pending
  }
  return { ...headers, 'X-CSRF-Token': cachedToken || '' }
}

export function clearCsrfToken() {
  cachedToken = null
  pending = null
}
