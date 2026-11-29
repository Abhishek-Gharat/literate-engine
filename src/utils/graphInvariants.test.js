import assert from 'node:assert/strict'
import { test } from 'node:test'
import { analyzeProject } from '../analysis/engine.js'
import { buildFolderGraph, FAST_LAYOUT_FOLDER_THRESHOLD } from './folderGraph.js'

function fixture(n) {
  const areas = ['components', 'hooks', 'pages', 'services', 'utils', 'domain', 'state', 'ui']
  const files = Array.from({ length: n }, (_, i) => ({
    name: `src/${areas[i % areas.length]}/group${Math.floor(i / 12)}/File${String(i).padStart(5, '0')}.jsx`,
    index: i,
  }))
  return files.map((f, i) => {
    const deps = []
    if (i % 7 !== 0 && i > 0) deps.push(files[i - 1].name)
    if (i % 5 === 0 && i + 12 < n) deps.push(files[i + 12].name)
    if (i % 23 === 0) deps.push('./missing-module')
    const imports = deps.map((d, k) => `import d${k} from '${d.startsWith('.') ? d : '../' + d.replace(/^src\//, '').split('/').slice(1).join('/')}';`).join('\n')
    return { name: f.name, content: `${imports}\nexport default function F${i}() { return null }` }
  })
}

function graphFor(n, options = {}) {
  const analysis = analyzeProject(fixture(n))
  return { analysis, graph: buildFolderGraph(analysis.nodes, analysis.edges, options) }
}

for (const n of [100, 500, 1000]) {
  test(`graph invariants at ${n} files: unique identities and no lost dependencies`, () => {
    const { analysis, graph } = graphFor(n)
    const ids = graph.nodes.map(node => node.id)
    assert.equal(new Set(ids).size, ids.length)
    const expected = analysis.edges.filter(e =>
      graph.nodes.some(node => node.id === e.source) && graph.nodes.some(node => node.id === e.target))
    assert.equal(graph.edges.length, expected.length)
    assert.ok(n > FAST_LAYOUT_FOLDER_THRESHOLD || graph.folders.length <= FAST_LAYOUT_FOLDER_THRESHOLD)
  })

  test(`graph invariants at ${n} files: collapse/expand is reversible`, () => {
    const { analysis } = graphFor(n)
    const full = buildFolderGraph(analysis.nodes, analysis.edges)
    const collapsed = buildFolderGraph(analysis.nodes, analysis.edges, { collapsedFolders: new Set(full.folders.map(f => f.dir)) })
    const reexpanded = buildFolderGraph(analysis.nodes, analysis.edges)
    assert.equal(reexpanded.nodes.length, full.nodes.length)
    assert.deepEqual(reexpanded.nodes.map(node => node.id), full.nodes.map(node => node.id))
    assert.ok(collapsed.nodes.length < full.nodes.length)
  })

  test(`graph invariants at ${n} files: aggregate counts and direction are preserved`, () => {
    const { analysis, graph } = graphFor(n)
    const collapsedDirs = new Set(graph.folders.slice(0, 3).map(f => f.dir))
    const collapsed = buildFolderGraph(analysis.nodes, analysis.edges, { collapsedFolders: collapsedDirs })
    const aggregates = collapsed.edges.filter(e => e.data?.rerouted)
    assert.ok(aggregates.every(e => e.data.aggregate === null || e.data.aggregate >= 1))
    assert.ok(collapsed.edges.every(e => e.source && e.target))
    assert.ok(collapsed.edges.every(e =>
      analysis.edges.some(original => original.source === e.data?.originalSource && original.target === e.data?.originalTarget)))
    assert.ok(aggregates.every(e => e.data.originalSource && e.data.originalTarget))
    const pairs = new Set(analysis.edges.map(e => `${e.source}->${e.target}`))
    assert.ok(aggregates.every(e => pairs.has(`${e.data.originalSource}->${e.data.originalTarget}`)))
    const represented = collapsed.edges.map(e =>
      e.data?.originalSource ? `${e.data.originalSource}->${e.data.originalTarget}` : `${e.source}->${e.target}`)
    assert.equal(new Set(represented).size, represented.length)
  })

  test(`graph invariants at ${n} files: layout deterministic and hidden nodes excluded`, () => {
    const { analysis } = graphFor(n)
    const a = buildFolderGraph(analysis.nodes, analysis.edges)
    const b = buildFolderGraph(analysis.nodes, analysis.edges)
    assert.deepEqual(a.nodes.map(node => node.position), b.nodes.map(node => node.position))
    const hidden = new Set([analysis.nodes[0].id])
    const filtered = buildFolderGraph(analysis.nodes, analysis.edges, { hiddenNodeIds: hidden })
    assert.ok(!filtered.nodes.some(node => node.id === analysis.nodes[0].id))
    assert.ok(!filtered.edges.some(e => e.source === analysis.nodes[0].id || e.target === analysis.nodes[0].id))
  })
}
