import { downloadText } from '../../state/changeProposals.js'

const MARKDOWN_TYPES = new Set([
  'markdown_report',
  'architecture_review',
  'migration_plan',
  'refactoring_plan',
  'automation_workflow',
])

const JSON_TYPES = new Set([
  'architecture_diagram',
  'dependency_flow',
  'impact_analysis',
  'run_comparison',
])

function slug(value) {
  return String(value || 'artifact')
    .replace(/[^\w-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 80) || 'artifact'
}

function serialize(content) {
  return typeof content === 'string' ? content : JSON.stringify(content, null, 2)
}

export function artifactExportTarget(artifact = {}) {
  if (artifact.type === 'code_patch') return { extension: 'patch', mime: 'text/x-diff;charset=utf-8' }
  if (artifact.type === 'source_code') {
    const language = String(artifact.metadata?.language || artifact.metadata?.extension || 'txt').replace(/^\./, '').replace(/[^a-z0-9]/gi, '')
    return { extension: language || 'txt', mime: 'text/plain;charset=utf-8' }
  }
  if (artifact.type === 'folder_structure') return { extension: 'txt', mime: 'text/plain;charset=utf-8' }
  if (MARKDOWN_TYPES.has(artifact.type)) return { extension: 'md', mime: 'text/markdown;charset=utf-8' }
  if (JSON_TYPES.has(artifact.type)) return { extension: 'json', mime: 'application/json;charset=utf-8' }
  return { extension: 'txt', mime: 'text/plain;charset=utf-8' }
}

export function exportArtifact(artifact) {
  if (!artifact) return false
  const { extension, mime } = artifactExportTarget(artifact)
  return downloadText(`${slug(artifact.title || artifact.type)}.${extension}`, serialize(artifact.content), mime)
}
