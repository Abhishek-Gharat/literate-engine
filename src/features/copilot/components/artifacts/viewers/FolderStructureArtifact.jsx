import { useState } from 'react'
import { ChevronDown, ChevronRight, File, Folder } from 'lucide-react'

function buildTree(paths) {
  const root = { folders: new Map(), files: [] }
  for (const raw of paths.slice(0, 500)) {
    const path = String(raw || '').replace(/\\/g, '/').replace(/^\.\//, '')
    if (!path) continue
    const segments = path.split('/').filter(Boolean)
    let cursor = root
    for (const segment of segments.slice(0, -1)) {
      if (!cursor.folders.has(segment)) cursor.folders.set(segment, { folders: new Map(), files: [] })
      cursor = cursor.folders.get(segment)
    }
    cursor.files.push({ name: segments.at(-1) || path, path })
  }
  return root
}

function countFiles(node) {
  return node.files.length + [...node.folders.values()].reduce((total, child) => total + countFiles(child), 0)
}

function TreeBranch({ node, prefix = '', depth = 0 }) {
  const [expanded, setExpanded] = useState(depth < 2)
  const folders = [...node.folders.entries()].sort(([left], [right]) => left.localeCompare(right))
  const files = [...node.files].sort((left, right) => left.name.localeCompare(right.name))
  return (
    <ul className="rc-folder-nodes" aria-label={prefix || 'Repository root'}>
      {folders.map(([name, child]) => {
        const path = prefix ? `${prefix}/${name}` : name
        return (
          <li key={path}>
            <button type="button" onClick={() => setExpanded((value) => !value)} title={path}>
              {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <Folder size={13} />
              <span>{name}</span>
              <small>{countFiles(child)}</small>
            </button>
            {expanded && <TreeBranch node={child} prefix={path} depth={depth + 1} />}
          </li>
        )
      })}
      {files.map((file) => (
        <li key={file.path}>
          <span className="rc-folder-file" title={file.path}>
            <File size={13} />
            <span>{file.name}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

export default function FolderStructureArtifact({ artifact }) {
  const content = artifact.content
  const paths = typeof content === 'string'
    ? content.split('\n')
    : (Array.isArray(content?.files) ? content.files : Array.isArray(content?.paths) ? content.paths : [])
  const tree = buildTree(paths)
  const proposed = artifact.metadata?.scope === 'proposed' || artifact.title?.toLowerCase().includes('proposed')
  return (
    <div className="rc-folder-artifact">
      {proposed && <p className="rc-notice">Proposed paths — not present in the analyzed repository.</p>}
      <TreeBranch node={tree} />
    </div>
  )
}
