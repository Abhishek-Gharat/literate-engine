import { Router } from 'express'
import { ownerFrom } from '../middleware/authorization.js'
import { BadRequestError, NotFoundError, ServiceUnavailableError } from '../errors/ApiError.js'
import { aiRateLimit } from '../middleware/aiRateLimit.js'
import {
  appendCopilotMessage,
  createCopilotConversation,
  createCopilotWorkflowRun,
  deleteCopilotArtifact,
  deleteCopilotConversation,
  getCopilotConversation,
  listCopilotArtifacts,
  listCopilotChangeProposals,
  listCopilotConversations,
  listCopilotMessages,
  listCopilotWorkflowRuns,
  renameCopilotConversation,
  saveCopilotArtifact,
  saveCopilotChangeProposal,
  updateCopilotWorkflowRun,
} from '../db/copilotQueries.js'
import { buildAuthorizedCopilotContext } from '../ai/copilot/context/authorizedContext.js'
import { executeCopilotTool, listCopilotTools } from '../ai/copilot/tools/toolRegistry.js'
import { listServerWorkflows, runServerWorkflow } from '../ai/copilot/workflows/workflowEngine.js'
import { orchestrateCopilotTurn } from '../ai/copilot/orchestration/copilotOrchestrator.js'
import { getAnalysisRun, getProject } from '../db/queries.js'
import { validateChangeProposal } from '../ai/copilot/validation/contracts.js'
import { isSensitivePath } from '../ai/copilot/safety/redaction.js'

const router = Router()

function noStore(res) {
  res.set('Cache-Control', 'no-store')
}

function guard(handler) {
  return (req, res, next) => {
    try {
      return handler(req, res, next)
    } catch (error) {
      if (/no such table|no such column/i.test(error?.message || '')) {
        return next(new ServiceUnavailableError('COPILOT_MIGRATION_REQUIRED', 'Copilot database migration has not been applied.'))
      }
      return next(error)
    }
  }
}

function owner(req) {
  return ownerFrom(req)
}

function requireId(value, name) {
  if (!value || !/^[\w-]{1,200}$/.test(String(value))) throw new BadRequestError(`Invalid ${name}.`)
  return String(value)
}

function authorizeResources(req) {
  const projectId = req.body?.projectId || null
  const runId = req.body?.runId || null
  const user = owner(req)
  const project = projectId ? getProject(projectId, user) : null
  const run = runId ? getAnalysisRun(runId, user) : null
  if (projectId && !project) throw new NotFoundError('PROJECT_NOT_FOUND', 'Project not found.')
  if (runId && !run) throw new NotFoundError('RUN_NOT_FOUND', 'Run not found.')
  if (project && run && run.projectId !== projectId) throw new NotFoundError('RUN_NOT_FOUND', 'Run not found.')
  return { project, run }
}

router.use((req, res, next) => {
  noStore(res)
  next()
})

router.get('/tools', (req, res) => res.status(200).json({ tools: listCopilotTools() }))
router.get('/workflows', (req, res) => res.status(200).json({ workflows: listServerWorkflows() }))

router.get('/conversations', guard((req, res) => {
  const projectId = req.query.projectId ? String(req.query.projectId) : null
  res.status(200).json({ conversations: listCopilotConversations(owner(req), { projectId }) })
}))

router.post('/conversations', guard((req, res) => {
  authorizeResources(req)
  const conversation = createCopilotConversation({
    title: req.body?.title,
    projectId: req.body?.projectId || null,
    runId: req.body?.runId || null,
    model: req.body?.model || null,
    metadata: req.body?.metadata || {},
  }, owner(req))
  res.status(201).json({ conversation })
}))

router.get('/conversations/:id', guard((req, res) => {
  res.status(200).json({ conversation: getCopilotConversation(requireId(req.params.id, 'conversation id'), owner(req)) })
}))

router.patch('/conversations/:id', guard((req, res) => {
  const conversation = renameCopilotConversation(requireId(req.params.id, 'conversation id'), req.body?.title, owner(req))
  res.status(200).json({ conversation })
}))

router.delete('/conversations/:id', guard((req, res) => {
  deleteCopilotConversation(requireId(req.params.id, 'conversation id'), owner(req))
  res.status(200).json({ id: req.params.id, deleted: true })
}))

router.get('/conversations/:id/messages', guard((req, res) => {
  res.status(200).json({ messages: listCopilotMessages(requireId(req.params.id, 'conversation id'), owner(req)) })
}))

router.post('/conversations/:id/messages', guard((req, res) => {
  const message = appendCopilotMessage(requireId(req.params.id, 'conversation id'), {
    id: req.body?.id,
    role: req.body?.role,
    content: req.body?.content,
    metadata: req.body?.metadata || {},
    createdAt: req.body?.createdAt,
  }, owner(req))
  res.status(201).json({ message })
}))

router.get('/artifacts', guard((req, res) => {
  const artifacts = listCopilotArtifacts(owner(req), {
    conversationId: req.query.conversationId ? String(req.query.conversationId) : null,
    projectId: req.query.projectId ? String(req.query.projectId) : null,
  })
  res.status(200).json({ artifacts })
}))

router.put('/artifacts/:id', guard((req, res) => {
  authorizeResources(req)
  const artifact = saveCopilotArtifact({
    ...(req.body || {}),
    id: requireId(req.params.id, 'artifact id'),
  }, owner(req))
  res.status(200).json({ artifact })
}))

router.delete('/artifacts/:id', guard((req, res) => {
  deleteCopilotArtifact(requireId(req.params.id, 'artifact id'), owner(req))
  res.status(200).json({ id: req.params.id, deleted: true })
}))

router.get('/workflow-runs', guard((req, res) => {
  const workflowRuns = listCopilotWorkflowRuns(owner(req), {
    conversationId: req.query.conversationId ? String(req.query.conversationId) : null,
  })
  res.status(200).json({ workflowRuns })
}))

router.post('/workflow-runs', guard((req, res) => {
  const workflowRun = createCopilotWorkflowRun(req.body || {}, owner(req))
  res.status(201).json({ workflowRun })
}))

router.patch('/workflow-runs/:id', guard((req, res) => {
  const workflowRun = updateCopilotWorkflowRun(requireId(req.params.id, 'workflow run id'), req.body || {}, owner(req))
  res.status(200).json({ workflowRun })
}))

router.get('/change-proposals', guard((req, res) => {
  res.status(200).json({
    changeProposals: listCopilotChangeProposals(owner(req), {
      conversationId: req.query.conversationId ? String(req.query.conversationId) : null,
    }),
  })
}))

router.post('/change-proposals', guard((req, res) => {
  const proposal = req.body?.proposal
  if (!validateChangeProposal(proposal)) throw new BadRequestError('Invalid change proposal.')
  const saved = saveCopilotChangeProposal({ ...proposal, ...(req.body || {}) }, owner(req))
  res.status(201).json({ changeProposal: saved })
}))

router.post('/tools/run', aiRateLimit, guard((req, res) => {
  const { project, run } = authorizeResources(req)
  const context = buildAuthorizedCopilotContext({
    run,
    project,
    nodeId: req.body?.nodeId || null,
    files: Array.isArray(req.body?.files) ? req.body.files.filter((file) => !isSensitivePath(file?.path || file?.name)) : [],
    evidence: req.body?.evidence || '',
  })
  res.status(200).json(executeCopilotTool(req.body?.tool, req.body?.input || {}, context, { approved: false }))
}))

router.post('/workflows/run', aiRateLimit, guard((req, res) => {
  const { project, run } = authorizeResources(req)
  const context = buildAuthorizedCopilotContext({
    run,
    project,
    nodeId: req.body?.nodeId || null,
    files: Array.isArray(req.body?.files) ? req.body.files : [],
  })
  const result = runServerWorkflow(req.body?.key, context, req.body?.inputs || {}, { approved: false })
  res.status(200).json(result)
}))

router.post('/turns', aiRateLimit, guard((req, res) => {
  const { project, run } = authorizeResources(req)
  const result = orchestrateCopilotTurn({
    question: req.body?.question || '',
    run,
    project,
    nodeId: req.body?.nodeId || null,
    files: Array.isArray(req.body?.files) ? req.body.files : [],
    evidence: req.body?.evidence || '',
  })
  res.status(200).json({
    summary: result.summary,
    evidence: result.evidenceText,
    plan: result.plan,
    results: result.results,
  })
}))

export default router
