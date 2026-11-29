import { executeCopilotTool } from '../tools/toolRegistry.js'
import { buildAuthorizedCopilotContext } from '../context/authorizedContext.js'
import { redactSecrets } from '../safety/redaction.js'

export function planCopilotTurn(question = '') {
  const text = String(question).toLowerCase()
  const target = String(question).match(/`([^`]+)`/)?.[1] || String(question).match(/([\w./-]+\.(?:jsx?|tsx?|css|json|md))/i)?.[1] || null
  const calls = []
  if (/\b(summar|overview|onboard|repository)\b/.test(text) || !target) {
    calls.push({ tool: 'get_repository_summary', input: {} })
  }
  if (target && /\b(impact|break|affected|dependents)\b/.test(text)) {
    calls.push({ tool: 'get_blast_radius', input: { path: target } })
  }
  if (target && /\b(imports|dependencies|depends)\b/.test(text)) {
    calls.push({ tool: 'get_direct_imports', input: { path: target } })
  }
  if (/\b(cycle|circular)\b/.test(text)) {
    calls.push({ tool: 'get_architecture_issues', input: { limit: 20 } })
  }
  return { calls: calls.slice(0, 8), target }
}

export function orchestrateCopilotTurn({ question = '', run = null, project = null, nodeId = null, files = [], evidence = '', options = {} } = {}) {
  const context = buildAuthorizedCopilotContext({ run, project, nodeId, files, evidence })
  const plan = planCopilotTurn(question)
  const results = []
  for (const call of plan.calls) {
    if (options.signal?.aborted) break
    results.push(executeCopilotTool(call.tool, call.input, context, options))
  }
  const evidenceText = results.filter((result) => result.ok).map((result) => ({ tool: result.tool, output: result.output }))
  return {
    context,
    plan,
    results,
    evidenceText: redactSecrets(JSON.stringify(evidenceText).slice(0, 6000)),
    summary: `${results.filter((result) => result.ok).length}/${results.length} repository tools completed.`,
  }
}
