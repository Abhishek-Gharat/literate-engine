import { useState, useCallback, useRef } from 'react'
import { buildRepositoryContext, AI_GROUNDING_RULES, validateGroundedAnswer } from '../utils/aiContext.js'
import {
  callOpenRouter,
  OPENROUTER_MODELS,
  classifyAiError,
  friendlyAiError,
  getAvailableModels,
  isModelAvailable,
  isValidModel,
  getActiveRateLimit,
  clearActiveRateLimit,
  architectureOutputOptions,
} from '../utils/aiProvider.js'
import { isAuthMode } from '../services/runtimeConfig.js'
import { requestMediatedAi } from '../services/mediatedAiApi.js'
import { enforceGroundedAnswer, renderEvidenceForPrompt } from '../features/copilot/schemas/evidence.js'
import { historyToApiMessages } from '../features/copilot/services/conversationHistory.js'
import { ARCHITECTURE_SYSTEM_INSTRUCTION, ARCHITECTURE_REPAIR_INSTRUCTION } from '../features/copilot/schemas/architectureProposal.js'
import { analyzeArchitectureProposalFromAnswer } from '../features/copilot/services/architectureResponse.js'

const CHAT_PROMPT = `You answer questions about a React codebase using ONLY the supplied context.
Give short, concrete answers with canonical file paths in backticks for repository-specific claims.
When source files are unavailable (metadata-only snapshot), do not assert internal file contents, config values, or function behavior; mark any filename-based inference explicitly as an assumption.
State when information is unavailable. Do not invent code, imports or runtime measurements.`

function uniqueId(prefix) {
  const random = globalThis.crypto?.randomUUID?.()
    || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}-${random}`
}

function groundResponse(content, question, records, preserveStructuredOutput = false) {
  const result = preserveStructuredOutput
    ? { content: String(content || ''), corrected: false, reasons: [] }
    : enforceGroundedAnswer(content, records, question)
  return {
    content: result.content,
    corrected: result.corrected,
    correctionReasons: result.reasons,
  }
}

function rateLimitMessage(kind, info) {
  const base = friendlyAiError(kind)
  const seconds = info?.resetAt ? Math.max(0, Math.ceil((info.resetAt - Date.now()) / 1000)) : null
  const parts = [base]
  if (seconds !== null) parts.push(`Retry after about ${seconds}s.`)
  if (info?.scope === 'account') parts.push('Account-wide limit; no alternate model was tried.')
  else if (info?.scope === 'provider') parts.push('Provider-wide limit; no alternate provider was tried.')
  else parts.push('Model-specific limit; choose another model to retry.')
  return parts.join(' ')
}

export function useAIExplain(selectedModel = OPENROUTER_MODELS[0]) {
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [contextMeta, setContextMeta] = useState(null)
  const [providerLimit, setProviderLimit] = useState(null)
  const requestSeqRef = useRef(0)
  const abortRef = useRef(null)
  const lastRequestRef = useRef(null)
  const optionsRef = useRef(null)

  const cancelRequest = useCallback(() => {
    requestSeqRef.current += 1
    abortRef.current?.abort()
    abortRef.current = null
    setLoading(false)
    setError('')
  }, [])

  const sendMessage = useCallback(async (userText, apiKey, context = {}, options = {}) => {
    const question = String(userText || '').trim()
    if (!question) return null
    const mediated = isAuthMode()
    optionsRef.current = options
    const opts = optionsRef.current || {}
    const seq = ++requestSeqRef.current
    const maxTokens = opts.maxTokens || 800
    const available = getAvailableModels()
    const requestedModel = isValidModel(selectedModel) && isModelAvailable(selectedModel)
      ? selectedModel
      : (available[0] || OPENROUTER_MODELS[0])

    const turnId = opts.turnId || uniqueId('turn')
    const userMsgId = opts.reuseUserMessageId || opts.userMessageId || uniqueId('u')
    const providerRequestId = uniqueId('req')
    const attemptId = uniqueId('att')
    const aiMsgId = uniqueId('a')

    lastRequestRef.current = {
      text: userText,
      apiKey,
      context,
      options: { ...opts, maxTokens, turnId, reuseUserMessageId: userMsgId },
      turnId,
      userMessageId: userMsgId,
    }
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setError('')
    setLoading(true)

    const contextKey = `${context.run?.id || context.projectId || 'no-run'}:${context.node?.id || 'repository'}`
    const userMsg = { role: 'user', content: question, id: userMsgId, contextKey, turnId }
    const assistantPlaceholder = {
      role: 'assistant',
      content: '',
      id: aiMsgId,
      streaming: false,
      contextKey,
      turnId,
      requestId: providerRequestId,
      attemptId,
    }

    setMessages((prev) => {
      const hasUser = Boolean(opts.reuseUserMessageId) && prev.some((m) => m.id === userMsgId && m.role === 'user')
      const cleaned = prev.filter((m) => m.id !== aiMsgId && !(m.turnId === turnId && m.role === 'assistant' && !m.content))
      return hasUser ? [...cleaned, assistantPlaceholder] : [...cleaned, userMsg, assistantPlaceholder]
    })

    const cachedLimit = getActiveRateLimit()
    if (cachedLimit) {
      const kind = cachedLimit.quotaExhausted ? 'quota-exhausted' : 'rate-limit'
      const limit = { ...cachedLimit, kind, displayMessage: rateLimitMessage(kind, cachedLimit) }
      setProviderLimit(limit)
      setMessages((prev) => prev.filter((m) => m.id !== aiMsgId))
      setError('')
      setLoading(false)
      abortRef.current = null
      return { ok: false, error: limit.kind, turnId, userMessageId: userMsgId, rateLimit: limit }
    }

    if (mediated) {
      try {
        const mediatedPayload = {
          workflow: 'chat',
          question,
          projectId: context.projectId || context.run?.projectId || null,
          runId: context.run?.id || null,
          nodeId: context.node?.id || null,
          model: requestedModel,
          files: Array.isArray(context.files) ? context.files : [],
          copilotEvidence: context.additionalEvidence ? String(context.additionalEvidence).slice(0, 6000) : null,
          history: Array.isArray(context.history?.entries) ? context.history.entries.slice(-8) : [],
          operation: opts.operation || 'conversational',
          maxTokens,
        }
        let response = await requestMediatedAi(mediatedPayload, controller.signal)
        if (requestSeqRef.current !== seq || controller.signal.aborted) return null
        setContextMeta({
          scope: response.disclosure?.scope || 'repository',
          sourceAvailable: Boolean(response.disclosure?.sourceIncluded),
          approxTokens: response.disclosure?.approxTokens || 0,
          omissions: response.disclosure?.omissions || [],
          verifiedSnapshot: Boolean(response.disclosure?.verifiedSnapshot),
          disclosure: response.disclosure,
        })
        let grounded = groundResponse(response.content, question, opts.evidenceRecords || [], opts.operation === 'architecture')
        const warnings = []
        if (response.truncated) warnings.push('Response truncated. Retry with a larger output budget.')
        if (grounded.corrected) warnings.push(`Corrected using verified repository evidence: ${grounded.correctionReasons.slice(0, 2).join('; ')}`)

        if (opts.operation === 'architecture') {
          const analysis = analyzeArchitectureProposalFromAnswer(grounded.content, { conversationId: opts.conversationId || null }, {
            contextNodes: context.nodes || [],
            contextEdges: context.edges || [],
            evidenceRecords: opts.evidenceRecords || [],
            files: context.files || [],
            sourceAvailable: Boolean(context.files?.length),
          })
          if (!analysis.proposal && (analysis.status === 'no_architecture_output' || analysis.status === 'invalid_provider_output')) {
            warnings.push('One bounded architecture format repair was attempted.')
            response = await requestMediatedAi({
              ...mediatedPayload,
              repairOf: grounded.content.slice(0, 2000),
              maxTokens: Math.min(4000, maxTokens * 2),
            }, controller.signal)
            grounded = groundResponse(response.content, question, opts.evidenceRecords || [], true)
          }
        }
        const responseMeta = {
          id: aiMsgId,
          turnId,
          userMessageId: userMsgId,
          requestId: providerRequestId,
          attemptId,
          model: response.model,
          requestedModel: response.disclosure?.requestedModel || requestedModel,
          actualModel: response.model,
          usage: response.usage,
          truncated: Boolean(response.truncated),
        }
        const processed = opts.onAssistantResponse?.(grounded.content, responseMeta) || {}
        const finalContent = typeof processed.content === 'string' ? processed.content : grounded.content
        setMessages((prev) => prev.map((m) => m.id === aiMsgId
          ? {
              ...m,
              content: finalContent,
              validation: response.validation,
              usage: response.usage,
              model: response.model,
              requestedModel: response.disclosure?.requestedModel || requestedModel,
              actualModel: response.model,
              truncated: Boolean(response.truncated),
              finishReason: response.finishReason || null,
              warning: warnings.join(' '),
            }
          : m))
        setLoading(false)
        abortRef.current = null
        return { ok: true, id: aiMsgId, turnId, userMessageId: userMsgId, requestId: providerRequestId, attemptId }
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== aiMsgId))
        const kind = err?.kind || classifyAiError(err, err?.status)
        const limit = err?.meta?.rateLimit ? { ...err.meta.rateLimit, kind, displayMessage: rateLimitMessage(kind, err.meta.rateLimit) } : null
        if (limit) setProviderLimit(limit)
        if (requestSeqRef.current === seq) {
          setError(err.name === 'AbortError' || limit ? '' : (err.message || 'AI request failed.'))
          setLoading(false)
          abortRef.current = null
        }
        return { ok: false, error: kind, turnId, userMessageId: userMsgId, rateLimit: limit }
      }
    }

    const built = buildRepositoryContext(context)
    setContextMeta(built.meta)
    if (!apiKey) {
      setMessages((prev) => prev.filter((m) => m.id !== aiMsgId))
      setError('Add an OpenRouter API key in Settings first.')
      setLoading(false)
      abortRef.current = null
      return { ok: false, error: 'missing-api-key', turnId, userMessageId: userMsgId }
    }

    const verifiedEvidence = renderEvidenceForPrompt(opts.evidenceRecords || [])
    const supportingEvidence = context.additionalEvidence
      ? `<copilot-analysis>\n${String(context.additionalEvidence).slice(0, 4000)}\n</copilot-analysis>`
      : ''
    const sourceAvailable = Boolean(context.files?.length)
    const generationInstruction = opts.operation === 'architecture'
      ? `\n\n${ARCHITECTURE_SYSTEM_INSTRUCTION}\nSource availability: ${sourceAvailable ? 'source_available' : 'metadata_only'}.`
      : (opts.operation === 'code' || opts.operation === 'multi_file')
        ? '\n\nGENERATION STAGES: 1) identify exact canonical files from context, 2) produce complete proposed source per file, 3) include required imports, explanation, assumptions and risks as JSON. Do not emit incomplete code.'
        : ''
    const system = `${CHAT_PROMPT}${generationInstruction}\n\n${AI_GROUNDING_RULES}\n\nRepository context:\n<repository-context>\n${built.text}\n</repository-context>`
    const userContent = [
      verifiedEvidence,
      supportingEvidence,
      `USER QUESTION: ${question}`,
      'When verified evidence is present, use it as the factual authority and never claim it is unavailable.',
    ].filter(Boolean).join('\n\n')
    const historyMessages = historyToApiMessages(context.history || {}, 8)
    const apiMessages = [
      { role: 'system', content: system },
      ...historyMessages,
      { role: 'user', content: userContent },
    ]

    const candidateModels = [
      requestedModel,
      ...getAvailableModels().filter((item) => item !== requestedModel && isModelAvailable(item)),
    ].slice(0, 3)
    const generationOperations = new Set(['architecture', 'code', 'multi_file'])
    let regenerated = false
    let lastError = null
    for (const model of candidateModels) {
      if (requestSeqRef.current !== seq || controller.signal.aborted) break
      try {
        const { responseFormat } = architectureOutputOptions(model)
        let response = await callOpenRouter({ apiKey, messages: apiMessages, model, maxTokens, responseFormat, signal: controller.signal })
        if (generationOperations.has(opts.operation) && response.truncated && !regenerated && !getActiveRateLimit()) {
          regenerated = true
          const retryMessages = [...apiMessages, { role: 'user', content: 'Your previous response was truncated. Return only the complete valid JSON structure. Omit all prose.' }]
          response = await callOpenRouter({ apiKey, messages: retryMessages, model, maxTokens: Math.min(4000, maxTokens * 2), responseFormat, signal: controller.signal })
        }
        if (requestSeqRef.current !== seq || controller.signal.aborted) return null
        let grounded = groundResponse(response.content, question, opts.evidenceRecords || [], opts.operation === 'architecture')
        const validation = validateGroundedAnswer(grounded.content, { nodes: context.nodes || [], run: context.run || null })
        const fallbackUsed = model !== requestedModel
        const warnings = []
        if (response.truncated) warnings.push('Response truncated. Retry with a larger output budget.')
        if (grounded.corrected) warnings.push(`Corrected using verified repository evidence: ${grounded.correctionReasons.slice(0, 2).join('; ')}`)

        if (opts.operation === 'architecture' && !regenerated && !getActiveRateLimit()) {
          const analysis = analyzeArchitectureProposalFromAnswer(grounded.content, { conversationId: opts.conversationId || null }, {
            contextNodes: context.nodes || [],
            contextEdges: context.edges || [],
            evidenceRecords: opts.evidenceRecords || [],
            files: context.files || [],
            sourceAvailable: Boolean(context.files?.length),
          })
          if (!analysis.proposal && (analysis.status === 'no_architecture_output' || analysis.status === 'invalid_provider_output')) {
            regenerated = true
            warnings.push('One bounded architecture format repair was attempted.')
            const repairMessages = [
              ...apiMessages,
              { role: 'assistant', content: grounded.content },
              { role: 'user', content: ARCHITECTURE_REPAIR_INSTRUCTION },
            ]
            response = await callOpenRouter({ apiKey, messages: repairMessages, model, maxTokens: Math.min(4000, maxTokens * 2), responseFormat, signal: controller.signal })
            grounded = groundResponse(response.content, question, opts.evidenceRecords || [], true)
          }
        }
        const processed = opts.onAssistantResponse?.(grounded.content, {
          id: aiMsgId,
          turnId,
          userMessageId: userMsgId,
          requestId: providerRequestId,
          attemptId,
          model: response.model,
          requestedModel,
          actualModel: response.actualModel,
          usage: response.usage,
          truncated: Boolean(response.truncated),
        })
        const finalContent = typeof processed?.content === 'string' ? processed.content : grounded.content
        setMessages((prev) => prev.map((m) => m.id === aiMsgId
          ? {
              ...m,
              content: finalContent,
              validation: processed?.validation || validation,
              usage: response.usage,
              model: response.model,
              requestedModel,
              actualModel: response.actualModel,
              fallbackUsed,
              modelNotice: fallbackUsed ? `Fallback model used: ${response.actualModel}` : '',
              truncated: Boolean(response.truncated),
              finishReason: response.finishReason,
              warning: warnings.join(' '),
            }
          : m))
        setLoading(false)
        abortRef.current = null
        return { ok: true, id: aiMsgId, turnId, userMessageId: userMsgId, requestId: providerRequestId, attemptId }
      } catch (err) {
        const kind = err?.kind || classifyAiError(err)
        const limit = err?.meta?.rateLimit ? { ...err.meta.rateLimit, kind, displayMessage: rateLimitMessage(kind, err.meta.rateLimit) } : null
        if (limit) setProviderLimit(limit)
        if (kind === 'cancelled' || kind === 'invalid-key' || kind === 'rate-limit' || kind === 'quota-exhausted' || requestSeqRef.current !== seq) {
          if (requestSeqRef.current === seq && kind !== 'cancelled' && !limit) {
            setError(friendlyAiError(kind))
          }
          lastError = kind
          break
        }
        lastError = kind
      }
    }
    if (requestSeqRef.current === seq) {
      setMessages((prev) => prev.filter((m) => m.id !== aiMsgId))
      setError(lastError === 'rate-limit' || lastError === 'quota-exhausted' ? '' : friendlyAiError(lastError || 'unknown'))
      setLoading(false)
      abortRef.current = null
    }
    return { ok: false, error: lastError || 'unknown', turnId, userMessageId: userMsgId }
  }, [selectedModel])

  const provideAnswer = useCallback((userText, answer, options = {}) => {
    const seq = ++requestSeqRef.current
    abortRef.current?.abort()
    abortRef.current = null
    const question = String(userText || '').trim()
    if (!question) return Promise.resolve(null)
    const contextKey = `${options.context?.run?.id || options.context?.projectId || 'no-run'}:${options.context?.node?.id || 'repository'}`
    const turnId = options.turnId || uniqueId('turn')
    const userMsgId = options.reuseUserMessageId || options.userMessageId || uniqueId('u')
    const assistantId = uniqueId('a')
    const attemptId = uniqueId('att')
    lastRequestRef.current = null
    const userMsg = { role: 'user', content: question, id: userMsgId, contextKey, turnId }
    const assistantMsg = {
      role: 'assistant',
      content: String(answer || ''),
      id: assistantId,
      contextKey,
      turnId,
      attemptId,
      model: 'deterministic-evidence',
      actualModel: 'deterministic-evidence',
      warning: options.warning || '',
    }
    setError('')
    setLoading(false)
    if (requestSeqRef.current !== seq) return Promise.resolve(null)
    setMessages((prev) => {
      const hasUser = Boolean(options.reuseUserMessageId) && prev.some((m) => m.id === userMsgId && m.role === 'user')
      const cleaned = prev.filter((m) => !(m.turnId === turnId && m.role === 'assistant' && !m.content))
      return hasUser ? [...cleaned, assistantMsg] : [...cleaned, userMsg, assistantMsg]
    })
    options.onAssistantResponse?.(answer, {
      id: assistantId,
      turnId,
      userMessageId: userMsgId,
      attemptId,
      model: 'deterministic-evidence',
      actualModel: 'deterministic-evidence',
      truncated: false,
    })
    return Promise.resolve({ ok: true, id: assistantId, turnId, userMessageId: userMsgId, attemptId })
  }, [])

  const hydrateMessages = useCallback((next = []) => {
    requestSeqRef.current += 1
    abortRef.current?.abort()
    abortRef.current = null
    lastRequestRef.current = null
    clearActiveRateLimit()
    setProviderLimit(null)
    setMessages(Array.isArray(next) ? next : [])
    setContextMeta(null)
    setError('')
    setLoading(false)
  }, [])

  const retry = useCallback(() => {
    const previous = lastRequestRef.current
    const limit = getActiveRateLimit()
    if (limit) {
      const kind = limit.quotaExhausted ? 'quota-exhausted' : 'rate-limit'
      setProviderLimit({ ...limit, kind, displayMessage: rateLimitMessage(kind, limit) })
      setError('')
      return null
    }
    if (!previous) return null
    return sendMessage(previous.text, previous.apiKey, previous.context, {
      ...previous.options,
      turnId: previous.turnId,
      reuseUserMessageId: previous.userMessageId,
      maxTokens: Math.min(4000, (previous.options.maxTokens || 800) * 2),
    })
  }, [sendMessage])

  const clearProviderLimit = useCallback(() => {
    clearActiveRateLimit()
    setProviderLimit(null)
    setError('')
  }, [])

  const clearChat = useCallback(() => {
    clearActiveRateLimit()
    setProviderLimit(null)
    requestSeqRef.current += 1
    abortRef.current?.abort()
    abortRef.current = null
    lastRequestRef.current = null
    setMessages([])
    setContextMeta(null)
    setError('')
    setLoading(false)
  }, [])

  return { messages, loading, error, contextMeta, providerLimit, sendMessage, provideAnswer, clearChat, cancelRequest, retry, hydrateMessages, clearProviderLimit }
}
