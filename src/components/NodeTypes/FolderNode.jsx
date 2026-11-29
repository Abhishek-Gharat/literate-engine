import { memo } from 'react'
import { Handle, Position } from '@xyflow/react'

const TINT_STYLES = {
  sage: { background: 'var(--color-folder-sage-bg)', border: 'var(--color-folder-sage-border)', text: 'var(--color-folder-sage-text)' },
  sand: { background: 'var(--color-folder-sand-bg)', border: 'var(--color-folder-sand-border)', text: 'var(--color-folder-sand-text)' },
  sky: { background: 'var(--color-folder-sky-bg)', border: 'var(--color-folder-sky-border)', text: 'var(--color-folder-sky-text)' },
  rose: { background: 'var(--color-folder-rose-bg)', border: 'var(--color-folder-rose-border)', text: 'var(--color-folder-rose-text)' },
  slate: { background: 'var(--color-folder-slate-bg)', border: 'var(--color-folder-slate-border)', text: 'var(--color-folder-slate-text)' },
  amber: { background: 'var(--color-folder-amber-bg)', border: 'var(--color-folder-amber-border)', text: 'var(--color-folder-amber-text)' },
}

function FolderNode({ data, selected }) {
  const tint = TINT_STYLES[data.tint] || TINT_STYLES.slate

  return (
    <div
      className={`rv-folder ${selected ? 'is-selected' : ''}`}
      tabIndex={0}
      role="button"
      aria-label={`${data.collapsed ? 'Expand' : 'Collapse'} folder ${data.dir || data.label}`}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          data.toggleFolder?.(data.dir)
        }
      }}
      style={{
        background: tint.background,
        borderColor: selected ? 'var(--color-primary)' : tint.border,
        color: tint.text,
      }}
      data-folder-dir={data.dir}
    >
      <Handle type="target" position={Position.Top} className="rv-folder-handle" />
      <Handle type="target" position={Position.Left} className="rv-folder-handle" />
      <Handle type="source" position={Position.Bottom} className="rv-folder-handle" />
      <Handle type="source" position={Position.Right} className="rv-folder-handle" />

      <div className={data.collapsed ? 'rv-folder-collapsed' : 'rv-folder-header'}>
        <span className="rv-folder-name">{data.label}/</span>
        <span className="rv-folder-count">{data.fileCountLabel || `${data.fileCount} files`}</span>
      </div>
    </div>
  )
}

export default memo(FolderNode)
