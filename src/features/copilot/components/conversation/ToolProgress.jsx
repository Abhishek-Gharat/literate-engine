export default function ToolProgress({ runs = [], summary = '' }) {
  if (!runs.length && !summary) return null
  const completed = runs.filter((run) => run.ok).length
  return (
    <details className="rc-tool-progress">
      <summary>
        <span className="rc-tool-dot" />
        Analysis details · {summary || `${completed}/${runs.length} tool operations`}
      </summary>
      {runs.length > 0 && (
        <ul>
          {runs.slice(0, 20).map((run, index) => (
            <li key={`${run.tool}-${index}`} data-status={run.ok ? 'ok' : 'error'}>
              <span className="rc-tool-name">{run.tool}</span>
              <span className="rc-tool-status">{run.ok ? 'completed' : (run.error || 'failed')}</span>
            </li>
          ))}
        </ul>
      )}
    </details>
  )
}
