import { mutationHeaders } from './csrfHeaders.js'

export async function requestMediatedAi(payload, signal = undefined) {
  const response = await fetch('/api/ai/requests', {
    method: 'POST',
    headers: await mutationHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
    signal,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.error?.message || data.message || 'AI request failed.')
    error.code = data.error?.code || data.code || 'AI_REQUEST_FAILED'
    error.status = response.status
    error.meta = data.error?.meta || null
    throw error
  }
  return data
}
