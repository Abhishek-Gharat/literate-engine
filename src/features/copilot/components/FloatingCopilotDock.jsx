import { useState } from 'react'
import PromptComposer from './composer/PromptComposer.jsx'

export default function FloatingCopilotDock({
  onSubmit,
  onOpenFull,
  loading = false,
  onCancel,
  scope,
  onScopeChange,
  model,
  models = [],
  onModelChange,
}) {
  const [draft, setDraft] = useState('')

  return (
    <div className="rc-dock-zone">
      <div className="rc-dock" role="region" aria-label="Ask AI about this architecture">
        <PromptComposer
          compact
          dark
          value={draft}
          onChange={setDraft}
          onSubmit={(text) => { setDraft(''); onSubmit?.(text) }}
          onCancel={onCancel}
          loading={loading}
          scope={scope}
          onScopeChange={onScopeChange}
          model={model}
          models={models}
          onModelChange={onModelChange}
          onOpenFull={onOpenFull}
          placeholder="Ask anything about this codebase…"
        />
      </div>
    </div>
  )
}
