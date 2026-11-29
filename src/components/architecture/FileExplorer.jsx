import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Folder, Search, PanelLeft } from 'lucide-react'
import { deriveSourcePath } from '../../utils/folderGraph.js'

function buildTree(nodes) {
  const root = { name: '', path: '', type: 'dir', children: new Map(), files: [] }
  nodes.forEach((node) => {
    const path = deriveSourcePath(node)
    const parts = path.split('/').filter(Boolean)
    let cursor = root
    parts.slice(0, -1).forEach((part) => {
      const dirPath = cursor.path ? `${cursor.path}/${part}` : part
      if (!cursor.children.has(part)) {
        cursor.children.set(part, {
          name: part, path: dirPath, type: 'dir', children: new Map(), files: [],
        })
      }
      cursor = cursor.children.get(part)
    })
    cursor.files.push({ node, label: parts[parts.length - 1] || path, path })
  })
  return root
}

function matches(node, query) {
  if (!query) return true
  return node.name?.toLowerCase().includes(query) ||
    node.path?.toLowerCase().includes(query) ||
    node.files?.some(f => f.label.toLowerCase().includes(query) || f.path.toLowerCase().includes(query))
}

function fileExtBadge(label = '') {
  const low = String(label).toLowerCase()
  if (low.endsWith('.tsx')) return 'TSX'
  if (low.endsWith('.ts')) return 'TS'
  if (low.endsWith('.jsx')) return 'JSX'
  if (low.endsWith('.css')) return 'CSS'
  return 'JS'
}

function fileStatusTone(node) {
  if (node?.data?.cyclic || node?.cyclic) return 'red'
  if (node?.data?.orphan || node?.orphan) return 'orphan'
  if (node?.data?.rerenderRisk === 'high' || node?.data?.deadExports?.length || node?.data?.unresolvedImports?.length) return 'warn'
  return null
}

function DirRow({ dir, depth, expanded, onToggle, hiddenNodeIds, hiddenDirs, onToggleDir, selectedNodeId, onSelectNode, query, onShowConnected, onIsolate }) {
  if (query && !matches(dir, query)) return null
  const isExpanded = expanded.has(dir.path)
  const children = Array.from(dir.children.values())
  const allHidden = dir.files.length > 0 && dir.files.every(f => hiddenNodeIds.has(f.node.id))
  const hidden = hiddenDirs.has(dir.path) || allHidden

  return (
    <div className="rv-tree-branch">
      <div className="rv-tree-row" style={{ paddingLeft: 6 + depth * 12 }}>
        <button
          type="button"
          className="rv-tree-toggle"
          onClick={() => onToggle(dir.path)}
          aria-expanded={isExpanded}
          aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${dir.name}`}
        >
          {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>
        <span className="rv-tree-icon"><Folder size={13} /></span>
        <button type="button" className="rv-tree-label is-folder" onClick={() => onToggle(dir.path)} title={dir.path}>
          {dir.name}
        </button>
        <span className="rv-tree-count">{dir.files.length}</span>
        <button
          type="button"
          className={`rv-tree-eye ${hidden ? 'is-hidden' : ''}`}
          onClick={() => onToggleDir(dir.path)}
          title={hidden ? 'Show folder' : 'Hide folder'}
          aria-label={hidden ? `Show ${dir.name}` : `Hide ${dir.name}`}
        >
          {hidden ? '◌' : '◉'}
        </button>
      </div>
      {isExpanded && (
        <div>
          {children.map(child => (
            <DirRow
              key={child.path}
              dir={child}
              depth={depth + 1}
              expanded={expanded}
              onToggle={onToggle}
              hiddenNodeIds={hiddenNodeIds}
              hiddenDirs={hiddenDirs}
              onToggleDir={onToggleDir}
              selectedNodeId={selectedNodeId}
              onSelectNode={onSelectNode}
              query={query}
              onShowConnected={onShowConnected}
              onIsolate={onIsolate}
            />
          ))}
          {dir.files
            .filter(f => !query || f.label.toLowerCase().includes(query) || f.path.toLowerCase().includes(query))
            .map(file => {
              const id = file.node.id
              const isSelected = selectedNodeId === id
              const isHidden = hiddenNodeIds.has(id)
              const tone = fileStatusTone(file.node)
              return (
                <div
                  key={id}
                  className={`rv-tree-row rv-tree-file ${isSelected ? 'is-selected' : ''} ${isHidden ? 'is-hidden' : ''}`}
                  style={{ paddingLeft: 14 + (depth + 1) * 12 }}
                >
                  <button
                    type="button"
                    className="rv-tree-label"
                    onClick={() => onSelectNode(file.node)}
                    title={file.path}
                  >
                    <span className="rv-filetype">{fileExtBadge(file.label)}</span>
                    <span className="rv-tree-filename">{file.label}</span>
                  </button>
                  {tone && <span className={`rv-status-dot-sm is-${tone}`} />}
                  <div className="rv-tree-file-actions">
                    <button type="button" onClick={() => onShowConnected(id)} title="Show connected files">⌁</button>
                    <button type="button" onClick={() => onIsolate(id)} title="Isolate dependencies">◎</button>
                    <button
                      type="button"
                      className={isHidden ? 'is-hidden' : ''}
                      onClick={() => onToggleDir(id)}
                      title={isHidden ? 'Show file' : 'Hide file'}
                    >
                      {isHidden ? '◌' : '◉'}
                    </button>
                  </div>
                </div>
              )
            })}
        </div>
      )}
    </div>
  )
}

export default function FileExplorer({
  nodes = [],
  selectedNodeId,
  onSelectNode,
  hiddenNodeIds = new Set(),
  hiddenDirs = new Set(),
  onToggleHidden,
  onToggleFolder,
  onExpandAllFolders,
  onShowConnected,
  onIsolate,
  onResetVisibility,
  onCollapse,
  showExternal = true,
  onToggleExternal,
  showDependencies = true,
  onToggleDependencies,
}) {
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState(() => new Set(['src']))

  const tree = useMemo(() => buildTree(nodes), [nodes])
  const rootDirs = Array.from(tree.children.values())
  const normalizedQuery = query.trim().toLowerCase()

  const toggleExpanded = (path) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
    onToggleFolder?.(path)
  }

  const expandAll = () => {
    const all = new Set()
    const walk = (branch) => {
      if (branch.path) all.add(branch.path)
      branch.children.forEach(walk)
    }
    walk(tree)
    setExpanded(all)
    onExpandAllFolders?.()
  }

  return (
    <div className="rv-explorer">
      <div className="rv-panel-head">
        <Folder size={15} />
        <span className="rv-panel-title">Files</span>
        <span className="rv-panel-count">{nodes.length}</span>
        <div className="rv-panel-head-spacer" />
        {onCollapse && (
          <button
            type="button"
            className="rv-panel-head-btn"
            onClick={onCollapse}
            title="Collapse file explorer"
            aria-label="Collapse file explorer"
          >
            <PanelLeft size={15} />
          </button>
        )}
      </div>

      <div className="rv-explorer-body">
        <div className="rv-explorer-search">
          <Search size={14} />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Find a file…"
            aria-label="Search files and folders"
          />
        </div>

        <div className="rv-explorer-tree" role="tree">
          {rootDirs.map(dir => (
            <DirRow
              key={dir.path}
              dir={dir}
              depth={0}
              expanded={expanded}
              onToggle={toggleExpanded}
              hiddenNodeIds={hiddenNodeIds}
              hiddenDirs={hiddenDirs}
              onToggleDir={onToggleHidden}
              selectedNodeId={selectedNodeId}
              onSelectNode={onSelectNode}
              query={normalizedQuery}
              onShowConnected={onShowConnected}
              onIsolate={onIsolate}
            />
          ))}
          {rootDirs.length === 0 && (
            <div className="rv-explorer-empty">No files in this analysis.</div>
          )}
        </div>
      </div>

      <div className="rv-explorer-options">
        <div className="rv-option-grid">
          <label className="rv-option-row">
            <span>External modules</span>
            <input type="checkbox" checked={showExternal} onChange={e => onToggleExternal(e.target.checked)} />
          </label>
          <label className="rv-option-row">
            <span>Dependency lines</span>
            <input type="checkbox" checked={showDependencies} onChange={e => onToggleDependencies(e.target.checked)} />
          </label>
        </div>
        <div className="rv-explorer-foot-actions">
          <button type="button" className="rv-reset-button" onClick={expandAll}>
            <Folder size={13} /> Expand all folders
          </button>
          {hiddenNodeIds.size > 0 && (
            <button type="button" className="rv-reset-button" onClick={onResetVisibility}>
              Reset visibility
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
