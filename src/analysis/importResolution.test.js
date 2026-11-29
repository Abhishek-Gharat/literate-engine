import assert from 'node:assert/strict'
import { test } from 'node:test'
import { analyzeProject } from './engine.js'

test('bundler query suffixes resolve to the underlying source file', () => {
  const result = analyzeProject([
    { name: 'src/utils/elkLayout.js', content: "import Worker from './elkLayout.worker.js?worker'" },
    { name: 'src/utils/elkLayout.worker.js', content: 'self.onmessage = () => {}' },
  ])
  const utils = result.nodes.find(n => n.id === 'src/utils/elkLayout.js')
  assert.equal(result.unresolvedImports.length, 0)
  assert.ok(utils.imports.includes('src/utils/elkLayout.worker.js'))
  const record = result.edges.find(e => e.source === 'src/utils/elkLayout.js')
  assert.equal(record.target, 'src/utils/elkLayout.worker.js')
})

test('dynamic import query suffixes keep canonical dependency identity', () => {
  const result = analyzeProject([
    { name: 'src/a.js', content: "import('./data.json?raw')" },
    { name: 'src/data.json', content: '{}' },
  ])
  assert.equal(result.unresolvedImports.length, 0)
})
