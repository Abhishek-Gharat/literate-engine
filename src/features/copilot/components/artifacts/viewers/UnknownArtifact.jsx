export default function UnknownArtifact({ artifact }) {
  return (
    <div className="rc-unknown-artifact">
      <p>Unknown artifact type: <code>{artifact.type}</code>. The content is shown as read-only data.</p>
      <pre><code>{JSON.stringify(artifact.content, null, 2).slice(0, 12000)}</code></pre>
    </div>
  )
}
