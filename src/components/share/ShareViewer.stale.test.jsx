import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'

vi.stubEnv('VITE_REACTVIZ_AUTH_MODE', 'authenticated')

const { resolveShareMock } = vi.hoisted(() => ({ resolveShareMock: vi.fn() }))

vi.mock('../../services/sharesApi.js', () => ({
  resolveShare: (...args) => resolveShareMock(...args),
}))

vi.mock('../../services/runsApi.js', () => ({
  getRun: vi.fn(),
}))

vi.mock('../GraphCanvas', () => ({
  default: () => <div data-testid="stub-canvas" />,
}))

const { default: ShareViewer } = await import('./ShareViewer.jsx')

function makeRun(id) {
  return {
    id,
    createdAt: '2026-01-01T00:00:00.000Z',
    depMap: {},
    snapshot: {
      nodes: [{ id: `${id}.js` }],
      edges: [],
      cyclicEdges: [],
      issues: [],
    },
    stats: {},
    unresolvedImports: [],
    analysisErrors: [],
  }
}

describe('ShareViewer stale token responses', () => {
  it('does not let an earlier token response repopulate a later token view', async () => {
    const resolvers = {}
    resolveShareMock.mockImplementation((token) => new Promise((resolve) => {
      resolvers[token] = resolve
    }))

    const { rerender } = render(<ShareViewer token="token-a" />)
    rerender(<ShareViewer token="token-b" />)

    resolvers['token-b'](makeRun('run-b'))
    await waitFor(() => {
      expect(screen.getByTestId('shared-run-id')).toBeTruthy()
    })
    expect(screen.getByTestId('shared-run-id').textContent).toContain('run-b')

    resolvers['token-a'](makeRun('run-a'))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByText(/run-a/)).toBeNull()
    expect(screen.getByTestId('shared-run-id').textContent).toContain('run-b')
  })
})
