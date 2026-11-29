import { useState, useCallback, useMemo, useRef, useEffect, lazy, Suspense } from 'react'
import FileInput from './components/FileInput'
import GraphCanvas from './components/GraphCanvas'
import NodeInspector from './components/NodeInspector'
import NodesLegend from './components/NodesLegend'
import { useGraphBuilder } from './hooks/useGraphBuilder'
import { useAIExplain } from './hooks/useAIExplain'
import { useNodeSelection } from './hooks/useNodeSelection'
import { useApiKey } from './hooks/useApiKey'
import { ImportList } from './components/NodeCard'
import { computeBlastRadius } from './utils/impactAnalysis.js'
import { buildReviewDigest } from './utils/reviewBuilder.js'
import { useArchReview } from './hooks/useArchReview.js'
import ReviewModal from './components/review/ReviewModal.jsx'
import { useRefactorPlan } from './hooks/useRefactorPlan.js'
import RefactorModal from './components/refactor/RefactorModal.jsx'
import SettingsModal from './components/modals/SettingsModal.jsx'
import CreateProjectModal from './components/modals/CreateProjectModal.jsx'
import ProjectOverview from './components/projects/ProjectOverview.jsx'
import { listProjects, createProject, isBackendAvailable } from './services/projectsApi.js'
import { listRuns, getRun } from './services/runsApi.js'
import { COLORS } from './styles/constants.js'
import { DEMO_ANALYSIS_RESULT, DEMO_STATS } from './demo/demoData.js'
import { ArchitectureToolbar } from './components/architecture/ArchitectureToolbar.jsx'
import { prioritizeIssues } from './utils/issuePrioritizer.js'
import { evaluateNodeFilter } from './utils/architectureFilters.js'
import { diffRuns } from './utils/runDiff.js'
import { findRunByUrlId } from './utils/runSelection.js'
import { ownsRequest } from './utils/requestOwnership.js'
import { clearCsrfToken } from './services/csrfHeaders.js'
import { AnimateTabs, AnimateTooltip } from './components/ui/animate'
import ArchitectureWorkspace from './components/architecture/ArchitectureWorkspace.jsx'
import AppLayout from './layouts/AppLayout.jsx'
import { Button } from './components/ui'
import AuthScreen from './components/auth/AuthScreen.jsx'
import AccountMenu from './components/auth/AccountMenu.jsx'
import { useAuth } from './hooks/useAuth.js'
import { useModelSelection } from './hooks/useModelSelection.js'
import { isAuthMode } from './services/runtimeConfig.js'
import { COPILOT_PATH } from './features/copilot/constants/index.js'
import { createWorkspaceSession, exitSessionHistory, sessionFromUrl, writeSessionHistory } from './features/copilot/state/workspaceSession.js'
import './components/architecture/architecture.css'
import './features/copilot/styles/copilot.css'
import {
  Plus, Settings, ChevronDown, Layers, GitBranch, Play, Activity, X, Check, Boxes, Sparkles,
} from 'lucide-react'

const CopilotWorkspace = lazy(() => import('./features/copilot/components/CopilotWorkspace.jsx'))
const FloatingCopilotDock = lazy(() => import('./features/copilot/components/FloatingCopilotDock.jsx'))
const CopilotErrorBoundary = lazy(() => import('./features/copilot/components/shared/CopilotErrorBoundary.jsx'))

export default function App() {
  const {
    buildGraph,
    loadSnapshot,
    resetGraph,
    nodes,
    edges,
    cyclicEdges,
    depMap,
    stats,
    unresolvedImports,
    loading: analysisLoading,
    error: analysisError
  } = useGraphBuilder()

  const { model: selectedModel, handleModelChange, models } = useModelSelection()
  const { messages, loading: aiLoading, error: aiError, contextMeta: aiContextMeta, sendMessage, clearChat, cancelRequest: cancelAiRequest, retry: retryAi, hydrateMessages, provideAnswer, providerLimit, clearProviderLimit } = useAIExplain(selectedModel)
  const { selectedNode, selectNode, closeInspector } = useNodeSelection()
  const { apiKey, handleApiKeyChange } = useApiKey()
  const review = useArchReview(selectedModel)
  const { resetReview } = review
  const refactorPlan = useRefactorPlan(selectedModel)
  const { resetPlan } = refactorPlan
  const auth = useAuth()
  const identityRef = useRef(auth.user?.id)
  identityRef.current = auth.user?.id

  // Navigation and Workspace state
  // Levels: Level 1 (Global Shell), Level 2 (Project), Level 3 (Run / Mode), Level 4 (Canvas Workspace)
  const [navTab, setNavTab] = useState('overview') // 'overview' | 'architecture' | 'runs' | 'import'
  const [selectedProject, setSelectedProject] = useState(null)
  const [projects, setProjects] = useState([])
  const [runs, setRuns] = useState([])
  const [selectedRun, setSelectedRun] = useState(null)
  const [demoMode, setDemoMode] = useState(false)
  const [workspaceError, setWorkspaceError] = useState(null)

  // Modals & Panels
  const [showSettings, setShowSettings] = useState(false)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')
  const [newProjectDesc, setNewProjectDesc] = useState('')
  const [createError, setCreateError] = useState('')
  const [createSuccess, setCreateSuccess] = useState('')
  const [creatingProject, setCreatingProject] = useState(false)
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false)

  // Workspace sub-state
  const [activeFiles, setActiveFiles] = useState([])
  const [refactorIssue, setRefactorIssue] = useState(null)
  const [showRefactor, setShowRefactor] = useState(false)
  const [showReview, setShowReview] = useState(false)
  const [search, setSearch] = useState('')
  const [showImpact, setShowImpact] = useState(false)
  const [issuesPanelOpen, setIssuesPanelOpen] = useState(false)
  const [hasAutoOpenedIssues, setHasAutoOpenedIssues] = useState(false)
  const [viewMode, setViewMode] = useState('folder')
  const [sourceSignal, setSourceSignal] = useState(0)
  const [issuesSignal, setIssuesSignal] = useState(0)

  // Architecture Filters state
  const [typeFilter, setTypeFilter] = useState('all')
  const [riskFilter, setRiskFilter] = useState('all')
  const [issueFilter, setIssueFilter] = useState('all')

  const graphCanvasRef = useRef(null)
  const projectMenuRef = useRef(null)
  const architectureStateRef = useRef(null)
  const consumedPromptsRef = useRef(new Set())
  const activeHighlightRef = useRef(null)

  const [isCopilotRoute, setIsCopilotRoute] = useState(() => window.location.pathname === COPILOT_PATH)
  const [copilotSession, setCopilotSession] = useState(() => (
    window.location.pathname === COPILOT_PATH ? sessionFromUrl() : null
  ))
  const [initialPrompt, setInitialPrompt] = useState(null)
  const [copilotScope, setCopilotScope] = useState('repository')
  const [copilotHighlightIds, setCopilotHighlightIds] = useState(null)
  const [copilotFocusNodeId, setCopilotFocusNodeId] = useState(null)
  const [copilotIsolatedIds, setCopilotIsolatedIds] = useState(null)
  const [copilotRestoreSignal, setCopilotRestoreSignal] = useState(0)
  const [copilotRetryKey, setCopilotRetryKey] = useState(0)

  // Prioritized architecture issues from real graph signals
  const prioritizedIssues = useMemo(() => {
    return prioritizeIssues({ nodes, edges, cyclicEdges, stats, unresolvedImports })
  }, [nodes, edges, cyclicEdges, stats, unresolvedImports])

  // Run diff: compare selectedRun vs latest run in the project (only meaningful if not the latest)
  const runDiffResult = useMemo(() => {
    if (!selectedRun || !runs || runs.length < 2) return null
    const latestRun = runs[0]
    if (!latestRun || latestRun.id === selectedRun.id) return null
    return diffRuns(selectedRun, latestRun)
  }, [selectedRun, runs])

  // Filtered node IDs based on active type, risk, and issue filters
  const filteredNodeIds = useMemo(() => {
    const isFiltered = typeFilter !== 'all' || riskFilter !== 'all' || issueFilter !== 'all'
    if (!isFiltered) return null

    const cyclicNodeIds = new Set()
    for (const ce of cyclicEdges || []) {
      if (ce.source) cyclicNodeIds.add(ce.source)
      if (ce.target) cyclicNodeIds.add(ce.target)
    }

    const unresolvedNodeIds = new Set()
    for (const item of unresolvedImports || []) {
      const src = item.source || item.file
      if (src) unresolvedNodeIds.add(src)
    }
    for (const n of nodes) {
      if (n.unresolvedImports?.length || n.data?.unresolvedImports?.length) {
        unresolvedNodeIds.add(n.id)
      }
    }

    const highImpactNodeIds = new Set()
    for (const n of nodes) {
      const fanIn = n.importedBy?.length || n.data?.importedBy?.length || 0
      if (fanIn >= 8) highImpactNodeIds.add(n.id)
    }

    const matching = []
    for (const n of nodes) {
      if (evaluateNodeFilter(n, {
        typeFilter,
        riskFilter,
        issueFilter,
        cyclicNodeIds,
        unresolvedNodeIds,
        highImpactNodeIds,
      })) {
        matching.push(n.id)
      }
    }
    return matching
  }, [nodes, cyclicEdges, typeFilter, riskFilter, issueFilter, unresolvedImports])

  // Demo run representation for runs history
  const demoRunItem = useMemo(() => ({
    id: 'demo-run',
    projectId: 'demo-project',
    createdAt: '2026-10-05T12:00:00.000Z',
    stats: DEMO_STATS,
    snapshot: DEMO_ANALYSIS_RESULT,
    unresolvedImports: [],
    analysisErrors: []
  }), [])

  // Sync state to URL search parameters for back/forward navigation and refresh persistence
  const syncStateToUrl = useCallback((project, tab, run) => {
    try {
      const url = new URL(window.location.href)
      if (project) {
        url.searchParams.set('project', project.id === 'demo-project' ? 'demo' : project.id)
      } else {
        url.searchParams.delete('project')
      }
      if (tab) {
        url.searchParams.set('tab', tab)
      } else {
        url.searchParams.delete('tab')
      }
      if (run) {
        url.searchParams.set('run', run.id)
      } else {
        url.searchParams.delete('run')
      }
      window.history.pushState(null, '', url.pathname + url.search)
    } catch {
      // Browser environment fallback
    }
  }, [])

  const handleArchitectureSnapshot = useCallback((value) => {
    if (typeof value === 'function') architectureStateRef.current = { capture: value }
    else architectureStateRef.current = value
  }, [])

  const updateCopilotSession = useCallback((next) => {
    setCopilotSession(next)
    if (window.location.pathname === COPILOT_PATH && next) writeSessionHistory(next, { replace: true })
  }, [])

  const openCopilot = useCallback((question = '', options = {}) => {
    if (architectureStateRef.current?.capture) {
      architectureStateRef.current = architectureStateRef.current.capture()
    }
    const promptId = options.promptId || `${Date.now()}-${Math.random().toString(36).slice(2)}`
    const session = createWorkspaceSession({
      projectId: options.projectId || selectedProject?.id || null,
      runId: options.runId || selectedRun?.id || null,
      selectedNodeId: options.nodeId || selectedNode?.id || null,
      contextScope: options.scope || copilotScope || 'repository',
      view: options.view || 'chat',
      graphState: {
        highlightIds: copilotHighlightIds || activeHighlightRef.current || null,
        selectedNodeId: selectedNode?.id || null,
        showImpact: Boolean(showImpact),
        viewMode,
        viewport: architectureStateRef.current?.viewport || null,
      },
    })
    setCopilotFocusNodeId(null)
    setCopilotIsolatedIds(null)
    setCopilotScope(session.contextScope)
    setCopilotSession(session)
    setIsCopilotRoute(true)
    writeSessionHistory(session)
    const text = String(question || '').trim()
    if (text && !consumedPromptsRef.current.has(promptId)) {
      consumedPromptsRef.current.add(promptId)
      setInitialPrompt({ id: promptId, text })
    }
  }, [selectedProject, selectedRun, selectedNode, copilotScope, copilotHighlightIds, showImpact, viewMode])

  const closeCopilot = useCallback(() => {
    exitSessionHistory(copilotSession || createWorkspaceSession({ projectId: selectedProject?.id, runId: selectedRun?.id }))
    setIsCopilotRoute(false)
    setCopilotSession(null)
    setInitialPrompt(null)
    setCopilotHighlightIds(null)
    setCopilotFocusNodeId(null)
    setCopilotIsolatedIds(null)
  }, [copilotSession, selectedProject, selectedRun])

  const applyCopilotGraphAction = useCallback((action) => {
    if (!action || action.kind !== 'graph_action') return
    const input = action.input || {}
    if (action.type === 'highlight_nodes' && Array.isArray(input.nodeIds)) {
      setCopilotHighlightIds(input.nodeIds.slice(0, 80))
      return
    }
    if (action.type === 'highlight_edges' && Array.isArray(input.edgeIds)) {
      const ids = new Set(input.edgeIds)
      const nodeIds = edges.filter((edge) => ids.has(edge.id)).flatMap((edge) => [edge.source, edge.target])
      setCopilotHighlightIds([...new Set(nodeIds)].slice(0, 80))
      return
    }
    if (action.type === 'focus_node' || action.type === 'isolate_subgraph') {
      const node = nodes.find((item) => item.id === input.nodeId)
      if (node) {
        setCopilotFocusNodeId(node.id)
        graphCanvasRef.current?.focusNode?.(node.id)
      }
      if (action.type === 'isolate_subgraph' && input.nodeId) {
        setCopilotIsolatedIds([input.nodeId])
        setCopilotHighlightIds([input.nodeId])
      }
      return
    }
    if (action.type === 'expand_folder' || action.type === 'collapse_folder') {
      const current = architectureStateRef.current || {}
      const collapsed = new Set(Array.isArray(current.collapsedFolders) ? current.collapsedFolders : [])
      if (action.type === 'expand_folder') collapsed.delete(input.path)
      else collapsed.add(input.path)
      architectureStateRef.current = { ...current, collapsedFolders: [...collapsed] }
      return
    }
    if (action.type === 'change_graph_view') {
      setViewMode(input.view === 'component' ? 'component' : 'folder')
      return
    }
    if (action.type === 'restore_graph_view') {
      setCopilotHighlightIds(null)
      setCopilotFocusNodeId(null)
      setCopilotIsolatedIds(null)
      setViewMode(copilotSession?.graphState?.viewMode || 'folder')
      setCopilotRestoreSignal((value) => value + 1)
    }
  }, [edges, nodes, copilotSession])

  // Load a specific run snapshot into the graph state
  const handleLoadRun = useCallback((snapshot, run) => {
    setTypeFilter('all')
    setRiskFilter('all')
    setIssueFilter('all')
    setSearch('')
    setShowImpact(false)
    closeInspector()
    loadSnapshot({
      nodes: snapshot.nodes,
      edges: snapshot.edges,
      depMap: snapshot.depMap,
      cyclicEdges: snapshot.cyclicEdges,
      stats: run.stats,
      unresolvedImports: run.unresolvedImports || snapshot.unresolvedImports || [],
      analysisErrors: run.analysisErrors || snapshot.analysisErrors || [],
      runId: run.id
    })
    setSelectedRun(run)
    setNavTab('architecture')
  }, [loadSnapshot, closeInspector])

  // Demo Project Launcher
  const handleTryDemo = useCallback((targetTab = 'overview') => {
    setIsProjectMenuOpen(false)
    setTypeFilter('all')
    setRiskFilter('all')
    setIssueFilter('all')
    setSearch('')
    const demoProj = {
      id: 'demo-project',
      name: 'ShopApp Demo',
      description: 'Interactive demo project showcasing React architecture features',
      runCount: 1,
      _demo: true
    }
    setSelectedProject(demoProj)
    setRuns([demoRunItem])
    setSelectedRun(demoRunItem)
    handleLoadRun(DEMO_ANALYSIS_RESULT, demoRunItem)
    setDemoMode(true)
    setNavTab(targetTab)
    syncStateToUrl(demoProj, targetTab, demoRunItem)
  }, [handleLoadRun, demoRunItem, syncStateToUrl])

  // The runs list endpoint returns metadata only (no snapshot). Fetch the full
  // run detail for the runs the UI needs up front, otherwise the architecture
  // view opens empty when a run is linked via the URL.
  const loadRunDetail = useCallback(async (run) => {
    if (!run) return null
    if (run.snapshot) return run
    try {
      const full = await getRun(run.id)
      if (full?.snapshot) return { ...run, ...full }
    } catch (e) {
      console.warn('Failed to load run details:', e)
    }
    return run
  }, [])

  const hydrateRuns = useCallback(async (runList, extraIds = []) => {
    if (!Array.isArray(runList) || runList.length === 0) return runList || []
    const targets = new Set([runList[0]?.id, ...extraIds].filter(Boolean))
    const hydrated = []
    for (const run of runList) {
      hydrated.push(targets.has(run.id) ? await loadRunDetail(run) : run)
    }
    return hydrated
  }, [loadRunDetail])

  // Exit demo cleanly without leaving stale demo data
  const handleExitDemo = useCallback(() => {
    setDemoMode(false)
    setTypeFilter('all')
    setRiskFilter('all')
    setIssueFilter('all')
    setSearch('')
    resetGraph()
    closeInspector()
    setShowImpact(false)
    setShowRefactor(false)
    setRefactorIssue(null)
    if (projects.length > 0) {
      const first = projects[0]
      setSelectedProject(first)
      listRuns(first.id).then(async r => {
        setRuns(await hydrateRuns(r))
        setSelectedRun(null)
        setNavTab('overview')
        syncStateToUrl(first, 'overview', null)
      })
    } else {
      setSelectedProject(null)
      setSelectedRun(null)
      setRuns([])
      setNavTab('overview')
      syncStateToUrl(null, 'overview', null)
    }
  }, [resetGraph, closeInspector, projects, syncStateToUrl, hydrateRuns])

  // Select project handler (Project Home / Overview by default)
  const handleSelectProject = useCallback(async (project) => {
    if (!project) return
    setIsProjectMenuOpen(false)
    setDemoMode(false)
    setTypeFilter('all')
    setRiskFilter('all')
    setIssueFilter('all')
    setSearch('')
    setSelectedProject(project)
    setSelectedRun(null)
    resetGraph()
    closeInspector()
    setShowImpact(false)
    setShowRefactor(false)
    setRefactorIssue(null)
    setNavTab('overview')

    try {
      const projectRuns = await listRuns(project.id)
      setRuns(await hydrateRuns(projectRuns))
      syncStateToUrl(project, 'overview', null)
    } catch (err) {
      console.error('Failed to fetch runs for project:', err)
    }
  }, [resetGraph, closeInspector, syncStateToUrl, hydrateRuns])

  const aiScopeKey = `${selectedProject?.id || ''}:${selectedRun?.id || ''}`
  useEffect(() => {
    clearChat()
  }, [aiScopeKey, clearChat])

  // Load project list on mount and handle initial URL state / refresh restoration
  useEffect(() => {
    const ownerId = auth.user?.id
    let cancelled = false
    const isCurrent = () => !cancelled && ownsRequest(identityRef.current, ownerId, isAuthMode())

    async function init() {
      if (isAuthMode() && !auth.user) return
      setWorkspaceError(null)
      try {
        const allProjects = await listProjects()
        if (!isCurrent()) return
        setProjects(allProjects || [])

        const params = new URLSearchParams(window.location.search)
        const urlProject = params.get('project')
        const urlTab = params.get('tab')
        const urlRun = params.get('run')
        const copilotPath = window.location.pathname === COPILOT_PATH
        setIsCopilotRoute(copilotPath)
        if (copilotPath) {
          const restored = sessionFromUrl(window.location.search, window.history.state)
          const session = restored || createWorkspaceSession({
            projectId: urlProject === 'demo' ? null : urlProject,
            runId: urlRun,
            conversationId: params.get('conversation'),
            view: params.get('view') || 'chat',
          })
          if (!restored) writeSessionHistory(session, { replace: true })
          setCopilotSession(session)
        }

        if (urlProject === 'demo' && !isAuthMode()) {
          handleTryDemo(urlTab || 'overview')
          return
        }

        if (urlProject && allProjects) {
          const matchedProj = allProjects.find(p => p.id === urlProject)
          if (matchedProj) {
            setSelectedProject(matchedProj)
            const projectRuns = await listRuns(matchedProj.id)
            if (!isCurrent()) return
            const hydratedRuns = await hydrateRuns(projectRuns, urlRun ? [urlRun] : [])
            if (!isCurrent()) return
            setRuns(hydratedRuns || [])
            const urlSelectedRun = findRunByUrlId(hydratedRuns, urlRun)
            if (urlSelectedRun) setSelectedRun(urlSelectedRun)
            if (urlTab === 'architecture') {
              if (urlRun && hydratedRuns) {
                const matchedRun = hydratedRuns.find(r => r.id === urlRun)
                if (matchedRun?.snapshot) handleLoadRun(matchedRun.snapshot, matchedRun)
              } else if (hydratedRuns && hydratedRuns.length > 0) {
                handleLoadRun(hydratedRuns[0].snapshot, hydratedRuns[0])
              }
            }
            setNavTab(urlTab || 'overview')
            return
          }
        }

        if (allProjects && allProjects.length > 0) {
          const first = allProjects[0]
          setSelectedProject(first)
          const firstRuns = await listRuns(first.id)
          if (!isCurrent()) return
          const hydratedFirstRuns = await hydrateRuns(firstRuns, urlRun ? [urlRun] : [])
          if (!isCurrent()) return
          setRuns(hydratedFirstRuns || [])
          const firstUrlRun = findRunByUrlId(hydratedFirstRuns, urlRun)
          if (firstUrlRun) setSelectedRun(firstUrlRun)
          if (urlTab === 'architecture' && hydratedFirstRuns && hydratedFirstRuns.length > 0) {
            const targetRun = (urlRun && hydratedFirstRuns.find(r => r.id === urlRun)) || hydratedFirstRuns[0]
            setSelectedRun(targetRun)
            if (targetRun.snapshot) handleLoadRun(targetRun.snapshot, targetRun)
            setNavTab('architecture')
          } else {
            setNavTab(urlTab || 'overview')
          }
        } else {
          setNavTab('overview')
        }
      } catch (err) {
        if (!isCurrent()) return
        console.error('Initial state load failed:', err)
        setWorkspaceError(err.message || 'Unable to load workspace data.')
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [auth.user, auth.user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Handle browser back and forward events (popstate)
  useEffect(() => {
    const ownerId = auth.user?.id
    let cancelled = false
    const isCurrent = () => !cancelled && ownsRequest(identityRef.current, ownerId, isAuthMode())
    const handlePopState = async () => {
      if (isAuthMode() && !auth.user) return
      const params = new URLSearchParams(window.location.search)
      const urlProject = params.get('project')
      const urlTab = params.get('tab')
      const urlRun = params.get('run')
      const copilotPath = window.location.pathname === COPILOT_PATH
      if (copilotPath && architectureStateRef.current?.capture) {
        architectureStateRef.current = architectureStateRef.current.capture()
      }
      setIsCopilotRoute(copilotPath)
      if (copilotPath) {
        const restored = sessionFromUrl(window.location.search, window.history.state)
        const session = restored || createWorkspaceSession({
          projectId: urlProject === 'demo' ? null : urlProject,
          runId: urlRun,
          conversationId: params.get('conversation'),
          view: params.get('view') || 'chat',
        })
        if (!restored) writeSessionHistory(session, { replace: true })
        setCopilotSession(session)
      } else {
        setCopilotSession(null)
      }

      if (urlProject === 'demo' && !isAuthMode()) {
        handleTryDemo(urlTab || 'overview')
        return
      }

      if (urlProject) {
        const allProjects = await listProjects()
        if (!isCurrent()) return
        const matched = allProjects.find(p => p.id === urlProject)
        if (matched) {
          setSelectedProject(matched)
          const projectRuns = await listRuns(matched.id)
          if (!isCurrent()) return
          const hydratedRuns = await hydrateRuns(projectRuns, urlRun ? [urlRun] : [])
          if (!isCurrent()) return
          setRuns(hydratedRuns || [])
          if (urlTab === 'architecture') {
            if (urlRun && hydratedRuns) {
              const matchedRun = hydratedRuns.find(r => r.id === urlRun)
              if (matchedRun?.snapshot) handleLoadRun(matchedRun.snapshot, matchedRun)
            } else if (hydratedRuns && hydratedRuns.length > 0) {
              handleLoadRun(hydratedRuns[0].snapshot, hydratedRuns[0])
            }
          } else {
            setSelectedRun(null)
          }
        }
      }
      setNavTab(urlTab || 'overview')
    }

    window.addEventListener('popstate', handlePopState)
    return () => {
      cancelled = true
      window.removeEventListener('popstate', handlePopState)
    }
  }, [handleTryDemo, handleLoadRun, hydrateRuns, auth.user, auth.user?.id])

  useEffect(() => {
    if (!isAuthMode()) return
    clearCsrfToken()
    setCopilotSession(null)
    setInitialPrompt(null)
    setCopilotHighlightIds(null)
    setIsCopilotRoute(window.location.pathname === COPILOT_PATH)
    setSelectedProject(null)
    setProjects([])
    setRuns([])
    setSelectedRun(null)
    setDemoMode(false)
    setWorkspaceError(null)
    setShowSettings(false)
    setShowCreateModal(false)
    setNewProjectName('')
    setNewProjectDesc('')
    setCreateError('')
    setCreateSuccess('')
    setActiveFiles([])
    setRefactorIssue(null)
    setShowRefactor(false)
    setShowReview(false)
    setSearch('')
    setShowImpact(false)
    setIssuesPanelOpen(false)
    setHasAutoOpenedIssues(false)
    setViewMode('folder')
    setSourceSignal((value) => value + 1)
    setIssuesSignal((value) => value + 1)
    setTypeFilter('all')
    setRiskFilter('all')
    setIssueFilter('all')
    resetGraph()
    clearChat()
    resetReview()
    resetPlan()
    closeInspector()
    handleApiKeyChange('')
  }, [auth.user, auth.user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Click outside to close project selector dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (projectMenuRef.current && !projectMenuRef.current.contains(event.target)) {
        setIsProjectMenuOpen(false)
      }
    }
    if (isProjectMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isProjectMenuOpen])

  // Create project handler -> opens clean Project Home (Overview)
  const handleCreateProject = useCallback(async () => {
    if (!newProjectName.trim()) {
      setCreateError('Project name is required')
      return
    }
    setCreatingProject(true)
    setCreateError('')
    try {
      const project = await createProject(newProjectName.trim(), newProjectDesc.trim())
      setProjects(prev => [project, ...prev.filter(p => p.id !== project.id)])
      setSelectedProject(project)
      setRuns([])
      setSelectedRun(null)
      resetGraph()
      closeInspector()
        setShowImpact(false)
      setShowRefactor(false)
      setRefactorIssue(null)
      setCreateSuccess(`Project "${project.name}" created!`)
      setShowCreateModal(false)
      setNewProjectName('')
      setNewProjectDesc('')
      setIsProjectMenuOpen(false)
      setNavTab('overview')
      syncStateToUrl(project, 'overview', null)
    } catch (err) {
      setCreateError(err.message || 'Failed to create project')
    } finally {
      setCreatingProject(false)
    }
  }, [newProjectName, newProjectDesc, resetGraph, closeInspector, syncStateToUrl])

  // Run selection callback
  const handleSelectRun = useCallback(async (runOrId) => {
    let run = typeof runOrId === 'string' ? runs.find(r => r.id === runOrId) : runOrId
    if (!run && typeof runOrId === 'string') {
      try {
        run = await getRun(runOrId)
      } catch (e) {
        console.warn('Failed to load run:', e)
      }
    }
    if (run) {
      if (run.snapshot) {
        handleLoadRun(run.snapshot, run)
        syncStateToUrl(selectedProject, 'architecture', run)
      } else {
        try {
          const fullRun = await getRun(run.id)
          if (fullRun?.snapshot) {
            handleLoadRun(fullRun.snapshot, fullRun)
            syncStateToUrl(selectedProject, 'architecture', fullRun)
          }
        } catch (e) {
          console.warn('Failed to load full run details:', e)
        }
      }
    }
  }, [runs, handleLoadRun, selectedProject, syncStateToUrl])

  // Files ready from FileInput upload / GitHub fetch
  const handleFilesReady = useCallback(async (files, projectId) => {
    try {
      setActiveFiles(files || [])
      await buildGraph(files, projectId)
      if (projectId && projectId !== 'demo-project') {
        const updatedRuns = await listRuns(projectId)
        const hydrated = await hydrateRuns(updatedRuns)
        setRuns(hydrated || [])
        if (hydrated && hydrated.length > 0) {
          setSelectedRun(hydrated[0])
          syncStateToUrl(selectedProject, 'architecture', hydrated[0])
        }
      }
      setNavTab('architecture')
    } catch (err) {
      console.error('Build graph failed:', err)
      throw err
    }
  }, [buildGraph, selectedProject, syncStateToUrl, hydrateRuns])

  // Navigation tab change handler with URL sync
  const handleNavTabChange = useCallback((newTab) => {
    if (isCopilotRoute) {
      exitSessionHistory(copilotSession || createWorkspaceSession({ projectId: selectedProject?.id, runId: selectedRun?.id }))
      setIsCopilotRoute(false)
      setCopilotSession(null)
      setInitialPrompt(null)
      setCopilotHighlightIds(null)
      setCopilotFocusNodeId(null)
      setCopilotIsolatedIds(null)
    }
    setNavTab(newTab)
    syncStateToUrl(selectedProject, newTab, selectedRun)
  }, [isCopilotRoute, copilotSession, selectedProject, selectedRun, syncStateToUrl])

  // Node selection & blast radius calculation
  const handleNodeClick = (node) => {
    selectNode(node?.data || node)
  }

  const blastRadius = useMemo(() => {
    if (!selectedNode) return null
    return computeBlastRadius(selectedNode.id || selectedNode.label, nodes)
  }, [selectedNode, nodes])

  const highlightIds = useMemo(() => {
    if (!showImpact || !blastRadius) return null
    return [blastRadius.sourceId, ...blastRadius.ordered.map(entry => entry.id)]
  }, [showImpact, blastRadius])
  activeHighlightRef.current = highlightIds

  const handleSendMessage = (text) => {
    sendMessage(text, apiKey, {
      node: selectedNode,
      nodes,
      edges,
      depMap,
      stats,
      issues: prioritizedIssues.issues,
      cyclicEdges,
      run: selectedRun || runs[0] || null,
      previousRun: runs[1] || null,
      files: activeFiles,
    })
  }

  const copilotRepositoryContext = useMemo(() => ({
    node: selectedNode,
    nodes,
    edges,
    depMap,
    stats,
    issues: prioritizedIssues.issues,
    cyclicEdges,
    run: selectedRun || runs[0] || null,
    previousRun: runs[1] || null,
    files: activeFiles,
    projectId: selectedProject?.id || null,
    partial: Boolean(unresolvedImports?.length),
  }), [selectedNode, nodes, edges, depMap, stats, prioritizedIssues.issues, cyclicEdges, selectedRun, runs, activeFiles, selectedProject, unresolvedImports])

  const copilotAI = useMemo(() => ({
    messages,
    loading: aiLoading,
    error: aiError,
    contextMeta: aiContextMeta,
    providerLimit,
    clearProviderLimit,
    sendMessage,
    provideAnswer,
    cancelRequest: cancelAiRequest,
    retry: retryAi,
    clearChat,
    hydrateMessages,
  }), [messages, aiLoading, aiError, aiContextMeta, providerLimit, clearProviderLimit, sendMessage, provideAnswer, cancelAiRequest, retryAi, clearChat])

  const generateCurrentReview = () => {
    review.generateReview(apiKey, {
      digest: buildReviewDigest({
        nodes,
        cyclicEdges,
        unresolvedImports: stats?.unresolvedImports ?? 0,
        stats,
      }),
      context: {
        nodes,
        run: selectedRun || runs[0] || null,
      },
    })
  }

  const handleOpenReview = () => {
    setShowReview(true)
    if (apiKey && !review.report && !review.loading && !review.error) {
      generateCurrentReview()
    }
  }

  // AI Refactor handler
  const handleOpenRefactor = useCallback((issue) => {
    setRefactorIssue(issue)
    setShowRefactor(true)
    refactorPlan.generatePlan(issue, apiKey, { nodes, depMap, files: activeFiles })
  }, [apiKey, nodes, depMap, activeFiles, refactorPlan])

  // Auto-open issues panel once on first load if issues exist
  const hasCircularIssues = cyclicEdges?.length > 0
  const hasOrphanIssues = nodes.some(n =>
    n.data &&
    (!n.data.imports || n.data.imports.length === 0) &&
    (!n.data.importedBy || n.data.importedBy.length === 0)
  )
  if (
    navTab === 'architecture' &&
    !hasAutoOpenedIssues &&
    nodes.length > 0 &&
    (hasCircularIssues || hasOrphanIssues)
  ) {
    setIssuesPanelOpen(true)
    setIssuesSignal(v => v + 1)
    setHasAutoOpenedIssues(true)
  }

  // Primary navigation tabs
  const activeHighlightIds = copilotHighlightIds || highlightIds
  const activeNavTab = isCopilotRoute ? null : navTab

  const navTabs = useMemo(() => [
    { id: 'overview', label: 'Overview' },
    { id: 'architecture', label: 'Architecture' },
    { id: 'runs', label: 'Runs' },
  ], [])

  const hasAvailableSource = useMemo(() => {
    if (activeFiles && activeFiles.length > 0) return true
    return nodes.some((n) => Boolean(n?.source || n?.content || n?.data?.source || n?.data?.content))
  }, [activeFiles, nodes])

  const readinessLabel = isAuthMode()
    ? (analysisLoading ? 'Analyzing' : 'Authenticated')
    : (!isBackendAvailable() ? 'Local mode · backend offline' : analysisLoading ? 'Analyzing' : 'Ready')

  if (isAuthMode() && auth.status !== 'authenticated') {
    return (
      <AuthScreen
        status={auth.status}
        error={auth.error}
        provider={auth.provider}
        onLogin={() => auth.login(`${window.location.pathname}${window.location.search}` || '/')}
        onRetry={auth.refresh}
      />
    )
  }

  const shellHeader = !(isCopilotRoute && copilotSession) ? (
      <header className="rv-app-shell">
        <div className="rv-shell-brand">
          <span className="rv-brand-mark"><Layers size={16} strokeWidth={2} /></span>
          <span className="rv-brand-name">ReactViz</span>
        </div>

        <span className="rv-shell-sep" />

        <div className="rv-shell-project" ref={projectMenuRef}>
          <button
            type="button"
            className="rv-project-button"
            onClick={() => setIsProjectMenuOpen(v => !v)}
            aria-expanded={isProjectMenuOpen}
          >
            <span className="rv-project-name">{selectedProject?.name || 'Select project'}</span>
            {demoMode && <span className="rv-demo-tag">demo</span>}
            <ChevronDown size={13} />
          </button>
          {isProjectMenuOpen && (
            <div className="rv-project-menu">
              <div className="rv-menu-heading">Projects</div>
              <div className="rv-menu-list">
                {projects.map(proj => (
                  <button
                    key={proj.id}
                    type="button"
                    className={selectedProject?.id === proj.id && !demoMode ? 'is-selected' : ''}
                    onClick={() => handleSelectProject(proj)}
                  >
                    <span>{proj.name}</span>
                    {proj.runCount !== undefined && <small>{proj.runCount} runs</small>}
                  </button>
                ))}
                {projects.length === 0 && <div className="rv-menu-empty">No projects found</div>}
              </div>
              <div className="rv-menu-footer">
                <button
                  type="button"
                  data-testid="new-project-button"
                  onClick={() => { setIsProjectMenuOpen(false); setShowCreateModal(true) }}
                >
                  <Plus size={12} /> Create project
                </button>
                <button type="button" onClick={() => handleTryDemo('overview')}>
                  <Play size={12} /> Launch demo
                </button>
              </div>
            </div>
          )}
        </div>

        <nav className="rv-shell-nav" aria-label="Primary">
          {navTabs.map(tab => (
            <button
              key={tab.id}
              type="button"
              className={activeNavTab === tab.id ? 'is-active' : ''}
              aria-current={activeNavTab === tab.id ? 'page' : undefined}
              onClick={() => handleNavTabChange(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="rv-shell-spacer" />

        <div className="rv-shell-actions">
          {selectedRun && (
            <span className="rv-run-tag" title={`Active run ${selectedRun.id}`}>
              <span className={`rv-status-dot ${analysisLoading ? 'is-loading' : ''}`} />
              <span>#{selectedRun.id.slice(0, 8)}</span>
            </span>
          )}
          <button type="button" className="rv-new-analysis" onClick={() => handleNavTabChange('import')}>
            <Plus size={14} /> <span className="rv-new-analysis-label">New analysis</span>
          </button>
          {!isAuthMode() && (demoMode ? (
            <button type="button" className="rv-exit-demo" onClick={handleExitDemo} data-testid="exit-demo-button">
              <X size={13} /> <span>Exit demo</span>
            </button>
          ) : (
            <button type="button" className="rv-demo-button" onClick={() => handleTryDemo('overview')} data-testid="launch-demo-header-button">
              <Play size={12} /> <span>Demo</span>
            </button>
          ))}
          {isAuthMode() && auth.user && (
            <AccountMenu user={auth.user} provider={auth.provider} onLogout={auth.logout} />
          )}
          <button
            type="button"
            className="rv-settings-button"
            onClick={() => setShowSettings(true)}
            title="Configure AI API key and engine settings"
            aria-label="Settings"
          >
            <Settings size={15} />
            {apiKey && <span className="rv-key-dot" />}
          </button>
        </div>
      </header>
  ) : null

  const shellStatusBar = (
    <footer className="rv-statusbar" aria-label="Workspace status">
      <span className={`rv-status-dot ${analysisLoading ? 'is-loading' : ''}`} />
      <span>{nodes.length > 0 ? (hasAvailableSource ? 'Source available' : 'Metadata only') : 'No snapshot loaded'}</span>
      {selectedRun?.id && (
        <span className="rv-statusbar-mono rv-statusbar-optional">#{selectedRun.id.slice(0, 8)}</span>
      )}
      {nodes.length > 0 && (
        <span className="rv-statusbar-optional">{nodes.length} files · {edges.length} imports</span>
      )}
      <div className="rv-statusbar-spacer" />
      <span className="rv-statusbar-label">{readinessLabel}</span>
    </footer>
  )

  const shellOverlays = (
    <>
      {showReview && (
        <ReviewModal
          apiKey={apiKey}
          onApiKeyChange={handleApiKeyChange}
          report={review.report}
          validation={review.validation}
          reviewMeta={review.reviewMeta}
          loading={review.loading}
          error={review.error}
          onGenerate={generateCurrentReview}
          onRetry={review.retry}
          onOpenCopilot={(question) => openCopilot(question, { scope: 'repository' })}
          onClose={() => setShowReview(false)}
        />
      )}

      {showRefactor && refactorIssue && (
        <RefactorModal
          issue={refactorIssue}
          plan={refactorPlan.plan}
          planMeta={refactorPlan.planMeta}
          validationWarnings={refactorPlan.plan?.validationWarnings || []}
          loading={refactorPlan.loading}
          error={refactorPlan.error}
          apiKey={apiKey}
          onApiKeyChange={handleApiKeyChange}
          onRegenerate={() => refactorPlan.generatePlan(refactorIssue, apiKey, { nodes, depMap, files: activeFiles })}
          onRetry={refactorPlan.retry}
          onClose={() => {
            setShowRefactor(false)
            setRefactorIssue(null)
          }}
        />
      )}

      <SettingsModal
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        apiKey={apiKey}
        onApiKeyChange={handleApiKeyChange}
        selectedModel={selectedModel}
        onModelChange={handleModelChange}
        models={models}
      />

      <CreateProjectModal
        isOpen={showCreateModal}
        name={newProjectName}
        description={newProjectDesc}
        error={createError}
        success={createSuccess}
        isCreating={creatingProject}
        onNameChange={setNewProjectName}
        onDescriptionChange={setNewProjectDesc}
        onClose={() => setShowCreateModal(false)}
        onSubmit={handleCreateProject}
      />
    </>
  )

  return (
    <AppLayout header={shellHeader} statusBar={shellStatusBar} overlays={shellOverlays}>
        {isCopilotRoute && copilotSession ? (
          <Suspense fallback={<div style={{ flex: 1, display: 'grid', placeItems: 'center', color: 'var(--text-secondary)' }}>Loading Copilot…</div>}>
            <CopilotErrorBoundary
              onRetry={() => setCopilotRetryKey((key) => key + 1)}
              onBack={closeCopilot}
            >
            <CopilotWorkspace
              key={copilotRetryKey}
              session={copilotSession}
              onSessionChange={updateCopilotSession}
              onBack={closeCopilot}
              onOpenSettings={() => setShowSettings(true)}
              hasApiKey={Boolean(apiKey)}
              initialPrompt={initialPrompt}
              onConsumeInitialPrompt={(promptId) => {
                setInitialPrompt((current) => (current?.id === promptId ? null : current))
              }}
              ai={copilotAI}
              apiKey={apiKey}
              models={models}
              selectedModel={selectedModel}
              onModelChange={handleModelChange}
              repositoryContext={copilotRepositoryContext}
              selectedNode={selectedNode}
              project={selectedProject}
              nodes={nodes}
              edges={edges}
              cyclicEdges={cyclicEdges}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              onApplyGraphAction={applyCopilotGraphAction}
              highlightIds={activeHighlightIds}
              focusNodeId={copilotFocusNodeId}
              isolatedNodeIds={copilotIsolatedIds}
              restoreSignal={copilotRestoreSignal}
            />
            </CopilotErrorBoundary>
          </Suspense>
        ) : navTab === 'overview' ? (
          /* ── LEVEL 2: PROJECT OVERVIEW (Project Home) ── */
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
            {workspaceError && isAuthMode() && (
              <div role="alert" style={{ margin: '16px 24px 0', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border-default)', background: 'var(--bg-input)', color: 'var(--text-secondary)', fontSize: 12 }}>
                Unable to load workspace data: {workspaceError}
              </div>
            )}
            <ProjectOverview
              project={selectedProject}
              runs={runs}
              selectedRun={selectedRun}
              onOpenLatestArchitecture={async (run) => {
                const target = run || (runs && runs.length > 0 ? runs[0] : null)
                if (!target) return
                if (target.snapshot) {
                  handleLoadRun(target.snapshot, target)
                  syncStateToUrl(selectedProject, 'architecture', target)
                } else {
                  try {
                    const fullRun = await getRun(target.id)
                    if (fullRun?.snapshot) {
                      handleLoadRun(fullRun.snapshot, fullRun)
                      syncStateToUrl(selectedProject, 'architecture', fullRun)
                    }
                  } catch (e) {
                    console.warn('Failed to fetch full run snapshot:', e)
                  }
                }
              }}
              onStartNewAnalysis={() => handleNavTabChange('import')}
              onViewRuns={() => handleNavTabChange('runs')}
              onViewIssues={async () => {
                const target = runs && runs.length > 0 ? runs[0] : null
                if (target?.snapshot) {
                  handleLoadRun(target.snapshot, target)
                  syncStateToUrl(selectedProject, 'architecture', target)
                }
                setNavTab('architecture')
                setIssuesPanelOpen(true)
                setIssuesSignal(v => v + 1)
              }}
              onOpenRun={(run) => handleSelectRun(run)}
              onTryDemo={handleTryDemo}
            />
          </div>
        ) : navTab === 'architecture' ? (
          nodes.length > 0 ? (
            <>
              <ArchitectureWorkspace
                toolbar={
                  <ArchitectureToolbar
                    nodes={nodes}
                    edges={edges}
                    cyclicEdges={cyclicEdges}
                    stats={stats}
                    searchTerm={search}
                    onSearchChange={setSearch}
                    onSelectNode={(node) => {
                      handleNodeClick(node)
                      graphCanvasRef.current?.focusNode(node.id)
                    }}
                    typeFilter={typeFilter}
                    onTypeFilterChange={setTypeFilter}
                    riskFilter={riskFilter}
                    onRiskFilterChange={setRiskFilter}
                    issueFilter={issueFilter}
                    onIssueFilterChange={setIssueFilter}
                    onClearFilters={() => {
                      setTypeFilter('all')
                      setRiskFilter('all')
                      setIssueFilter('all')
                      setSearch('')
                    }}
                    onRestoreGraph={() => {
                      setTypeFilter('all')
                      setRiskFilter('all')
                      setIssueFilter('all')
                      setSearch('')
                      setShowImpact(false)
                      setCopilotHighlightIds(null)
                      setCopilotIsolatedIds(null)
                      graphCanvasRef.current?.fitView?.()
                    }}
                    totalFilteredCount={filteredNodeIds ? filteredNodeIds.length : nodes.length}
                    issuesPanelOpen={issuesPanelOpen}
                    onToggleIssuesPanel={() => {
                      setIssuesPanelOpen(v => !v)
                      setIssuesSignal(v => v + 1)
                    }}
                    onOpenReview={handleOpenReview}
                    onOpenCopilot={(question) => openCopilot(question, { scope: copilotScope })}
                    onExport={(format) => {
                      if (format === 'PNG') graphCanvasRef.current?.exportPNG()
                      if (format === 'SVG') graphCanvasRef.current?.exportSVG()
                      if (format === 'JSON') graphCanvasRef.current?.exportJSON()
                    }}
                    issuesCount={prioritizedIssues.counts}
                    onToggleImpact={() => setShowImpact(v => !v)}
                    showImpact={showImpact}
                  />
                }
                nodes={nodes}
                edges={edges}
                cyclicEdges={cyclicEdges}
                stats={stats}
                unresolvedImports={unresolvedImports}
                selectedNode={selectedNode}
                onNodeClick={handleNodeClick}
                blastRadius={blastRadius}
                highlightIds={activeHighlightIds}
                filteredNodeIds={filteredNodeIds}
                searchTerm={search}
                issues={prioritizedIssues.issues}
                messages={messages}
                aiLoading={aiLoading}
                aiError={aiError}
                aiContextMeta={aiContextMeta}
                onSendMessage={handleSendMessage}
                onClearChat={clearChat}
                onCancelAi={cancelAiRequest}
                onRetryAi={retryAi}
                onRefactorIssue={handleOpenRefactor}
                onOpenCopilot={(question) => openCopilot(question, { scope: 'selected_file', nodeId: selectedNode?.id })}
                onOpenSource={() => setSourceSignal(v => v + 1)}
                sourceSignal={sourceSignal}
                issuesSignal={issuesSignal}
                onToggleImpact={() => setShowImpact(v => !v)}
                showImpact={showImpact}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                canvasRef={graphCanvasRef}
                onStateSnapshot={handleArchitectureSnapshot}
                restoredState={architectureStateRef.current}
                aiDock={
                  <Suspense fallback={null}>
                    <FloatingCopilotDock
                      scope={copilotScope}
                      onScopeChange={setCopilotScope}
                      model={selectedModel}
                      models={models}
                      onModelChange={handleModelChange}
                      loading={aiLoading}
                      onCancel={cancelAiRequest}
                      onSubmit={(question) => openCopilot(question, { scope: copilotScope })}
                      onOpenFull={() => openCopilot('', { scope: copilotScope })}
                    />
                  </Suspense>
                }
                diffBanner={
                  runDiffResult && (
                    <div className="rv-diff-banner">
                      <strong>Viewing older snapshot</strong>
                      <span>vs latest run: {runDiffResult.summary}</span>
                      {runDiffResult.healthDelta !== null && (
                        <span data-tone={runDiffResult.healthDelta > 0 ? 'good' : 'bad'}>
                          Health {runDiffResult.healthDelta > 0 ? '+' : ''}{runDiffResult.healthDelta} pts
                        </span>
                      )}
                      <button type="button" onClick={() => runs?.[0] && handleSelectRun(runs[0])}>
                        Jump to latest
                      </button>
                    </div>
                  )
                }
              />
            </>
           ) : (

            /* ── ARCHITECTURE EMPTY STATE ── */
            <div style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '32px',
              background: 'var(--bg-main)'
            }}>
              <div style={{
                maxWidth: '560px',
                width: '100%',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-default)',
                borderRadius: '12px',
                padding: '40px 32px',
                textAlign: 'center',
                boxShadow: '0 1px 2px rgba(27, 32, 40, 0.04)'
              }}>
                <div style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '16px',
                  background: 'var(--primary-muted)',
                  border: '1px solid var(--color-primary-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '28px',
                  color: 'var(--accent-default)',
                  margin: '0 auto 20px'
                }}>
                  ❖
                </div>

                <h2 style={{
                  fontSize: '22px',
                  fontWeight: '800',
                  color: 'var(--text-primary)',
                  marginBottom: '10px',
                  letterSpacing: '-0.3px'
                }}>
                  {selectedProject
                    ? `No Architecture Runs for ${selectedProject.name}`
                    : 'No Architecture Graph Loaded'}
                </h2>

                <p style={{
                  fontSize: '13.5px',
                  color: 'var(--text-muted)',
                  lineHeight: '1.6',
                  marginBottom: '28px'
                }}>
                  {selectedProject
                    ? 'This project has no completed analysis runs yet. Import source code to generate its visual AST dependency graph.'
                    : 'Select an existing project, import your React / TypeScript codebase for automated AST analysis, or explore the pre-built demo.'}
                </p>

                <div style={{ display: 'flex', gap: '14px', justifyContent: 'center', flexWrap: 'wrap' }}>
                  {runs.length > 0 && runs[0]?.snapshot && (
                    <Button variant="primary" size="lg" onClick={() => handleLoadRun(runs[0].snapshot, runs[0])}>
                      <span>❖</span> Open Latest Run (#{runs[0].id.slice(0, 8)})
                    </Button>
                  )}

                  <Button variant="primary" size="lg" onClick={() => handleNavTabChange('import')}>
                    <span>⇪</span> Start New Analysis
                  </Button>

                  <Button variant="secondary" size="lg" onClick={handleTryDemo}>
                    <span>✦</span> Explore Demo Sandbox
                  </Button>
                </div>
              </div>
            </div>
          )
        ) : navTab === 'runs' ? (
          /* ── LEVEL 3: RUNS HISTORY VIEW (Full width, no duplicate sidebar) ── */
          <div style={{ flex: 1, display: 'flex', minWidth: 0 }}>
            <FileInput
              hideHeader={true}
              hideProjectsSidebar={true}
              activeTab="Runs"
              demoMode={demoMode}
              demoRuns={demoMode ? [demoRunItem] : []}
              runs={runs}
              onTabChange={(tab) => {
                if (tab === 'Dashboard') handleNavTabChange('import')
                else if (tab === 'Runs') handleNavTabChange('runs')
              }}
              onFilesReady={handleFilesReady}
              analyzing={analysisLoading}
              analysisError={analysisError}
              selectedProject={selectedProject}
              onSelectProject={handleSelectProject}
              onLoadRun={handleLoadRun}
              selectedRunId={selectedRun?.id}
              onSelectRun={handleSelectRun}
              onRunsChange={setRuns}
              onTryDemo={handleTryDemo}
              apiKey={apiKey}
              onApiKeyChange={handleApiKeyChange}
              selectedModel={selectedModel}
              onModelChange={handleModelChange}
              models={models}
            />
          </div>
        ) : (
          /* ── LEVEL 3: NEW ANALYSIS INGESTION (Full width, no duplicate sidebar) ── */
          <div style={{ flex: 1, display: 'flex', minWidth: 0 }}>
            <FileInput
              hideHeader={true}
              hideProjectsSidebar={true}
              activeTab="Dashboard"
              demoMode={demoMode}
              demoRuns={demoMode ? [demoRunItem] : []}
              onTabChange={(tab) => {
                if (tab === 'Dashboard') handleNavTabChange('import')
                else if (tab === 'Runs') handleNavTabChange('runs')
              }}
              onFilesReady={handleFilesReady}
              analyzing={analysisLoading}
              analysisError={analysisError}
              selectedProject={selectedProject}
              onSelectProject={handleSelectProject}
              onLoadRun={handleLoadRun}
              selectedRunId={selectedRun?.id}
              onSelectRun={handleSelectRun}
              onRunsChange={setRuns}
              onTryDemo={handleTryDemo}
              apiKey={apiKey}
              onApiKeyChange={handleApiKeyChange}
              selectedModel={selectedModel}
              onModelChange={handleModelChange}
              models={models}
            />
          </div>
        )}
    </AppLayout>
  )
}
