/**
 * Compact high-contrast Bento metric card (Files Analyzed, Components, Dependencies).
 */
export function MetricCard({ label, value, hint, tone = 'default', className = '' }) {
  return (
    <section className={`rv-bento-card rv-bento-metric ${className}`.trim()} aria-label={label}>
      <span className="rv-bento-eyebrow">{label}</span>
      <span className={`rv-bento-metric__value rv-bento-metric__value--${tone}`}>
        {value}
      </span>
      {hint && <span className="rv-bento-metric__hint">{hint}</span>}
    </section>
  )
}

export default MetricCard
