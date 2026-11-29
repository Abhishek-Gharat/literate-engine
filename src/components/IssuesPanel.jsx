import React, { useState, useMemo } from 'react'
import { prioritizeIssues, SEVERITY } from '../utils/issuePrioritizer.js'

export function IssuesPanel({
  nodes = [],
  cyclicEdges = [],
  edges = [],
  stats = {},
  unresolvedImports = [],
  onNodeClick,
  onViewImpact,
  isOpen,
  onToggle,
  onRefactorIssue,
  hideTrigger = false,
}) {
  const [filterSeverity, setFilterSeverity] = useState('all')

  const { issues, counts, recommendations } = useMemo(() => {
    return prioritizeIssues({ nodes, edges, cyclicEdges, stats, unresolvedImports })
  }, [nodes, edges, cyclicEdges, stats, unresolvedImports])

  const filteredIssues = useMemo(() => {
    if (filterSeverity === 'all') return issues
    return issues.filter(i => i.severity === filterSeverity)
  }, [issues, filterSeverity])

  if (!isOpen) {
    if (hideTrigger) return null
    return (
      <button
        onClick={onToggle}
        style={{
          position: 'absolute',
          top: '16px',
          right: '16px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 14px',
          background: 'var(--glass-bg)',
          border: '1px solid var(--border-default)',
          borderRadius: '10px',
          color: 'var(--text-primary)',
          fontSize: '12px',
          fontWeight: '600',
          cursor: 'pointer',
          zIndex: 10,
          boxShadow: '0 4px 12px -4px var(--border-medium)',
          transition: 'all 0.18s ease',
        }}
      >
        <span style={{ fontSize: '13px' }}>⚠️</span>
        <span>Issues</span>
        {counts.total > 0 && (
          <span style={{
            padding: '2px 8px',
            background: 'var(--bg-hover)',
            border: `1px solid ${counts.critical > 0 ? 'var(--status-error)' : 'var(--status-warning)'}`,
            borderRadius: '999px',
            fontSize: '11px',
            fontWeight: '700',
            color: counts.critical > 0 ? 'var(--status-error)' : 'var(--status-warning)',
          }}>
            {counts.total}
          </span>
        )}
      </button>
    )
  }

  const getSeverityBadge = (severity) => {
    switch (severity) {
      case SEVERITY.CRITICAL:
        return { label: '🔴 Critical', color: 'var(--status-error)', bg: 'var(--bg-hover)', border: 'var(--border-light)' }
      case SEVERITY.HIGH:
        return { label: '🔴 High', color: 'var(--status-warning)', bg: 'var(--bg-hover)', border: 'var(--border-light)' }
      case SEVERITY.MEDIUM:
        return { label: '🟠 Medium', color: 'var(--status-warning)', bg: 'var(--bg-hover)', border: 'var(--border-light)' }
      default:
        return { label: '🟡 Low', color: 'var(--text-muted)', bg: 'var(--bg-hover)', border: 'var(--border-light)' }
    }
  }

  return (
    <div
      data-testid="smart-issues-panel"
      style={{
        position: 'absolute',
        top: '16px',
        right: '16px',
        width: '360px',
        maxHeight: 'calc(100vh - 120px)',
        background: 'var(--glass-bg)',
        border: '1px solid var(--border-default)',
        borderRadius: '16px',
        padding: '16px',
        zIndex: 20,
        boxShadow: '0 12px 32px -8px var(--border-medium)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingBottom: '12px',
        borderBottom: '1px solid var(--border-muted)',
        marginBottom: '12px',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '16px' }}>⚠️</span>
          <div>
            <div style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
              Architecture Issues
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {counts.total} issue{counts.total === 1 ? '' : 's'} prioritized by graph risk
            </div>
          </div>
        </div>
        <button
          onClick={onToggle}
          style={{
            width: '24px',
            height: '24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'transparent',
            border: 'none',
            borderRadius: '6px',
            color: 'var(--text-muted)',
            fontSize: '18px',
            cursor: 'pointer',
          }}
          title="Close panel"
        >
          ×
        </button>
      </div>

      {/* "What should I fix first?" — Top Recommendations */}
      {recommendations.length > 0 && (
        <div style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-default)',
          borderRadius: '10px',
          padding: '10px 12px',
          marginBottom: '14px',
          flexShrink: 0,
        }}>
          <div style={{
            fontSize: '10.5px',
            fontWeight: '700',
            color: 'var(--status-error)',
            textTransform: 'uppercase',
            letterSpacing: '0.6px',
            marginBottom: '6px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}>
            <span>🎯</span> Recommended Next Steps
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {recommendations.map((rec) => (
              <div
                key={rec.id}
                onClick={() => {
                  const node = nodes.find(n => n.id === rec.nodeId)
                  if (node) onNodeClick?.(node)
                  if (rec.actionType === 'impact' && onViewImpact) onViewImpact(rec.nodeId)
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '5px 8px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-muted)',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = 'var(--border-medium)'
                  e.currentTarget.style.background = 'var(--bg-hover)'
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = 'var(--border-muted)'
                  e.currentTarget.style.background = 'var(--bg-input)'
                }}
                title={rec.reason}
              >
                <span style={{
                  fontSize: '10px',
                  fontWeight: '700',
                  color: 'var(--status-error)',
                  background: 'var(--bg-hover)',
                  width: '18px',
                  height: '18px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>{rec.rank}</span>
                <span style={{
                  fontSize: '11px',
                  color: 'var(--text-primary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  flex: 1
                }}>{rec.title}</span>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>→</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Severity Filter Tabs */}
      <div style={{
        display: 'flex',
        gap: '4px',
        marginBottom: '10px',
        flexShrink: 0,
        background: 'var(--bg-input)',
        padding: '3px',
        borderRadius: '8px',
        border: '1px solid var(--border-muted)',
      }}>
        {[
          { id: 'all', label: 'All', count: counts.total },
          { id: SEVERITY.CRITICAL, label: 'Critical', count: counts.critical, color: 'var(--status-error)' },
          { id: SEVERITY.HIGH, label: 'High', count: counts.high, color: 'var(--status-warning)' },
          { id: SEVERITY.MEDIUM, label: 'Med', count: counts.medium, color: 'var(--status-warning)' },
          { id: SEVERITY.LOW, label: 'Low', count: counts.low, color: 'var(--text-muted)' },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setFilterSeverity(tab.id)}
            style={{
              flex: 1,
              padding: '4px 6px',
              background: filterSeverity === tab.id ? 'var(--bg-surface)' : 'transparent',
              border: 'none',
              borderRadius: '6px',
              color: filterSeverity === tab.id ? (tab.color || 'var(--text-primary)') : 'var(--text-muted)',
              fontSize: '10.5px',
              fontWeight: filterSeverity === tab.id ? '700' : '500',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
            }}
          >
            <span>{tab.label}</span>
            <span style={{ opacity: 0.7, fontSize: '9.5px' }}>({tab.count})</span>
          </button>
        ))}
      </div>

      {/* Issues List */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        paddingRight: '2px',
      }}>
        {filteredIssues.length === 0 ? (
          <div style={{
            padding: '32px 16px',
            textAlign: 'center',
            color: 'var(--text-muted)',
            fontSize: '12px'
          }}>
            <div style={{ fontSize: '24px', marginBottom: '8px' }}>✓</div>
            <div>No {filterSeverity !== 'all' ? `${filterSeverity} ` : ''}issues found.</div>
            <div style={{ fontSize: '11px', marginTop: '4px', color: 'var(--text-secondary)' }}>
              Architecture is clean in this category.
            </div>
          </div>
        ) : (
          filteredIssues.map((issue) => {
            const badge = getSeverityBadge(issue.severity)
            return (
              <div
                key={issue.id}
                style={{
                  background: 'var(--bg-surface)',
                  border: `1px solid ${badge.border}`,
                  borderRadius: '10px',
                  padding: '10px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{
                    padding: '2px 6px',
                    borderRadius: '4px',
                    fontSize: '9.5px',
                    fontWeight: '800',
                    color: badge.color,
                    background: badge.bg,
                    border: `1px solid ${badge.border}`,
                    letterSpacing: '0.4px'
                  }}>
                    {badge.label}
                  </span>
                  {issue.affectedCount > 0 && (
                    <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                      {issue.affectedCount} affected module{issue.affectedCount === 1 ? '' : 's'}
                    </span>
                  )}
                </div>

                <div style={{
                  fontSize: '12px',
                  fontWeight: '600',
                  color: 'var(--text-primary)',
                  lineHeight: '1.4'
                }}>
                  {issue.title}
                </div>

                <div style={{
                  fontSize: '11px',
                  color: 'var(--text-muted)',
                  lineHeight: '1.4',
                }}>
                  {issue.reason}
                </div>

                {/* Why it matters */}
                {issue.whyItMatters && (
                  <div style={{
                    fontSize: '10.5px',
                    color: 'var(--text-secondary)',
                    background: 'var(--bg-input)',
                    borderLeft: '2px solid var(--border-medium)',
                    padding: '5px 8px',
                    borderRadius: '4px',
                    lineHeight: '1.4'
                  }}>
                    <strong style={{ color: 'var(--text-primary)' }}>Why it matters:</strong> {issue.whyItMatters}
                  </div>
                )}

                {/* Action buttons */}
                <div style={{ display: 'flex', gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => {
                      const node = nodes.find(n => n.id === issue.nodeId)
                      if (node) onNodeClick?.(node)
                    }}
                    style={{
                      padding: '3px 8px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-default)',
                      borderRadius: '5px',
                      color: 'var(--text-primary)',
                      fontSize: '10.5px',
                      fontWeight: '600',
                      cursor: 'pointer',
                    }}
                  >
                    🔍 Inspect Node
                  </button>

                  {(issue.type === 'coupling' || (issue.affectedCount && issue.affectedCount > 1)) && onViewImpact && (
                    <button
                      onClick={() => onViewImpact(issue.nodeId)}
                      style={{
                        padding: '3px 8px',
                        background: 'var(--bg-hover)',
                        border: '1px solid var(--status-warning)',
                        borderRadius: '5px',
                        color: 'var(--status-warning)',
                        fontSize: '10.5px',
                        fontWeight: '600',
                        cursor: 'pointer',
                      }}
                    >
                      💥 View Impact
                    </button>
                  )}

                  {issue.type === 'cycle' && onRefactorIssue && (
                    <button
                      onClick={() => onRefactorIssue({
                        type: 'cycle',
                        source: issue.nodeId,
                        target: issue.secondaryNodeId,
                      })}
                      style={{
                        padding: '3px 8px',
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--status-error)',
                        borderRadius: '5px',
                        color: 'var(--status-error)',
                        fontSize: '10.5px',
                        fontWeight: '700',
                        cursor: 'pointer',
                      }}
                    >
                      ✨ Auto-Fix
                    </button>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
