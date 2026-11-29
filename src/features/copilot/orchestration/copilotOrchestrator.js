import { COPILOT_LIMITS } from '../constants/index.js'
import { assembleContext } from '../services/contextEngine.js'
import { classifyDependencyIntent } from '../services/dependencySemantics.js'
import { normalizeToolEvidence } from '../services/evidenceNormalizer.js'
import { executeTool, getTool, isGraphAction, listTools } from '../tools/toolRegistry.js'
import {
  createEvidenceRecord,
  renderEvidenceForPrompt,
  collectEvidenceFacts,
  answerFollowUpFromEvidence,
  formatDependencyAnswer,
} from '../schemas/evidence.js'
import { resolveFollowUpReference } from '../services/followUpContext.js'
import { createImpactArtifact, createRepositorySummaryArtifact, createFolderStructureArtifact } from '../state/artifactFactory.js'
import {
  repositoryExplorer,
  architectureAnalyst,
  impactAnalyst,
  graphOperator,
} from '../agents/capabilities.js'

const DEFAULT_MAX_ITERATIONS = COPILOT_LIMITS.maxToolIterations
const DEFAULT_DEADLINE_MS = 12000

function isCancelled(signal) {
  return Boolean(signal?.aborted)
}

function sourceAvailable(context, path) {
  if (!path) return false
  const key = String(path).replace(/\\/g, '/').toLowerCase()
  return (context.files || []).some((file) => String(file.path || file.fullPath || file.name).replace(/\\/g, '/').toLowerCase() === key)
}

function recordFromToolRun(entry, context) {
  const normalized = normalizeToolEvidence(entry, context, entry.input || {})
  return createEvidenceRecord({
    ...normalized,
    sourceAvailable: normalized.sourceAvailable || sourceAvailable(context, normalized.targetPath),
  })
}

function deterministicCalls(intent, question) {
  const calls = []
  const add = (tool, input) => calls.push({ tool, input })
  const lower = String(question || '').toLowerCase()

  if (intent.verified) {
    if (intent.direction === 'imported_by') {
      add('get_direct_dependents', { path: intent.targetPath })
      if (/\b(impact|blast|break|affected|all|transitive)\b/.test(lower)) {
        add('get_blast_radius', { path: intent.targetPath })
      }
    } else if (intent.direction === 'imports') {
      add('get_direct_imports', { path: intent.targetPath })
    } else if (intent.direction === 'impact' || intent.direction === 'dependents') {
      add('get_blast_radius', { path: intent.targetPath })
    } else {
      add('get_blast_radius', { path: intent.targetPath })
    }
  }

  if (/\b(cycle|circular)\b/.test(lower)) add('get_architecture_issues', { kind: 'cycle', limit: 20 })
  if (!calls.length) add('get_repository_summary', {})
  return calls.slice(0, DEFAULT_MAX_ITERATIONS)
}

function normalizeModelCalls(rawCalls = []) {
  const calls = []
  const seen = new Set()
  if (!Array.isArray(rawCalls)) return calls
  for (const raw of rawCalls.slice(0, DEFAULT_MAX_ITERATIONS)) {
    if (!raw || typeof raw.tool !== 'string') continue
    const definition = getTool(raw.tool)
    if (!definition) continue
    const args = raw.input && typeof raw.input === 'object' ? raw.input : {}
    const signature = `${raw.tool}:${JSON.stringify(args)}`
    if (seen.has(signature)) continue
    seen.add(signature)
    calls.push({ tool: raw.tool, input: args })
  }
  return calls
}

export async function runCopilotTurn({
  question = '',
  context = {},
  selectedNode = null,
  signal = null,
  options = {},
} = {}) {
  const startedAt = Date.now()
  const deadline = startedAt + Math.min(DEFAULT_DEADLINE_MS, Math.max(1000, Number(options.deadlineMs || DEFAULT_DEADLINE_MS)))
  const maxIterations = Math.min(DEFAULT_MAX_ITERATIONS, Math.max(1, Number(options.maxIterations || DEFAULT_MAX_ITERATIONS)))
  const refs = {
    projectId: context.projectId || context.run?.projectId || null,
    runId: context.run?.id || null,
    conversationId: options.conversationId || null,
    messageId: options.messageId || null,
  }
  const result = {
    status: 'completed',
    executionMode: 'deterministic',
    executionSummary: '',
    toolRuns: [],
    graphActions: [],
    artifacts: [],
    changeProposals: [],
    capabilities: [],
    evidenceRecords: [],
    evidenceText: '',
    planningDiagnostics: null,
    deterministicAnswer: '',
    answerContext: {},
    intent: null,
    targetedPath: null,
  }

  if (isCancelled(signal)) {
    return { ...result, status: 'cancelled', executionSummary: 'Cancelled before execution.' }
  }

  const assembled = assembleContext(context, {
    scope: options.scope || 'repository',
    question,
    selectedNode,
  })
  const intent = classifyDependencyIntent(question, context.nodes || [])
  const previousRecords = Array.isArray(options.previousEvidenceRecords) ? options.previousEvidenceRecords : []
  const historyEntries = Array.isArray(options.conversationHistory?.entries)
    ? options.conversationHistory.entries
    : (Array.isArray(options.conversationHistory) ? options.conversationHistory : [])
  const followUp = resolveFollowUpReference({
    question,
    historyEntries,
    previousRecords,
    nodes: context.nodes || [],
    projectId: context.projectId || context.run?.projectId || null,
    runId: context.run?.id || null,
  })
  const effectiveIntent = {
    ...intent,
    targetPath: followUp.path || intent.targetPath,
    direction: followUp.direction !== 'unknown' ? followUp.direction : intent.direction,
    verified: Boolean(followUp.path || intent.targetPath) && (followUp.direction !== 'unknown' || intent.direction !== 'unknown'),
  }
  result.intent = effectiveIntent
  result.targetedPath = effectiveIntent.targetPath
  result.followUpResolution = {
    source: followUp.source,
    path: followUp.path,
    ambiguous: followUp.ambiguous,
    candidates: followUp.candidates,
    reusedEvidenceId: followUp.reuseRecord?.id || null,
  }
  result.answerContext = {
    scope: assembled.meta?.scope,
    omissions: assembled.meta?.omissions || [],
    sourceAvailable: assembled.meta?.sourceAvailable || false,
    analysisRunId: context.run?.id || null,
  }

  if (followUp.ambiguous) {
    result.status = 'needs_clarification'
    result.executionMode = 'clarification'
    result.deterministicAnswer = `Do you mean ${followUp.candidates.slice(0, 3).map((path) => `\`${path}\``).join(' or ')}?`
    result.executionSummary = 'Clarification required before executing a repository tool.'
    return result
  }

  if (followUp.needsIntentClarification && followUp.path) {
    result.status = 'needs_clarification'
    result.executionMode = 'clarification'
    result.deterministicAnswer = `What would you like to know about \`${followUp.path}\` — its imports, dependents, or impact?`
    result.executionSummary = 'Clarification required before selecting a repository operation.'
    return result
  }

  if (followUp.reuseRecord) {
    const relevant = [followUp.reuseRecord]
    result.executionMode = 'evidence_followup'
    result.planningDiagnostics = {
      modeAttempted: 'none',
      modeCompleted: 'deterministic_exact',
      fallbackReason: null,
      nativeToolCallsVerified: false,
    }
    result.evidenceRecords = relevant
    result.evidenceText = renderEvidenceForPrompt(relevant)
    result.deterministicAnswer = answerFollowUpFromEvidence(question, relevant, {
      direction: effectiveIntent.direction,
      targetPath: effectiveIntent.targetPath,
    })
    result.executionSummary = `Answered from 1 existing evidence record (${followUp.reuseRecord.tool}); no tool re-execution.`
    return result
  }

  if (followUp.isTransform && (followUp.transformRecords?.length || followUp.previousAssistant)) {
    const relevant = (followUp.transformRecords || []).slice(0, 3)
    const facts = collectEvidenceFacts(relevant)
    result.evidenceRecords = relevant
    result.evidenceText = renderEvidenceForPrompt(relevant) || assembled.evidenceText
    if (facts.hasDependencyFacts || relevant.some((record) => record.status === 'valid_empty' && record.targetPath)) {
      result.executionMode = 'evidence_followup'
      result.planningDiagnostics = {
        modeAttempted: 'none',
        modeCompleted: 'deterministic_exact',
        fallbackReason: null,
        nativeToolCallsVerified: false,
      }
      result.deterministicAnswer = answerFollowUpFromEvidence(question, relevant, {
        direction: effectiveIntent.direction,
        targetPath: effectiveIntent.targetPath,
        plainLanguage: true,
      })
      result.executionSummary = `Simplified from ${relevant.length} existing evidence record(s); no tool or model re-execution.`
      return result
    }
    result.executionMode = 'evidence_transform'
    result.planningDiagnostics = {
      modeAttempted: 'none',
      modeCompleted: 'evidence_transform',
      fallbackReason: null,
      nativeToolCallsVerified: false,
    }
    result.executionSummary = 'Transforming previous conversation response without repository re-scan.'
    return result
  }

  const complexPattern = /\b(why|how|explain|compare|recommend|review|architecture|refactor|propose|design|trade-?offs?|what if|best)\b/i
  const isSimpleFactual = effectiveIntent.verified
    && ['imports', 'imported_by', 'impact', 'dependents'].includes(effectiveIntent.direction)
    && !complexPattern.test(question)

  let calls = deterministicCalls(effectiveIntent, question)
  let planningNote = ''
  let plannedNative = false
  let planningCalls = isSimpleFactual ? 0 : 1
  if (typeof options.decideTools === 'function' && !isSimpleFactual && !isCancelled(signal)) {
    try {
      const plan = await options.decideTools({
        objective: question,
        tools: listTools(),
        evidenceText: assembled.evidenceText,
        selectedNodeId: selectedNode?.id || null,
        signal,
      })
      result.planningDiagnostics = plan?.diagnostics ? { ...plan.diagnostics, nativeToolCallsVerified: false } : null
      if (plan?.ok && Array.isArray(plan.calls) && plan.calls.length) {
        const normalized = normalizeModelCalls(plan.calls)
        if (normalized.length) {
          calls = normalized
          result.executionMode = plan.mode || 'model_driven'
          plannedNative = plan.mode === 'native_tool_calling'
          planningNote = plan.reason ? `Planner: ${String(plan.reason).slice(0, 160)}` : ''
        } else {
          result.executionMode = 'deterministic_fallback'
          result.planningDiagnostics = {
            ...(result.planningDiagnostics || {}),
            modeCompleted: 'deterministic_fallback',
            fallbackReason: 'invalid_or_unknown_tool_calls',
            nativeToolCallsVerified: false,
          }
        }
      } else {
        result.executionMode = 'deterministic_fallback'
        result.planningDiagnostics = {
          ...(result.planningDiagnostics || {}),
          modeCompleted: 'deterministic_fallback',
          planningStatus: 'failed',
          fallbackReason: plan?.error || plan?.diagnostics?.fallbackReason || 'plan_rejected',
          nativeToolCallsVerified: false,
        }
      }
    } catch (error) {
      result.executionMode = 'deterministic_fallback'
      result.planningDiagnostics = {
        modeAttempted: 'unknown',
        modeCompleted: 'deterministic_fallback',
        planningStatus: 'failed',
        fallbackReason: 'planner_threw',
        error: String(error?.message || error).slice(0, 200),
        nativeToolCallsVerified: false,
      }
      planningNote = `Planner unavailable: ${String(error?.message || error).slice(0, 120)}`
    }
  } else {
    result.executionMode = 'deterministic_exact'
    result.planningDiagnostics = {
      modeAttempted: 'none',
      modeCompleted: 'deterministic_exact',
      fallbackReason: null,
      nativeToolCallsVerified: false,
    }
  }

  const executed = new Set()
  const seen = new Set()
  for (let iteration = 0; iteration < maxIterations; iteration += 1) {
    if (!calls.length || isCancelled(signal) || Date.now() > deadline) break
    const call = calls.shift()
    const signature = `${call.tool}:${JSON.stringify(call.input)}`
    if (seen.has(signature)) continue
    seen.add(signature)

    const definition = getTool(call.tool)
    if (!definition) {
      result.toolRuns.push({ ok: false, tool: call.tool, error: `Unknown tool: ${call.tool}`, at: new Date().toISOString() })
      continue
    }
    const entry = executeTool(call.tool, call.input, context, { nodeIds: context.nodes.map((node) => node.id) })
    entry.input = call.input
    result.toolRuns.push({ ...entry, at: new Date().toISOString() })
    executed.add(call.tool)
    const record = recordFromToolRun(entry, context)
    result.evidenceRecords.push(record)

    if (entry.ok && call.tool === 'get_blast_radius' && entry.output && !entry.output.error) {
      result.artifacts.push(createImpactArtifact(entry.output, refs))
      if (entry.output.ordered?.length) {
        const highlight = executeTool('highlight_nodes', { nodeIds: [entry.output.sourceId, ...entry.output.ordered.map((item) => item.id)] }, context, { nodeIds: context.nodes.map((node) => node.id) })
        highlight.input = { nodeIds: [entry.output.sourceId, ...entry.output.ordered.map((item) => item.id)] }
        if (highlight.ok && isGraphAction(highlight)) {
          result.graphActions.push({ ...highlight.output, auto: intent.direction === 'impact' || /\b(highlight|isolate|show\s+on\s+graph)\b/i.test(question) })
        }
        result.toolRuns.push({ ...highlight, at: new Date().toISOString() })
      }
    }
    if (entry.ok && call.tool === 'get_repository_summary') {
      result.artifacts.push(createRepositorySummaryArtifact(entry.output, refs))
      result.artifacts.push(createFolderStructureArtifact(context.nodes, refs))
    }
    if (entry.ok && isGraphAction(entry)) result.graphActions.push({ ...entry.output, auto: true })

    if (typeof options.decideTools === 'function' && !isSimpleFactual && planningCalls < 2 && iteration === 0 && !isCancelled(signal) && Date.now() < deadline) {
      planningCalls += 1
      try {
        const followUp = await options.decideTools({
          objective: question,
          tools: listTools(),
          evidenceText: `${assembled.evidenceText}\n${renderEvidenceForPrompt(result.evidenceRecords)}`,
          completedTools: [...executed],
          selectedNodeId: selectedNode?.id || null,
          signal,
        })
        const nextCalls = normalizeModelCalls(followUp?.calls)
          .filter((next) => !seen.has(`${next.tool}:${JSON.stringify(next.input)}`))
        if (nextCalls.length) {
          calls = [...calls, ...nextCalls].slice(0, maxIterations)
        }
      } catch {
        planningNote = `${planningNote} Follow-up planning skipped.`.trim()
      }
    }
  }

  if (isCancelled(signal)) {
    result.status = 'cancelled'
    result.executionSummary = 'Cancelled during tool execution.'
    return result
  }

  if (intent.targetPath) result.capabilities.push(repositoryExplorer(context, question))
  if (intent.direction === 'impact' || intent.direction === 'dependents') result.capabilities.push(impactAnalyst(context, intent.targetPath))
  result.capabilities.push(architectureAnalyst(context))
  if (result.graphActions.length) result.capabilities.push(graphOperator(result.graphActions))

  const designRequested = /\b(design|propose architecture|architecture proposal|restructure|layered|feature-based|redesign)\b/i.test(question)
  const codeRequested = /\b(generate|create|write|improve|refactor)\b/i.test(question) && /\b(component|hook|util|service|test|code|module)\b/i.test(question)
  if (designRequested) result.capabilities.push({ capability: 'architecture_designer', status: 'awaiting_provider_output' })
  if (codeRequested) result.capabilities.push({ capability: 'code_generator', status: 'awaiting_provider_output' })

  result.evidenceText = renderEvidenceForPrompt(result.evidenceRecords) || assembled.evidenceText
  result.deterministicAnswer = isSimpleFactual && collectEvidenceFacts(result.evidenceRecords).hasDependencyFacts
    ? formatDependencyAnswer(result.evidenceRecords, {
        direction: effectiveIntent.direction,
        targetPath: effectiveIntent.targetPath,
        question,
      })
    : ''
  const successful = result.toolRuns.filter((run) => run.ok).length
  const failed = result.toolRuns.length - successful
  if (plannedNative) {
    result.planningDiagnostics = {
      ...(result.planningDiagnostics || {}),
      nativeToolCallsVerified: successful > 0,
    }
  }
  result.executionSummary = `${result.executionMode}: ${successful}/${result.toolRuns.length} tool operations completed${failed ? `, ${failed} failed` : ''} in ${Date.now() - startedAt}ms.${planningNote ? ` ${planningNote}` : ''}`
  return result
}
