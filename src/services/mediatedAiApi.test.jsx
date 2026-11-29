import { describe, expect, it, vi } from 'vitest'

vi.stubEnv('VITE_REACTVIZ_AUTH_MODE', 'authenticated')

const { requestMediatedAi } = await import('./mediatedAiApi.js')
const { clearCsrfToken } = await import('./csrfHeaders.js')

describe('mediated AI client', () => {
  it('adds the cached CSRF token to AI mutation requests', async () => {
    clearCsrfToken()
    const calls = []
    globalThis.fetch = vi.fn(async (url, options) => {
      calls.push({ url, options })
      if (url === '/api/auth/csrf') return new Response(JSON.stringify({ csrfToken: 'synthetic-token' }), { status: 200 })
      return new Response(JSON.stringify({ content: 'ok' }), { status: 200 })
    })

    await requestMediatedAi({ workflow: 'chat', question: 'hello' })
    await requestMediatedAi({ workflow: 'chat', question: 'again' })

    const csrfCalls = calls.filter((call) => call.url === '/api/auth/csrf')
    expect(csrfCalls).toHaveLength(1)
    const aiCalls = calls.filter((call) => call.url === '/api/ai/requests')
    expect(aiCalls).toHaveLength(2)
    expect(aiCalls[0].options.headers['X-CSRF-Token']).toBe('synthetic-token')
    expect(aiCalls[1].options.headers['X-CSRF-Token']).toBe('synthetic-token')
  })
})
