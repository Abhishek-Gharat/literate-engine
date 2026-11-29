import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  deriveSourcePath,
  buildFolderTree,
  buildFolderGraph,
} from './folderGraph.js'

const node = (id, data = {}) => ({
  id,
  type: 'componentNode',
  position: { x: 0, y: 0 },
  data: { label: id, nodeType: 'component', ...data },
})

const edge = (source, target) => ({
  id: `${source}__${target}`,
  source,
  target,
  data: { cyclic: false },
})

test('deriveSourcePath uses real file paths when available', () => {
  assert.equal(deriveSourcePath(node('src/App.jsx')), 'src/App.jsx')
  assert.equal(deriveSourcePath(node('abc', { filePath: 'src/components/Cart.jsx' })), 'src/components/Cart.jsx')
})

test('deriveSourcePath synthesizes paths for demo short ids', () => {
  assert.equal(deriveSourcePath(node('usecart', { nodeType: 'hook', label: 'useCart.js' })), 'src/hooks/useCart.js')
})

test('buildFolderTree groups nodes by their immediate directory', () => {
  const { folders } = buildFolderTree([
    node('src/App.jsx'),
    node('src/components/Header.jsx'),
    node('src/components/Cart.jsx'),
  ])
  const byDir = new Map(folders.map(f => [f.dir, f]))
  assert.equal(byDir.get('src').fileCount, 1)
  assert.equal(byDir.get('src/components').fileCount, 2)
})

test('buildFolderGraph creates real subflow children with parentId and extent', () => {
  const nodes = [node('src/App.jsx'), node('src/components/Header.jsx')]
  const result = buildFolderGraph(nodes, [edge('src/App.jsx', 'src/components/Header.jsx')])
  const folderNodes = result.nodes.filter(n => n.type === 'folderNode')
  const fileNodes = result.nodes.filter(n => n.type === 'fileNode')
  assert.equal(folderNodes.length, 2)
  assert.equal(fileNodes.length, 2)
  assert.ok(fileNodes.every(n => n.parentId && n.extent === 'parent'))
  assert.equal(result.edges.length, 1)
})

test('collapsed folders reroute edges to folder nodes and aggregate counts', () => {
  const nodes = [
    node('src/App.jsx'),
    node('src/components/Header.jsx'),
    node('src/components/Cart.jsx'),
  ]
  const edges = [
    edge('src/App.jsx', 'src/components/Header.jsx'),
    edge('src/App.jsx', 'src/components/Cart.jsx'),
  ]
  const result = buildFolderGraph(nodes, edges, { collapsedFolders: new Set(['src/components']) })
  const fileNodes = result.nodes.filter(n => n.type === 'fileNode')
  assert.equal(fileNodes.length, 1)
  const rerouted = result.edges.filter(e => e.data.rerouted)
  assert.equal(rerouted.length, 2)
  assert.ok(rerouted.every(e => e.target === 'folder:src/components'))
  assert.equal(rerouted[0].data.aggregate, 2)
})

test('hidden nodes are excluded from folders and edges', () => {
  const nodes = [node('src/App.jsx'), node('src/components/Header.jsx')]
  const result = buildFolderGraph(nodes, [edge('src/App.jsx', 'src/components/Header.jsx')], {
    hiddenNodeIds: new Set(['src/components/Header.jsx']),
  })
  assert.equal(result.nodes.filter(n => n.type === 'fileNode').length, 1)
  assert.equal(result.edges.length, 0)
})
