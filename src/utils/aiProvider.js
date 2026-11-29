export const OPENROUTER_MODELS = [
  'openrouter/free',
  'google/gemma-4-26b-a4b-it:free',
]

const CATALOG_URL = 'https://openrouter.ai/api/v1/models'
const CATALOG_TTL_MS = 5 * 60 * 1000
const UNAVAILABLE_TTL_MS = 5 * 60 * 1000
const MAX_CATALOG_MODELS = 40
const MAX_UNAVAILABLE_MODELS = 50

const catalogState = {
  fetchedAt: 0,
  models: [],
  capabilities: new Map(),
  inflight: null,
}

let activeRateLimit = null

export function getActiveRateLimit() {
  if (activeRateLimit?.resetAt && activeRateLimit.resetAt <= Date.now()) activeRateLimit = null
  return activeRateLimit
}

export function clearActiveRateLimit() {
  activeRateLimit = null
}

const unavailableModels = new Map()

function baseCapabilities(model) {
  return {
    id: model,
    supportsTools: isValidModel(model) && model !== 'openrouter/free',
    supportsStructuredOutput: true,
    supportsReasoning: model === 'openrouter/free',
    available: isModelAvailable(model),
    source: 'baseline',
  }
}

export function markModelUnavailable(model, status = 404, reason = 'unavailable') {
  if (!model || typeof model !== 'string') return
  if (unavailableModels.size >= MAX_UNAVAILABLE_MODELS) {
    const oldest = unavailableModels.keys().next().value
    if (oldest) unavailableModels.delete(oldest)
  }
  unavailableModels.set(model, {
    until: Date.now() + UNAVAILABLE_TTL_MS,
    status: Number(status) || 404,
    reason: String(reason || 'unavailable').slice(0, 120),
  })
}

export function clearUnavailableModels() {
  unavailableModels.clear()
}

export function isModelAvailable(model) {
  if (!model || typeof model !== 'string') return false
  const entry = unavailableModels.get(model)
  if (!entry) return true
  if (Date.now() > entry.until) {
    unavailableModels.delete(model)
    return true
  }
  return false
}

export function isValidModel(model) {
  return typeof model === 'string' && (OPENROUTER_MODELS.includes(model) || catalogState.capabilities.has(model))
}

export function getModelCapabilities(model = '') {
  if (!model || typeof model !== 'string') return { id: '', supportsTools: false, supportsStructuredOutput: false, supportsReasoning: false, available: false, source: 'none' }
  const cached = catalogState.capabilities.get(model)
  if (cached) {
    return { ...cached, available: isModelAvailable(model), source: 'catalog' }
  }
  return baseCapabilities(model)
}

export function supportsToolCalling(model = '') {
  if (!isValidModel(model) || !isModelAvailable(model)) return false
  return Boolean(getModelCapabilities(model).supportsTools)
}

export function supportsStructuredOutput(model = '') {
  if (!isValidModel(model) || !isModelAvailable(model)) return false
  return Boolean(getModelCapabilities(model).supportsStructuredOutput)
}

export function architectureOutputOptions(model = '') {
  const capabilities = getModelCapabilities(model)
  if (capabilities.source !== 'catalog' || !capabilities.supportsStructuredOutput || capabilities.supportsReasoning) return {}
  return { responseFormat: { type: 'json_object' } }
}

export function getAvailableModels() {
  const ordered = [...new Set([...OPENROUTER_MODELS, ...catalogState.models])]
  const available = ordered.filter((id) => isModelAvailable(id))
  return available.length ? available : ['openrouter/free']
}

export function seedModelCatalogForTest(entries = []) {
  catalogState.models = []
  catalogState.capabilities = new Map()
  for (const item of entries.slice(0, MAX_CATALOG_MODELS)) {
    if (!item?.id) continue
    const params = Array.isArray(item.supported_parameters) ? item.supported_parameters : []
    catalogState.models.push(item.id)
    catalogState.capabilities.set(item.id, {
      id: item.id,
      supportsTools: item.id !== 'openrouter/free' && params.includes('tools'),
      supportsStructuredOutput: params.includes('structured_outputs') || params.includes('response_format'),
      supportsReasoning: params.includes('reasoning') || params.includes('include_reasoning'),
    })
  }
  catalogState.fetchedAt = Date.now()
}

function isFreeTextModel(item) {
  const id = String(item?.id || '')
  if (!id || (id !== 'openrouter/free' && !id.endsWith(':free'))) return false
  const pricing = item?.pricing || {}
  if (id !== 'openrouter/free' && (String(pricing.prompt) !== '0' || String(pricing.completion) !== '0')) return false
  const outputs = item?.architecture?.output_modalities
  if (Array.isArray(outputs) && outputs.length && !outputs.includes('text')) return false
  return true
}

export async function refreshAvailableModels({ fetchImpl = fetch, force = false } = {}) {
  if (!force && catalogState.fetchedAt && (Date.now() - catalogState.fetchedAt) < CATALOG_TTL_MS && catalogState.models.length) {
    return { models: getAvailableModels(), cached: true, error: null }
  }
  if (catalogState.inflight) return catalogState.inflight

  catalogState.inflight = (async () => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 4000)
    try {
      const response = await fetchImpl(CATALOG_URL, { signal: controller.signal })
      if (!response.ok) return { models: getAvailableModels(), cached: false, error: `Catalog HTTP ${response.status}` }
      const payload = await response.json().catch(() => null)
      const list = Array.isArray(payload?.data) ? payload.data.filter(isFreeTextModel).slice(0, MAX_CATALOG_MODELS) : []
      if (!list.length) return { models: getAvailableModels(), cached: false, error: 'Empty free catalog' }
      seedModelCatalogForTest(list)
      return { models: getAvailableModels(), cached: false, error: null }
    } catch (error) {
      return { models: getAvailableModels(), cached: false, error: error?.message || 'Catalog fetch failed' }
    } finally {
      clearTimeout(timer)
      catalogState.inflight = null
    }
  })()

  return catalogState.inflight
}

export function classifyAiError(error, status, message = '') {
  if (error?.name === 'AbortError' || status === 499) return 'cancelled'
  if (status === 401 || status === 403) return 'invalid-key'
  if (status === 404 || status === 410 || /no endpoints found|model.*(?:not found|unavailable)/i.test(String(message || error?.message || ''))) {
    return 'model-unavailable'
  }
  if (status === 429) {
    const text = String(message || error?.message || '')
    if (/\b(insufficient quota|quota exhausted|out of quota|credit balance|billing|no credits|free tier exhausted)\b/i.test(text)) return 'quota-exhausted'
    return 'rate-limit'
  }
  if (status === 400) return 'bad-request'
  if (status >= 500) return 'provider-error'
  if (error?.name === 'TypeError') return 'network-error'
  return error?.kind || 'unknown'
}

export function friendlyAiError(kind) {
  switch (kind) {
    case 'invalid-key': return 'The API key was rejected. Check it in Settings.'
    case 'model-unavailable':
    case 'unsupported-model': return 'The selected AI model is unavailable. Select another model and retry.'
    case 'quota-exhausted': return 'The provider account quota is exhausted. No additional models were tried. Add quota/credits or wait for the reset before retrying.'
    case 'rate-limit': return 'The provider rate limit was reached. No additional models were tried; wait for the reset before retrying.'
    case 'network-error': return 'Network request failed. Check connectivity.'
    case 'provider-error': return 'The provider is temporarily unavailable.'
    case 'cancelled': return 'Request cancelled.'
    case 'reasoning-only': return 'The provider returned reasoning without a final answer. Retry with a non-reasoning model.'
    case 'empty-response': return 'The provider returned an empty response. Retry with a larger output budget.'
    case 'truncated-response': return 'The response was truncated. Retry with a larger output budget.'
    case 'provider-response-invalid': return 'The provider response could not be parsed.'
    default: return 'The AI request could not be completed.'
  }
}

function reasoningTokens(usage) {
  if (!usage || typeof usage !== 'object') return 0
  if (Number.isFinite(usage.reasoning_tokens)) return usage.reasoning_tokens
  const details = usage.completion_tokens_details || usage.output_tokens_details
  if (Number.isFinite(details?.reasoning_tokens)) return details.reasoning_tokens
  return 0
}

function headerValue(headers, name) {
  if (!headers || typeof headers.get !== 'function') return null
  try {
    return headers.get(name)
  } catch {
    return null
  }
}

function parseRetryAfter(value) {
  if (!value) return null
  const seconds = Number(value)
  if (Number.isFinite(seconds)) return Date.now() + Math.max(0, seconds) * 1000
  const at = Date.parse(value)
  return Number.isNaN(at) ? null : at
}

function extractRateLimit(response, payload) {
  const body = payload && typeof payload === 'object' ? payload : {}
  const retryAfter = parseRetryAfter(headerValue(response?.headers, 'retry-after'))
  const resetSeconds = Number(headerValue(response?.headers, 'x-ratelimit-reset'))
  const resetAt = Number.isFinite(resetSeconds) && resetSeconds > 0
    ? resetSeconds * 1000
    : parseRetryAfter(body?.error?.meta?.reset || body?.meta?.reset)
  const message = String(body?.error?.message || body?.message || '')
  const remaining = headerValue(response?.headers, 'x-ratelimit-remaining') || body?.error?.meta?.remaining || null
  const quotaExhausted = /\b(insufficient quota|quota exhausted|out of quota|credit balance|billing|no credits|free tier exhausted)\b/i.test(message) || String(remaining) === '0'
  const providerScope = body?.error?.meta?.scope || body?.error?.meta?.limit_scope || null
  return {
    status: response?.status || null,
    limit: headerValue(response?.headers, 'x-ratelimit-limit') || body?.error?.meta?.limit || null,
    remaining,
    resetAt: retryAfter || resetAt || null,
    retryAfter: retryAfter || null,
    quotaExhausted,
    scope: quotaExhausted ? 'account' : (providerScope === 'account' ? 'account' : (providerScope === 'provider' ? 'provider' : 'model')),
    message: message.slice(0, 200) || null,
  }
}

export async function callOpenRouter({
  apiKey,
  messages,
  model = OPENROUTER_MODELS[0],
  maxTokens = 800,
  signal,
  fetchImpl = fetch,
  tools = null,
  toolChoice = null,
  responseFormat = null,
} = {}) {
  if (!apiKey) throw Object.assign(new Error('API key required'), { kind: 'invalid-key' })
  const cachedLimit = getActiveRateLimit()
  if (cachedLimit) {
    const error = Object.assign(new Error(cachedLimit.quotaExhausted ? 'quota-exhausted' : 'rate-limit'), {
      kind: cachedLimit.quotaExhausted ? 'quota-exhausted' : 'rate-limit',
      status: 429,
      meta: { rateLimit: cachedLimit, diagnostics: { requestedModel: model, actualModel: null, toolCallCount: 0, contentLength: 0, reasoningLength: 0 } },
    })
    throw error
  }
  if (!isValidModel(model)) {
    throw Object.assign(new Error('Unsupported model'), {
      kind: 'unsupported-model',
      meta: { requestedModel: model, model, actualModel: model, diagnostics: { requestedModel: model, actualModel: model, contentLength: 0, reasoningLength: 0 } },
    })
  }
  const startedAt = Date.now()
  const timeoutController = new AbortController()
  const timeoutId = setTimeout(() => timeoutController.abort(), 30000)
  const onExternalAbort = () => timeoutController.abort()
  signal?.addEventListener?.('abort', onExternalAbort, { once: true })

  try {
    const response = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://reactviz.app',
        'X-Title': 'ReactViz',
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: maxTokens,
        stream: false,
        ...(Array.isArray(tools) && tools.length ? { tools, ...(toolChoice ? { tool_choice: toolChoice } : {}) } : {}),
        ...(responseFormat ? { response_format: responseFormat } : {}),
      }),
      signal: timeoutController.signal,
    })
    if (!response.ok) {
      const errorPayload = await response.json().catch(() => null)
      const providerMessage = String(errorPayload?.error?.message || errorPayload?.message || '').slice(0, 200)
      const kind = classifyAiError(null, response.status, providerMessage)
      const durationMs = Date.now() - startedAt
      const rateLimit = kind === 'rate-limit' || kind === 'quota-exhausted'
        ? { ...extractRateLimit(response, errorPayload), model, kind }
        : null
      if (kind === 'model-unavailable') markModelUnavailable(model, response.status, providerMessage)
      if (rateLimit?.scope === 'account') activeRateLimit = rateLimit
      const meta = {
        requestedModel: model,
        model,
        actualModel: model,
        status: response.status,
        unavailable: kind === 'model-unavailable',
        errorCode: errorPayload?.error?.code || response.status,
        rateLimit,
        diagnostics: {
          requestedModel: model,
          actualModel: model,
          finishReason: null,
          toolCallCount: 0,
          contentLength: 0,
          reasoningLength: 0,
          durationMs,
          usage: null,
        },
      }
      throw Object.assign(new Error(kind), { kind, status: response.status, meta })
    }

    let data
    try {
      data = await response.json()
    } catch {
      const error = Object.assign(new Error('provider-response-invalid'), { kind: 'provider-response-invalid' })
      throw error
    }

    const choice = data?.choices?.[0]
    const message = choice?.message || {}
    const content = typeof message.content === 'string' ? message.content : ''
    const reasoning = typeof message.reasoning_content === 'string'
      ? message.reasoning_content
      : (typeof message.reasoning === 'string' ? message.reasoning : '')
    const toolCalls = (Array.isArray(message.tool_calls) ? message.tool_calls : []).map((call) => {
      let args = {}
      let validJson = true
      if (typeof call?.function?.arguments === 'string') {
        try {
          args = JSON.parse(call.function.arguments)
        } catch {
          args = {}
          validJson = false
        }
      } else {
        args = call?.function?.arguments || {}
      }
      return {
        id: call?.id || null,
        name: call?.function?.name || call?.name || null,
        arguments: args && typeof args === 'object' ? args : {},
        validJson,
      }
    })
    const finishReason = choice?.finish_reason || null
    const actualModel = data.model || model
    const usage = data.usage || null
    const diagnostics = {
      requestedModel: model,
      actualModel,
      finishReason,
      toolCallCount: toolCalls.length,
      contentLength: content.length,
      reasoningLength: reasoning.length,
      durationMs: Date.now() - startedAt,
      usage: usage || null,
    }
    const meta = {
      requestedModel: model,
      model: actualModel,
      actualModel,
      finishReason,
      usage,
      reasoningUsed: reasoning.length > 0,
      reasoningTokens: reasoningTokens(usage),
      diagnostics,
    }

    if (!content && !toolCalls.length && reasoning) {
      throw Object.assign(new Error('reasoning-only'), { kind: 'reasoning-only', meta })
    }
    if (!content && !toolCalls.length) {
      const kind = finishReason === 'length' ? 'truncated-response' : 'empty-response'
      throw Object.assign(new Error(kind), { kind, meta })
    }

    return {
      content,
      toolCalls,
      usage,
      model: actualModel,
      actualModel,
      requestedModel: model,
      finishReason,
      reasoningUsed: meta.reasoningUsed,
      reasoningTokens: meta.reasoningTokens,
      truncated: finishReason === 'length',
      diagnostics,
    }
  } finally {
    clearTimeout(timeoutId)
    signal?.removeEventListener?.('abort', onExternalAbort)
  }
}
