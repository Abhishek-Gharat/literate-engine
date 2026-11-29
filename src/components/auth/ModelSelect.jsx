import { OPENROUTER_MODELS } from '../../utils/aiProvider.js'

export default function ModelSelect({ value, onChange, models = OPENROUTER_MODELS }) {
  const list = Array.isArray(models) && models.length ? models : OPENROUTER_MODELS
  return (
    <label style={{ display: 'block', marginTop: 10, fontSize: 11, color: 'var(--text-secondary)' }}>
      Model
      <select
        value={value || list[0]}
        onChange={(event) => onChange?.(event.target.value)}
        data-testid="ai-model-select"
        style={{
          width: '100%',
          marginTop: 4,
          padding: '7px 10px',
          border: '1px solid var(--border-default)',
          borderRadius: 8,
          background: 'var(--bg-input)',
          color: 'var(--text-primary)',
          fontSize: 12,
        }}
      >
        {list.map((model) => <option key={model} value={model}>{model}</option>)}
        {value && !list.includes(value) && <option value={value}>{value}</option>}
      </select>
    </label>
  )
}
