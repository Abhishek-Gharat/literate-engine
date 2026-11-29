import { useState } from 'react'

export default function WorkflowPanel({ definitions = [], runs = [], onRun, onCancel }) {
  const [selected, setSelected] = useState('')
  const [target, setTarget] = useState('')
  const [running, setRunning] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [notice, setNotice] = useState('')

  return (
    <div className="rc-workflow-panel">
      <div className="rc-workflow-form">
        <label>
          Workflow
          <select value={selected} onChange={(event) => setSelected(event.target.value)}>
            <option value="">Select a workflow</option>
            {definitions.map((definition) => (
              <option key={definition.key} value={definition.key}>{definition.title}</option>
            ))}
          </select>
        </label>
        <label>
          Target file (optional)
          <input value={target} onChange={(event) => setTarget(event.target.value)} placeholder="src/path/file.jsx" />
        </label>
        <button
          type="button"
          disabled={!selected || running}
          onClick={async () => {
            setRunning(true)
            setCancelling(false)
            setNotice('')
            try {
              await onRun?.(selected, { target: target.trim() || null, from: target.trim() || null, to: target.trim() || null })
            } finally {
              setRunning(false)
              setCancelling(false)
            }
          }}
        >{running ? (cancelling ? 'Cancelling…' : 'Running…') : 'Run workflow'}</button>
        <button type="button" disabled={!running || cancelling} onClick={() => {
          const active = runs.find((run) => run.status === 'running')
          setCancelling(true)
          const outcome = onCancel?.(active?.id || active?.executionId || null)
          if (outcome && outcome.accepted === false) {
            setNotice('Workflow already finished before cancellation could be applied.')
            setCancelling(false)
          }
        }}>Cancel</button>
        {notice && <p className="rc-notice">{notice}</p>}
      </div>
      <div className="rc-workflow-runs">
        {runs.map((run) => (
          <article key={run.id} data-status={run.status}>
            <header>
              <span>{run.title || run.key}</span>
              <span className="rc-workflow-status">{run.status}</span>
            </header>
            {(run.currentStep || run.steps?.length) && (
              <p>Step: {run.currentStep || run.completedSteps?.at(-1) || '—'}</p>
            )}
            {run.error && <p className="rc-error">{run.error}</p>}
            {run.steps?.length > 0 && (
              <ul>
                {run.steps.map((step, index) => (
                  <li key={`${step.id}-${index}`} data-status={step.status}>
                    <span>{step.tool}</span><span>{step.summary}</span>
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
        {!runs.length && <p className="rc-history-empty">No workflow runs in this conversation.</p>}
      </div>
    </div>
  )
}
