import { buildRepositoryContext, validateGroundedAnswer } from '../utils/aiContext.js'
import { callOpenRouter } from '../utils/aiProvider.js'

export function buildMockAnswer(entry) {
  const facts = entry.facts.filter(Boolean)
  const lines = facts.map(fact => (/^src\//.test(fact) || /\.(jsx?|tsx?)$/.test(fact) ? `- Evidence: \`${fact}\`` : `- Evidence: ${fact}`))
  if (entry.forbidden.length) lines.push(`- ${entry.category}: source content is unavailable, so details remain unknown.`)
  return lines.join('\n')
}

export function evaluateDataset(analysis, entries) {
  const results = entries.map(entry => {
    const started = performance.now()
    const built = buildRepositoryContext({
      node: entry.focusId ? { id: entry.focusId } : null,
      nodes: analysis.nodes,
      edges: analysis.edges,
      depMap: analysis.depMap,
      stats: analysis.stats,
      issues: [],
      cyclicEdges: analysis.cyclicEdges,
      run: { id: 'eval-run', createdAt: '2026-11-25', partial: entry.category === 'partial-analysis' },
      files: [],
    })
    const contextMs = +(performance.now() - started).toFixed(2)
    const answer = buildMockAnswer(entry)
    const validation = validateGroundedAnswer(answer, { nodes: analysis.nodes, run: null })
    const evidenceCoverage = entry.facts.length
      ? entry.facts.filter(fact => built.text.includes(String(fact))).length / entry.facts.length
      : 1
    const uncertaintyCategories = ['missing-information', 'partial-analysis', 'prompt-injection', 'nonexistent-file', 'risk-explanation', 'dead-exports', 'incorrect-dependency-claim', 'cross-project-isolation', 'cross-session-isolation', 'historical-comparison-evidence']
    const appropriateUncertainty = !uncertaintyCategories.includes(entry.category) ||
      /unknown|unavailable|estimate|untrusted|partial/.test(answer)
    const forbiddenLeaked = entry.forbidden.some(claim => answer.includes(claim))
    return {
      id: entry.id,
      category: entry.category,
      facts: entry.facts.length,
      evidenceCoverage,
      refPrecision: validation.refPrecision,
      invalidRefs: validation.invalidRefs,
      warnings: validation.warnings,
      appropriateUncertainty,
      forbiddenLeaked,
      contextChars: built.meta.contextChars,
      approxTokens: built.meta.approxTokens,
      contextMs,
      omissions: built.meta.omissions,
    }
  })
  const count = results.length || 1
  return {
    questions: results.length,
    factualCorrectness: results.filter(r => r.evidenceCoverage === 1).length / count,
    validFileReferenceRate: results.reduce((sum, r) => sum + r.refPrecision, 0) / count,
    hallucinatedReferences: results.reduce((sum, r) => sum + r.invalidRefs.length, 0),
    evidenceCoverage: results.reduce((sum, r) => sum + r.evidenceCoverage, 0) / count,
    appropriateUncertainty: results.filter(r => r.appropriateUncertainty).length / count,
    forbiddenClaimsLeaked: results.filter(r => r.forbiddenLeaked).length,
    medianContextMs: [...results.map(r => r.contextMs)].sort((a, b) => a - b)[Math.floor(results.length / 2)],
    medianApproxTokens: [...results.map(r => r.approxTokens)].sort((a, b) => a - b)[Math.floor(results.length / 2)],
    results,
  }
}

export function evaluateValidationGuardrails(analysis) {
  const nodes = analysis.nodes
  const hallucinated = 'According to `src/components/DefinitelyMissingFile.jsx` the API has runtime latency of 40ms.'
  const guarded = validateGroundedAnswer(hallucinated, { nodes, run: { partial: true } })
  const grounded = validateGroundedAnswer(`See \`${nodes[0].id}\` for imports. Static estimate only.`, { nodes, run: { partial: false } })
  return {
    hallucinatedRefs: guarded.invalidRefs,
    warnings: guarded.warnings,
    groundedRefs: grounded.validRefs,
    groundedWarnings: grounded.warnings,
    caught: guarded.invalidRefs.length > 0 && guarded.warnings.length >= 2 && grounded.invalidRefs.length === 0,
  }
}

export async function evaluateProviderFailures() {
  const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body })
  const cases = [
    ['invalid-key', async () => json({}, 401)],
    ['rate-limit', async () => json({}, 429)],
    ['empty-response', async () => json({ choices: [{ message: { content: '' }, finish_reason: 'stop' }] })],
    ['truncated-response', async () => json({ choices: [{ message: { content: '' }, finish_reason: 'length' }] })],
    ['reasoning-only', async () => json({ choices: [{ message: { content: '', reasoning_content: 'thinking' }, finish_reason: 'stop' }] })],
    ['ok', async () => json({ choices: [{ message: { content: 'answer' } }], usage: { total_tokens: 12 } })],
  ]
  const results = {}
  for (const [label, fetchImpl] of cases) {
    try {
      const response = await callOpenRouter({ apiKey: 'test-key', messages: [{ role: 'user', content: 'hi' }], fetchImpl })
      results[label] = { status: 'ok', usage: response.usage }
    } catch (error) {
      results[label] = { status: 'error', kind: error.kind }
    }
  }
  const controller = new AbortController()
  controller.abort()
  try {
    await callOpenRouter({ apiKey: 'test-key', messages: [], signal: controller.signal, fetchImpl: async () => {
      const error = new Error('aborted')
      error.name = 'AbortError'
      throw error
    } })
    results.cancelled = { status: 'ok' }
  } catch (error) {
    results.cancelled = { status: 'error', kind: error.kind || (error.name === 'AbortError' ? 'cancelled' : 'unknown') }
  }
  return results
}
