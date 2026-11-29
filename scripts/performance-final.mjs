import fs from 'node:fs'
import { performance } from 'node:perf_hooks'
import { analyzeProject } from '../src/analysis/engine.js'
import { buildFolderGraph } from '../src/utils/folderGraph.js'

function fixtures(count) {
  const files = []
  for (let i = 0; i < count; i += 1) {
    const name = `src/module-${String(i).padStart(4, '0')}.js`
    const importLine = i > 0 && i % 25 === 0
      ? `import { value0 } from './module-0000.js'\n`
      : ''
    files.push({
      name,
      content: `${importLine}export const value${i} = ${i}\n`,
    })
  }
  return files
}

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]
}

const sizes = [100, 500, 1000, 2500]
const results = []

for (const size of sizes) {
  const files = fixtures(size)
  const runs = []
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const start = performance.now()
    const analysis = analyzeProject(files)
    const analysisMs = performance.now() - start
    const layoutStart = performance.now()
    const graph = buildFolderGraph(analysis.nodes, analysis.edges)
    const layoutMs = performance.now() - layoutStart
    const serializeStart = performance.now()
    const snapshot = JSON.stringify(analysis).length
    const serializeMs = performance.now() - serializeStart
    runs.push({
      analysisMs: +analysisMs.toFixed(2),
      layoutMs: +layoutMs.toFixed(2),
      serializeMs: +serializeMs.toFixed(2),
      snapshotBytes: snapshot,
      nodes: analysis.nodes.length,
      edges: analysis.edges.length,
      folderNodes: graph.nodes?.length || 0,
      heapMb: +(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1),
    })
  }
  results.push({
    files: size,
    medianAnalysisMs: +percentile(runs.map((run) => run.analysisMs), 0.5).toFixed(2),
    p95AnalysisMs: +percentile(runs.map((run) => run.analysisMs), 0.95).toFixed(2),
    medianLayoutMs: +percentile(runs.map((run) => run.layoutMs), 0.5).toFixed(2),
    p95LayoutMs: +percentile(runs.map((run) => run.layoutMs), 0.95).toFixed(2),
    medianSerializeMs: +percentile(runs.map((run) => run.serializeMs), 0.5).toFixed(2),
    snapshotBytes: runs[0].snapshotBytes,
    nodes: runs[0].nodes,
    edges: runs[0].edges,
    folderNodes: runs[0].folderNodes,
    heapMb: Math.max(...runs.map((run) => run.heapMb)),
    runs,
  })
}

const output = 'artifacts/final-product-completion/performance-measurements.json'
fs.mkdirSync('artifacts/final-product-completion', { recursive: true })
fs.writeFileSync(output, JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2))
console.log(JSON.stringify({ output, sizes: results.map((result) => ({ files: result.files, medianAnalysisMs: result.medianAnalysisMs, p95AnalysisMs: result.p95AnalysisMs })) }))
