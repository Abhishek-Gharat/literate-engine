import { COPILOT_VIEWS, COPILOT_VIEW_LABELS } from '../constants/index.js'

export default function WorkspaceViewSwitcher({ value, onChange }) {
  return (
    <div className="rc-view-switch" role="tablist" aria-label="Copilot workspace view">
      {COPILOT_VIEWS.map((view) => (
        <button
          key={view}
          type="button"
          role="tab"
          aria-selected={value === view}
          aria-pressed={value === view}
          className={value === view ? 'is-active' : ''}
          onClick={() => onChange?.(view)}
        >
          {COPILOT_VIEW_LABELS[view]}
        </button>
      ))}
    </div>
  )
}
