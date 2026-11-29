import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PanelLeft, PanelRight, Maximize2, ZoomIn, ZoomOut, GitFork, History, FileCode2 } from 'lucide-react'
import CopilotHeader from './CopilotHeader.jsx'
import CopilotLayout from '../layouts/CopilotLayout.jsx'
import ConversationHistory from './history/ConversationHistory.jsx'
import ConversationView from './conversation/ConversationView.jsx'
import PromptComposer from './composer/PromptComposer.jsx'
import GraphPreview from './canvas/GraphPreview.jsx'
import ArtifactViewer from './artifacts/ArtifactViewer.jsx'
import ArtifactPanel from './artifacts/ArtifactPanel.jsx'
import ChangesViewer from './changes/ChangesViewer.jsx'
import WorkflowPanel from './workflow/WorkflowPanel.jsx'
import GraphActionCard from './actions/GraphActionCard.jsx'
import { useCopilotWorkspace } from '../hooks/useCopilotWorkspace.js'
import { exportArtifact } from './artifacts/artifactExport.js'
import { deriveSourcePath, directoryOf } from '../../../utils/folderGraph.js'

const consumedPrompts = new Set()

function graphActionKey(action = {}) {
  return `${action.type || action.kind || 'action'}:${JSON.stringify(action.input || {})}`
}

const GRAPH_ARTIFACT_TYPES = new Set(['architecture_diagram', 'impact_analysis', 'dependency_flow'])

const SCOPE_LABELS = {
  repository: 'Repository',
  selected_file: 'Selected file',
  folder: 'Folder',
  dependency: 'Dependencies',
  blast_radius: 'Blast radius',
  issues: 'Issues',
  previous_run: 'Previous run',
  proposal: 'Proposal',
}

export default function CopilotWorkspace({
  session,
  onSessionChange,
  onBack,
  onOpenSettings,
  hasApiKey = false,
  initialPrompt = null,
  onConsumeInitialPrompt,
  ai,
  apiKey,
  models = [],
  selectedModel,
  onModelChange,
  repositoryContext = {},
  selectedNode = null,
  project = null,
  nodes = [],
  edges = [],
  cyclicEdges = [],
  viewMode = 'folder',
  onViewModeChange,
  onApplyGraphAction,
  highlightIds = null,
  focusNodeId = null,
  isolatedNodeIds = null,
  restoreSignal = 0,
}) {
  const [draft, setDraft] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [splitHistoryOpen, setSplitHistoryOpen] = useState(false)
  const [workflowOpen, setWorkflowOpen] = useState(false)
  const [stageMode, setStageMode] = useState('graph') // 'graph' | 'artifacts'
  const [appliedActions, setAppliedActions] = useState(() => new Set())
  const [canvasChatOpen, setCanvasChatOpen] = useState(false)
  const [mobilePanel, setMobilePanel] = useState(null) // null | 'history'
  const [splitWidth, setSplitWidth] = useState(41)
  const [previewCollapsedFolders, setPreviewCollapsedFolders] = useState(() => new Set())
  const [previewHiddenIds, setPreviewHiddenIds] = useState(() => new Set())
  const [previewFocusId, setPreviewFocusId] = useState(null)
  const [previewFilter, setPreviewFilter] = useState('all') // 'all' | 'issues' | 'cycles'
  const [previewZoomPct, setPreviewZoomPct] = useState(100)
  const [toast, setToast] = useState('')
  const graphRef = useRef(null)
  const resizing = useRef(false)
  const toastTimer = useRef(null)
  const lastRestoreRef = useRef(restoreSignal)

  const workspace = useCopilotWorkspace({
    session,
    onSessionChange,
    ai,
    apiKey,
    repositoryContext,
    selectedNode,
    selectedModel,
    onApplyGraphAction,
  })

  const view = session.view || 'chat'
  const patchSession = (patch) => onSessionChange?.({ ...session, ...patch })

  const showToast = useCallback((message) => {
    setToast(message)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2600)
  }, [])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setHistoryOpen(false)
        setSplitHistoryOpen(false)
        setWorkflowOpen(false)
        setMobilePanel(null)
      }
    }
    const onResize = () => {
      if (window.innerWidth > 800) setMobilePanel(null)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onResize)
      clearTimeout(toastTimer.current)
    }
  }, [])

  useEffect(() => {
    if (!initialPrompt?.id || consumedPrompts.has(initialPrompt.id)) return
    consumedPrompts.add(initialPrompt.id)
    workspace.submit(initialPrompt.text).catch(() => {})
    onConsumeInitialPrompt?.(initialPrompt.id)
  }, [initialPrompt, onConsumeInitialPrompt, workspace])

  const submitDraft = async () => {
    const text = draft.trim()
    if (!text || ai.loading) return
    setDraft('')
    await workspace.submit(text)
  }

  const activeArtifact = workspace.activeArtifact || workspace.artifacts[0] || null
  const proposal = activeArtifact?.type === 'architecture_diagram' ? activeArtifact.content : null
  const activeConversation = workspace.conversations.find((item) => item.id === session.conversationId)

  const proposedGraphActions = useMemo(() => {
    const seen = new Set()
    return ai.messages.flatMap((message) => workspace.messageMeta[message.id]?.graphActions || []).filter((action) => {
      const key = graphActionKey(action)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }, [ai.messages, workspace.messageMeta])

  const isGraphActionApplied = useCallback((action) => {
    if (!action) return false
    const actionType = action.type || action.kind
    if (actionType === 'highlight_nodes') {
      const targetIds = Array.isArray(action.input?.nodeIds) ? action.input.nodeIds : []
      if (!targetIds.length || !Array.isArray(highlightIds) || !highlightIds.length) return false
      const activeSet = new Set(highlightIds)
      return targetIds.every((id) => activeSet.has(id))
    }
    if (actionType === 'isolate_subgraph') {
      const targetIds = Array.isArray(action.input?.nodeIds) ? action.input.nodeIds : []
      if (!targetIds.length || !Array.isArray(isolatedNodeIds) || !isolatedNodeIds.length) return false
      const isolatedSet = new Set(isolatedNodeIds)
      return targetIds.every((id) => isolatedSet.has(id))
    }
    return appliedActions.has(graphActionKey(action))
  }, [appliedActions, highlightIds, isolatedNodeIds])

  useEffect(() => {
    const autoKeys = ai.messages
      .flatMap((message) => workspace.messageMeta[message.id]?.graphActions || [])
      .filter((action) => action.auto)
      .map(graphActionKey)
    if (!autoKeys.length) return undefined
    const timer = setTimeout(() => {
      setAppliedActions((prev) => {
        const next = new Set(prev)
        let changed = false
        for (const key of autoKeys) {
          if (!next.has(key)) {
            next.add(key)
            changed = true
          }
        }
        return changed ? next : prev
      })
    }, 0)
    return () => clearTimeout(timer)
  }, [ai.messages, workspace.messageMeta])

  const startResize = (event) => {
    event.preventDefault()
    resizing.current = true
    const onMove = (moveEvent) => {
      if (!resizing.current) return
      const width = (moveEvent.clientX / window.innerWidth) * 100
      setSplitWidth(Math.max(30, Math.min(68, width)))
    }
    const onUp = () => {
      resizing.current = false
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  useEffect(() => {
    if (lastRestoreRef.current === restoreSignal) return
    lastRestoreRef.current = restoreSignal
    const savedViewport = session?.graphState?.viewport
    const timer = setTimeout(() => {
      setPreviewCollapsedFolders(new Set())
      setPreviewHiddenIds(new Set())
      setPreviewFocusId(null)
      setPreviewFilter('all')
      setAppliedActions(new Set())
      if (savedViewport && graphRef.current?.setViewport) {
        graphRef.current.setViewport(savedViewport, { duration: 220 })
      } else {
        graphRef.current?.fitView?.()
      }
    }, 80)
    return () => clearTimeout(timer)
  }, [restoreSignal, session?.graphState?.viewport])

  const previewInDir = useCallback((target) => nodes
    .filter((node) => {
      const dir = directoryOf(deriveSourcePath(node))
      return dir === target || dir.startsWith(`${target}/`)
    })
    .map((node) => node.id), [nodes])

  const togglePreviewFolder = useCallback((dir) => {
    setPreviewCollapsedFolders((prev) => {
      const next = new Set(prev)
      if (next.has(dir)) next.delete(dir)
      else next.add(dir)
      return next
    })
  }, [])

  const togglePreviewHidden = useCallback((target) => {
    const isFile = nodes.some((node) => node.id === target)
    const targets = isFile || String(target).includes('.') ? [target] : previewInDir(target)
    setPreviewHiddenIds((prev) => {
      const next = new Set(prev)
      const allHidden = targets.length > 0 && targets.every((id) => next.has(id))
      targets.forEach((id) => (allHidden ? next.delete(id) : next.add(id)))
      return next
    })
  }, [nodes, previewInDir])

  const showPreviewConnected = useCallback((target) => {
    const members = nodes.some((node) => node.id === target) ? [target] : previewInDir(target)
    const keep = new Set(members)
    members.forEach((id) => {
      edges.forEach((edge) => {
        if (edge.source === id) keep.add(edge.target)
        if (edge.target === id) keep.add(edge.source)
      })
    })
    setPreviewHiddenIds(new Set(nodes.filter((node) => !keep.has(node.id)).map((node) => node.id)))
  }, [nodes, edges, previewInDir])

  const isolatePreviewTarget = useCallback((target) => {
    const members = new Set(nodes.some((node) => node.id === target) ? [target] : previewInDir(target))
    setPreviewHiddenIds(new Set(nodes.filter((node) => !members.has(node.id)).map((node) => node.id)))
  }, [nodes, previewInDir])

  const effectiveHiddenIds = useMemo(() => {
    const hidden = new Set(previewHiddenIds)
    if (Array.isArray(isolatedNodeIds) && isolatedNodeIds.length) {
      const keep = new Set(isolatedNodeIds)
      nodes.forEach((node) => {
        if (!keep.has(node.id)) hidden.add(node.id)
      })
    }
    return hidden
  }, [previewHiddenIds, isolatedNodeIds, nodes])

  const filteredPreviewIds = useMemo(() => {
    if (previewFilter === 'all') return null
    const cyclicIds = new Set()
    ;(cyclicEdges || []).forEach((edge) => {
      if (edge.source) cyclicIds.add(edge.source)
      if (edge.target) cyclicIds.add(edge.target)
    })
    if (previewFilter === 'cycles') return [...cyclicIds]
    return nodes
      .filter((n) => cyclicIds.has(n.id) || n.data?.orphan || n.data?.rerenderRisk === 'high' || n.data?.deadExports?.length || n.data?.unresolvedImports?.length)
      .map((n) => n.id)
  }, [previewFilter, cyclicEdges, nodes])

  const effectiveFocusNodeId = focusNodeId ?? previewFocusId

  const showHistoryRail = (view === 'split' ? splitHistoryOpen : historyOpen) || mobilePanel === 'history'

  const toggleHistoryFromHeader = () => {
    if (window.innerWidth <= 800) {
      setMobilePanel((prev) => (prev === 'history' ? null : 'history'))
      return
    }
    if (view === 'split') {
      setSplitHistoryOpen((v) => !v)
    } else {
      const next = !historyOpen
      setHistoryOpen(next)
      if ((view === 'canvas' || view === 'changes') && next) {
        patchSession({ view: 'chat' })
      }
    }
  }

  const conversationPane = (
    <section className="rc-conversation-pane">
      <ConversationView
        messages={ai.messages}
        loading={ai.loading}
        error={ai.error}
        providerLimit={ai.providerLimit}
        onDismissProviderLimit={ai.clearProviderLimit}
        persistenceError={workspace.persistenceError}
        onDismissPersistenceError={workspace.clearPersistenceError}
        messageMeta={workspace.messageMeta}
        artifacts={workspace.artifacts}
        conversationTitle={activeConversation?.title || 'New conversation'}
        scopeLabel={SCOPE_LABELS[workspace.scope] || workspace.scope}
        onRetry={workspace.retry}
        onFollowUp={(text) => { setDraft(text) }}
        onOpenArtifact={(artifactId) => {
          workspace.openArtifact(artifactId)
          setStageMode('artifacts')
          if (view === 'chat') patchSession({ activeArtifactId: artifactId, view: 'split' })
        }}
        onApplyGraphAction={(action) => {
          onApplyGraphAction?.(action)
          setAppliedActions((prev) => new Set(prev).add(graphActionKey(action)))
          setStageMode('graph')
          if (view === 'chat') patchSession({ view: window.innerWidth <= 800 ? 'canvas' : 'split' })
        }}
        appliedActions={isGraphActionApplied}
      />
      <div className="rc-conversation-composer">
        <PromptComposer
          value={draft}
          onChange={setDraft}
          onSubmit={submitDraft}
          onCancel={ai.cancelRequest}
          loading={ai.loading}
          scope={workspace.scope}
          onScopeChange={workspace.setScope}
          model={selectedModel}
          models={models}
          onModelChange={onModelChange}
        />
        <div className="rc-center-hint">
          Model responses come from configured providers and remain grounded in snapshot data.
        </div>
      </div>
    </section>
  )

  const previewStage = (
    <section className="rc-preview-pane">
      <div className="rc-stage-top-tabs">
        <button type="button" className={stageMode === 'graph' ? 'is-active' : ''} onClick={() => setStageMode('graph')}>
          <GitFork size={13} /> Graph
        </button>
        <button type="button" className={stageMode === 'artifacts' ? 'is-active' : ''} onClick={() => setStageMode('artifacts')}>
          <FileCode2 size={13} /> Artifacts {workspace.artifacts.length > 0 ? `(${workspace.artifacts.length})` : ''}
        </button>
        <div className="rc-toolbar-spacer" />
        {view === 'split' ? (
          <button type="button" onClick={() => patchSession({ view: 'canvas' })}>
            <Maximize2 size={13} /> Full canvas
          </button>
        ) : (
          <button type="button" onClick={() => setCanvasChatOpen((value) => !value)}>
            <PanelLeft size={13} /> {canvasChatOpen ? 'Hide chat' : 'Show chat'}
          </button>
        )}
      </div>

      {stageMode === 'graph' ? (
        <>
          <div className="rc-preview-toolbar">
            <span className="rc-preview-title">
              <GitFork size={14} /> {proposal ? 'Proposed architecture' : 'Dependency map'}
            </span>
            <span className="rc-preview-count">{nodes.length} files · {edges.length} imports</span>
            <div className="rc-toolbar-spacer" />
            <div className="rc-canvas-filter-group">
              <button type="button" className={previewFilter === 'all' ? 'is-active' : ''} onClick={() => setPreviewFilter('all')}>All</button>
              <button type="button" className={previewFilter === 'issues' ? 'is-active' : ''} onClick={() => setPreviewFilter(previewFilter === 'issues' ? 'all' : 'issues')}>Issues</button>
              <button type="button" className={previewFilter === 'cycles' ? 'is-active' : ''} onClick={() => setPreviewFilter(previewFilter === 'cycles' ? 'all' : 'cycles')}>Cycles</button>
            </div>
            <span className="rc-small-sep" />
            {effectiveFocusNodeId && (
              <button type="button" onClick={() => isolatePreviewTarget(effectiveFocusNodeId)}>Isolate</button>
            )}
            <button
              type="button"
              onClick={() => {
                setPreviewFilter('all')
                setAppliedActions(new Set())
                onApplyGraphAction?.({ kind: 'graph_action', type: 'restore_graph_view', input: {} })
              }}
              title="Restore view"
              aria-label="Restore view"
            >
              <History size={13} /> Restore
            </button>
          </div>

          <div className="rc-preview-body">
            {proposal && (
              <div className="rc-graph-draft-note">Draft · original snapshot unchanged</div>
            )}
            <GraphPreview
              nodes={nodes}
              edges={edges}
              cyclicEdges={cyclicEdges}
              viewMode={viewMode}
              highlightIds={highlightIds}
              filteredNodeIds={filteredPreviewIds}
              selectedNodeId={effectiveFocusNodeId}
              collapsedFolders={previewCollapsedFolders}
              hiddenNodeIds={effectiveHiddenIds}
              proposal={proposal}
              onNodeClick={(node) => setPreviewFocusId(node?.id || null)}
              onToggleFolder={togglePreviewFolder}
              onShowConnected={showPreviewConnected}
              onIsolate={isolatePreviewTarget}
              onToggleHidden={togglePreviewHidden}
              onZoomChange={setPreviewZoomPct}
              graphRef={graphRef}
            />
          </div>

          <div className="rc-graph-bottom">
            <div className="rc-legend">
              <span><i className="rv-leg-dot is-ok" /> Healthy</span>
              <span><i className="rv-leg-dot is-cycle" /> Cycle</span>
              <span><i className="rv-leg-dot is-warn" /> Finding</span>
              {proposal && <span><i className="rv-leg-dot is-proposed" /> Dashed · proposed</span>}
            </div>
            <div className="rc-bottom-controls">
              <div className="rv-view-switch" role="group" aria-label="Visualization mode">
                <button type="button" className={viewMode === 'folder' ? 'is-active' : ''} onClick={() => onViewModeChange?.('folder')}>Folder</button>
                <button type="button" className={viewMode === 'component' ? 'is-active' : ''} onClick={() => onViewModeChange?.('component')}>Components</button>
              </div>
              <div className="rc-zoom-group">
                <button type="button" className="rc-icon-btn" onClick={() => graphRef.current?.zoomOut?.()} aria-label="Zoom out"><ZoomOut size={13} /></button>
                <span className="rc-zoom-pct">{previewZoomPct}%</span>
                <button type="button" className="rc-icon-btn" onClick={() => graphRef.current?.zoomIn?.()} aria-label="Zoom in"><ZoomIn size={13} /></button>
                <button type="button" className="rc-icon-btn" onClick={() => graphRef.current?.fitView?.()} aria-label="Fit view"><Maximize2 size={13} /></button>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="rc-stage-artifacts-scroll">
          <ArtifactPanel
            artifacts={workspace.artifacts}
            activeId={activeArtifact?.id}
            onOpen={workspace.openArtifact}
            onClose={() => setStageMode('graph')}
          />
          {activeArtifact && (
            <ArtifactViewer
              artifact={activeArtifact}
              onRevise={workspace.reviseActiveProposal}
              onShowOnGraph={(artifact) => {
                workspace.openArtifact(artifact.id)
                setStageMode(GRAPH_ARTIFACT_TYPES.has(artifact.type) ? 'graph' : 'artifacts')
                if (view === 'chat') patchSession({ activeArtifactId: artifact.id, view: 'split' })
              }}
              onOpenInCanvas={(artifact) => {
                workspace.openArtifact(artifact.id)
                setStageMode(GRAPH_ARTIFACT_TYPES.has(artifact.type) ? 'graph' : 'artifacts')
                patchSession({ activeArtifactId: artifact.id, view: 'canvas' })
              }}
              onExport={(artifact) => {
                const ok = exportArtifact(artifact)
                showToast(ok ? 'Artifact exported' : 'Export failed')
              }}
            />
          )}
        </div>
      )}
    </section>
  )

  return (
    <CopilotLayout
      view={view}
      header={
        <CopilotHeader
          projectName={project?.name || 'No project selected'}
          runId={session.runId}
          view={view}
          onViewChange={(next) => patchSession({ view: next })}
          onBack={onBack}
          onToggleHistory={toggleHistoryFromHeader}
          onToggleWorkflow={() => setWorkflowOpen((value) => !value)}
          onOpenSettings={onOpenSettings}
          hasApiKey={hasApiKey}
          historyOpen={showHistoryRail}
          workflowOpen={workflowOpen}
        />
      }
      mobilePanel={mobilePanel}
      onMobilePanelChange={setMobilePanel}
      onSwitchToCanvas={() => { setMobilePanel(null); patchSession({ view: 'canvas' }) }}
      showHistoryRail={showHistoryRail}
      historyRail={
        <ConversationHistory
          conversations={workspace.conversations}
          activeId={session.conversationId}
          onNew={() => { workspace.newConversation(); setMobilePanel(null) }}
          onOpen={(id) => { workspace.openConversation(id); setMobilePanel(null) }}
          onRename={workspace.renameConversation}
          onDelete={workspace.deleteConversation}
          onClose={() => { setHistoryOpen(false); setSplitHistoryOpen(false); setMobilePanel(null) }}
          onOpenWorkflows={() => setWorkflowOpen(true)}
          onOpenSettings={onOpenSettings}
        />
      }
      conversationPane={conversationPane}
      previewStage={previewStage}
      splitWidth={splitWidth}
      onStartSplitResize={startResize}
      canvasChatOpen={canvasChatOpen}
      changesView={
        <ChangesViewer
          proposals={workspace.changeProposals}
          onDiscard={(id) => {
            workspace.discardChangeProposal(id)
            onApplyGraphAction?.({ kind: 'graph_action', type: 'restore_graph_view', input: {} })
            workspace.setScope('repository')
            showToast('Candidate proposal discarded')
          }}
          onBackToChat={() => patchSession({ view: 'chat' })}
          onNotify={showToast}
        />
      }
      changesSummary={
        proposedGraphActions.length > 0 ? (
          <aside className="rc-changes-summary">
            <h3>Proposed graph actions</h3>
            {proposedGraphActions.map((action, index) => (
              <GraphActionCard
                key={`${action.type}-${index}`}
                action={action}
                onApply={(candidate) => {
                  onApplyGraphAction?.(candidate)
                  setAppliedActions((prev) => new Set(prev).add(graphActionKey(candidate)))
                }}
                applied={isGraphActionApplied(action)}
              />
            ))}
          </aside>
        ) : null
      }
      workflowOpen={workflowOpen}
      onCloseWorkflow={() => setWorkflowOpen(false)}
      workflowContent={
        <WorkflowPanel
          definitions={workspace.workflowDefinitions}
          runs={workspace.workflowRuns}
          onRun={workspace.runCopilotWorkflow}
          onCancel={workspace.cancelWorkflow}
        />
      }
      toast={toast}
    />
  )
}
