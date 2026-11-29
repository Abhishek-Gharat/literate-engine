import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import ProjectOverview from './ProjectOverview.jsx'

const nodes = [
  { id: 'src/a.js', type: 'component', isGhost: false, imports: ['src/b.js'], importedBy: [] },
  { id: 'src/b.js', type: 'component', isGhost: false, imports: [], importedBy: ['src/a.js'] },
]

const run = {
  id: 'run-1',
  createdAt: new Date().toISOString(),
  stats: { healthScore: 89, healthGrade: 'A', deadExports: 29, unresolvedImports: 1, cyclesFound: 0, totalFiles: 2, totalComponents: 2 },
  snapshot: { nodes, edges: [], cyclicEdges: [] },
  unresolvedImports: [{ source: 'src/a.js', importPath: './missing.js' }],
}

describe('ProjectOverview health', () => {
  it('includes the dead-export penalty when recomputing from a snapshot', () => {
    const { container } = render(
      <ProjectOverview
        project={{ id: 'p1', name: 'Project' }}
        runs={[run]}
        onOpenLatestArchitecture={vi.fn()}
        onStartNewAnalysis={vi.fn()}
        onViewRuns={vi.fn()}
        onViewIssues={vi.fn()}
        onOpenRun={vi.fn()}
        onTryDemo={vi.fn()}
      />
    )
    expect(container.textContent).toContain('89/100')
  })
})
