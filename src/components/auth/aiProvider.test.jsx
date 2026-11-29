import { describe, expect, it, vi } from 'vitest'
import {
  OPENROUTER_MODELS,
  callOpenRouter,
  classifyAiError,
} from '../../utils/aiProvider.js'

const syntheticKey = 'sk-or-synthetic1234567890'

function response(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } })
}

describe('callOpenRouter response handling', () => {
  it('returns the actual provider model and truncation metadata', async () => {
    const fetchImpl = vi.fn(async () => response({
      model: 'provider/actual-model',
      choices: [{ message: { content: 'answer' }, finish_reason: 'length' }],
      usage: { total_tokens: 10 },
    }))
    const result = await callOpenRouter({
      apiKey: syntheticKey,
      messages: [],
      model: OPENROUTER_MODELS[0],
      maxTokens: 800,
      fetchImpl,
    })
    expect(result.actualModel).toBe('provider/actual-model')
    expect(result.requestedModel).toBe(OPENROUTER_MODELS[0])
    expect(result.truncated).toBe(true)
    expect(fetchImpl.mock.calls[0][1].body).toContain(OPENROUTER_MODELS[0])
  })

  it('classifies empty content as an empty response', async () => {
    const fetchImpl = vi.fn(async () => response({ choices: [{ message: { content: '' }, finish_reason: 'stop' }] }))
    await expect(callOpenRouter({ apiKey: syntheticKey, messages: [], fetchImpl }))
      .rejects.toMatchObject({ kind: 'empty-response' })
  })

  it('classifies length-stopped empty content as truncated', async () => {
    const fetchImpl = vi.fn(async () => response({ choices: [{ message: { content: '' }, finish_reason: 'length' }] }))
    await expect(callOpenRouter({ apiKey: syntheticKey, messages: [], fetchImpl }))
      .rejects.toMatchObject({ kind: 'truncated-response' })
  })

  it('classifies reasoning-only responses', async () => {
    const fetchImpl = vi.fn(async () => response({
      choices: [{ message: { content: '', reasoning_content: 'thinking' }, finish_reason: 'stop' }],
    }))
    await expect(callOpenRouter({ apiKey: syntheticKey, messages: [], fetchImpl }))
      .rejects.toMatchObject({ kind: 'reasoning-only' })
  })

  it('classifies malformed JSON separately from truncation', async () => {
    const fetchImpl = vi.fn(async () => new Response('{bad', { status: 200 }))
    await expect(callOpenRouter({ apiKey: syntheticKey, messages: [], fetchImpl }))
      .rejects.toMatchObject({ kind: 'provider-response-invalid' })
  })

  it('rejects unsupported models', async () => {
    await expect(callOpenRouter({ apiKey: syntheticKey, messages: [], model: 'evil/model', fetchImpl: vi.fn() }))
      .rejects.toMatchObject({ kind: 'unsupported-model' })
  })

  it('preserves explicit error kinds in classification', () => {
    expect(classifyAiError({ kind: 'reasoning-only' })).toBe('reasoning-only')
  })
})
