import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { useAIExplain } from '../../hooks/useAIExplain.js'
import { useCopilotWorkspace } from './hooks/useCopilotWorkspace.js'
import { analyzeCodeProposalFromAnswer, parseArchitectureProposalFromAnswer, parseCodeProposalFromAnswer } from './services/proposalParser.js'
import { requestToolPlan } from './services/agentTransport.js'
import {
  clearUnavailableModels,
  getAvailableModels,
  isModelAvailable,
  OPENROUTER_MODELS,
  refreshAvailableModels,
  seedModelCatalogForTest,
} from '../../utils/aiProvider.js'
import { WORKFLOW_DEFINITIONS, runWorkflow } from './workflows/workflows.js'
import { validateToolCall } from './schemas/validation.js'
import { getTool } from './tools/toolRegistry.js'
import FolderGraphCanvas from '../../components/GraphCanvas/FolderGraphCanvas.jsx'
import { runCopilotTurn } from './orchestration/copilotOrchestrator.js'
import { resolveFollowUpReference } from './services/followUpContext.js'
import { exportArtifact, artifactExportTarget } from './components/artifacts/artifactExport.js'
import MessageRenderer from './components/conversation/MessageRenderer.jsx'
import ConversationView from './components/conversation/ConversationView.jsx'
import { render } from '@testing-library/react'

const fixtureContext = {
  projectId: 'proj-1',
  run: { id: 'run-1', projectId: 'proj-1' },
  nodes: [
    { id: 'src/config.js', data: { label: 'config.js', imports: [], importedBy: ['src/api/users.js'] } },
    { id: 'src/api/users.js', data: { label: 'users.js', imports: ['src/config.js'], importedBy: ['src/hooks/useUsers.js'] } },
    { id: 'src/hooks/useUsers.js', data: { label: 'useUsers.js', imports: ['src/api/users.js'], importedBy: [] } },
  ],
  edges: [
    { id: 'e1', source: 'src/api/users.js', target: 'src/config.js' },
    { id: 'e2', source: 'src/hooks/useUsers.js', target: 'src/api/users.js' },
  ],
  depMap: {
    'src/api/users.js': ['src/config.js'],
    'src/hooks/useUsers.js': ['src/api/users.js'],
  },
  stats: { totalFiles: 3 },
  cyclicEdges: [],
  issues: [],
  files: [
    {
      path: 'src/api/users.js',
      content: "import { API_URL } from '../config.js'\nexport async function fetchUsers() {\n  return fetch(API_URL).then((r) => r.json())\n}\n",
    },
  ],
}

afterEach(() => {
  vi.restoreAllMocks()
  clearUnavailableModels()
})

describe('Phase 1 & 2: Message identity, retry lifecycle, metadata ownership, and persistence errors', () => {
  it('generates globally unique message IDs across remounts and avoids duplicate user messages on retry', async () => {
    let callCount = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const target = String(url)
      if (target.startsWith('https://openrouter.ai/api/v1/chat/completions')) {
        callCount += 1
        if (callCount <= 3) {
          return new Response(JSON.stringify({
            model: 'provider/reasoning-model',
            choices: [{ message: { content: '', reasoning_content: 'secret chain of thought' }, finish_reason: 'stop' }],
            usage: { total_tokens: 40, completion_tokens_details: { reasoning_tokens: 30 } },
          }), { status: 200, headers: { 'content-type': 'application/json' } })
        }
        return new Response(JSON.stringify({
          model: 'provider/final-model',
          choices: [{ message: { content: 'Confirmed answer for `src/api/users.js`.' }, finish_reason: 'stop' }],
          usage: { total_tokens: 55 },
        }), { status: 200, headers: { 'content-type': 'application/json' } })
      }
      return new Response('{}', { status: 500 })
    })

    const hookA = renderHook(() => useAIExplain(OPENROUTER_MODELS[0]))
    await act(async () => {
      await hookA.result.current.sendMessage('Inspect src/api/users.js', 'sk-or-synthetic1234567890', fixtureContext)
    })
    expect(hookA.result.current.error).toContain('reasoning')
    expect(hookA.result.current.messages).toHaveLength(1)
    const firstUserMsg = hookA.result.current.messages[0]

    await act(async () => {
      await hookA.result.current.retry()
    })
    expect(hookA.result.current.messages).toHaveLength(2)
    expect(hookA.result.current.messages[0].id).toBe(firstUserMsg.id)
    expect(hookA.result.current.messages[1].turnId).toBe(firstUserMsg.turnId)

    const hookB = renderHook(() => useAIExplain(OPENROUTER_MODELS[0]))
    await act(async () => {
      await hookB.result.current.provideAnswer('What does src/api/users.js import?', 'src/config.js', { context: fixtureContext })
    })
    expect(hookB.result.current.messages[1].id).not.toBe(hookA.result.current.messages[1].id)
    expect(hookB.result.current.messages[1].id).not.toBe('a-1')
  })

  it('surfaces HTTP 500 persistence failures loudly and preserves tool/graph metadata across Copilot retry', async () => {
    const persistedPosts = []
    let failMessages = false
    let plannerCalls = 0
    let llmCalls = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init = {}) => {
      const target = String(url)
      if (target === 'https://openrouter.ai/api/v1/chat/completions') {
        const body = JSON.parse(init.body)
        const isPlanner = String(body.messages?.[0]?.content || '').includes('tool planner')
        if (isPlanner) {
          plannerCalls += 1
          return new Response(JSON.stringify({
            model: 'provider/planner',
            choices: [{ message: { content: JSON.stringify({ calls: [{ tool: 'get_blast_radius', input: { path: 'src/config.js' } }], reason: 'impact' }) }, finish_reason: 'stop' }],
          }), { status: 200, headers: { 'content-type': 'application/json' } })
        }
        llmCalls += 1
        if (llmCalls <= 3) {
          return new Response(JSON.stringify({
            model: 'provider/r',
            choices: [{ message: { content: '', reasoning: 'only reasoning' }, finish_reason: 'stop' }],
          }), { status: 200, headers: { 'content-type': 'application/json' } })
        }
        return new Response(JSON.stringify({
          model: 'provider/ok',
          choices: [{ message: { content: 'Blast radius covers `src/api/users.js` (depth 1) and `src/hooks/useUsers.js` (depth 2).' }, finish_reason: 'stop' }],
        }), { status: 200, headers: { 'content-type': 'application/json' } })
      }
      if (target === '/api/copilot/conversations' && init.method === 'POST') {
        return new Response(JSON.stringify({ conversation: { id: 'conv-test-1', title: 'Impact', updatedAt: new Date().toISOString() } }), { status: 201 })
      }
      if (target.includes('/messages') && init.method === 'POST') {
        const payload = JSON.parse(init.body)
        persistedPosts.push(payload)
        if (failMessages) {
          return new Response(JSON.stringify({ error: { message: 'Injected persistence error' } }), { status: 500 })
        }
        return new Response(JSON.stringify({ message: payload }), { status: 201 })
      }
      return new Response(JSON.stringify({ conversations: [], artifacts: [], workflowRuns: [], messages: [] }), { status: 200 })
    })

    const { result } = renderHook(() => {
      const [session, setSession] = React.useState({ id: 'copilot-1', projectId: 'proj-1', runId: 'run-1', conversationId: null, contextScope: 'repository', view: 'split' })
      const ai = useAIExplain(OPENROUTER_MODELS[0])
      const ws = useCopilotWorkspace({
        session,
        onSessionChange: setSession,
        ai,
        apiKey: 'sk-or-synthetic1234567890',
        repositoryContext: fixtureContext,
        selectedNode: null,
        selectedModel: OPENROUTER_MODELS[0],
        onApplyGraphAction: vi.fn(),
      })
      return { ai, ws }
    })

    failMessages = true
    await act(async () => {
      await result.current.ws.submit('What breaks if src/config.js changes?')
    })
    await waitFor(() => expect(result.current.ws.persistenceError).toContain('Injected persistence error'))

    failMessages = false
    const plannerBeforeRetry = plannerCalls
    await act(async () => {
      await result.current.ws.retry()
    })

    await waitFor(() => {
      const assistantSaved = persistedPosts.filter((p) => p.role === 'assistant')
      expect(assistantSaved.length).toBeGreaterThanOrEqual(1)
    })
    // Evidence was reused on retry instead of re-invoking planner
    expect(plannerCalls).toBe(plannerBeforeRetry)
    const assistantMsg = result.current.ai.messages.find((m) => m.role === 'assistant')
    const meta = result.current.ws.messageMeta[assistantMsg.id]
    expect(meta.toolRuns.length).toBeGreaterThanOrEqual(1)
    expect(meta.graphActions.length).toBeGreaterThanOrEqual(1)
    const userPosts = persistedPosts.filter((p) => p.role === 'user')
    userPosts.forEach((u) => expect(Object.keys(u.metadata)).toHaveLength(0))
  })
})

describe('Phase 3 & 4: Architecture & Code proposal normalization and validation', () => {
  it('parses string and object architecture nodes and marks existing vs proposed', () => {
    const raw = JSON.stringify({
      title: 'Layered architecture',
      proposedNodes: [
        'src/api/users.js',
        { id: 'src/domain/userService.js', label: 'userService.js' },
      ],
      proposedEdges: [
        { source: 'src/domain/userService.js', target: 'src/api/users.js', kind: 'uses' },
      ],
    })
    const parsed = parseArchitectureProposalFromAnswer(raw, { conversationId: 'c1' }, { contextNodes: fixtureContext.nodes })
    expect(parsed).not.toBeNull()
    expect(parsed.proposal.proposedNodes).toHaveLength(2)
    expect(parsed.proposal.proposedNodes[0].status).toBe('existing')
    expect(parsed.proposal.proposedNodes[1].status).toBe('proposed')
    expect(parsed.proposal.proposedEdges).toEqual([
      { source: 'src/domain/userService.js', target: 'src/api/users.js', kind: 'uses', description: '' },
    ])
    expect(parsed.artifact.type).toBe('architecture_diagram')
  })

  it('rejects refusal-only or source-unavailable existing modifications and supports proposedCode with sourceAvailable', () => {
    const refusal = analyzeCodeProposalFromAnswer(JSON.stringify({
      files: [{
        canonicalPath: 'src/api/users.js',
        operation: 'modify',
        proposedCode: '/* Not answerable */',
        explanation: 'source_available=false',
      }],
    }), {}, { contextNodes: fixtureContext.nodes, files: [] })
    expect(refusal.proposal).toBeNull()
    expect(refusal.status).toBe('insufficient_source_evidence')

    const validMod = analyzeCodeProposalFromAnswer(JSON.stringify({
      files: [{
        canonicalPath: 'src/api/users.js',
        operation: 'modify',
        proposedCode: "import { API_URL } from '../config.js'\nexport async function fetchUsers() {\n  const res = await fetch(API_URL)\n  if (!res.ok) throw new Error('HTTP ' + res.status)\n  return res.json()\n}\n",
        requiredImports: ['../config.js'],
      }],
      assumptions: ['API_URL resolves to JSON endpoint'],
    }), {}, { contextNodes: fixtureContext.nodes, files: fixtureContext.files })
    expect(validMod.status).toBe('successful_generation')
    expect(validMod.proposal.files[0].diff.added).toBeGreaterThan(0)
    expect(validMod.proposal.files[0].originalIdentity).toMatch(/^src-/)
    expect(validMod.proposal.files[0].requiredImports).toContain('../config.js')

    const newFile = parseCodeProposalFromAnswer(JSON.stringify({
      files: [{
        canonicalPath: 'src/hooks/useUserQuery.js',
        operation: 'createHook',
        proposed: 'export function useUserQuery() { return null }\n',
      }],
    }), {}, { contextNodes: fixtureContext.nodes, files: [] })
    expect(newFile).not.toBeNull()
    expect(newFile.files[0].operation).toBe('add')
    expect(newFile.files[0].proposalCategory).toBe('new_file_generation')
  })
})

describe('Phase 5: Model availability catalog and sanitized error metadata', () => {
  it('caches live catalog capabilities and preserves sanitized error.meta on failed planning', async () => {
    const fetchImpl = vi.fn(async (url) => {
      if (String(url).includes('/api/v1/models')) {
        return new Response(JSON.stringify({
          data: [
            { id: 'vendor/tool-model:free', pricing: { prompt: '0', completion: '0' }, supported_parameters: ['tools', 'response_format'], architecture: { output_modalities: ['text'] } },
            { id: 'vendor/paid-model', pricing: { prompt: '0.01', completion: '0.02' }, supported_parameters: ['tools'] },
          ],
        }), { status: 200 })
      }
      return new Response(JSON.stringify({
        error: { message: 'No endpoints found', code: 404 },
      }), { status: 404 })
    })

    const catalog = await refreshAvailableModels({ fetchImpl, force: true })
    expect(catalog.models).toContain('vendor/tool-model:free')
    expect(catalog.models).not.toContain('vendor/paid-model')

    seedModelCatalogForTest([
      { id: 'vendor/removed:free', supported_parameters: ['tools', 'response_format'] },
    ])
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({
      error: { message: 'Model not found', code: 404 },
    }), { status: 404 }))

    const failed404 = await requestToolPlan({
      objective: 'Test 404 model',
      apiKey: 'sk-or-synthetic1234567890',
      model: 'vendor/removed:free',
    })
    expect(failed404.ok).toBe(false)
    expect(failed404.diagnostics.actualModel).toBe('vendor/removed:free')
    expect(failed404.diagnostics.status).toBe(404)
    expect(isModelAvailable('vendor/removed:free')).toBe(false)
    expect(getAvailableModels()).not.toContain('vendor/removed:free')

    seedModelCatalogForTest([
      { id: 'vendor/reasoning:free', supported_parameters: ['reasoning'] },
    ])
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({
      model: 'vendor/reasoning-actual:free',
      choices: [{ message: { content: '', reasoning_content: 'private-reasoning-never-expose' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150, completion_tokens_details: { reasoning_tokens: 50 } },
    }), { status: 200 }))

    const failedReasoning = await requestToolPlan({
      objective: 'Test reasoning diagnostics',
      apiKey: 'sk-or-synthetic1234567890',
      model: 'vendor/reasoning:free',
    })
    expect(failedReasoning.ok).toBe(false)
    expect(failedReasoning.diagnostics.actualModel).toBe('vendor/reasoning-actual:free')
    expect(failedReasoning.diagnostics.reasoningLength).toBeGreaterThan(0)
    expect(failedReasoning.diagnostics.usage.total_tokens).toBe(150)
    expect(JSON.stringify(failedReasoning)).not.toContain('private-reasoning-never-expose')
  })
})

describe('Phase 6: Workflow cancellation race safety & tool limits', () => {
  it('validates all workflow list_repository_files steps stay within schema limit 100 and cancels during initialization without executing steps', async () => {
    const listTool = getTool('list_repository_files')
    for (const def of Object.values(WORKFLOW_DEFINITIONS)) {
      for (const step of def.steps) {
        if (step.tool === 'list_repository_files') {
          expect(validateToolCall(listTool, { ...step.input }).valid).toBe(true)
        }
      }
    }

    let resolveCreateRun
    const stepRunner = vi.fn(async () => ({ id: 'step-1', tool: 'get_repository_summary', status: 'completed' }))
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init = {}) => {
      if (String(url) === '/api/copilot/workflow-runs' && init.method === 'POST') {
        return new Promise((resolve) => {
          resolveCreateRun = () => resolve(new Response(JSON.stringify({
            workflowRun: { id: 'db-wf-uuid-123', key: 'repository_onboarding', title: 'Repository onboarding', status: 'running' },
          }), { status: 201 }))
        })
      }
      if (String(url).includes('/api/copilot/workflow-runs/') && init.method === 'PATCH') {
        return new Response(JSON.stringify({
          workflowRun: { id: 'db-wf-uuid-123', ...JSON.parse(init.body) },
        }), { status: 200 })
      }
      return new Response(JSON.stringify({ conversations: [], artifacts: [], workflowRuns: [], messages: [] }), { status: 200 })
    })

    const { result } = renderHook(() => {
      const [session, setSession] = React.useState({ id: 'copilot-1', projectId: 'proj-1', runId: 'run-1', conversationId: 'conv-1', view: 'chat' })
      const ai = useAIExplain(OPENROUTER_MODELS[0])
      return useCopilotWorkspace({
        session,
        onSessionChange: setSession,
        ai,
        apiKey: '',
        repositoryContext: fixtureContext,
        selectedNode: null,
        selectedModel: OPENROUTER_MODELS[0],
      })
    })

    let pendingRun
    act(() => {
      pendingRun = result.current.runCopilotWorkflow('repository_onboarding', {}, {
        workflowRunner: (k, ctx, opts) => runWorkflow(k, ctx, { ...opts, stepRunner }),
      })
    })

    await waitFor(() => expect(result.current.workflowRuns.length).toBe(1))
    expect(result.current.workflowRuns[0].status).toBe('running')

    let cancelOutcome
    act(() => {
      cancelOutcome = result.current.cancelWorkflow(result.current.workflowRuns[0].id)
    })
    expect(cancelOutcome.accepted).toBe(true)
    expect(cancelOutcome.phase).toBe('initializing')

    resolveCreateRun()
    const finalResult = await act(async () => await pendingRun)
    expect(finalResult.id).toBe('db-wf-uuid-123')
    expect(finalResult.status).toBe('cancelled')
    expect(stepRunner).not.toHaveBeenCalled()
    expect(result.current.workflowRuns).toHaveLength(1)
    expect(result.current.workflowRuns[0].id).toBe('db-wf-uuid-123')
    expect(result.current.workflowRuns[0].status).toBe('cancelled')

    const postCompleteCancel = result.current.cancelWorkflow('db-wf-uuid-123')
    expect(postCompleteCancel.accepted).toBe(false)
    expect(postCompleteCancel.reason).toBe('already_completed')
  })
})

describe('Phase 7: Graph highlight precedence over single-node focus', () => {
  it('keeps all highlighted impact nodes at full opacity even when a single node is focused', async () => {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    const { container } = render(
      <div style={{ width: 900, height: 600 }}>
        <FolderGraphCanvas
          initialNodes={fixtureContext.nodes}
          initialEdges={fixtureContext.edges}
          highlightIds={['src/config.js', 'src/api/users.js', 'src/hooks/useUsers.js']}
          focusNodeId="src/api/users.js"
          stats={fixtureContext.stats}
          cyclicEdges={[]}
          showMinimap={false}
        />
      </div>,
    )

    await waitFor(() => {
      const nodes = [...container.querySelectorAll('.react-flow__node-fileNode')]
      expect(nodes).toHaveLength(3)
      nodes.forEach((node) => {
        expect(node.style.opacity).toBe('1')
      })
    })
  })
})

describe('QA Repairs: Intent routing, contextual simplification, grounding, placeholder rendering, and export', () => {
  it('routes repository-wide architecture requests without false file ambiguity after multi-file turns', async () => {
    const historyEntries = [
      { role: 'user', content: 'What directly imports `src/config.js`?' },
      { role: 'assistant', content: 'Direct dependents: `src/api/users.js`.' },
      { role: 'user', content: 'What directly depends on `src/api/users.js`?' },
      { role: 'assistant', content: 'Direct dependents: `src/hooks/useUsers.js`.' },
    ]
    const previousEvidenceRecords = [
      { id: 'ev-1', tool: 'get_direct_dependents', targetPath: 'src/config.js', direction: 'imported_by', direct: ['src/api/users.js'], hasEvidence: true, analysisComplete: true },
      { id: 'ev-2', tool: 'get_direct_dependents', targetPath: 'src/api/users.js', direction: 'imported_by', direct: ['src/hooks/useUsers.js'], hasEvidence: true, analysisComplete: true },
    ]
    const decideTools = vi.fn().mockResolvedValue({ ok: true, mode: 'structured_json', calls: [{ tool: 'get_repository_summary', input: {} }], reason: 'Inspect repository structure' })

    const turn = await runCopilotTurn({
      question: 'Analyze the current repository and propose a better layered architecture. Show the proposed architecture as an interactive graph.',
      context: { ...fixtureContext, files: [] },
      options: { conversationHistory: historyEntries, previousEvidenceRecords, decideTools },
    })

    expect(turn.status).not.toBe('needs_clarification')
    expect(turn.executionMode).not.toBe('clarification')
    expect(turn.followUpResolution.ambiguous).toBe(false)
    expect(turn.capabilities.some((c) => c.capability === 'architecture_designer')).toBe(true)

    const ambiguousTurn = resolveFollowUpReference({
      question: 'Show dependencies',
      historyEntries: [{ role: 'assistant', content: 'Direct dependents: `src/api/users.js`, `src/hooks/useUsers.js`.' }],
      previousRecords: previousEvidenceRecords,
      nodes: fixtureContext.nodes,
    })
    expect(ambiguousTurn.ambiguous).toBe(true)
  })

  it('simplifies previous evidence deterministically without triggering decideTools or summary artifacts', async () => {
    const decideTools = vi.fn()
    const turn = await runCopilotTurn({
      question: 'Explain that in simpler words.',
      context: { ...fixtureContext, files: [] },
      options: {
        conversationHistory: [
          { role: 'user', content: 'What directly depends on `src/api/users.js`?' },
          { role: 'assistant', content: 'Directly affected: `src/hooks/useUsers.js`.' },
        ],
        previousEvidenceRecords: [
          { id: 'ev-1', tool: 'get_direct_dependents', targetPath: 'src/api/users.js', direction: 'imported_by', direct: ['src/hooks/useUsers.js'], transitive: [], depths: [], sourceAvailable: false, hasEvidence: true, analysisComplete: true },
        ],
        decideTools,
      },
    })

    expect(decideTools).not.toHaveBeenCalled()
    expect(turn.artifacts).toHaveLength(0)
    expect(turn.executionMode).toBe('evidence_followup')
    expect(turn.deterministicAnswer).toContain('src/hooks/useUsers.js')
    expect(turn.deterministicAnswer).toContain('0 source files available')
  })

  it('renders nested backticks inside bold markdown and replaces invalid placeholder JSON safely', () => {
    const { container: md } = render(<MessageRenderer content={'1. **`src/config.js`** — configuration file'} />)
    expect(md.querySelector('strong code')?.textContent).toBe('src/config.js')

    const { container: view } = render(
      <ConversationView
        messages={[
          { id: 'u1', role: 'user', content: 'Propose layered architecture' },
          { id: 'a1', role: 'assistant', content: '{",": "placeholder"}' },
          { id: 'u2', role: 'user', content: 'Return JSON only with files array' },
          { id: 'a2', role: 'assistant', content: '{"files": []}' },
        ]}
      />,
    )
    expect(view.textContent).toContain('Invalid structured response')
    expect(view.textContent).not.toContain('{",": "placeholder"}')
    expect(view.textContent).toContain('{"files": []}')
  })

  it('exports impact_analysis artifact as JSON via shared exportArtifact helper', () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-impact')
    globalThis.URL.revokeObjectURL = vi.fn()

    const target = artifactExportTarget({ type: 'impact_analysis', title: 'Impact · src/config.js' })
    expect(target.extension).toBe('json')
    expect(target.mime).toBe('application/json;charset=utf-8')

    const ok = exportArtifact({
      id: 'impact-1',
      type: 'impact_analysis',
      title: 'Impact · src/config.js',
      content: { sourceId: 'src/config.js', directCount: 1, indirectCount: 1, maxDepth: 2 },
    })
    expect(ok).toBe(true)
    expect(clickSpy).toHaveBeenCalledTimes(1)
  })
})
