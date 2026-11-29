export default function CodeArtifact({ artifact }) {
  const content = typeof artifact.content === 'string' ? artifact.content : JSON.stringify(artifact.content, null, 2)
  return <pre className="rc-code-artifact"><code>{content.slice(0, 20000)}</code></pre>
}
