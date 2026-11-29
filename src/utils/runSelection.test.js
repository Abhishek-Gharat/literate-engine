import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findRunByUrlId } from './runSelection.js'

test('findRunByUrlId selects the matching hydrated run regardless of view', () => {
  const runs = [
    { id: 'newer', snapshot: { nodes: [] } },
    { id: 'older', snapshot: { nodes: [] } },
  ]
  assert.equal(findRunByUrlId(runs, 'older'), runs[1])
  assert.equal(findRunByUrlId(runs, 'newer'), runs[0])
})

test('findRunByUrlId returns null for missing or empty inputs', () => {
  assert.equal(findRunByUrlId([], 'older'), null)
  assert.equal(findRunByUrlId(null, 'older'), null)
  assert.equal(findRunByUrlId([{ id: 'older' }], ''), null)
  assert.equal(findRunByUrlId([{ id: 'older' }], 'missing'), null)
})
