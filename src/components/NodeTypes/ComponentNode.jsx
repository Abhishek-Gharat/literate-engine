import { Handle, Position } from '@xyflow/react'

const TYPE_CONFIG = {
  root:      { icon: 'R', color: 'var(--node-root)', label: 'Root', bg: 'var(--bg-hover)' },
  entry:     { icon: 'E', color: 'var(--node-page)', label: 'Entry Point', bg: 'var(--bg-hover)' },
  page:      { icon: 'P', color: 'var(--node-page)', label: 'Page', bg: 'var(--bg-hover)' },
  component: { icon: 'C', color: 'var(--node-component)', label: 'Component', bg: 'var(--bg-hover)' },
  hook:      { icon: 'H', color: 'var(--node-hook)', label: 'Hook', bg: 'var(--bg-hover)' },
  context:   { icon: 'X', color: 'var(--node-context)', label: 'Context', bg: 'var(--bg-hover)' },
  index:     { icon: 'X', color: 'var(--node-index)', label: 'Context', bg: 'var(--bg-hover)' },
  ghost:     { icon: 'E', color: 'var(--node-external)', label: 'External', bg: 'var(--bg-hover)' },
}

const HEAT_LEVELS = {
  1: { color: 'var(--status-warning)', name: 'warm' },
  2: { color: 'var(--status-warning)', name: 'hot' },
  3: { color: 'var(--status-error)', name: 'critical' },
}

const RISK_LEVELS = {
  1: { color: 'var(--node-index)', name: 'elevated' },
  2: { color: 'var(--node-index)', name: 'high' },
  3: { color: 'var(--node-index)', name: 'critical' },
}

export default function ComponentNode({ data, selected }) {
  const config = TYPE_CONFIG[data.nodeType] || TYPE_CONFIG.component
  const importCount = data.imports?.length || 0
  const usedByCount = data.importedBy?.length || 0
  const heat = data.heatEnabled && data.heatLevel > 0 ? HEAT_LEVELS[data.heatLevel] : null
  const risk = data.riskEnabled && data.riskLevel > 0 ? RISK_LEVELS[data.riskLevel] : null
  const accent = heat || risk
  const consumers = data.signals?.contextConsumers?.length || 0

  const isFocused = Boolean(data.focused)
  const isImpacted = Boolean(data.impactHighlighted)

  // Borders are written as explicit longhands: mixing the `border` shorthand
  // with `borderTop`/`borderLeft` makes React warn about conflicting style
  // properties and lets one declaration silently win over the other.
  const sideBorderColor = selected ? config.color : 'var(--border-default)'
  const topBorderColor = accent ? accent.color : config.color
  const leftBorderColor = accent ? accent.color : sideBorderColor

  const restingShadow = isFocused
    ? '0 0 0 3px var(--color-primary-border), 0 4px 14px -2px var(--border-medium)'
    : isImpacted
      ? '0 0 0 3px var(--border-medium), 0 4px 14px -2px var(--border-medium)'
      : selected
        ? '0 0 0 2px var(--color-primary-border), 0 4px 14px -2px var(--border-medium)'
        : '0 2px 8px -2px var(--border-light), 0 0 0 1px var(--border-muted)'

  return (
    <div
      title={
        heat
          ? `${usedByCount} files depend on this (${heat.name})`
          : risk
            ? `${consumers} context${consumers === 1 ? '' : 's'} consumed (${risk.name} re-render risk)`
            : undefined
      }
      style={{
        background: 'var(--bg-surface)',
        borderTopStyle: 'solid',
        borderTopWidth: '2.5px',
        borderTopColor: topBorderColor,
        borderRightStyle: 'solid',
        borderRightWidth: '1px',
        borderRightColor: sideBorderColor,
        borderBottomStyle: 'solid',
        borderBottomWidth: '1px',
        borderBottomColor: sideBorderColor,
        borderLeftStyle: 'solid',
        borderLeftWidth: accent ? '3px' : '1px',
        borderLeftColor: leftBorderColor,
        borderRadius: '12px',
        minWidth: '185px',
        maxWidth: '220px',
        fontFamily: "'Inter', system-ui, sans-serif",
        boxShadow: restingShadow,
        transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
        overflow: 'hidden',
        cursor: 'pointer',
      }}
      onMouseEnter={(e) => {
        if (!selected) {
          // Only brighten the neutral edges — the accent edges carry meaning.
          e.currentTarget.style.borderRightColor = 'var(--border-medium)'
          e.currentTarget.style.borderBottomColor = 'var(--border-medium)'
          if (!accent) e.currentTarget.style.borderLeftColor = 'var(--border-medium)'
          e.currentTarget.style.transform = 'translateY(-2px)'
          if (!isFocused && !isImpacted) {
            e.currentTarget.style.boxShadow = '0 4px 14px -2px var(--border-medium)'
          }
        }
      }}
      onMouseLeave={(e) => {
        if (!selected) {
          e.currentTarget.style.borderRightColor = sideBorderColor
          e.currentTarget.style.borderBottomColor = sideBorderColor
          if (!accent) e.currentTarget.style.borderLeftColor = sideBorderColor
          e.currentTarget.style.transform = 'translateY(0)'
          if (!isFocused && !isImpacted) {
            e.currentTarget.style.boxShadow = restingShadow
          }
        }
      }}
    >
      <Handle
        type="target"
        position={Position.Top}
        style={{
          background: config.color,
          width: 8,
          height: 8,
          border: '2px solid var(--bg-main)',
          boxShadow: 'none',
          top: -4,
        }}
      />

      {/* Type header */}
      <div
        style={{
          padding: '8px 12px 6px',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          borderBottom: '1px solid var(--border-muted)',
          background: 'var(--bg-hover)',
        }}
      >
        <span
          style={{
            width: '18px',
            height: '18px',
            borderRadius: '5px',
            background: config.bg,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '11px',
          }}
        >
          {config.icon}
        </span>
        <span
          data-node-type={config.label}
          style={{
            fontSize: '10px',
            color: config.color,
            fontWeight: '700',
            textTransform: 'uppercase',
            letterSpacing: '0.8px',
          }}
        >
          {config.label}
        </span>

        {heat && (
          <span
            style={{
              marginLeft: 'auto',
              fontSize: '9px',
              fontWeight: '700',
              fontFamily: "'JetBrains Mono', monospace",
              color: heat.color,
              background: 'var(--bg-hover)',
              border: '1px solid var(--border-default)',
              padding: '1px 6px',
              borderRadius: '999px',
            }}
          >
            {usedByCount}×
          </span>
        )}

        {risk && (
          <span
            style={{
              marginLeft: heat ? '4px' : 'auto',
              fontSize: '9px',
              fontWeight: '700',
              fontFamily: "'JetBrains Mono', monospace",
              color: risk.color,
              background: 'var(--bg-hover)',
              border: '1px solid var(--border-default)',
              padding: '1px 6px',
              borderRadius: '999px',
            }}
          >
            ⚛{consumers}
          </span>
        )}

        {data.isGhost && (
          <span
            style={{
              marginLeft: 'auto',
              fontSize: '9px',
              color: 'var(--text-muted)',
              background: 'var(--bg-hover)',
              padding: '1px 6px',
              borderRadius: '999px',
              border: '1px solid var(--border-default)',
            }}
          >
            ext
          </span>
        )}
      </div>

      {/* Filename */}
      <div
        data-node-label={data.displayLabel || data.label}
        style={{
          padding: '9px 12px 7px',
          color: 'var(--text-primary)',
          fontWeight: '600',
          fontSize: '12.5px',
          fontFamily: "'JetBrains Mono', monospace",
          wordBreak: 'break-word',
          lineHeight: '1.45',
          letterSpacing: '0.1px',
        }}
      >
        {data.displayLabel || data.label}
      </div>

      {/* Stats pill footer */}
      <div
        data-node-stats={`↓ ${importCount}   ↑ ${usedByCount}`}
        style={{
          padding: '4px 12px 8px',
          display: 'flex',
          gap: '8px',
          alignItems: 'center',
        }}
      >
        <span
          style={{
            fontSize: '10.5px',
            color: importCount > 0 ? 'var(--node-index)' : 'var(--text-muted)',
            background: importCount > 0 ? 'var(--bg-hover)' : 'var(--bg-input)',
            padding: '2px 7px',
            borderRadius: '5px',
            border: `1px solid ${importCount > 0 ? 'var(--border-light)' : 'transparent'}`,
            display: 'flex',
            alignItems: 'center',
            gap: '3px',
            fontWeight: '600',
            fontFamily: "'JetBrains Mono', monospace",
          }}
        >
          <span>↓</span> {importCount}
        </span>

        <span
          style={{
            fontSize: '10.5px',
            color: usedByCount > 0 ? 'var(--status-success)' : 'var(--text-muted)',
            background: usedByCount > 0 ? 'var(--bg-hover)' : 'var(--bg-input)',
            padding: '2px 7px',
            borderRadius: '5px',
            border: `1px solid ${usedByCount > 0 ? 'var(--border-light)' : 'transparent'}`,
            display: 'flex',
            alignItems: 'center',
            gap: '3px',
            fontWeight: '600',
            fontFamily: "'JetBrains Mono', monospace",
          }}
        >
          <span>↑</span> {usedByCount}
        </span>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        style={{
          background: config.color,
          width: 8,
          height: 8,
          border: '2px solid var(--bg-main)',
          boxShadow: 'none',
          bottom: -4,
        }}
      />
    </div>
  )
}