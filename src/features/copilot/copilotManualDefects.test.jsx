import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, renderHook } from '@testing-library/react'
import { runCopilotTurn } from './orchestration/copilotOrchestrator.js'
import { resolveFollowUpReference } from './services/followUpContext.js'
import { analyzeArchitectureProposalFromAnswer } from './services/architectureResponse.js'
import { useAIExplain } from '../../hooks/useAIExplain.js'
import { OPENROUTER_MODELS, architectureOutputOptions, clearActiveRateLimit, clearUnavailableModels, getActiveRateLimit, seedModelCatalogForTest } from '../../utils/aiProvider.js'
import { createEvidenceRecord } from './schemas/evidence.js'
import { artifactExportTarget } from './components/artifacts/artifactExport.js'
import ImpactArtifact from './components/artifacts/viewers/ImpactArtifact.jsx'
import FolderStructureArtifact from './components/artifacts/viewers/FolderStructureArtifact.jsx'
import MarkdownArtifact from './components/artifacts/viewers/MarkdownArtifact.jsx'
import GraphActionCard from './components/actions/GraphActionCard.jsx'
import ArtifactViewer from './components/artifacts/ArtifactViewer.jsx'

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
  files: [],
}

const dependentsRecord = createEvidenceRecord({
  tool: 'get_direct_dependents',
  projectId: 'proj-1',
  runId: 'run-1',
  targetPath: 'src/config.js',
  direction: 'imported_by',
  direct: ['src/api/users.js'],
  status: 'valid_non_empty',
  hasEvidence: true,
})

afterEach(() => {
  vi.restoreAllMocks()
  clearActiveRateLimit()
  clearUnavailableModels()
})

describe('Follow-up context resolution', () => {
  it('resolves the assistant answer entity and rejects stale evidence with the wrong direction', () => {
    const resolved = resolveFollowUpReference({
      question: 'And what does that file directly import?',
      historyEntries: [
        { role: 'user', content: 'What directly imports src/config.js?' },
        { role: 'assistant', content: 'Verified repository facts for `src/config.js`. Direct relationships: `src/api/users.js`.' },
      ],
      previousRecords: [dependentsRecord],
      nodes: fixtureContext.nodes,
    })
    expect(resolved.path).toBe('src/api/users.js')
    expect(resolved.direction).toBe('imports')
    expect(resolved.reuseRecord).toBeNull()
  })

  it('reuses evidence only when target, direction and scope match', () => {
    const record = createEvidenceRecord({
      tool: 'get_direct_dependents',
      projectId: 'proj-1',
      runId: 'run-1',
      targetPath: 'src/api/users.js',
      direction: 'imported_by',
      direct: ['src/hooks/useUsers.js'],
      status: 'valid_non_empty',
      hasEvidence: true,
    })
    const resolved = resolveFollowUpReference({
      question: 'What depends on it?',
      historyEntries: [
        { role: 'assistant', content: 'Direct relationships: `src/api/users.js`.' },
      ],
      previousRecords: [record],
      nodes: fixtureContext.nodes,
    })
    expect(resolved.path).toBe('src/api/users.js')
    expect(resolved.direction).toBe('dependents')
    expect(resolved.reuseRecord?.id).toBe(record.id)
  })

  it('routes simple factual questions without a planner call', async () => {
    const decideTools = vi.fn(async () => ({ ok: true, calls: [] }))
    const result = await runCopilotTurn({
      question: 'What does src/api/users.js directly import?',
      context: fixtureContext,
      options: { decideTools },
    })
    expect(decideTools).not.toHaveBeenCalled()
    expect(result.executionMode).toBe('deterministic_exact')
    expect(result.deterministicAnswer).toContain('`src/api/users.js` directly imports `src/config.js`')
  })

  it('executes a fresh tool when follow-up direction changes', async () => {
    const decideTools = vi.fn(async () => ({ ok: true, calls: [] }))
    const result = await runCopilotTurn({
      question: 'And what does that file directly import?',
      context: fixtureContext,
      options: {
        decideTools,
        conversationHistory: [
          { role: 'user', content: 'What directly imports src/config.js?' },
          { role: 'assistant', content: 'Direct relationships: `src/api/users.js`.' },
        ],
        previousEvidenceRecords: [dependentsRecord],
      },
    })
    expect(result.executionMode).not.toBe('evidence_followup')
    expect(result.toolRuns.some((run) => run.tool === 'get_direct_imports' && run.ok)).toBe(true)
    expect(result.deterministicAnswer).toContain('`src/api/users.js` directly imports `src/config.js`')
  })
})

describe('Architecture reliability', () => {
  it('rejects placeholder JSON without creating an artifact or raw conversation text', () => {
    const result = analyzeArchitectureProposalFromAnswer('{",": "placeholder"}', {}, {
      contextNodes: fixtureContext.nodes,
      contextEdges: fixtureContext.edges,
    })
    expect(result.status).toBe('no_architecture_output')
    expect(result.artifact).toBeNull()
    expect(result.conversationText).toBe('')
  })

  it('uses JSON object mode only for catalog models that support it without reasoning', () => {
    seedModelCatalogForTest([
      { id: 'reasoning/free', supported_parameters: ['response_format', 'reasoning'] },
      { id: 'structured/free', supported_parameters: ['response_format'] },
    ])
    expect(architectureOutputOptions('reasoning/free').responseFormat).toBeUndefined()
    expect(architectureOutputOptions('structured/free').responseFormat).toEqual({ type: 'json_object' })
  })

  it('performs one bounded repair after an invalid architecture response', async () => {
    let callCount = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (!String(url).startsWith('https://openrouter.ai/api/v1/chat/completions')) return new Response('{}', { status: 500 })
      callCount += 1
      const content = callCount === 1
        ? '{",": "placeholder"}'
        : JSON.stringify({
            architectureProposal: {
              title: 'Layered proposal',
              nodes: ['src/api/users.js', 'src/services/userService.js'],
              edges: [{ source: 'src/api/users.js', target: 'src/services/userService.js', kind: 'uses' }],
            },
            answer: 'Service boundary.',
          })
      return new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })
    const onAssistantResponse = vi.fn(() => ({ content: 'Safe architecture summary.' }))
    const hook = renderHook(() => useAIExplain(OPENROUTER_MODELS[0]))
    await act(async () => {
      await hook.result.current.sendMessage('Propose a layered architecture', 'sk-or-synthetic1234567890', fixtureContext, {
        operation: 'architecture',
        maxTokens: 1200,
        onAssistantResponse,
      })
    })
    expect(callCount).toBe(2)
    expect(onAssistantResponse).toHaveBeenCalledTimes(1)
    expect(hook.result.current.messages.at(-1).content).toBe('Safe architecture summary.')
  })
})

describe('Rendering and artifact presentation', () => {
  it('renders impact metrics and affected rows as separate elements', () => {
    const { container } = render(
      <ImpactArtifact
        artifact={{ title: 'Impact', content: { sourceId: 'src/config.js', directCount: 1, indirectCount: 1, maxDepth: 2, ordered: [{ id: 'src/api/users.js', depth: 1 }] } }}
        onShowOnGraph={vi.fn()}
        onExport={vi.fn()}
      />,
    )
    expect(container.querySelectorAll('.rc-impact-stats span')).toHaveLength(3)
    expect(container.querySelector('li[data-depth]')).not.toBeNull()
  })

  it('renders folder artifacts as a navigable hierarchy', () => {
    const { container } = render(
      <FolderStructureArtifact artifact={{ title: 'Current folder structure', content: 'src/api/users.js\nsrc/hooks/useUsers.js' }} />,
    )
    expect(container.querySelectorAll('.rc-folder-nodes button').length).toBeGreaterThan(0)
    expect(container.textContent).toContain('users.js')
  })

  it('renders Markdown reports with real list markers and compact snapshot details', () => {
    const { container } = render(
      <MarkdownArtifact artifact={{ title: 'Repository summary', content: '# Repository summary\n\n- Files analyzed: 3\n\nRun d812e435-12aa-42a6-966d-67e742ba3f92' }} />,
    )
    expect(container.querySelector('ul li')).not.toBeNull()
    expect(container.textContent).toContain('d812e435…')
    expect(container.querySelector('details')).not.toBeNull()
  })

  it('marks applied graph actions as applied', () => {
    const { container } = render(<GraphActionCard action={{ type: 'highlight_nodes', input: { nodeIds: ['src/config.js'] } }} applied />)
    expect(container.querySelector('button').disabled).toBe(true)
    expect(container.textContent).toContain('Applied')
  })

  it('exports artifact types with content-appropriate formats', () => {
    expect(artifactExportTarget({ type: 'markdown_report' })).toMatchObject({ extension: 'md' })
    expect(artifactExportTarget({ type: 'architecture_diagram' })).toMatchObject({ extension: 'json' })
    expect(artifactExportTarget({ type: 'code_patch' })).toMatchObject({ extension: 'patch' })
    expect(artifactExportTarget({ type: 'folder_structure' })).toMatchObject({ extension: 'txt' })
  })

  it('opens a non-graph artifact in canvas through the explicit control', () => {
    const onOpenInCanvas = vi.fn()
    const { getByText } = render(
      <ArtifactViewer
        artifact={{ id: 'a1', type: 'markdown_report', title: 'Repository summary', content: '# Repository summary' }}
        onOpenInCanvas={onOpenInCanvas}
      />,
    )
    getByText('Open in canvas').click()
    expect(onOpenInCanvas).toHaveBeenCalledTimes(1)
  })
})

describe('Provider errors and session recovery', () => {
  it('classifies only account-wide quota failures as globally active', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({
      error: { message: 'insufficient quota', meta: { remaining: '0' } },
    }), { status: 429, headers: { 'content-type': 'application/json' } }))
    const hook = renderHook(() => useAIExplain(OPENROUTER_MODELS[0]))
    await act(async () => {
      await hook.result.current.sendMessage('Summarize this repository', 'sk-or-synthetic1234567890', fixtureContext)
    })
    expect(hook.result.current.providerLimit?.scope).toBe('account')
    expect(getActiveRateLimit()?.scope).toBe('account')
    expect(hook.result.current.error).toBe('')
  })

  it('clears stale provider errors when a conversation is hydrated after refresh', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({
      error: { message: 'rate limited', meta: { remaining: '1' } },
    }), { status: 429, headers: { 'content-type': 'application/json' } }))
    const hook = renderHook(() => useAIExplain(OPENROUTER_MODELS[0]))
    await act(async () => {
      await hook.result.current.sendMessage('Summarize this repository', 'sk-or-synthetic1234567890', fixtureContext)
    })
    expect(hook.result.current.providerLimit).not.toBeNull()
    await act(async () => {
      hook.result.current.hydrateMessages([])
    })
    expect(hook.result.current.providerLimit).toBeNull()
    expect(hook.result.current.error).toBe('')
  })
})
