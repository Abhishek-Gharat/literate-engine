import { describe, it, expect } from 'vitest'
import { DEMO_NODES, DEMO_STATS, DEMO_ANALYSIS_RESULT } from './demoData.js'

describe('demo fixture consistency', () => {
  it('reports the same source-file count as the demo graph', () => {
    expect(DEMO_STATS.totalFiles).toBe(DEMO_NODES.length)
    expect(DEMO_ANALYSIS_RESULT.stats.totalFiles).toBe(DEMO_NODES.length)
  })
})
