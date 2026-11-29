import {
  callOpenRouter,
  OPENROUTER_MODELS,
  supportsToolCalling,
  supportsStructuredOutput,
  getModelCapabilities,
  isModelAvailable,
  isValidModel,
  getAvailableModels,
} from '../../../utils/aiProvider.js'
import { isAuthMode } from '../../../services/runtimeConfig.js'
import { requestMediatedAi } from '../../../services/mediatedAiApi.js'

const PLANNER_SYSTEM = `You are a repository tool planner. Return JSON only.
Available tools are listed in the user message. Choose between 1 and 8 tool calls that will answer the objective.
Rules:
- Use exact tool ids and exact argument field names.
- For "what imports X" choose a tool that returns direct dependents, not direct imports.
- For "what does X import" choose the direct imports tool.
- For breaking/impact questions choose the blast-radius tool.
- Never invent tools or paths. Use canonical paths supplied in the evidence.
Return this exact shape: {"calls":[{"tool":"tool_id","input":{...}}],"reason":"short summary"}`

function parseJsonObject(text) {
  if (typeof text !== 'string') return null
  let cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const value = JSON.parse(cleaned.slice(start, end + 1))
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

function toolDefinitions(tools = []) {
  return tools.map((tool) => ({
    id: tool.id,
    description: tool.description,
    required: tool.required || [],
    inputSchema: tool.schema || {},
    permission: tool.permission,
  }))
}

function nativeTools(tools = []) {
  return tools.map((tool) => ({
    type: 'function',
    function: {
      name: tool.id,
      description: tool.description,
      parameters: {
        type: 'object',
        properties: Object.fromEntries(Object.keys(tool.schema || {}).map((key) => [key, { type: ['nodeIds', 'edgeIds'].includes(key) ? 'array' : 'string' }])),
        required: tool.required || [],
      },
    },
  }))
}

function buildPlannerUser({ objective, tools, evidence, nodeId }) {
  return [
    `OBJECTIVE: ${String(objective || '').slice(0, 2000)}`,
    nodeId ? `SELECTED FILE: ${nodeId}` : '',
    `TOOLS: ${JSON.stringify(toolDefinitions(tools)).slice(0, 6000)}`,
    evidence ? `VERIFIED EVIDENCE:\n${String(evidence).slice(0, 6000)}` : '',
    'Return JSON only.',
  ].filter(Boolean).join('\n')
}

function sanitizedMetaFromError(error) {
  const meta = error?.meta || {}
  const diag = meta.diagnostics || {}
  // Preserve strictly non-secret telemetry (no raw reasoning text, no credentials)
  return {
    actualModel: diag.actualModel || meta.actualModel || meta.model || null,
    finishReason: diag.finishReason || meta.finishReason || null,
    toolCallCount: diag.toolCallCount ?? 0,
    contentLength: diag.contentLength ?? 0,
    reasoningLength: diag.reasoningLength ?? 0,
    reasoningTokens: meta.reasoningTokens ?? 0,
    durationMs: diag.durationMs ?? meta.durationMs ?? null,
    usage: diag.usage || meta.usage || null,
    status: error?.status ?? meta.status ?? null,
  }
}

function diagnosticsFor({
  requestedModel,
  attempted,
  response = null,
  fallbackReason = null,
  error = null,
  completed = null,
  capabilities = null,
}) {
  const source = response?.diagnostics || (error && typeof error === 'object' ? sanitizedMetaFromError(error) : {})
  const errorText = typeof error === 'string'
    ? error
    : (error?.kind || error?.code || error?.message || null)
  return {
    requestedModel,
    actualModel: source.actualModel || response?.model || null,
    modeAttempted: attempted,
    modeCompleted: completed || (response ? (attempted === 'native_tool_calling' ? 'native_tool_calling' : 'structured_json') : 'failed'),
    fallbackReason,
    finishReason: source.finishReason || response?.finishReason || null,
    toolCallCount: source.toolCallCount ?? (response?.toolCalls?.length || 0),
    contentLength: source.contentLength ?? String(response?.content || '').length,
    reasoningLength: source.reasoningLength ?? 0,
    reasoningTokens: source.reasoningTokens ?? response?.reasoningTokens ?? 0,
    durationMs: source.durationMs ?? null,
    usage: source.usage || response?.usage || null,
    status: source.status ?? null,
    capabilities: capabilities ? {
      supportsTools: Boolean(capabilities.supportsTools),
      supportsStructuredOutput: Boolean(capabilities.supportsStructuredOutput),
      available: Boolean(capabilities.available),
    } : null,
    error: errorText ? String(errorText).slice(0, 300) : null,
  }
}

function failure(error, requestedModel, attempted, fallbackReason, response = null, capabilities = null) {
  return {
    ok: false,
    calls: [],
    error: fallbackReason,
    diagnostics: diagnosticsFor({
      requestedModel,
      attempted,
      response,
      fallbackReason,
      error,
      completed: 'failed',
      capabilities,
    }),
  }
}

export async function requestToolPlan({
  objective = '',
  tools = [],
  evidence = '',
  nodeId = null,
  apiKey = '',
  model = OPENROUTER_MODELS[0],
  signal = null,
  projectId = null,
  runId = null,
  maxTokens = 500,
} = {}) {
  const valid = isValidModel(model)
  const available = valid && isModelAvailable(model)
  const fallbackPool = getAvailableModels()
  const requestedModel = valid ? model : (fallbackPool[0] || OPENROUTER_MODELS[0])
  const caps = getModelCapabilities(requestedModel)
  const userContent = buildPlannerUser({ objective, tools, evidence, nodeId })

  if (valid && !available) {
    return failure('model-unavailable', requestedModel, 'none', 'model_unavailable', null, caps)
  }

  if (isAuthMode()) {
    try {
      const response = await requestMediatedAi({
        workflow: 'copilot_plan',
        question: `${PLANNER_SYSTEM}\n\n${userContent}`,
        projectId,
        runId,
        nodeId,
        model: requestedModel,
        maxTokens,
      }, signal)
      const parsed = parseJsonObject(response.content)
      if (parsed && Array.isArray(parsed.calls)) {
        return {
          ok: true,
          calls: parsed.calls.slice(0, 8),
          reason: parsed.reason || '',
          mode: 'structured_fallback',
          diagnostics: diagnosticsFor({ requestedModel, attempted: 'structured_json', response, completed: 'structured_json', capabilities: caps }),
        }
      }
      const failReason = response.truncated ? 'truncated_response' : 'invalid_json_plan'
      return failure('invalid-tool-plan', requestedModel, 'structured_json', failReason, response, caps)
    } catch (error) {
      return failure(error, requestedModel, 'structured_json', error?.code || 'mediated_plan_failed', null, caps)
    }
  }

  if (!apiKey) return failure('api-key-required', requestedModel, 'none', 'api_key_missing', null, caps)

  const messages = [
    { role: 'system', content: PLANNER_SYSTEM },
    { role: 'user', content: userContent },
  ]

  if (!supportsToolCalling(requestedModel)) {
    const fallbackReason = requestedModel === 'openrouter/free'
      ? 'router_model_uses_structured_json'
      : 'unsupported_tool_calling'
    try {
      const response = await callOpenRouter({ apiKey, messages, model: requestedModel, maxTokens, signal })
      const parsed = parseJsonObject(response.content)
      if (parsed && Array.isArray(parsed.calls)) {
        return {
          ok: true,
          calls: parsed.calls.slice(0, 8),
          reason: parsed.reason || '',
          mode: 'structured_fallback',
          diagnostics: diagnosticsFor({
            requestedModel,
            attempted: 'structured_json',
            response,
            completed: 'structured_json',
            fallbackReason: supportsStructuredOutput(requestedModel) ? fallbackReason : `${fallbackReason}_no_schema`,
            capabilities: caps,
          }),
        }
      }
      const failReason = response.truncated ? 'truncated_response' : 'invalid_json_plan'
      return failure('invalid-tool-plan', requestedModel, 'structured_json', failReason, response, caps)
    } catch (error) {
      return failure(error, requestedModel, 'structured_json', error?.kind || 'plan_failed', null, caps)
    }
  }

  try {
    const response = await callOpenRouter({
      apiKey,
      messages,
      model: requestedModel,
      maxTokens,
      signal,
      tools: nativeTools(tools),
      toolChoice: 'auto',
    })
    const nativeCalls = (response.toolCalls || []).filter((call) => call.validJson && call.name)
    if (nativeCalls.length) {
      return {
        ok: true,
        calls: nativeCalls.slice(0, 8).map((call) => ({ tool: call.name, input: call.arguments })),
        reason: 'native-tool-call',
        mode: 'native_tool_calling',
        diagnostics: diagnosticsFor({ requestedModel, attempted: 'native_tool_calling', response, completed: 'native_tool_calling', capabilities: caps }),
      }
    }
    const parsed = parseJsonObject(response.content)
    if (parsed && Array.isArray(parsed.calls)) {
      return {
        ok: true,
        calls: parsed.calls.slice(0, 8),
        reason: parsed.reason || '',
        mode: 'structured_fallback',
        diagnostics: diagnosticsFor({
          requestedModel,
          attempted: 'native_tool_calling',
          response,
          completed: 'structured_json',
          fallbackReason: 'no_valid_native_tool_calls',
          capabilities: caps,
        }),
      }
    }
    const failReason = response.truncated ? 'truncated_response' : 'invalid_json_plan_or_tool_calls'
    return failure('invalid-tool-plan', requestedModel, 'native_tool_calling', failReason, response, caps)
  } catch (error) {
    return failure(error, requestedModel, 'native_tool_calling', error?.kind || 'native_plan_failed', null, caps)
  }
}
