import React, { useState, useEffect, useCallback, useRef } from 'react'
import ProjectsSidebar from '../projects/ProjectsSidebar'
import UploadCenter from '../uploads/UploadCenter'
import RunsSidebar from '../runs/RunsSidebar'
import RunComparisonPanel from '../runs/RunComparisonPanel'
import RunDetailPanel from '../RunDetailPanel'
import CreateProjectModal from '../modals/CreateProjectModal'
import ComponentsModal from '../modals/ComponentsModal'
import SettingsModal from '../modals/SettingsModal'
import { AnimateTabs } from '../ui/animate'
import { useFileInput } from '../../hooks/useFileInput'
import { getPreviousRun } from '../../utils/runComparison'
import '../runs/runsHistory.css'

/**
 * FileInput - Main dashboard component
 * Orchestrates ProjectsSidebar, UploadCenter, and RunsSidebar
 */
export default function FileInput({
  onFilesReady,
  analyzing = false,
  analysisError = '',
  selectedProject,
  onSelectProject,
  onLoadRun,
  selectedRunId,
  onSelectRun,
  onRunsChange,
  onTryDemo,
  activeTab,
  onTabChange,
  apiKey = '',
  onApiKeyChange,
  selectedModel,
  onModelChange,
  models,
  hideHeader = false,
  hideProjectsSidebar = false,
  demoMode = false,
  demoRuns = [],
  runs: runsProp = []
}) {
  const [showSettings, setShowSettings] = useState(false)
  const [systemPanel, setSystemPanel] = useState(null) // 'components' | null

  const {
    mode,
    setMode,
    githubUrl,
    setGithubUrl,
    error,
    analysisSuccess,
    isAnalyzing,
    projects,
    projectsLoading,
    projectsError,
    loadProjects,
    runs,
    runsLoading,
    runsError,
    loadRuns,
    showCreateForm,
    newProjectName,
    newProjectDesc,
    createError,
    createSuccess,
    creatingProject,
    setNewProjectName,
    setNewProjectDesc,
    openCreateForm,
    closeCreateForm,
    createProjectHandler,
    handleLocalFiles,
    handleGithubFetch,
    handleLoadRun,
    loading,
    githubProgress,
    githubReport,
    setGithubSelection,
    cancelGithubFetch
  } = useFileInput({
    onFilesReady,
    onSelectProject,
    onLoadRun,
    onSelectRun,
    onRunsChange,
    analyzing,
    selectedProject
  })

  // Load runs when project changes - use the ID string to avoid infinite loops
  const selectedProjectId = selectedProject?.id
  useEffect(() => {
    // The demo project lives only in the client, so there is nothing to fetch
    // from the backend (and the request would only log a 404 warning).
    if (selectedProjectId && !demoMode) {
      loadRuns(selectedProjectId)
    }
  }, [selectedProjectId, loadRuns, demoMode])

  // Effective runs: if demoMode or demoRuns provided, use demoRuns
  const effectiveRuns = (demoMode && demoRuns?.length) ? demoRuns : (runsProp?.length ? runsProp : runs)
  const effectiveRunId = (demoMode && demoRuns?.length) ? (selectedRunId || demoRuns[0]?.id) : selectedRunId
  const effectiveSelectedRun = effectiveRuns.find(r => r.id === effectiveRunId) || (demoMode ? demoRuns[0] : null)
  const previousRun = effectiveSelectedRun
    ? getPreviousRun(effectiveRuns, effectiveSelectedRun.id, selectedProject?.id)
    : null
  const canCompare = Boolean(previousRun)
  const compareHint = (effectiveRuns?.length || 0) < 2
    ? 'Compare changes after next analysis'
    : 'Select a different run to compare'

  const comparisonRef = useRef(null)

  const latestNodes = effectiveRuns[0]?.snapshot?.nodes || []
  // Wrap handleLoadRun to ensure tab context is preserved
  const handleSelectRunWithContext = useCallback((runOrId) => {
    if (activeTab !== 'Runs') {
      onTabChange('Runs')
    }
    handleLoadRun(runOrId)
  }, [handleLoadRun, activeTab, onTabChange])

  const handleOpenArchitecture = useCallback(() => {
    if (!effectiveSelectedRun) return
    if (effectiveSelectedRun.snapshot) {
      onLoadRun(effectiveSelectedRun.snapshot, effectiveSelectedRun)
      if (onSelectRun) onSelectRun(effectiveSelectedRun)
    } else {
      handleLoadRun(effectiveSelectedRun)
    }
  }, [effectiveSelectedRun, onLoadRun, onSelectRun, handleLoadRun])

  const handleCompareRuns = useCallback(() => {
    const diffButton = comparisonRef.current?.querySelector('[data-testid="graph-diff-button"]')
    if (diffButton) diffButton.click()
  }, [])

  const hasAnalysisError = error || analysisError

  const dashboardTabs = [
    { id: 'Dashboard', label: 'Architecture Workspace', icon: '📊' },
    { id: 'Runs', label: 'Runs History', icon: '🕘', badge: effectiveRuns?.length || 0 }
  ]

  return (
    <div
      style={{
        display: 'flex',
        flex: 1,
        width: '100%',
        minWidth: 0,
        height: '100%',
        background: 'var(--bg-main)',
        color: 'var(--text-primary)',
        fontFamily: 'Inter, ui-sans-serif, system-ui',
        overflow: 'hidden'
      }}
    >
      {!hideProjectsSidebar && (
        <ProjectsSidebar
          projects={projects}
          projectsLoading={projectsLoading}
          projectsError={projectsError}
          selectedProject={selectedProject}
          isAnalyzing={isAnalyzing}
          onSelectProject={onSelectProject}
          onCreateClick={openCreateForm}
          onRetry={loadProjects}
          onOpenComponents={() => setSystemPanel('components')}
          onOpenGraphs={() => onTabChange('Runs')}
          onOpenSettings={() => setShowSettings(true)}
        />
      )}

      <main style={{
        flex: 1,
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg-main)'
      }}>
        {!hideHeader && (
          <header style={{
            height: '64px',
            flexShrink: 0,
            borderBottom: '1px solid var(--border-default)',
            background: 'var(--glass-bg)',
            display: 'flex',
            alignItems: 'center',
            padding: '0 28px',
            boxSizing: 'border-box',
            gap: '24px'
          }}>
            {/* AnimateTabs for Header Tabs */}
            <div>
              <AnimateTabs
                tabs={dashboardTabs}
                activeTab={activeTab}
                onChange={onTabChange}
                layoutId="dashboard-header-tab-indicator"
                tabStyle={{
                  fontSize: '13.5px',
                  fontWeight: '700',
                  padding: '7px 16px',
                  height: '36px'
                }}
              />
            </div>

            {/* Right Header Controls */}
            <div style={{
              marginLeft: 'auto',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}>
              <button
                type="button"
                onClick={onTryDemo}
                style={{
                  padding: '7px 16px',
                  borderRadius: '8px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--color-primary-border)',
                  color: 'var(--color-primary)',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: 'none',
                  transition: 'all 0.18s ease'
                }}
                onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-1px)'}
                onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
              >
                <span>✦</span> Launch Demo Project
              </button>

              <button
                type="button"
                onClick={() => setShowSettings(true)}
                data-testid="header-settings-button"
                title="Configure API key and AI settings"
                style={{
                  padding: '7px 14px',
                  borderRadius: '8px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-default)',
                  color: apiKey ? 'var(--status-success)' : 'var(--text-secondary)',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-hover)'}
                onMouseLeave={e => e.currentTarget.style.background = 'var(--bg-input)'}
              >
                <span>⚙</span>
                <span>Settings</span>
                {apiKey ? (
                  <span style={{
                    width: '6px', height: '6px', borderRadius: '50%', background: 'var(--status-success)'
                  }} />
                ) : null}
              </button>

              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '5px 10px',
                borderRadius: '6px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-default)',
                fontSize: '11.5px',
                color: 'var(--status-success)',
                fontFamily: "'JetBrains Mono', 'Fira Code', monospace"
              }}>
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--status-success)' }} />
                <span>Ready</span>
              </div>
            </div>
          </header>
        )}

        {activeTab === 'Runs' ? (
          <div className="rv-runs-root">
            <div className="rv-runs-toolbar">
              <h1 className="rv-runs-heading">
                Analysis history
                <span className="rv-runs-count">{effectiveRuns?.length || 0}</span>
              </h1>
              <div className="rv-runs-actions">
                <button
                  type="button"
                  className="rv-runs-button"
                  data-testid="runs-compare-button"
                  onClick={handleCompareRuns}
                  disabled={!canCompare}
                  title={canCompare ? 'Open graph diff for the previous run' : compareHint}
                >
                  Compare runs
                </button>
                <button
                  type="button"
                  className="rv-runs-button rv-runs-button--primary"
                  data-testid="runs-open-architecture-button"
                  onClick={handleOpenArchitecture}
                  disabled={!effectiveSelectedRun}
                >
                  Open architecture
                </button>
              </div>
            </div>
            {!canCompare && (
              <div className="rv-runs-compare-hint" data-testid="runs-compare-hint">{compareHint}</div>
            )}
            <div className="rv-runs-comparison" ref={comparisonRef}>
              <RunComparisonPanel
                runs={effectiveRuns}
                currentRun={effectiveSelectedRun}
                selectedProject={selectedProject}
              />
            </div>
            <div className="rv-runs-workspace">
              <aside className="rv-runs-list-pane">
                <div className="rv-runs-list">
                  <RunsSidebar
                    runs={effectiveRuns}
                    loading={demoMode ? false : runsLoading}
                    error={demoMode ? null : runsError}
                    selectedProject={selectedProject}
                    selectedRunId={effectiveRunId}
                    isAnalyzing={isAnalyzing}
                    onRetry={() => selectedProject && loadRuns(selectedProject.id)}
                    onSelectRun={handleSelectRunWithContext}
                  />
                </div>
              </aside>
              <section className="rv-runs-detail-pane" data-testid="runs-detail-pane">
                <RunDetailPanel run={effectiveSelectedRun} />
              </section>
            </div>
          </div>
        ) : (
           <UploadCenter
            mode={mode}
            setMode={setMode}
            githubUrl={githubUrl}
            setGithubUrl={setGithubUrl}
            runs={effectiveRuns}
            selectedProject={selectedProject}
            isAnalyzing={isAnalyzing}
            loading={loading}
            githubProgress={githubProgress}
            githubReport={githubReport}
            setGithubSelection={setGithubSelection}
            cancelGithubFetch={cancelGithubFetch}
            hasAnalysisError={hasAnalysisError}
            analysisError={error}
            analysisSuccess={analysisSuccess}
            onLocalFiles={(files) => handleLocalFiles(files, selectedProject)}
            onGithubFetch={() => handleGithubFetch(selectedProject)}
            onTryDemo={onTryDemo}
          />
        )}
      </main>

      <CreateProjectModal
        isOpen={showCreateForm}
        name={newProjectName}
        description={newProjectDesc}
        error={createError}
        success={createSuccess}
        isCreating={creatingProject}
        onNameChange={setNewProjectName}
        onDescriptionChange={setNewProjectDesc}
        onClose={closeCreateForm}
        onSubmit={createProjectHandler}
      />

      <ComponentsModal
        isOpen={systemPanel === 'components'}
        nodes={latestNodes}
        projectName={selectedProject?.name || null}
        onClose={() => setSystemPanel(null)}
      />

      <SettingsModal
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        apiKey={apiKey}
        onApiKeyChange={onApiKeyChange}
        selectedModel={selectedModel}
        onModelChange={onModelChange}
        models={models}
      />
    </div>
  )
}
