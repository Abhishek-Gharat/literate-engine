import React from 'react'
import { describe, expect, it } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { analyzeArchitectureProposalFromAnswer, wantsRawArchitectureJson } from './services/architectureResponse.js'
import GraphPreview from './components/canvas/GraphPreview.jsx'
import { semanticArtifactId } from './services/artifactIdentity.js'
import MessageRenderer from './components/conversation/MessageRenderer.jsx'

const fixtureContext = {
  nodes: [
    { id: 'src/config.js' },
    { id: 'src/api/users.js' },
    { id: 'src/hooks/useUsers.js' },
  ],
  edges: [
    { id: 'e1', source: 'src/api/users.js', target: 'src/config.js' },
    { id: 'e2', source: 'src/hooks/useUsers.js', target: 'src/api/users.js' },
  ],
  depMap: {
    'src/api/users.js': ['src/config.js'],
    'src/hooks/useUsers.js': ['src/api/users.js'],
  },
}

const observedAnswer = `${JSON.stringify({
  modules: [
    { id: 'config', label: 'Configuration Layer', files: ['src/config.js'], layer: 0, description: 'Application configuration and constants' },
    { id: 'api', label: 'API Layer', files: ['src/api/users.js'], layer: 1, description: 'Data fetching and external API communication' },
    { id: 'services', label: 'Service Layer', files: ['src/services/userService.js'], layer: 2, description: 'Business logic and data transformation (NEW)' },
    { id: 'hooks', label: 'Hooks Layer', files: ['src/hooks/useUsers.js'], layer: 3, description: 'React hooks for component consumption' },
  ],
  edges: [
    { from: 'config', to: 'api', type: 'depends_on', description: 'API uses configuration' },
    { from: 'api', to: 'services', type: 'depends_on', description: 'Service layer consumes API' },
    { from: 'services', to: 'hooks', type: 'depends_on', description: 'Hooks consume service layer' },
  ],
  metadata: { currentFiles: 3, proposedFiles: 4, newFiles: ['src/services/userService.js'], layers: 4, maxDepth: 3 },
})}\n\n**Explanation:** The current architecture mixes business logic into the API layer.\n\n**Migration Steps:**\n\n1. Create the service.\n2. Update imports.`

function analyze(answer, overrides = {}) {
  return analyzeArchitectureProposalFromAnswer(answer, { conversationId: 'conv-1', projectId: 'proj-1', runId: 'run-1' }, {
    contextNodes: fixtureContext.nodes,
    contextEdges: fixtureContext.edges,
    sourceAvailable: false,
    ...overrides,
  })
}

describe('Architecture proposal generation contract', () => {
  it('accepts a valid canonical architecture proposal', () => {
    const answer = JSON.stringify({
      architectureProposal: {
        title: 'Layered architecture',
        objective: 'Separate concerns',
        explanation: 'Service boundary proposal.',
        nodes: [
          { id: 'src/hooks/useUsers.js', label: 'useUsers.js', files: ['src/hooks/useUsers.js'], layer: 3 },
          { id: 'src/services/userService.js', label: 'userService.js', files: ['src/services/userService.js'], layer: 2, status: 'proposed' },
          { id: 'src/api/users.js', label: 'users.js', files: ['src/api/users.js'], layer: 1 },
        ],
        edges: [
          { source: 'src/hooks/useUsers.js', target: 'src/services/userService.js', kind: 'depends_on' },
          { source: 'src/services/userService.js', target: 'src/api/users.js', kind: 'depends_on' },
        ],
        migrationSteps: ['Create the service', 'Update imports'],
        assumptions: ['Source inspection is required.'],
      },
      answer: '## Recommendation\n\nIntroduce a service boundary.',
    })
    const result = analyze(answer)
    expect(result.status).toBe('successful_generation')
    expect(result.proposal.proposedNodes).toHaveLength(3)
    expect(result.proposal.proposedEdges).toHaveLength(2)
    expect(result.proposal.validationStatus).toBe('validated')
    expect(result.artifact.type).toBe('architecture_diagram')
  })

  it('normalizes the observed modules/edges variant and repairs dependency direction', () => {
    const result = analyze(observedAnswer)
    expect(result.status).toBe('successful_generation')
    expect(new Set(result.proposal.proposedEdges.map((edge) => `${edge.source}->${edge.target}`))).toEqual(new Set([
      'src/hooks/useUsers.js->src/services/userService.js',
      'src/services/userService.js->src/api/users.js',
      'src/api/users.js->src/config.js',
    ]))
    expect(result.proposal.semanticRepairs.length).toBe(3)
    expect(result.proposal.proposedNodes.find((node) => node.id === 'src/services/userService.js').isExisting).toBe(false)
  })

  it('normalizes JSON inside Markdown fences with explanatory prose', () => {
    const fenced = `\`\`\`json\n${JSON.stringify({
      nodes: ['src/api/users.js', 'src/services/userService.js'],
      edges: [{ source: 'src/api/users.js', target: 'src/services/userService.js', kind: 'uses' }],
    })}\n\`\`\`\n\nThis is a proposal.`
    const result = analyze(fenced)
    expect(result.status).toBe('successful_generation')
    expect(result.proposal.proposedNodes).toHaveLength(2)
  })

  it('rejects unknown edge endpoints', () => {
    const answer = JSON.stringify({
      nodes: ['src/api/users.js', 'src/services/userService.js'],
      edges: [{ source: 'src/api/users.js', target: 'src/unknown/missing.js', kind: 'uses' }],
    })
    const result = analyze(answer)
    expect(result.status).toBe('invalid_provider_output')
    expect(result.reason).toBe('unknown_edge_endpoint')
    expect(result.artifact).toBeNull()
  })

  it('rejects duplicate node identities', () => {
    const answer = JSON.stringify({
      nodes: ['src/api/users.js', { id: 'src/api/users.js', label: 'users.js' }],
      edges: [{ source: 'src/api/users.js', target: 'src/config.js', kind: 'uses' }],
    })
    const result = analyze(answer)
    expect(result.status).toBe('invalid_provider_output')
    expect(result.reason).toBe('duplicate_node_identities')
  })

  it('rejects contradictory dependency semantics with no authoritative direction', () => {
    const originalEdges = JSON.parse(JSON.stringify(fixtureContext.edges))
    const answer = JSON.stringify({
      nodes: ['src/api/users.js', 'src/config.js'],
      edges: [{ source: 'src/api/users.js', target: 'src/config.js', kind: 'depends_on' }],
    })
    const result = analyze(answer, {
      contextEdges: [
        { source: 'src/api/users.js', target: 'src/config.js' },
        { source: 'src/config.js', target: 'src/api/users.js' },
      ],
    })
    expect(result.status).toBe('invalid_provider_output')
    expect(result.reason).toBe('ambiguous_dependency_direction')
    expect(fixtureContext.edges).toEqual(originalEdges)
  })

  it('keeps metadata-only recommendations grounded and cautious', () => {
    const result = analyze(observedAnswer)
    expect(result.conversationText).toContain('Source code is unavailable')
    expect(result.conversationText).toContain('cannot verify')
    expect(result.conversationText).not.toContain('it mixes business logic')
    expect(result.conversationText).toContain('service boundary')
  })

  it('creates a persistable architecture artifact', () => {
    const result = analyze(observedAnswer)
    expect(result.artifact).not.toBeNull()
    expect(result.artifact.type).toBe('architecture_diagram')
    expect(result.artifact.content.proposedNodes).toHaveLength(4)
    expect(result.artifact.content.proposedEdges).toHaveLength(3)
    expect(result.artifact.conversationId).toBe('conv-1')
  })

  it('deduplicates the same logical proposal across retries and refreshes', () => {
    const first = analyze(observedAnswer)
    const second = analyze(observedAnswer)
    expect(first.artifact.id).not.toBe(second.artifact.id)
    expect(semanticArtifactId(first.artifact)).toBe(semanticArtifactId(second.artifact))
  })

  it('separates human-readable response text from structured data', () => {
    const result = analyze(observedAnswer)
    expect(result.conversationText).not.toContain('"modules"')
    expect(result.conversationText).toContain('### Current architecture (verified)')
    expect(result.conversationText).toContain('### Migration steps')
    expect(result.conversationText).toMatch(/1\. /)
    expect(wantsRawArchitectureJson('Analyze this repository')).toBe(false)
    expect(wantsRawArchitectureJson('Return the proposal as JSON')).toBe(true)
  })

  it('preserves the original graph data', () => {
    const before = JSON.stringify(fixtureContext)
    analyze(observedAnswer)
    expect(JSON.stringify(fixtureContext)).toBe(before)
  })

  it('fails gracefully without a proposal on refusal-only output', () => {
    const result = analyze('This is not answerable without source code.')
    expect(result.status).toBe('refusal_output')
    expect(result.proposal).toBeNull()
    expect(result.artifact).toBeNull()
    expect(result.conversationText).toBe('')
  })

  it('renders numbered migration steps as an ordered list', () => {
    const { container } = render(<MessageRenderer content={'### Migration steps\n\n1. Create the service.\n2. Update imports.'} />)
    expect(container.querySelectorAll('ol li')).toHaveLength(2)
  })

  it('renders proposed modules in the interactive graph preview', async () => {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    const result = analyze(observedAnswer)
    const { container } = render(
      <div style={{ width: 900, height: 600 }}>
        <GraphPreview nodes={fixtureContext.nodes} edges={fixtureContext.edges} proposal={result.proposal} />
      </div>,
    )
    await waitFor(() => {
      const nodes = [...container.querySelectorAll('.react-flow__node-fileNode')]
      expect(nodes).toHaveLength(4)
      expect(nodes.some((node) => node.textContent.includes('userService.js'))).toBe(true)
    })
  })
})
