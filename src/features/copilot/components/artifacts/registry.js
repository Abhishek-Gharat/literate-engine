import { lazy } from 'react'

const MarkdownArtifact = lazy(() => import('./viewers/MarkdownArtifact.jsx'))
const FolderStructureArtifact = lazy(() => import('./viewers/FolderStructureArtifact.jsx'))
const ImpactArtifact = lazy(() => import('./viewers/ImpactArtifact.jsx'))
const CodeArtifact = lazy(() => import('./viewers/CodeArtifact.jsx'))
const GraphProposalArtifact = lazy(() => import('./viewers/GraphProposalArtifact.jsx'))
const UnknownArtifact = lazy(() => import('./viewers/UnknownArtifact.jsx'))

export function createArtifactRendererRegistry() {
  return {
    markdown_report: MarkdownArtifact,
    architecture_review: MarkdownArtifact,
    refactoring_plan: MarkdownArtifact,
    migration_plan: MarkdownArtifact,
    automation_workflow: MarkdownArtifact,
    run_comparison: MarkdownArtifact,
    folder_structure: FolderStructureArtifact,
    impact_analysis: ImpactArtifact,
    dependency_flow: ImpactArtifact,
    source_code: CodeArtifact,
    code_patch: CodeArtifact,
    architecture_diagram: GraphProposalArtifact,
    unknown: UnknownArtifact,
  }
}
