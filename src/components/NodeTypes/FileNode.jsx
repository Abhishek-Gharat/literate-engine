import { memo } from 'react'
import { Handle, Position } from '@xyflow/react'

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

function FileNode({ data, selected }) {
  const color = TYPE_COLOR[data.nodeType] || 'var(--node-component)'
  const imports = data.imports?.length || 0
  const usedBy = data.importedBy?.length || 0
  const isProposed = Boolean(data.isProposed)
  const isCycle = Boolean(data.cyclic || data.isCyclic)

  return (
    <div
      className={`rv-file-node ${selected ? 'is-selected' : ''} ${data.focused ? 'is-focused' : ''} ${data.impactHighlighted ? 'is-impact' : ''} ${isProposed ? 'is-proposed' : ''} ${isCycle ? 'is-cycle' : ''}`}
      style={{ '--rv-node-color': isProposed ? 'var(--edge-proposed)' : color }}
      data-node-label={data.label}
      title={data.sourcePath || data.label}
    >
      <Handle type="target" position={Position.Top} className="rv-file-handle" />
      <Handle type="target" position={Position.Left} className="rv-file-handle" />
      <span className="rv-file-swatch" />
      <span className="rv-file-name">{data.displayLabel || data.label}</span>
      <span className="rv-file-meta">{imports}↓ {usedBy}↑</span>
      <Handle type="source" position={Position.Bottom} className="rv-file-handle" />
      <Handle type="source" position={Position.Right} className="rv-file-handle" />
    </div>
  )
}

export default memo(FileNode)
