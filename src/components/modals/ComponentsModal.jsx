import React from 'react'

const TYPE_CONFIG = {
  root:      { icon: '⚡', label: 'Entry Points', color: 'var(--node-root)' },
  entry:     { icon: '🚪', label: 'Entry Points', color: 'var(--node-page)' },
  page:      { icon: '📄', label: 'Pages', color: 'var(--node-page)' },
  index:     { icon: '📦', label: 'Barrels', color: 'var(--node-index)' },
  component: { icon: '🧩', label: 'Components', color: 'var(--node-component)' },
  hook:      { icon: '🪝', label: 'Hooks', color: 'var(--node-hook)' },
  context:   { icon: '🌐', label: 'Contexts', color: 'var(--node-context)' },
  style:     { icon: '🎨', label: 'Styles', color: 'var(--status-warning)' },
  config:    { icon: '⚙️', label: 'Config Files', color: 'var(--node-external)' },
  ghost:     { icon: '👻', label: 'External', color: 'var(--node-external)' },
}

const ORDER = ['root', 'entry', 'page', 'component', 'hook', 'context', 'index', 'style', 'config', 'ghost']

/**
 * ComponentsModal - Component library for the latest analysis run:
 * every detected file grouped by type with dependency counts.
 *
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {Array} props.nodes - Snapshot nodes of the latest run
 * @param {string|null} props.projectName - Selected project name
 * @param {Function} props.onClose
 */
export default function ComponentsModal({ isOpen, nodes = [], projectName, onClose }) {
  if (!isOpen) return null

  const groups = new Map()
  for (const node of nodes) {
    const type = node.isGhost ? 'ghost' : (node.type || node.data?.nodeType || 'component')
    if (!groups.has(type)) groups.set(type, [])
    groups.get(type).push(node)
  }
  const sortedTypes = Array.from(groups.keys()).toSorted(
    (a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="components-modal"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(19, 36, 46, 0.26)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        zIndex: 100
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-default)',
        borderRadius: '10px',
        boxShadow: '0 18px 40px rgba(27, 32, 40, 0.14)',
        padding: '20px 22px',
        width: '100%',
        maxWidth: '520px',
        maxHeight: '80vh',
        display: 'flex',
        flexDirection: 'column'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px', color: 'var(--text-primary)' }}>Component Library</h3>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {projectName ? `${projectName} · ` : ''}{nodes.length} files in latest run
            </span>
          </div>
          <button
            onClick={onClose}
            data-testid="components-modal-close"
            style={{
              width: '28px', height: '28px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-light)',
              borderRadius: '7px',
              color: 'var(--text-primary)', cursor: 'pointer', fontSize: '14px', lineHeight: 1
            }}
          >×</button>
        </div>

        {nodes.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
            Run an analysis to populate your component library.
          </div>
        ) : (
          <div style={{ overflowY: 'auto', minHeight: 0 }}>
            {sortedTypes.map((type) => {
              const config = TYPE_CONFIG[type] || TYPE_CONFIG.component
              const items = groups.get(type)
              return (
                <div key={type} style={{ marginBottom: '14px' }}>
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: '8px',
                    fontSize: '11px', fontWeight: '700',
                    textTransform: 'uppercase', letterSpacing: '1.2px',
                    color: config.color,
                    marginBottom: '6px'
                  }}>
                    <span>{config.icon}</span>{config.label}
                    <span style={{
                      marginLeft: 'auto',
                      fontFamily: 'monospace',
                      background: 'var(--bg-hover)',
                      borderRadius: '999px',
                      padding: '0 8px'
                    }}>{items.length}</span>
                  </div>
                  {items.map((node) => (
                    <div key={node.id} style={{
                      display: 'flex', alignItems: 'center', gap: '10px',
                      padding: '6px 10px', marginBottom: '3px',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-default)',
                      borderRadius: '6px',
                      fontSize: '12px'
                    }}>
                      <code style={{
                        fontFamily: "'JetBrains Mono', monospace",
                        color: 'var(--text-primary)',
                        flex: 1,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                      }}>{node.id}</code>
                      <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: 'monospace', flexShrink: 0 }}>
                        ↓{node.imports?.length || 0} ↑{node.importedBy?.length || 0}
                      </span>
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
