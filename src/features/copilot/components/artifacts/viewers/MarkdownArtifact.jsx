import MessageRenderer from '../../conversation/MessageRenderer.jsx'

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

export default function MarkdownArtifact({ artifact }) {
  const raw = typeof artifact.content === 'string' ? artifact.content : JSON.stringify(artifact.content, null, 2)
  const snapshot = raw.match(UUID)?.[0] || null
  let content = snapshot ? raw.replace(snapshot, `${snapshot.slice(0, 8)}…`) : raw
  const title = String(artifact.title || '').trim()
  if (title && new RegExp(`^#\\s+${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\n+`, 'i').test(content)) {
    content = content.replace(new RegExp(`^#\\s+${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\n+`, 'i'), '')
  }
  const sourceMatch = raw.match(/Source files available:\s*(\d+)/i)
  const sourceAvailable = sourceMatch ? Number(sourceMatch[1]) > 0 : artifact.metadata?.sourceAvailable
  return (
    <div className="rc-markdown-artifact">
      <div className="rc-artifact-meta">
        {typeof sourceAvailable === 'boolean' && (
          <span>{sourceAvailable ? 'Source available' : 'Metadata only'}</span>
        )}
        {snapshot && (
          <details>
            <summary>Snapshot {snapshot.slice(0, 8)}…</summary>
            <code>{snapshot}</code>
          </details>
        )}
      </div>
      {content.trim() ? <MessageRenderer content={content} /> : <p className="rc-artifact-empty">This report has no content.</p>}
    </div>
  )
}
