import { WORKFLOW_KEYS } from '../constants/index.js'
import { executeTool, isGraphAction } from '../tools/toolRegistry.js'
import { createMarkdownReport, createFolderStructureArtifact } from '../state/artifactFactory.js'
import { architectureDesigner, reviewCapability } from '../agents/capabilities.js'

export const WORKFLOW_DEFINITIONS = {
  [WORKFLOW_KEYS.architectureReview]: {
    title: 'Complete architecture review',
    steps: [
      { id: 'summary', tool: 'get_repository_summary' },
      { id: 'issues', tool: 'get_architecture_issues', input: { limit: 25 } },
      { id: 'folders', tool: 'list_repository_files', input: { limit: 100 } },
    ],
  },
  [WORKFLOW_KEYS.impactInvestigation]: {
    title: 'Impact investigation',
    steps: [
      { id: 'resolve', tool: 'search_repository', input: { query: '{{target}}' } },
      { id: 'impact', tool: 'get_blast_radius', input: { path: '{{target}}' }, when: { target: true } },
    ],
  },
  [WORKFLOW_KEYS.cycleInvestigation]: {
    title: 'Circular dependency investigation',
    steps: [
      { id: 'cycles', tool: 'get_architecture_issues', input: { kind: 'cycle', limit: 25 } },
      { id: 'paths', tool: 'find_dependency_path', input: { from: '{{from}}', to: '{{to}}' }, when: { from: true, to: true } },
    ],
  },
  [WORKFLOW_KEYS.refactorPreparation]: {
    title: 'Refactoring preparation',
    steps: [
      { id: 'inspect', tool: 'inspect_file', input: { path: '{{target}}' } },
      { id: 'imports', tool: 'get_direct_imports', input: { path: '{{target}}' } },
      { id: 'impact', tool: 'get_blast_radius', input: { path: '{{target}}' } },
    ],
  },
  [WORKFLOW_KEYS.folderRestructuring]: {
    title: 'Folder restructuring',
    steps: [
      { id: 'files', tool: 'list_repository_files', input: { limit: 100 } },
      { id: 'design', tool: 'generate_folder_structure' },
    ],
  },
  [WORKFLOW_KEYS.architectureComparison]: {
    title: 'Architecture comparison',
    steps: [
      { id: 'summary', tool: 'get_repository_summary' },
      { id: 'files', tool: 'list_repository_files', input: { limit: 100 } },
    ],
  },
  [WORKFLOW_KEYS.repositoryOnboarding]: {
    title: 'Repository onboarding',
    steps: [
      { id: 'summary', tool: 'get_repository_summary' },
      { id: 'folders', tool: 'list_repository_files', input: { limit: 100 } },
    ],
  },
  [WORKFLOW_KEYS.healthInvestigation]: {
    title: 'Architectural health investigation',
    steps: [
      { id: 'summary', tool: 'get_repository_summary' },
      { id: 'issues', tool: 'get_architecture_issues', input: { limit: 50 } },
    ],
  },
}

const DESIGN_TOOLS = new Set(['generate_folder_structure', 'generate_architecture'])

function interpolate(value, inputs) {
  if (typeof value !== 'string') return value
  return value.replace(/\{\{(\w+)\}\}/g, (_, key) => inputs[key] || '')
}

function conditionMet(step, inputs) {
  if (!step.when) return true
  return Object.entries(step.when).every(([key, required]) => !required || Boolean(inputs[key]))
}

export function listWorkflowDefinitions() {
  return Object.entries(WORKFLOW_DEFINITIONS).map(([key, definition]) => ({ key, ...definition }))
}

export async function runWorkflow(key, context, { inputs = {}, refs = {}, signal = null, stepRunner = null } = {}) {
  const definition = WORKFLOW_DEFINITIONS[key]
  const run = {
    id: `workflow-run-${Date.now()}`,
    key,
    title: definition?.title || key,
    status: definition ? 'running' : 'failed',
    currentStep: null,
    completedSteps: [],
    steps: [],
    artifacts: [],
    graphActions: [],
    error: null,
  }
  if (!definition) {
    run.error = 'Unknown workflow.'
    return run
  }
  if (signal?.aborted) {
    run.status = 'cancelled'
    run.error = 'Cancelled by user.'
    return run
  }
  const nodeIds = (context?.nodes || []).map((node) => node.id)
  for (const step of definition.steps) {
    await Promise.resolve()
    if (signal?.aborted) {
      run.status = 'cancelled'
      run.error = 'Cancelled by user.'
      run.currentStep = null
      return run
    }
    if (!conditionMet(step, inputs)) continue
    run.currentStep = step.id
    if (typeof stepRunner === 'function') {
      const custom = await stepRunner(step, { inputs, context, signal })
      if (signal?.aborted) {
        run.status = 'cancelled'
        run.error = 'Cancelled by user.'
        run.currentStep = null
        return run
      }
      run.steps.push(custom || { id: step.id, tool: step.tool, status: 'completed', summary: 'Completed.' })
      if (!custom || custom.status !== 'failed') run.completedSteps.push(step.id)
      continue
    }
    if (DESIGN_TOOLS.has(step.tool)) {
      const design = architectureDesigner(context, inputs.objective || definition.title, refs)
      run.artifacts.push(design.artifact, reviewCapability(design.proposal, context).summary)
      run.steps.push({ id: step.id, tool: step.tool, status: 'completed', summary: 'Generated proposal artifact.' })
      run.completedSteps.push(step.id)
      continue
    }
    const args = Object.fromEntries(Object.entries(step.input || {}).map(([name, value]) => [name, interpolate(value, inputs)]))
    const entry = executeTool(step.tool, args, context, { nodeIds })
    run.steps.push({
      id: step.id,
      tool: step.tool,
      status: entry.ok ? 'completed' : 'failed',
      summary: entry.ok ? 'Completed using analyzed snapshot.' : entry.error,
    })
    if (!entry.ok) continue
    run.completedSteps.push(step.id)
    if (isGraphAction(entry)) run.graphActions.push(entry.output)
    if (step.tool === 'get_blast_radius' && entry.output && !entry.output.error) {
      const artifact = createMarkdownReport('Impact investigation', [
        '# Impact investigation',
        '',
        `- Source: \`${entry.output.sourceId}\``,
        `- Direct dependents: ${entry.output.directCount}`,
        `- Transitive dependents: ${entry.output.indirectCount}`,
        `- Maximum depth: ${entry.output.maxDepth}`,
        '',
        ...entry.output.ordered.slice(0, 60).map((item) => `${'  '.repeat(item.depth)}- \`${item.id}\` (depth ${item.depth})`),
      ].join('\n'), refs)
      run.artifacts.push(artifact)
    }
    if (step.tool === 'get_repository_summary') {
      run.artifacts.push(createFolderStructureArtifact(context.nodes, refs))
    }
  }
  if (signal?.aborted || run.status === 'cancelled') {
    run.status = 'cancelled'
    run.error = 'Cancelled by user.'
    run.currentStep = null
    return run
  }
  const failed = run.steps.some((step) => step.status === 'failed')
  run.status = failed ? 'partially_completed' : 'completed'
  run.currentStep = null
  run.artifacts = run.artifacts.filter(Boolean)
  return run
}
