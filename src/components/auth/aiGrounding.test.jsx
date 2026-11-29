import { describe, expect, it } from 'vitest'
import { buildRepositoryContext, validateGroundedAnswer } from '../../utils/aiContext.js'
import { computeBlastRadius } from '../../utils/impactAnalysis.js'

const nodes = [
  { id: 'src/config.js', imports: [], importedBy: ['src/a.js'] },
  { id: 'src/a.js', imports: ['./config.js'], importedBy: ['src/b.js'] },
  { id: 'src/b.js', imports: ['./a.js'], importedBy: ['src/App.jsx'] },
  { id: 'src/App.jsx', imports: ['./b.js'], importedBy: [] },
]

describe('AI grounding validation', () => {
  it('accepts a unique basename that matches a canonical path', () => {
    const result = validateGroundedAnswer('See `Dashboard.jsx` for the view.', {
      nodes: [{ id: 'src/Dashboard.jsx' }],
    })
    expect(result.validRefs).toContain('Dashboard.jsx')
    expect(result.invalidRefs).toEqual([])
  })

  it('leaves ambiguous basenames unverified', () => {
    const result = validateGroundedAnswer('See `Dashboard.jsx`.', {
      nodes: [{ id: 'src/Dashboard.jsx' }, { id: 'test/Dashboard.jsx' }],
    })
    expect(result.invalidRefs).toContain('Dashboard.jsx')
    expect(result.ambiguousRefs).toContain('Dashboard.jsx')
  })

  it('includes the full small blast radius with explicit depths', () => {
    const radius = computeBlastRadius('src/config.js', nodes)
    expect(radius.total).toBe(3)
    expect(radius.maxDepth).toBe(3)
    expect(radius.ordered.map((entry) => entry.id)).toContain('src/App.jsx')
    expect(radius.ordered.find((entry) => entry.id === 'src/App.jsx').depth).toBe(3)

    const context = buildRepositoryContext({ node: { id: 'src/config.js' }, nodes })
    expect(context.text).toContain('BLAST RADIUS: total=3 direct=1 indirect=2 maxDepth=3')
    expect(context.text).toContain('- src/App.jsx (depth 3)')
  })
})
