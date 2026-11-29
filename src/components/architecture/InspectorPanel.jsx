import { useMemo, useState } from 'react'
import { PanelRight, Sparkles, GitFork, Maximize2, FileCode2 } from 'lucide-react'
import ChatTab from '../inspector/ChatTab'
import { Badge, EmptyState } from '../ui'
import { deriveSourcePath } from '../../utils/folderGraph.js'

const TYPE_COLOR = {
  root: 'var(--node-root)',
  entry: 'var(--node-page)',
  page: 'var(--node-page)',
  component: 'var(--node-component)',
  hook: 'var(--node-hook)',
  context: 'var(--node-context)',
  index: 'var(--node-index)',
  ghost: 'var(--node-external)',
}

function IssuesContent({ issues, onSelectNodeByPath, onRefactor }) {
  return (
    <div className="rv-issues-docked">
      <div className="rv-issues-summary">
        <span>{issues.length} issue{issues.length === 1 ? '' : 's'} prioritised by graph risk</span>
      </div>
      {issues.length === 0 ? (
        <EmptyState description="No architectural issues detected in this snapshot." />
      ) : issues.map(issue => (
        <section key={issue.id} className="rv-section rv-section-open">
          <div className="rv-section-head-static">
            <Badge variant={issue.severity === 'high' || issue.severity === 'critical' ? 'error' : issue.severity === 'medium' ? 'warning' : 'primary'}>
              {issue.severity || 'info'}
            </Badge>
            <span>{issue.affectedNodes?.length || 0} affected</span>
          </div>
          <div className="rv-issue-body">
            <strong>{issue.title}</strong>
            <p>{issue.reason || issue.description}</p>
            {issue.whyItMatters && <p className="rv-muted">{issue.whyItMatters}</p>}
            <div className="rv-issue-links">
              {(issue.affectedNodes || []).slice(0, 5).map(path => (
                <button key={path} type="button" onClick={() => onSelectNodeByPath?.(path)}>{path}</button>
              ))}
            </div>
            <button type="button" className="rv-toolbar-button" onClick={() => onRefactor?.(issue)}>Auto-Fix</button>
          </div>
        </section>
      ))}
    </div>
  )
}

export default function InspectorPanel({
  node,
  blastRadius,
  issues = [],
  messages = [],
  aiLoading,
  aiError,
  aiContextMeta = null,
  onSendMessage,
  onClearChat,
  onCancelAi,
  onRetryAi,
  onSelectNodeByPath,
  onRefactor,
  onOpenCopilot,
  onIsolateNode,
  showImpact,
  onToggleImpact,
  onToggleInspector,
  sourceSignal = 0,
  issuesSignal = 0,
}) {
  const [tab, setTab] = useState(issuesSignal > 0 ? 'issues' : 'overview')
  const [input, setInput] = useState('')
  const [lastNodeId, setLastNodeId] = useState(node?.id || null)
  const [lastSourceSignal, setLastSourceSignal] = useState(sourceSignal)
  if ((node?.id || null) !== lastNodeId) {
    setLastNodeId(node?.id || null)
    if (node?.id) setTab('overview')
  }
  if (lastSourceSignal !== sourceSignal) {
    setLastSourceSignal(sourceSignal)
    setTab('source')
  }
  const [lastIssuesSignal, setLastIssuesSignal] = useState(issuesSignal)
  if (lastIssuesSignal !== issuesSignal) {
    setLastIssuesSignal(issuesSignal)
    setTab('issues')
  }

  const nodeIssues = useMemo(() => {
    if (!node) return []
    return issues.filter(issue =>
      issue.nodeId === node.id ||
      issue.secondaryNodeId === node.id ||
      (Array.isArray(issue.affectedNodes) && issue.affectedNodes.includes(node.id)))
  }, [issues, node])

  const send = (text) => {
    const message = text || input.trim()
    if (!message || aiLoading) return
    setInput('')
    onSendMessage?.(message)
  }

  if (!node) {
    return (
      <div className="rv-inspector">
        <div className="rv-panel-head">
          <PanelRight size={15} />
          <span className="rv-panel-title">Inspector</span>
          <div className="rv-panel-head-spacer" />
          <button
            type="button"
            className="rv-panel-head-btn"
            onClick={onToggleInspector}
            aria-label="Collapse inspector"
            title="Collapse inspector"
          >
            <PanelRight size={15} />
          </button>
        </div>
        {issues.length > 0 ? (
          <>
            <div className="rv-inspector-tabs" role="tablist">
              <button type="button" role="tab" aria-selected="true" className="is-active">Issues ({issues.length})</button>
            </div>
            <div className="rv-inspector-body">
              <IssuesContent issues={issues} onSelectNodeByPath={onSelectNodeByPath} onRefactor={onRefactor} />
            </div>
          </>
        ) : (
          <div className="rv-inspector-empty">
            Select a module on the dependency map to inspect its imports, dependents, and static source.
          </div>
        )}
      </div>
    )
  }

  const color = TYPE_COLOR[node.nodeType] || 'var(--color-primary)'
  const sourcePath = deriveSourcePath(node)
  const displayTitle = node.data?.displayLabel || node.displayLabel || (sourcePath ? sourcePath.split('/').pop() : null) || node.label || node.id
  const imports = node.imports || []
  const importedBy = node.importedBy || []
  const consumers = node.signals?.contextConsumers || []
  const deadExports = node.deadExports || []
  const content = node.source || node.content || node.data?.source || node.data?.content
  const lineCount = content ? String(content).split('\n').length : (node.loc || node.lines || '—')
  const staticRiskLabel = nodeIssues.length > 2 ? 'High' : nodeIssues.length ? 'Elevated' : 'none'

  return (
    <div className="rv-inspector">
      <div className="rv-panel-head">
        <PanelRight size={15} />
        <span className="rv-panel-title">Inspector</span>
        <div className="rv-panel-head-spacer" />
        <button
          type="button"
          className="rv-panel-head-btn"
          onClick={onToggleInspector}
          title="Collapse inspector"
          aria-label="Collapse inspector"
        >
          <PanelRight size={15} />
        </button>
      </div>

      <div className="rv-inspector-body">
        <div className="rv-inspector-identity">
          <div className="rv-inspector-eyebrow">SELECTED MODULE</div>
          <div className="rv-inspector-title" title={sourcePath}>{displayTitle}</div>
          <div className="rv-inspector-path" title={sourcePath}>{sourcePath}</div>

          <div className="rv-details-grid">
            <div>
              <span>Imports</span>
              <strong>{imports.length}</strong>
            </div>
            <div>
              <span>Imported by</span>
              <strong>{importedBy.length}</strong>
            </div>
          </div>

          <div className="rv-inspector-switch" role="tablist" aria-label="Inspector sections">
            {[
              ['overview', 'Details'],
              ['source', 'Source'],
              ['issues', `Issues${issues.length ? ` (${issues.length})` : ''}`],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={tab === id ? 'is-active' : ''}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'overview' && (
          <>
            <div className="rv-subhead">Module information</div>
            <div className="rv-detail-table">
              <div className="rv-detail-row">
                <span>Type</span>
                <span style={{ color, fontWeight: 500 }}>{node.nodeType || 'component'}</span>
              </div>
              <div className="rv-detail-row">
                <span>Lines</span>
                <span className="rv-mono">{lineCount}</span>
              </div>
              <div className="rv-detail-row">
                <span>Static risk</span>
                <span style={{ color: nodeIssues.length ? 'var(--status-warning)' : undefined }}>{staticRiskLabel}</span>
              </div>
              <div className="rv-detail-row">
                <span>Blast radius</span>
                <span className="rv-mono">{blastRadius?.total ?? importedBy.length} modules</span>
              </div>
            </div>

            <div className="rv-subhead">Imports · {imports.length}</div>
            <div className="rv-link-stack">
              {imports.length ? imports.map(path => (
                <button key={path} type="button" className="rv-link-item" onClick={() => onSelectNodeByPath?.(path)} title={path}>
                  <FileCode2 size={13} />
                  <span>{path}</span>
                </button>
              )) : <span className="rv-empty-inline">None</span>}
            </div>

            <div className="rv-subhead">Imported by · {importedBy.length}</div>
            <div className="rv-link-stack">
              {importedBy.length ? importedBy.map(path => (
                <button key={path} type="button" className="rv-link-item" onClick={() => onSelectNodeByPath?.(path)} title={path}>
                  <FileCode2 size={13} />
                  <span>{path}</span>
                </button>
              )) : <span className="rv-empty-inline">None</span>}
            </div>

            {(consumers.length > 0 || deadExports.length > 0 || nodeIssues.length > 0) && (
              <>
                <div className="rv-subhead">Signals & findings</div>
                {consumers.length > 0 && (
                  <div className="rv-notice-box">
                    {consumers.length} context consumer{consumers.length === 1 ? '' : 's'} detected — static estimate, not measured runtime behaviour.
                  </div>
                )}
                {deadExports.length > 0 && (
                  <div className="rv-notice-box">
                    Unused exports: {deadExports.join(', ')}
                  </div>
                )}
                {nodeIssues.map(issue => (
                  <div key={issue.id} className="rv-notice-box">
                    <strong>{issue.title}</strong>
                    <p>{issue.reason || issue.description}</p>
                    <button type="button" className="rv-inline-fix-btn" onClick={() => onRefactor?.(issue)}>
                      Auto-Fix
                    </button>
                  </div>
                ))}
              </>
            )}

            <div className="rv-ins-actions-grid">
              <button type="button" onClick={onToggleImpact} className={showImpact ? 'is-active' : ''}>
                <GitFork size={13} /> Impact
              </button>
              <button type="button" onClick={() => onIsolateNode?.(node.id)}>
                <Maximize2 size={13} /> Isolate
              </button>
            </div>
            {onOpenCopilot && (
              <button
                type="button"
                className="rv-primary-button rv-full-button"
                onClick={() => onOpenCopilot(`What changes if ${sourcePath} is modified?`)}
              >
                <Sparkles size={14} /> Ask Copilot
              </button>
            )}
          </>
        )}

        {tab === 'source' && (
          <>
            <div className="rv-subhead">File source · snapshot</div>
            {content ? (
              <pre className="rv-source"><code>{String(content).slice(0, 8000)}</code></pre>
            ) : (
              <div className="rv-notice-box">
                Source not available for this file in this snapshot. Re-import source to inspect code.
              </div>
            )}
            <div className="rv-ins-actions-grid">
              <button type="button" onClick={onToggleImpact} className={showImpact ? 'is-active' : ''}>
                <GitFork size={13} /> Impact
              </button>
              <button type="button" onClick={() => onIsolateNode?.(node.id)}>
                <Maximize2 size={13} /> Isolate
              </button>
            </div>
            {onOpenCopilot && (
              <button
                type="button"
                className="rv-primary-button rv-full-button"
                onClick={() => onOpenCopilot(`What changes if ${sourcePath} is modified?`)}
              >
                <Sparkles size={14} /> Ask Copilot
              </button>
            )}
          </>
        )}

        {tab === 'issues' && (
          <IssuesContent issues={issues} onSelectNodeByPath={onSelectNodeByPath} onRefactor={onRefactor} />
        )}

        {tab === 'ai' && (
          <div className="rv-chat">
            <div className="rv-chat-scope" data-testid="ai-context-scope">
              {aiContextMeta
                ? `${aiContextMeta.scope} context · ${aiContextMeta.focusId || 'repository'} · ${aiContextMeta.relevantFileCount} files`
                : 'Context: repository snapshot'}
            </div>
            <div className="rv-chat-actions">
              {aiLoading && onCancelAi && (
                <button type="button" className="rv-chat-clear" onClick={onCancelAi}>Cancel</button>
              )}
              {messages.length > 0 && (
                <button type="button" className="rv-chat-clear" onClick={onClearChat}>Clear</button>
              )}
            </div>
            <ChatTab
              messages={messages}
              aiLoading={aiLoading}
              aiError={aiError}
              input={input}
              onInputChange={setInput}
              onSend={send}
              onRetry={onRetryAi}
              selectedNode={node}
            />
          </div>
        )}
      </div>
    </div>
  )
}
