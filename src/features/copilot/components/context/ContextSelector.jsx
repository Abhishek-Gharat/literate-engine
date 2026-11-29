import { CONTEXT_SCOPES } from '../../constants/index.js'

const LABELS = {
  repository: 'Repository',
  selected_file: 'Selected file',
  folder: 'Folder',
  dependency: 'Dependencies',
  blast_radius: 'Blast radius',
  issues: 'Issues',
  previous_run: 'Previous run',
  proposal: 'Proposal',
}

export default function ContextSelector({ value, onChange, selectedNode }) {
  return (
    <label className="rc-select-field" title="Repository context scope">
      <span className="rc-sr-only">Context scope</span>
      <select value={value} onChange={(event) => onChange?.(event.target.value)}>
        {CONTEXT_SCOPES.map((scope) => (
          <option key={scope} value={scope}>{LABELS[scope]}</option>
        ))}
      </select>
      {(value === 'selected_file' || value === 'folder') && selectedNode?.id && (
        <span className="rc-context-target">{selectedNode.data?.label || selectedNode.id}</span>
      )}
    </label>
  )
}
