import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  appendMessage,
  createConversation,
  createWorkflowRun,
  deleteConversation as apiDeleteConversation,
  listArtifacts,
  listConversations,
  listMessages,
  listWorkflowRuns,
  renameConversation as apiRenameConversation,
  saveArtifact,
  updateWorkflowRun,
} from '../services/copilotApi.js'
import { runCopilotTurn } from '../orchestration/copilotOrchestrator.js'
import { runWorkflow, listWorkflowDefinitions, WORKFLOW_DEFINITIONS } from '../workflows/workflows.js'
import { validateArtifact, validateChangeProposal } from '../schemas/validation.js'
import { requestToolPlan } from '../services/agentTransport.js'
import { collectEvidenceFacts, deterministicAnswerFromEvidence } from '../schemas/evidence.js'
import { buildHistoryContext } from '../services/conversationHistory.js'
import { analyzeCodeProposalFromAnswer } from '../services/proposalParser.js'
import { analyzeArchitectureProposalFromAnswer, wantsRawArchitectureJson } from '../services/architectureResponse.js'
import { reviseGraphProposalArtifact } from '../state/artifactFactory.js'
import { COPILOT_OUTPUT_BUDGETS } from '../constants/index.js'
import { classifyOperation } from '../utils/text.js'
import { semanticArtifactId } from '../services/artifactIdentity.js'

function uniqueId(prefix) {
  const value = globalThis.crypto?.randomUUID?.()
    || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}-${value}`
}

function mergeSession(session, patch) {
  return { ...session, ...patch }
}

function mergeById(previous = [], next = []) {
  const map = new Map(previous.map((item) => [item.id, item]))
  for (const item of next) {
    if (item?.id) map.set(item.id, item)
  }
  return [...map.values()].slice(0, 200)
}

export function useCopilotWorkspace({
  session,
  onSessionChange,
  ai,
  apiKey,
  repositoryContext,
  selectedNode,
  selectedModel,
  onApplyGraphAction,
}) {
  const [conversations, setConversations] = useState([])
  const [artifacts, setArtifacts] = useState([])
  const [changeProposals, setChangeProposals] = useState([])
  const [messageMeta, setMessageMeta] = useState({})
  const [toolRuns, setToolRuns] = useState([])
  const [workflowRuns, setWorkflowRuns] = useState([])
  const [persistenceError, setPersistenceError] = useState('')
  const [scope, setScope] = useState(session.contextScope || 'repository')
  const savedIds = useRef(new Set())
  const inflightMessageIds = useRef(new Set())
  const savedArtifactIds = useRef(new Set())
  const turnMetaRef = useRef(new Map())
  const metaByIdRef = useRef({})
  const lastTurnRef = useRef(null)
  const turnSeqRef = useRef(0)
  const conversationRef = useRef(session.conversationId || null)
  const skipHydrateRef = useRef(null)
  const submittingRef = useRef(false)
  const aborter = useRef(null)
  const workflowAborter = useRef(null)
  const workflowStateRef = useRef(new Map())
  const aiRef = useRef(ai)
  const activeArtifactRef = useRef(null)
  const conversationsRef = useRef(conversations)

  useEffect(() => {
    conversationsRef.current = conversations
  }, [conversations])

  useEffect(() => {
    aiRef.current = ai
  }, [ai])

  useEffect(() => {
    activeArtifactRef.current = artifacts.find((item) => item.id === session.activeArtifactId) || null
  }, [artifacts, session.activeArtifactId])

  useEffect(() => {
    conversationRef.current = session.conversationId || null
  }, [session.conversationId])

  const patchSession = useCallback((patch) => {
    onSessionChange?.(mergeSession(session, patch))
  }, [onSessionChange, session])

  const refreshConversations = useCallback(async () => {
    try {
      const list = await listConversations({ projectId: session.projectId || null })
      setConversations(list)
      return list
    } catch (error) {
      setPersistenceError(error?.message || 'Failed to load conversations.')
      return []
    }
  }, [session.projectId])

  useEffect(() => {
    let cancelled = false
    savedArtifactIds.current = new Set()
    async function load() {
      await refreshConversations()
      if (session.conversationId) {
        try {
          const stored = await listMessages(session.conversationId)
          const skipHydrate = skipHydrateRef.current === session.conversationId
          if (skipHydrate) skipHydrateRef.current = null
          if (!cancelled && stored.length) {
            savedIds.current = new Set(stored.map((item) => item.id))
            const storedMeta = Object.fromEntries(stored
              .filter((item) => item.metadata && Object.keys(item.metadata).length)
              .map((item) => [item.id, item.metadata]))
            metaByIdRef.current = { ...metaByIdRef.current, ...storedMeta }
            setMessageMeta((prev) => ({ ...prev, ...storedMeta }))
            if (!skipHydrate) aiRef.current.hydrateMessages?.(stored)
          }
        } catch (error) {
          if (!cancelled) setPersistenceError(error?.message || 'Failed to load conversation messages.')
        }
      }
      try {
        const storedArtifacts = await listArtifacts({ conversationId: session.conversationId || null, projectId: session.projectId || null })
        if (!cancelled) {
          storedArtifacts.forEach((artifact) => savedArtifactIds.current.add(semanticArtifactId(artifact) || artifact.id))
          setArtifacts(mergeById([], storedArtifacts))
        }
      } catch (error) {
        if (!cancelled) setPersistenceError(error?.message || 'Failed to load workspace artifacts.')
      }
      try {
        const storedRuns = await listWorkflowRuns({ conversationId: session.conversationId || null })
        if (!cancelled) {
          setWorkflowRuns((prev) => {
            const activeLocal = prev.filter((item) => (
              (item.conversationId || null) === (session.conversationId || null)
              && item.status === 'running'
              && [...workflowStateRef.current.values()].some((entry) => entry.executionId === item.executionId || entry.persistentId === item.id)
            ))
            return mergeById(storedRuns, activeLocal)
          })
        }
      } catch (error) {
        if (!cancelled) setPersistenceError(error?.message || 'Failed to load workflow runs.')
      }
    }
    load()
    return () => { cancelled = true }
  }, [session.conversationId, session.projectId, refreshConversations])

  useEffect(() => {
    if (ai.loading || !ai.messages.length || !conversationRef.current) return
    const targetConversationId = conversationRef.current
    for (const message of ai.messages) {
      if (!message?.id || !message.content) continue
      if (savedIds.current.has(message.id) || inflightMessageIds.current.has(message.id)) continue
      inflightMessageIds.current.add(message.id)
      const turnMeta = message.turnId ? turnMetaRef.current.get(message.turnId) : null
      const meta = message.role === 'assistant'
        ? (metaByIdRef.current[message.id] || {
            ...(turnMeta || {}),
            ...(message.metadata || {}),
            turnId: message.turnId || turnMeta?.turnId || null,
            model: message.actualModel || message.model || null,
            truncated: Boolean(message.truncated),
          })
        : {}
      appendMessage(targetConversationId, { ...message, metadata: meta })
        .then(() => {
          inflightMessageIds.current.delete(message.id)
          savedIds.current.add(message.id)
        })
        .catch((error) => {
          inflightMessageIds.current.delete(message.id)
          setPersistenceError(`Message save failed${error?.status ? ` (HTTP ${error.status})` : ''}: ${error?.message || 'database error'}`)
        })
    }
  }, [ai.loading, ai.messages])

  const abortActiveOperations = useCallback(() => {
    aborter.current?.abort()
    aborter.current = null
    for (const entry of workflowStateRef.current.values()) {
      if (entry.status === 'running') {
        entry.status = 'cancelled'
        entry.controller.abort()
      }
    }
    workflowAborter.current?.abort()
    workflowAborter.current = null
    ai.cancelRequest()
  }, [ai])

  const newConversation = useCallback(async () => {
    abortActiveOperations()
    turnSeqRef.current += 1
    ai.clearChat()
    savedIds.current = new Set()
    inflightMessageIds.current = new Set()
    savedArtifactIds.current = new Set()
    turnMetaRef.current = new Map()
    metaByIdRef.current = {}
    lastTurnRef.current = null
    setMessageMeta({})
    setArtifacts([])
    setChangeProposals([])
    setToolRuns([])
    setPersistenceError('')
    try {
      const conversation = await createConversation({
        title: 'New conversation',
        projectId: session.projectId || null,
        runId: session.runId || null,
        model: selectedModel,
      })
      skipHydrateRef.current = conversation?.id || null
      patchSession({ conversationId: conversation?.id || null, activeArtifactId: null })
      await refreshConversations()
      return conversation
    } catch (error) {
      setPersistenceError(error?.message || 'Failed to create conversation.')
      return null
    }
  }, [abortActiveOperations, ai, session.projectId, session.runId, selectedModel, patchSession, refreshConversations])

  const openConversation = useCallback(async (conversationId) => {
    abortActiveOperations()
    turnSeqRef.current += 1
    ai.clearChat()
    savedIds.current = new Set()
    inflightMessageIds.current = new Set()
    savedArtifactIds.current = new Set()
    turnMetaRef.current = new Map()
    metaByIdRef.current = {}
    lastTurnRef.current = null
    setMessageMeta({})
    setChangeProposals([])
    setToolRuns([])
    setPersistenceError('')
    patchSession({ conversationId, activeArtifactId: null })
    try {
      const stored = await listMessages(conversationId)
      savedIds.current = new Set(stored.map((item) => item.id))
      setMessageMeta((prev) => ({
        ...prev,
        ...Object.fromEntries(stored.filter((item) => item.metadata && Object.keys(item.metadata).length).map((item) => [item.id, item.metadata])),
      }))
      aiRef.current.hydrateMessages?.(stored)
      const storedArtifacts = await listArtifacts({ conversationId })
      storedArtifacts.forEach((artifact) => savedArtifactIds.current.add(semanticArtifactId(artifact) || artifact.id))
      setArtifacts(mergeById([], storedArtifacts))
      return stored
    } catch (error) {
      setPersistenceError(error?.message || 'Failed to open conversation.')
      return []
    }
  }, [abortActiveOperations, ai, patchSession])

  const renameConversation = useCallback(async (conversationId, title) => {
    try {
      const updated = await apiRenameConversation(conversationId, title)
      await refreshConversations()
      return updated
    } catch (error) {
      setPersistenceError(error?.message || 'Failed to rename conversation.')
      return null
    }
  }, [refreshConversations])

  const removeConversation = useCallback(async (conversationId) => {
    try {
      await apiDeleteConversation(conversationId)
      if (conversationRef.current === conversationId) {
        abortActiveOperations()
        ai.clearChat()
        lastTurnRef.current = null
        patchSession({ conversationId: null, activeArtifactId: null })
      }
      await refreshConversations()
    } catch (error) {
      setPersistenceError(error?.message || 'Failed to delete conversation.')
    }
  }, [abortActiveOperations, ai, patchSession, refreshConversations])

  const persistArtifacts = useCallback(async (list = [], refs = {}) => {
    const stored = []
    for (const artifact of list) {
      if (!validateArtifact(artifact)) continue
      const candidate = { ...artifact, ...refs }
      const identity = semanticArtifactId(candidate) || candidate.id
      if (savedArtifactIds.current.has(identity)) continue
      savedArtifactIds.current.add(identity)
      try {
        const saved = await saveArtifact({ ...candidate, id: identity })
        stored.push(saved)
      } catch (error) {
        savedArtifactIds.current.delete(identity)
        setPersistenceError(error?.message || `Failed to save artifact "${candidate.title || identity}".`)
      }
    }
    if (stored.length) setArtifacts((prev) => mergeById(prev, stored))
    return stored
  }, [])

  const decideTools = useCallback(async ({ objective, tools, evidenceText, selectedNodeId, signal }) => {
    if (ai.providerLimit && (!ai.providerLimit.resetAt || ai.providerLimit.resetAt > Date.now())) {
      return { ok: false, error: 'rate-limit', diagnostics: { fallbackReason: 'provider_rate_limited' } }
    }
    return requestToolPlan({
      objective,
      tools,
      evidence: evidenceText,
      nodeId: selectedNodeId,
      apiKey,
      model: selectedModel,
      signal,
      projectId: session.projectId || null,
      runId: session.runId || null,
      maxTokens: 500,
    })
  }, [ai.providerLimit, apiKey, selectedModel, session.projectId, session.runId])

  const executeTurnAttempt = useCallback(async ({
    question,
    conversationId,
    turnId,
    userMessageId,
    reuseUserMessageId = null,
    maxTokens = null,
    reuseOrchestration = null,
  }) => {
    const seq = ++turnSeqRef.current
    const controller = new AbortController()
    aborter.current?.abort()
    aborter.current = controller

    const history = buildHistoryContext(
      ai.messages.filter((message) => message.content && message.id !== reuseUserMessageId),
      { maxMessages: 8 },
    )
    const historyEvidence = ai.messages
      .filter((message) => message.id !== reuseUserMessageId)
      .flatMap((message) => metaByIdRef.current[message.id]?.evidenceRecords || [])

    let orchestration = reuseOrchestration
    if (!orchestration) {
      orchestration = await runCopilotTurn({
        question,
        context: repositoryContext,
        selectedNode,
        signal: controller.signal,
        options: {
          scope,
          conversationId,
          decideTools,
          conversationHistory: history.entries,
          previousEvidenceRecords: historyEvidence,
        },
      })
    }
    if (turnSeqRef.current !== seq || controller.signal.aborted || conversationRef.current !== conversationId) {
      return false
    }

    const baseOrchestrationMeta = {
      turnId,
      toolRuns: orchestration.toolRuns || [],
      capabilities: (orchestration.capabilities || []).map((item) => item.capability),
      executionSummary: orchestration.executionSummary || '',
      executionMode: orchestration.executionMode || 'deterministic',
      planningDiagnostics: orchestration.planningDiagnostics || null,
      graphActions: orchestration.graphActions || [],
      evidenceRecords: orchestration.evidenceRecords || [],
    }
    turnMetaRef.current.set(turnId, baseOrchestrationMeta)
    if (turnMetaRef.current.size > 50) {
      const oldest = turnMetaRef.current.keys().next().value
      if (oldest) turnMetaRef.current.delete(oldest)
    }

    const operation = classifyOperation(question)
    const effectiveMaxTokens = maxTokens || COPILOT_OUTPUT_BUDGETS[operation] || COPILOT_OUTPUT_BUDGETS.conversational

    lastTurnRef.current = {
      turnId,
      userMessageId,
      conversationId,
      question,
      scope,
      selectedNodeId: selectedNode?.id || null,
      runId: session.runId || null,
      operation,
      maxTokens: effectiveMaxTokens,
      orchestration,
      completed: false,
    }

    if (!reuseOrchestration) {
      for (const action of orchestration.graphActions || []) {
        if (action.auto) onApplyGraphAction?.(action)
      }
      await persistArtifacts(orchestration.artifacts || [], {
        conversationId,
        projectId: session.projectId || null,
        runId: session.runId || null,
      })
      const validChanges = (orchestration.changeProposals || []).filter(validateChangeProposal)
      if (validChanges.length) setChangeProposals((prev) => [...validChanges, ...prev].slice(0, 50))
      if (orchestration.toolRuns?.length) setToolRuns((prev) => [...orchestration.toolRuns, ...prev].slice(0, 200))
    }

    const handleAssistantResponse = (answer, responseMeta = {}) => {
      if (turnSeqRef.current !== seq || conversationRef.current !== conversationId) return
      const answerRefs = {
        projectId: session.projectId || null,
        runId: session.runId || null,
        conversationId,
        messageId: responseMeta.id || null,
      }
      const codeAnalysis = analyzeCodeProposalFromAnswer(answer, answerRefs, {
        contextNodes: repositoryContext.nodes || [],
        files: repositoryContext.files || [],
      })
      const codeProposal = codeAnalysis.proposal
      const architectureAnalysis = operation === 'architecture'
        ? analyzeArchitectureProposalFromAnswer(answer, answerRefs, {
            contextNodes: repositoryContext.nodes || [],
            contextEdges: repositoryContext.edges || [],
            evidenceRecords: orchestration.evidenceRecords || [],
            files: repositoryContext.files || [],
            sourceAvailable: Boolean(repositoryContext.files?.length),
          })
        : { status: 'not_requested', reason: null, proposal: null, artifact: null, conversationText: '', semanticRepairs: [], validationWarnings: [] }
      const architecture = architectureAnalysis.proposal
      const architectureFailure = operation === 'architecture' && !architecture
      const responseContent = architecture
        ? (wantsRawArchitectureJson(question) ? answer : architectureAnalysis.conversationText)
        : architectureFailure
          ? [
              'No diagram was created: the model response did not contain a valid architecture proposal.',
              `Validation: ${architectureAnalysis.reason || architectureAnalysis.status}.`,
              responseMeta.actualModel || responseMeta.model ? `Model: \`${responseMeta.actualModel || responseMeta.model}\`.` : '',
              responseMeta.truncated ? 'The response was truncated.' : '',
              'You can retry with another free model or choose a different model in Copilot settings.',
            ].filter(Boolean).join('\n\n')
          : answer
      const architectureNotice = architectureFailure ? 'Architecture generation failed; no diagram was created.' : null
      const activeProposal = activeArtifactRef.current?.type === 'architecture_diagram' ? activeArtifactRef.current : null
      if (architecture && activeProposal) {
        architecture.artifact.id = activeProposal.id
        architecture.artifact.revision = Number(activeProposal.revision || 1) + 1
        architecture.proposal.revision = architecture.artifact.revision
      }
      const generatedArtifacts = architecture ? [architecture.artifact] : []
      const generatedChanges = codeProposal ? [codeProposal] : []
      const codeNotice = (operation === 'code' || operation === 'multi_file') && codeAnalysis.status !== 'successful_generation'
        ? (codeAnalysis.status === 'insufficient_source_evidence'
          ? 'Source file content is unavailable in this snapshot for safe modification; no empty diff was generated.'
          : 'The model did not produce usable code output; no empty diff was created.')
        : null

      const meta = {
        ...baseOrchestrationMeta,
        turnId: responseMeta.turnId || turnId,
        requestId: responseMeta.requestId || null,
        attemptId: responseMeta.attemptId || null,
        model: responseMeta.actualModel || responseMeta.model || null,
        requestedModel: responseMeta.requestedModel || selectedModel,
        truncated: Boolean(responseMeta.truncated),
        ...(generatedArtifacts.length ? { artifactRefs: generatedArtifacts.map((item) => ({ id: item.id, title: item.title })) } : {}),
        ...(generatedChanges.length ? { changeProposalRefs: generatedChanges.map((item) => ({ id: item.id, files: item.files.length })) } : {}),
        ...(codeNotice ? { codeProposalStatus: codeAnalysis.status, codeProposalReason: codeAnalysis.reason, codeProposalNotice: codeNotice } : {}),
        ...(operation === 'architecture' ? {
          architectureProposalStatus: architectureAnalysis.status,
          architectureProposalReason: architectureAnalysis.reason,
          architectureSemanticRepairs: architectureAnalysis.semanticRepairs || [],
          architectureValidationWarnings: architectureAnalysis.validationWarnings || [],
        } : {}),
        ...(architectureNotice ? { architectureNotice } : {}),
      }
      turnMetaRef.current.set(turnId, meta)
      if (responseMeta.id) {
        metaByIdRef.current[responseMeta.id] = meta
        setMessageMeta((prev) => ({ ...prev, [responseMeta.id]: meta }))
      }
      if (generatedChanges.length) setChangeProposals((prev) => [...generatedChanges, ...prev].slice(0, 50))
      if (generatedArtifacts.length) {
        if (activeProposal) savedArtifactIds.current.delete(activeProposal.id)
        persistArtifacts(generatedArtifacts, answerRefs).then((saved) => {
          if (saved[0]?.id && conversationRef.current === conversationId) {
            patchSession({ activeArtifactId: saved[0].id, view: 'split' })
          }
        })
      }
      return { content: responseContent }
    }

    let outcome = null
    if (orchestration.deterministicAnswer && (
      orchestration.executionMode === 'evidence_followup'
      || orchestration.executionMode === 'deterministic_exact'
      || orchestration.status === 'needs_clarification'
    )) {
      outcome = await ai.provideAnswer(question, orchestration.deterministicAnswer, {
        context: repositoryContext,
        turnId,
        userMessageId,
        reuseUserMessageId,
        warning: orchestration.status === 'needs_clarification' ? 'Clarification needed.' : '',
        onAssistantResponse: handleAssistantResponse,
      })
    } else {
      const facts = collectEvidenceFacts(orchestration.evidenceRecords)
      const hasAuthoritativeFacts = facts.hasDependencyFacts || orchestration.evidenceRecords.some((record) => record.status === 'valid_empty' && record.targetPath)
      if (/canonical paths only/i.test(question) && hasAuthoritativeFacts) {
        const deterministicAnswer = deterministicAnswerFromEvidence(orchestration.evidenceRecords, question)
        outcome = await ai.provideAnswer(question, deterministicAnswer, {
          context: repositoryContext,
          turnId,
          userMessageId,
          reuseUserMessageId,
          warning: '',
          onAssistantResponse: handleAssistantResponse,
        })
      } else {
        outcome = await ai.sendMessage(question, apiKey, {
          ...repositoryContext,
          history,
          evidenceRecords: orchestration.evidenceRecords,
          conversationId,
        }, {
          turnId,
          userMessageId,
          reuseUserMessageId,
          operation,
          maxTokens: effectiveMaxTokens,
          evidenceRecords: orchestration.evidenceRecords,
          onAssistantResponse: handleAssistantResponse,
        })
      }
    }

    if (aborter.current === controller) aborter.current = null
    if (lastTurnRef.current?.turnId === turnId && outcome?.ok) {
      lastTurnRef.current.completed = true
    }
    return Boolean(outcome?.ok)
  }, [ai, apiKey, session.projectId, session.runId, selectedModel, repositoryContext, selectedNode, scope, decideTools, onApplyGraphAction, persistArtifacts, patchSession])

  const submit = useCallback(async (question) => {
    const text = String(question || '').trim()
    if (!text || submittingRef.current || ai.loading) return false
    submittingRef.current = true
    setPersistenceError('')
    try {
    let conversationId = conversationRef.current
    if (!conversationId) {
      try {
        const conversation = await createConversation({
          title: text.slice(0, 80),
          projectId: session.projectId || null,
          runId: session.runId || null,
          model: selectedModel,
        })
        conversationId = conversation?.id || null
        conversationRef.current = conversationId
        skipHydrateRef.current = conversationId
        patchSession({ conversationId })
        await refreshConversations()
      } catch (error) {
        setPersistenceError(error?.message || 'Failed to create conversation.')
        return false
      }
    } else if (ai.messages.length === 0) {
      const current = conversationsRef.current.find((item) => item.id === conversationId)
      if (current && (!current.title || current.title === 'New conversation')) {
        renameConversation(conversationId, text.slice(0, 80))
      }
    }
    return await executeTurnAttempt({
      question: text,
      conversationId,
      turnId: uniqueId('turn'),
      userMessageId: uniqueId('u'),
    })
    } finally {
      submittingRef.current = false
    }
  }, [ai.loading, session.projectId, session.runId, selectedModel, patchSession, refreshConversations, executeTurnAttempt])

  const retry = useCallback(async () => {
    if (ai.loading || submittingRef.current || ai.providerLimit) return false
    submittingRef.current = true
    try {
    const previous = lastTurnRef.current
    if (!previous || previous.conversationId !== conversationRef.current) {
      return ai.retry?.() || false
    }
    setPersistenceError('')
    const sameContext = previous.scope === scope
      && (previous.selectedNodeId || null) === (selectedNode?.id || null)
      && (previous.runId || null) === (session.runId || null)
    const hasReusableEvidence = Array.isArray(previous.orchestration?.evidenceRecords)
      && previous.orchestration.evidenceRecords.length > 0
    return executeTurnAttempt({
      question: previous.question,
      conversationId: previous.conversationId,
      turnId: previous.turnId,
      userMessageId: previous.userMessageId,
      reuseUserMessageId: previous.userMessageId,
      maxTokens: Math.min(COPILOT_OUTPUT_BUDGETS.multi_file, (previous.maxTokens || 800) * 2),
      reuseOrchestration: sameContext && hasReusableEvidence ? previous.orchestration : null,
    })
    } finally {
      submittingRef.current = false
    }
  }, [ai, scope, selectedNode?.id, session.runId, executeTurnAttempt])

  const stop = useCallback(() => {
    turnSeqRef.current += 1
    aborter.current?.abort()
    aborter.current = null
    for (const entry of workflowStateRef.current.values()) {
      if (entry.status === 'running') {
        entry.status = 'cancelled'
        entry.controller.abort()
      }
    }
    workflowAborter.current?.abort()
    workflowAborter.current = null
    ai.cancelRequest()
  }, [ai])

  const openArtifact = useCallback((artifactId) => {
    patchSession({ activeArtifactId: artifactId })
  }, [patchSession])

  const reviseActiveProposal = useCallback(async (patch = {}) => {
    const current = activeArtifactRef.current
    const revised = reviseGraphProposalArtifact(current, patch)
    if (!revised) return null
    savedArtifactIds.current.delete(revised.id)
    const saved = await persistArtifacts([revised], {
      conversationId: current.conversationId || conversationRef.current,
      projectId: current.projectId || session.projectId || null,
      runId: current.runId || session.runId || null,
    })
    if (saved[0]) patchSession({ activeArtifactId: saved[0].id })
    return saved[0] || revised
  }, [persistArtifacts, patchSession, session.projectId, session.runId])

  const discardChangeProposal = useCallback((proposalId) => {
    setChangeProposals((prev) => prev.filter((proposal) => proposal.id !== proposalId))
  }, [])

  const runCopilotWorkflow = useCallback(async (key, inputs = {}, { workflowRunner = null } = {}) => {
    const refs = {
      projectId: session.projectId || null,
      runId: session.runId || null,
      conversationId: conversationRef.current || null,
    }
    const executionId = uniqueId('wf-exec')
    const controller = new AbortController()
    const title = WORKFLOW_DEFINITIONS[key]?.title || key
    const entry = {
      executionId,
      persistentId: null,
      conversationId: refs.conversationId,
      controller,
      status: 'running',
      finished: false,
    }
    workflowStateRef.current.set(executionId, entry)
    workflowAborter.current = controller

    const optimisticRun = {
      id: executionId,
      executionId,
      persistentId: null,
      key,
      title,
      status: 'running',
      currentStep: 'initializing',
      steps: [],
      completedSteps: [],
      conversationId: refs.conversationId,
      projectId: refs.projectId,
      runId: refs.runId,
      createdAt: new Date().toISOString(),
    }
    setWorkflowRuns((prev) => mergeById(prev, [optimisticRun]).slice(0, 50))

    let stored = null
    try {
      stored = await createWorkflowRun({ key, title, status: 'running', currentStep: 'initializing', ...refs })
    } catch (error) {
      entry.status = 'failed'
      entry.finished = true
      workflowStateRef.current.delete(executionId)
      if (workflowAborter.current === controller) workflowAborter.current = null
      setPersistenceError(error?.message || 'Failed to start workflow run.')
      setWorkflowRuns((prev) => prev.map((r) => (r.id === executionId ? { ...r, status: 'failed', currentStep: null, error: error?.message || 'Initialization failed.' } : r)))
      return { id: executionId, executionId, status: 'failed', error: error?.message || 'Initialization failed.' }
    }

    entry.persistentId = stored.id
    const cancelledDuringInit = entry.status === 'cancelled' || controller.signal.aborted || conversationRef.current !== refs.conversationId
    if (cancelledDuringInit) {
      const cancelledCard = {
        ...stored,
        id: stored.id,
        executionId,
        status: 'cancelled',
        currentStep: null,
        steps: [],
        completedSteps: [],
        error: 'Cancelled by user.',
      }
      try {
        await updateWorkflowRun(stored.id, {
          status: 'cancelled',
          currentStep: null,
          result: { steps: [], completedSteps: [], error: 'Cancelled by user.' },
        })
      } catch (error) {
        setPersistenceError(error?.message || 'Failed to persist cancelled workflow status.')
      }
      if (conversationRef.current === refs.conversationId) {
        setWorkflowRuns((prev) => mergeById(prev.filter((r) => r.id !== executionId && r.executionId !== executionId), [cancelledCard]).slice(0, 50))
      }
      entry.finished = true
      workflowStateRef.current.delete(executionId)
      if (workflowAborter.current === controller) workflowAborter.current = null
      return cancelledCard
    }

    setWorkflowRuns((prev) => mergeById(prev.filter((r) => r.id !== executionId && r.executionId !== executionId), [{ ...stored, executionId, status: 'running' }]).slice(0, 50))

    const result = await (workflowRunner
      ? workflowRunner(key, repositoryContext, { inputs, refs, signal: controller.signal })
      : runWorkflow(key, repositoryContext, { inputs, refs, signal: controller.signal }))

    const cancelled = entry.status === 'cancelled' || controller.signal.aborted || result?.status === 'cancelled'
    const finalStatus = cancelled ? 'cancelled' : (result?.status || 'completed')
    const finalError = cancelled ? 'Cancelled by user.' : (result?.error || null)
    const { id: clientRunId, ...resultFields } = result || {}
    const terminalRun = {
      ...stored,
      ...resultFields,
      id: stored.id,
      executionId,
      clientRunId: clientRunId || null,
      status: finalStatus,
      currentStep: finalStatus === 'cancelled' ? null : (result?.currentStep || null),
      error: finalError,
    }

    try {
      await updateWorkflowRun(stored.id, {
        status: finalStatus,
        currentStep: terminalRun.currentStep,
        result: {
          ...(result?.result || {}),
          steps: result?.steps || [],
          completedSteps: result?.completedSteps || [],
          error: finalError,
        },
      })
    } catch (error) {
      setPersistenceError(error?.message || 'Failed to update workflow status.')
    }

    if (conversationRef.current === refs.conversationId) {
      setWorkflowRuns((prev) => mergeById(prev.filter((r) => r.id !== executionId && r.executionId !== executionId), [terminalRun]).slice(0, 50))
      if (!cancelled) {
        await persistArtifacts(result?.artifacts || [], { conversationId: refs.conversationId, projectId: refs.projectId, runId: refs.runId })
        for (const action of result?.graphActions || []) onApplyGraphAction?.(action)
      }
    }

    entry.finished = true
    workflowStateRef.current.delete(executionId)
    if (workflowAborter.current === controller) workflowAborter.current = null
    return terminalRun
  }, [repositoryContext, session.projectId, session.runId, onApplyGraphAction, persistArtifacts])

  const cancelWorkflow = useCallback((runId = null) => {
    let entry = runId ? workflowStateRef.current.get(runId) : null
    if (!entry && runId) {
      entry = [...workflowStateRef.current.values()].find((item) => item.persistentId === runId || item.executionId === runId) || null
    }
    if (!entry) {
      entry = [...workflowStateRef.current.values()].find((item) => item.status === 'running') || null
    }
    if (!entry || entry.status !== 'running' || entry.finished) {
      const matched = runId ? workflowRuns.find((run) => run.id === runId || run.executionId === runId) : null
      return {
        accepted: false,
        reason: matched ? 'already_completed' : 'not_running',
        status: matched?.status || 'idle',
      }
    }
    entry.status = 'cancelled'
    entry.controller.abort()
    const targetIds = new Set([entry.executionId, entry.persistentId].filter(Boolean))
    setWorkflowRuns((prev) => prev.map((run) => (
      targetIds.has(run.id) || targetIds.has(run.executionId)
        ? { ...run, status: 'cancelled', currentStep: null, error: 'Cancellation requested.' }
        : run
    )))
    if (workflowAborter.current === entry.controller) workflowAborter.current = null
    return {
      accepted: true,
      phase: entry.persistentId ? 'executing' : 'initializing',
      executionId: entry.executionId,
      persistentId: entry.persistentId,
    }
  }, [workflowRuns])

  return useMemo(() => ({
    conversations,
    artifacts,
    changeProposals,
    messageMeta,
    toolRuns,
    workflowRuns,
    persistenceError,
    clearPersistenceError: () => setPersistenceError(''),
    workflowDefinitions: listWorkflowDefinitions(),
    scope,
    setScope: (next) => { setScope(next); patchSession({ contextScope: next }) },
    newConversation,
    openConversation,
    renameConversation,
    deleteConversation: removeConversation,
    submit,
    retry,
    stop,
    openArtifact,
    reviseActiveProposal,
    discardChangeProposal,
    runCopilotWorkflow,
    cancelWorkflow,
    activeArtifact: artifacts.find((item) => item.id === session.activeArtifactId) || null,
  }), [conversations, artifacts, changeProposals, messageMeta, toolRuns, workflowRuns, persistenceError, scope, newConversation, openConversation, renameConversation, removeConversation, submit, retry, stop, openArtifact, reviseActiveProposal, discardChangeProposal, runCopilotWorkflow, cancelWorkflow, patchSession, session.activeArtifactId])
}
