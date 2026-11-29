/**
 * Shared semantic status/category badge primitive.
 */
export function Badge({ variant = 'neutral', className = '', children, ...props }) {
  return (
    <span className={`rv-ui-badge rv-ui-badge--${variant} ${className}`.trim()} {...props}>
      {children}
    </span>
  )
}

export default Badge
