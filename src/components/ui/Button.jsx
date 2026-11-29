import { Loader2 } from 'lucide-react'

/**
 * Shared accessible button primitive with consistent design-system variants.
 */
export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  children,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`rv-ui-btn rv-ui-btn--${variant} rv-ui-btn--${size} ${className}`.trim()}
      {...props}
    >
      {loading && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}

export default Button
