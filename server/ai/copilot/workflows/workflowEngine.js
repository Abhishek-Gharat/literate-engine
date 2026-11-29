import { executeCopilotTool, listCopilotTools } from '../tools/toolRegistry.js'
import { validateWorkflowDefinition } from '../validation/contracts.js'
const WORKFLOW_STATES = {
  QUEUED: 'queued',
  RUNNING: 'running',
  PARTIAL: 'partially_completed',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
}

export const SERVER_WORKFLOWS = {
  complete_architecture_review: {
    title: 'Complete architecture review',
    steps: [
      { id: 'summary', tool: 'get_repository_summary' },
      { id: 'issues', tool: 'get_architecture_issues', input: { limit: 25 } },
      { id: 'files', tool: 'list_repository_files', input: { limit: 100 } },
    ],
  },
  impact_investigation: {
    title: 'Impact investigation',
    steps: [
      { id: 'impact', tool: 'get_blast_radius', input: { path: '{{target}}' }, when: { target: true } },
    ],
  },
  circular_dependency_investigation: {
    title: 'Circular dependency investigation',
    steps: [
      { id: 'cycles', tool: 'get_architecture_issues', input: { limit: 25 } },
      { id: 'path', tool: 'find_dependency_path', input: { from: '{{from}}', to: '{{to}}' }, when: { from: true, to: true } },
    ],
  },
  repository_onboarding: {
    title: 'Repository onboarding',
    steps: [
      { id: 'summary', tool: 'get_repository_summary' },
      { id: 'files', tool: 'list_repository_files', input: { limit: 100 } },
    ],
  },
  architectural_health_investigation: {
    title: 'Architectural health investigation',
    steps: [
      { id: 'summary', tool: 'get_repository_summary' },
      { id: 'issues', tool: 'get_architecture_issues', input: { limit: 50 } },
    ],
  },
}

export function listServerWorkflows() {
  return Object.entries(SERVER_WORKFLOWS).map(([key, definition]) => ({ key, ...definition }))
}

function interpolate(value, inputs) {
  if (typeof value !== 'string') return value
  return value.replace(/\{\{(\w+)\}\}/g, (_, key) => inputs[key] || '')
}

export function runServerWorkflow(key, context, inputs = {}, options = {}) {
  const definition = SERVER_WORKFLOWS[key]
  const run = {
    id: `server-workflow-${Date.now()}`,
    key,
    title: definition?.title || key,
    status: definition ? WORKFLOW_STATES.QUEUED : WORKFLOW_STATES.FAILED,
    currentStep: null,
    completedSteps: [],
    steps: [],
    outputs: {},
    error: null,
  }
  if (!definition) {
    run.error = 'Unknown workflow.'
    return run
  }
  const validation = validateWorkflowDefinition(definition)
  if (!validation.valid) {
    run.status = WORKFLOW_STATES.FAILED
    run.error = validation.error
    return run
  }
  run.status = WORKFLOW_STATES.RUNNING
  for (const step of definition.steps) {
    if (options.signal?.aborted) {
      run.status = WORKFLOW_STATES.CANCELLED
      run.error = 'Cancelled.'
      return run
    }
    if (step.when && Object.entries(step.when).some(([name, required]) => required && !inputs[name])) continue
    run.currentStep = step.id
    const args = Object.fromEntries(Object.entries(step.input || {}).map(([name, value]) => [name, interpolate(value, inputs)]))
    const result = executeCopilotTool(step.tool, args, context, options)
    run.steps.push({ id: step.id, tool: step.tool, status: result.ok ? 'completed' : 'failed', error: result.error || null })
    if (result.ok) {
      run.outputs[step.id] = result.output
      run.completedSteps.push(step.id)
    }
  }
  run.currentStep = null
  run.status = run.steps.some((step) => step.status === 'failed') ? WORKFLOW_STATES.PARTIAL : WORKFLOW_STATES.COMPLETED
  return run
}

export function listServerTools() {
  return listCopilotTools()
}
