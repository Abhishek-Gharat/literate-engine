export default function ModelSelector({ value, models = [], onChange, compact = false }) {
  return (
    <label className="rc-select-field" title="AI model">
      <span className="rc-sr-only">AI model</span>
      <select value={value} onChange={(event) => onChange?.(event.target.value)} className={compact ? 'is-compact' : ''}>
        {(models || []).map((model) => (
          <option key={model} value={model}>{model.split('/').pop()}</option>
        ))}
        {value && !(models || []).includes(value) && <option value={value}>{value.split('/').pop()}</option>}
      </select>
    </label>
  )
}
