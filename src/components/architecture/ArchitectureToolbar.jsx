import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { GitFork, Search, History } from 'lucide-react'
import { searchArchitectureNodes } from '../../utils/architectureFilters.js'
import { computeHealthScore, getHealthColor } from '../../utils/healthScore.js'

export function ArchitectureToolbar({
  nodes = [],
  edges = [],
  cyclicEdges = [],
  stats = {},
  searchTerm = '',
  onSearchChange,
  onSelectNode,
  typeFilter = 'all',
  onTypeFilterChange,
  riskFilter = 'all',
  onRiskFilterChange,
  issueFilter = 'all',
  onIssueFilterChange,
  onClearFilters,
  onRestoreGraph,
  totalFilteredCount = 0,
  issuesPanelOpen = false,
  onToggleIssuesPanel,
  onOpenReview,
  onExport,
  issuesCount = { critical: 0, high: 0, total: 0 },
  onToggleImpact,
  showImpact = false,
}) {
  const [searchOpen, setSearchOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(-1)
  const [showHealth, setShowHealth] = useState(false)
  const [menu, setMenu] = useState(null)
  const searchRef = useRef(null)
  const menuRef = useRef(null)

  const results = useMemo(() => searchArchitectureNodes(nodes, searchTerm), [nodes, searchTerm])

  const [lastSearch, setLastSearch] = useState(searchTerm)
  if (lastSearch !== searchTerm) {
    setLastSearch(searchTerm)
    setHighlighted(-1)
  }

  useEffect(() => {
    const close = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        if (!searchTerm) setSearchOpen(false)
      }
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenu(null)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [searchTerm])

  const health = useMemo(() => computeHealthScore({
    nodes,
    cyclicEdges,
    unresolvedImports: stats?.unresolvedImports || 0,
    deadExportCount: stats?.deadExports || 0,
  }), [nodes, cyclicEdges, stats])

  const extraFilters = (typeFilter !== 'all' ? 1 : 0) + (riskFilter !== 'all' ? 1 : 0) + (issueFilter !== 'all' ? 1 : 0)

  const onKeyDown = (event) => {
    if (!results.total) return
    const total = results.flat.length
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHighlighted(prev => prev + 1 < total ? prev + 1 : 0)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlighted(prev => prev - 1 >= 0 ? prev - 1 : total - 1)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const item = results.flat[highlighted >= 0 ? highlighted : 0]
      if (item) { onSelectNode(item.raw); setSearchOpen(false) }
    } else if (event.key === 'Escape') {
      setSearchOpen(false)
    }
  }

  return (
    <div className="rv-canvas-tools" role="toolbar" aria-label="Dependency map controls">
      <div className="rv-canvas-title">
        <GitFork size={15} />
        <span>Dependency map</span>
      </div>
      <span className="rv-canvas-count">{nodes.length} files · {edges.length} imports</span>

      <div className="rv-toolbar-spacer" />

      {/* Quick Approved Map Filter Pills: All | Issues | Cycles */}
      <div className="rv-canvas-filter-group" role="group" aria-label="Quick node filters">
        <button
          type="button"
          className={issueFilter === 'all' && riskFilter === 'all' && !issuesPanelOpen ? 'is-active' : ''}
          onClick={() => { onClearFilters?.(); if (issuesPanelOpen) onToggleIssuesPanel?.() }}
        >
          All
        </button>
        <button
          type="button"
          className={issuesPanelOpen || riskFilter !== 'all' ? 'is-active' : ''}
          onClick={onToggleIssuesPanel}
          aria-pressed={issuesPanelOpen}
        >
          Issues{issuesCount.total > 0 ? ` (${issuesCount.total})` : ''}
        </button>
        <button
          type="button"
          className={issueFilter === 'cycles' ? 'is-active' : ''}
          onClick={() => onIssueFilterChange?.(issueFilter === 'cycles' ? 'all' : 'cycles')}
          aria-pressed={issueFilter === 'cycles'}
        >
          Cycles
        </button>
      </div>

      <span className="rv-small-sep" />

      {/* Expandable Node Search (prevents duplicate stacked search bars) */}
      <div className={`rv-toolbar-search-wrap ${searchOpen || searchTerm ? 'is-open' : ''}`} ref={searchRef}>
        {searchOpen || searchTerm ? (
          <div className="rv-toolbar-search">
            <Search size={13} />
            <input
              type="text"
              autoFocus
              value={searchTerm}
              onChange={e => onSearchChange(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Search nodes..."
              aria-label="Search architecture nodes"
            />
            {searchTerm && (
              <button type="button" className="rv-toolbar-search-clear" onClick={() => onSearchChange('')} aria-label="Clear search">×</button>
            )}
          </div>
        ) : (
          <button
            type="button"
            className="rv-toolbar-button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search architecture nodes"
            title="Search architecture nodes"
          >
            <Search size={13} />
          </button>
        )}

        {searchOpen && searchTerm.trim() && (
          <div className="rv-search-popover">
            <div className="rv-search-summary">
              <span>{results.total} matches</span>
              <span>↑↓ navigate · ↵ select</span>
            </div>
            {results.total === 0 ? (
              <div className="rv-muted">No matches for "{searchTerm}"</div>
            ) : results.flat.slice(0, 20).map((item, index) => (
              <div
                key={item.id}
                className={`rv-search-result ${index === highlighted ? 'is-highlighted' : ''}`}
                onMouseEnter={() => setHighlighted(index)}
                onClick={() => { onSelectNode(item.raw); setSearchOpen(false) }}
              >
                <div className="rv-search-result-label">{item.label}</div>
                <div className="rv-search-result-path">{item.id} · {item.category}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rv-toolbar-menu-wrap" ref={menuRef}>
        <button
          type="button"
          className={`rv-toolbar-button ${extraFilters ? 'is-active' : ''}`}
          aria-expanded={menu === 'filters'}
          onClick={() => setMenu(menu === 'filters' ? null : 'filters')}
        >
          Filters{extraFilters ? ` (${extraFilters})` : ''}
        </button>
        <button
          type="button"
          className="rv-toolbar-button"
          aria-expanded={menu === 'export'}
          onClick={() => setMenu(menu === 'export' ? null : 'export')}
        >
          Export
        </button>
        {menu === 'filters' && (
          <div className="rv-toolbar-menu" role="group" aria-label="Architecture filters">
            <label className="rv-toolbar-menu-row">
              <span>Type</span>
              <select className="rv-toolbar-select" value={typeFilter} onChange={e => onTypeFilterChange(e.target.value)} aria-label="Filter by type">
                <option value="all">All types</option>
                <option value="pages">Pages</option>
                <option value="components">Components</option>
                <option value="hooks">Hooks</option>
                <option value="contexts">Contexts</option>
                <option value="services">Services</option>
                <option value="utils">Utils</option>
              </select>
            </label>
            <label className="rv-toolbar-menu-row">
              <span>Risk</span>
              <select className="rv-toolbar-select" value={riskFilter} onChange={e => onRiskFilterChange(e.target.value)} aria-label="Filter by risk">
                <option value="all">All risk</option>
                <option value="high">High risk</option>
                <option value="medium">Medium risk</option>
                <option value="low">Low risk</option>
              </select>
            </label>
            <label className="rv-toolbar-menu-row">
              <span>Issues</span>
              <select className="rv-toolbar-select" value={issueFilter} onChange={e => onIssueFilterChange(e.target.value)} aria-label="Filter by issue">
                <option value="all">All issues</option>
                <option value="cycles">Circular imports</option>
                <option value="unresolved">Unresolved</option>
                <option value="high_impact">High impact</option>
              </select>
            </label>
            <button type="button" className="rv-toolbar-menu-action" onClick={() => { onClearFilters?.(); setMenu(null) }}>Clear filters</button>
          </div>
        )}
        {menu === 'export' && (
          <div className="rv-toolbar-menu" role="group" aria-label="Export format">
            {['PNG', 'SVG', 'JSON'].map(fmt => (
              <button key={fmt} type="button" className="rv-toolbar-menu-action" onClick={() => { onExport?.(fmt); setMenu(null) }}>Export {fmt}</button>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        className={`rv-toolbar-button ${showImpact ? 'is-active' : ''}`}
        onClick={onToggleImpact}
        aria-pressed={showImpact}
      >
        Impact
      </button>

      <button type="button" className="rv-toolbar-button" onClick={onOpenReview} data-testid="ai-review-button">
        AI review
      </button>

      {
    health.score !== null && (
      <button
        type="button"
        className="rv-toolbar-health"
        onClick={() => setShowHealth(true)}
        title="Architecture health breakdown"
      >
        <span className="rv-toolbar-health-dot" style={{ background: getHealthColor(health.score) }} />
        <span className="rv-toolbar-health-text">{health.score}/100</span>
      </button>
    )
  }

  {
    (extraFilters > 0 || searchTerm) && (
      <div className="rv-toolbar-status" title="Active architecture filters">
        <span>{totalFilteredCount}/{nodes.length}</span>
        <button type="button" onClick={onClearFilters}>Reset</button>
      </div>
    )
  }

  <button
    type="button"
    className="rv-icon-btn"
    onClick={onRestoreGraph}
    title="Restore view"
    aria-label="Restore view"
  >
    <History size={14} />
  </button>

  {
    showHealth && health.score !== null && createPortal(
      <div className="rv-modal-backdrop" onClick={() => setShowHealth(false)}>
        <div className="rv-health-modal" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Architecture health breakdown">
          <div className="rv-modal-head">
            <h3>Architecture health</h3>
            <button type="button" className="rv-icon-button" onClick={() => setShowHealth(false)} aria-label="Close">×</button>
          </div>
          <div className="rv-health-score">
            <div>
              <div className="rv-muted">Base 100 · penalties -{health.totalPenalty || 0}</div>
              <div style={{ fontSize: 26, fontWeight: 700, color: getHealthColor(health.score) }}>
                {health.grade} ({health.score}/100)
              </div>
            </div>
          </div>
          {health.breakdown?.length > 0 && (
            <div className="rv-health-breakdown">
              {health.breakdown.map(item => (
                <div key={item.id} className="rv-health-item">
                  <div>
                    <strong>{item.label}</strong>
                    <div className="rv-muted">{item.detail}</div>
                  </div>
                  <span className="rv-health-status" data-status={item.status}>{item.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>,
      document.body
    )
  }
    </div >
  )
}
