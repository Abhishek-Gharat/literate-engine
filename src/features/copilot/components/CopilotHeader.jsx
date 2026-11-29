import { ArrowLeft, History, Workflow, Settings } from 'lucide-react'
import WorkspaceViewSwitcher from './WorkspaceViewSwitcher.jsx'

export default function CopilotHeader({
  projectName = 'Project',
  runId = null,
  view = 'chat',
  onViewChange,
  onBack,
  onToggleHistory,
  onToggleWorkflow,
  onOpenSettings,
  hasApiKey = false,
  historyOpen,
  workflowOpen,
}) {
  return (
    <header className="rc-header">
      <button type="button" className="rc-back-button" onClick={onBack} aria-label="Return to architecture">
        <ArrowLeft size={15} /><span>Architecture</span>
      </button>
      <span className="rc-header-divider" />
      <div className="rc-header-title-block">
        <strong>Copilot Studio</strong>
        <span className="rc-header-meta">
          {projectName || 'No project selected'}
          {runId ? ` · #${String(runId).slice(0, 8)}` : ''}
        </span>
      </div>

      <div className="rc-header-spacer" />

      <WorkspaceViewSwitcher value={view} onChange={onViewChange} />

      <div className="rc-header-spacer" />

      <div className="rc-header-actions">
        <button
          type="button"
          className={historyOpen ? 'is-active' : ''}
          onClick={onToggleHistory}
          aria-label="Toggle conversation history"
          title="Conversations"
        >
          <History size={15} />
        </button>
        <button
          type="button"
          className={workflowOpen ? 'is-active' : ''}
          onClick={onToggleWorkflow}
          aria-label="Toggle workflow panel"
          title="Workflows"
        >
          <Workflow size={15} />
        </button>
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Preferences"
            title="Preferences & AI Settings"
          >
            <Settings size={15} />
            {hasApiKey && <span className="rc-key-dot" />}
          </button>
        )}
      </div>
    </header>
  )
}
