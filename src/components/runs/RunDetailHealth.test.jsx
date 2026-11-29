import React from 'react'
import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import RunDetailHealth from './RunDetailHealth.jsx'

const nodes = [
  { id: 'src/a.js', type: 'component', isGhost: false, imports: ['src/b.js'], importedBy: [] },
  { id: 'src/b.js', type: 'component', isGhost: false, imports: [], importedBy: ['src/a.js'] },
]

describe('RunDetailHealth', () => {
  it('includes dead-export and unresolved penalties from snapshot-backed stats', () => {
    const { container } = render(
      <RunDetailHealth run={{
        snapshot: { nodes, cyclicEdges: [] },
        stats: { deadExports: 29, unresolvedImports: 1, healthScore: 89 },
      }} />
    )
    expect(container.textContent).toContain('89')
  })
})
