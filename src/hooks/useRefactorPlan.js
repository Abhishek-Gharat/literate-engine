import { useState, useCallback, useRef } from 'react'
import {
  REFACTOR_SYSTEM_PROMPT,
  buildRefactorDigest,
  parseRefactorResponse,
  generateOfflineRefactorPlan,
  validateRefactorPlan,
} from '../utils/refactorBuilder.js'
import { AI_GROUNDING_RULES } from '../utils/aiContext.js'
import {
  callOpenRouter,
  OPENROUTER_MODELS,
  classifyAiError,
  friendlyAiError,
  getAvailableModels,
  isModelAvailable,
  isValidModel,
} from '../utils/aiProvider.js'
import { isAuthMode } from '../services/runtimeConfig.js'
import { requestMediatedAi } from '../services/mediatedAiApi.js'

export function useRefactorPlan(selectedModel = OPENROUTER_MODELS[0]) {
  const [plan, setPlan] = useState(null)
  const [planMeta, setPlanMeta] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const requestRef = useRef(0)
  const abortRef = useRef(null)
  const lastRequestRef = useRef(null)

  const cancelPlan = useCallback(() => {
    requestRef.current += 1
    abortRef.current?.abort()
    abortRef.current = null
    setLoading(false)
    setError('')
  }, [])

  const generatePlan = useCallback(async (issue, apiKey, context = {}, options = {}) => {
    const mediated = isAuthMode()
    const requestId = ++requestRef.current
    const available = getAvailableModels()
    const requestedModel = isValidModel(selectedModel) && isModelAvailable(selectedModel) ? selectedModel : (available[0] || OPENROUTER_MODELS[0])
    const maxTokens = options.maxTokens || 3000
    lastRequestRef.current = { issue, apiKey, context, options: { ...options, maxTokens } }
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setError('')
    setPlan(null)
    setPlanMeta(null)
    setLoading(true)

    const finalize = (result, meta = {}) => {
      if (requestRef.current !== requestId || controller.signal.aborted) return
      setPlan({ ...result, validationWarnings: validateRefactorPlan(result, context) })
      setPlanMeta(meta)
      setLoading(false)
      abortRef.current = null
    }

    if (mediated) {
      try {
        const response = await requestMediatedAi({
          workflow: 'refactor',
          issue,
          projectId: context.projectId || context.run?.projectId || null,
          runId: context.run?.id || null,
          model: requestedModel,
          maxTokens,
          files: Array.isArray(context.files) ? context.files : [],
        }, controller.signal)
        finalize(
          { ...(response.plan || {}), model: response.model, disclosure: response.disclosure },
          {
            model: response.model,
            requestedModel: response.disclosure?.requestedModel || requestedModel,
            actualModel: response.model,
            truncated: Boolean(response.truncated),
            warning: response.truncated ? 'Response truncated. Retry with a larger output budget.' : '',
          },
        )
        return
      } catch (err) {
        if (requestRef.current === requestId) {
          setError(err.name === 'AbortError' ? '' : (err.message || 'AI request failed.'))
          setLoading(false)
          abortRef.current = null
        }
        return
      }
    }

    if (!apiKey) {
      finalize(
        { ...generateOfflineRefactorPlan(issue, context), offlineNotice: 'Generated locally from analysis rules; no model was consulted.' },
        { offline: true, model: 'offline-rule-engine' },
      )
      return
    }

    const digest = buildRefactorDigest(issue, context)
    const system = `${REFACTOR_SYSTEM_PROMPT}\n\n${AI_GROUNDING_RULES}\nUse only canonical paths from the digest. If source is unavailable, describe the strategy but do not invent code or patches.`
    const messages = [{ role: 'system', content: system }, { role: 'user', content: `<issue-digest>\n${digest}\n</issue-digest>` }]
    const models = [requestedModel, ...getAvailableModels().filter((item) => item !== requestedModel && isModelAvailable(item))].slice(0, 3)

    let lastError = null
    for (const model of models) {
      try {
        const response = await callOpenRouter({ apiKey, messages, model, maxTokens, signal: controller.signal })
        const parsed = parseRefactorResponse(response.content)
        if (!parsed) {
          lastError = 'truncated-response'
          continue
        }
        const fallbackUsed = model !== requestedModel
        finalize(parsed, {
          model: response.model,
          requestedModel,
          actualModel: response.actualModel,
          fallbackUsed,
          modelNotice: fallbackUsed ? `Fallback model used: ${response.actualModel}` : '',
          truncated: Boolean(response.truncated),
          finishReason: response.finishReason,
          warning: response.truncated ? 'Response truncated. Retry with a larger output budget.' : '',
        })
        return
      } catch (err) {
        const kind = err?.kind || classifyAiError(err)
        if (kind === 'cancelled' || kind === 'invalid-key' || requestRef.current !== requestId) {
          if (requestRef.current === requestId && kind !== 'cancelled') setError(friendlyAiError(kind))
          break
        }
        lastError = kind
      }
    }
    if (requestRef.current === requestId) {
      const fallback = generateOfflineRefactorPlan(issue, context)
      finalize(
        { ...fallback, offlineNotice: `Model unavailable (${friendlyAiError(lastError || 'unknown')}); generated locally from analysis rules.` },
        { offline: true, model: 'offline-rule-engine', errorKind: lastError },
      )
    }
  }, [selectedModel])

  const retry = useCallback(() => {
    const previous = lastRequestRef.current
    if (!previous) return
    generatePlan(previous.issue, previous.apiKey, previous.context, { ...previous.options, maxTokens: previous.options.maxTokens * 2 })
  }, [generatePlan])

  const resetPlan = useCallback(() => {
    requestRef.current += 1
    abortRef.current?.abort()
    abortRef.current = null
    lastRequestRef.current = null
    setPlan(null)
    setPlanMeta(null)
    setError('')
    setLoading(false)
  }, [])

  return { plan, planMeta, loading, error, generatePlan, resetPlan, cancelPlan, retry }
}
