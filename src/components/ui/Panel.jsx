export function Panel({ className = '', children, ...props }) {
  return (
    <div className={`rv-ui-panel ${className}`.trim()} {...props}>
      {children}
    </div>
  )
}

export function SectionHeader({ title, actions = null, className = '' }) {
  return (
    <div className={`rv-ui-section-header ${className}`.trim()}>
      <h3 className="rv-ui-section-title">{title}</h3>
      {actions}
    </div>
  )
}

export function EmptyState({ icon = null, title, description = null, action = null, className = '' }) {
  return (
    <div className={`rv-ui-empty ${className}`.trim()}>
      {icon}
      {title && <strong style={{ color: 'var(--color-text-primary)', fontSize: 'var(--text-base)' }}>{title}</strong>}
      {description && <span style={{ color: 'var(--color-text-secondary)', maxWidth: 360 }}>{description}</span>}
      {action}
    </div>
  )
}

export function StatusIndicator({ status = 'info', label }) {
  const colorMap = {
    success: 'var(--color-status-success)',
    warning: 'var(--color-status-warning)',
    error: 'var(--color-status-error)',
    info: 'var(--color-status-info)',
  }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 'var(--text-xs)', color: 'var(--color-text-secondary)' }}>
      <span className="rv-ui-status-dot" style={{ background: colorMap[status] || colorMap.info }} aria-hidden="true" />
      {label}
    </span>
  )
}
