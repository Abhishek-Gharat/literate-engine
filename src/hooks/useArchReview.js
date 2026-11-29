import { useState, useCallback, useRef } from 'react'
import { REVIEW_SYSTEM_PROMPT } from '../utils/reviewBuilder.js'
import { AI_GROUNDING_RULES, validateGroundedAnswer } from '../utils/aiContext.js'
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

export function useArchReview(selectedModel = OPENROUTER_MODELS[0]) {
  const [report, setReport] = useState('')
  const [validation, setValidation] = useState(null)
  const [reviewMeta, setReviewMeta] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const requestRef = useRef(0)
  const abortRef = useRef(null)
  const lastRequestRef = useRef(null)

  const cancelReview = useCallback(() => {
    requestRef.current += 1
    abortRef.current?.abort()
    abortRef.current = null
    setLoading(false)
    setError('')
  }, [])

  const generateReview = useCallback(async (apiKey, { digest = '', context = {}, maxTokens = 1600 } = {}) => {
    const mediated = isAuthMode()
    const requestId = ++requestRef.current
    const available = getAvailableModels()
    const requestedModel = isValidModel(selectedModel) && isModelAvailable(selectedModel) ? selectedModel : (available[0] || OPENROUTER_MODELS[0])
    lastRequestRef.current = { apiKey, digest, context, maxTokens }
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setError('')
    setReport('')
    setValidation(null)
    setReviewMeta(null)
    setLoading(true)

    if (mediated) {
      try {
        const response = await requestMediatedAi({
          workflow: 'review',
          projectId: context.projectId || context.run?.projectId || null,
          runId: context.run?.id || null,
          model: requestedModel,
          maxTokens,
          files: Array.isArray(context.files) ? context.files : [],
        }, controller.signal)
        if (requestRef.current !== requestId || controller.signal.aborted) return
        setReport(response.content)
        setValidation(response.validation)
        setReviewMeta({
          model: response.model,
          requestedModel: response.disclosure?.requestedModel || requestedModel,
          actualModel: response.model,
          truncated: Boolean(response.truncated),
          warning: response.truncated ? 'Response truncated. Retry with a larger output budget.' : '',
        })
        setLoading(false)
        abortRef.current = null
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
      setError('Add an OpenRouter API key in Settings first.')
      setLoading(false)
      abortRef.current = null
      return
    }

    const system = `${REVIEW_SYSTEM_PROMPT}\n\n${AI_GROUNDING_RULES}\nFor each important finding include: title, severity, affected canonical files, supporting evidence, why it matters, recommended improvement, and confidence. Deduplicate findings. Static metrics are estimates, never confirmed runtime behaviour.`
    const userContent = `<repository-digest>\n${digest}\n</repository-digest>`
    const messages = [{ role: 'system', content: system }, { role: 'user', content: userContent }]
    const models = [requestedModel, ...getAvailableModels().filter((item) => item !== requestedModel && isModelAvailable(item))].slice(0, 3)

    let lastError = null
    for (const model of models) {
      try {
        const response = await callOpenRouter({ apiKey, messages, model, maxTokens, signal: controller.signal })
        if (requestRef.current !== requestId || controller.signal.aborted) return
        const fallbackUsed = model !== requestedModel
        setReport(response.content)
        setValidation(validateGroundedAnswer(response.content, { nodes: context.nodes || [], run: context.run || null }))
        setReviewMeta({
          model: response.model,
          requestedModel,
          actualModel: response.actualModel,
          fallbackUsed,
          modelNotice: fallbackUsed ? `Fallback model used: ${response.actualModel}` : '',
          truncated: Boolean(response.truncated),
          finishReason: response.finishReason,
          warning: response.truncated ? 'Response truncated. Retry with a larger output budget.' : '',
        })
        setLoading(false)
        abortRef.current = null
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
      setError(friendlyAiError(lastError || 'unknown'))
      setLoading(false)
      abortRef.current = null
    }
  }, [selectedModel])

  const retry = useCallback(() => {
    const previous = lastRequestRef.current
    if (!previous) return
    generateReview(previous.apiKey, { ...previous, maxTokens: previous.maxTokens * 2 })
  }, [generateReview])

  const resetReview = useCallback(() => {
    requestRef.current += 1
    abortRef.current?.abort()
    abortRef.current = null
    lastRequestRef.current = null
    setReport('')
    setValidation(null)
    setReviewMeta(null)
    setError('')
    setLoading(false)
  }, [])

  return { report, validation, reviewMeta, loading, error, generateReview, resetReview, cancelReview, retry }
}
