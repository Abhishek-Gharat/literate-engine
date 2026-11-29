import { X } from 'lucide-react'

/**
 * Pure presentational layout for Copilot Workspace (Chat, Split, Canvas, Changes).
 * Keeps view arrangement independent from conversation, evidence, and graph orchestration.
 */
export function CopilotLayout({
  view = 'chat',
  header = null,
  mobilePanel = null,
  onMobilePanelChange,
  onSwitchToCanvas,
  showHistoryRail = false,
  historyRail = null,
  conversationPane = null,
  previewStage = null,
  splitWidth = 41,
  onStartSplitResize,
  canvasChatOpen = false,
  changesView = null,
  changesSummary = null,
  workflowOpen = false,
  onCloseWorkflow,
  workflowContent = null,
  toast = '',
}) {
  return (
    <div className="rc-workspace" data-view={view}>
      {header}

      <div className="rc-mobile-tabs" role="tablist" aria-label="Copilot mobile navigation">
        <button type="button" className={!mobilePanel ? 'is-active' : ''} onClick={() => onMobilePanelChange?.(null)}>
          Conversation
        </button>
        <button type="button" className={mobilePanel === 'history' ? 'is-active' : ''} onClick={() => onMobilePanelChange?.('history')}>
          History
        </button>
        {view === 'split' && (
          <button type="button" onClick={onSwitchToCanvas}>
            Show canvas
          </button>
        )}
      </div>

      <div className={`rc-workspace-body ${mobilePanel === 'history' ? 'is-mobile-history' : ''}`}>
        {showHistoryRail && historyRail}

        {view === 'chat' && (
          <div className="rc-chat-layout">{conversationPane}</div>
        )}

        {view === 'split' && (
          <div className="rc-split-layout">
            <div className="rc-split-left" style={{ width: `${splitWidth}%` }}>{conversationPane}</div>
            <div className="rc-split-resizer" onPointerDown={onStartSplitResize} role="separator" aria-orientation="vertical" />
            <div className="rc-split-right">{previewStage}</div>
          </div>
        )}

        {view === 'canvas' && (
          <div className="rc-canvas-layout">
            <div className="rc-canvas-graph">{previewStage}</div>
            {canvasChatOpen && <aside className="rc-canvas-chat">{conversationPane}</aside>}
          </div>
        )}

        {view === 'changes' && (
          <div className="rc-changes-layout">
            {changesView}
            {changesSummary}
          </div>
        )}
      </div>

      {workflowOpen && (
        <div className="rc-drawer-overlay" onClick={(e) => { if (e.target === e.currentTarget) onCloseWorkflow?.() }}>
          <aside className="rc-workflow-drawer" role="dialog" aria-modal="true" aria-label="Workflows">
            <div className="rc-drawer-head">
              <span>Workflows</span>
              <button type="button" onClick={onCloseWorkflow} aria-label="Close workflows"><X size={15} /></button>
            </div>
            {workflowContent}
          </aside>
        </div>
      )}

      {toast && <div className="rc-toast" role="status">{toast}</div>}
    </div>
  )
}

export default CopilotLayout
