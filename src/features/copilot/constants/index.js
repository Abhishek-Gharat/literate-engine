export const COPILOT_PATH = '/copilot'

export const COPILOT_VIEWS = ['chat', 'split', 'canvas', 'changes']

export const COPILOT_VIEW_LABELS = {
  chat: 'Chat',
  split: 'Split',
  canvas: 'Canvas',
  changes: 'Changes',
}

export const CONTEXT_SCOPES = ['repository', 'selected_file', 'folder', 'dependency', 'blast_radius', 'issues', 'previous_run', 'proposal']

export const TOOL_PERMISSIONS = {
  read: 'read_only',
  presentation: 'reversible_presentation',
  draft: 'draft_generating',
  persist: 'persistent_mutation',
  external: 'external_side_effect',
}

export const TOOL_SIDES = {
  [TOOL_PERMISSIONS.read]: 'none',
  [TOOL_PERMISSIONS.presentation]: 'reversible',
  [TOOL_PERMISSIONS.draft]: 'draft',
  [TOOL_PERMISSIONS.persist]: 'persistent',
  [TOOL_PERMISSIONS.external]: 'external',
}

export const GRAPH_ACTION_TYPES = [
  'highlight_nodes',
  'highlight_edges',
  'isolate_subgraph',
  'focus_node',
  'expand_folder',
  'collapse_folder',
  'change_graph_view',
  'restore_graph_view',
]

export const ARTIFACT_TYPES = [
  'architecture_diagram',
  'dependency_flow',
  'impact_analysis',
  'folder_structure',
  'source_code',
  'code_patch',
  'refactoring_plan',
  'architecture_review',
  'markdown_report',
  'migration_plan',
  'run_comparison',
  'automation_workflow',
]

export const WORKFLOW_STATES = [
  'draft',
  'queued',
  'running',
  'awaiting_approval',
  'completed',
  'partially_completed',
  'failed',
  'cancelled',
]

export const COPILOT_OUTPUT_BUDGETS = {
  factual: 500,
  conversational: 900,
  planning: 500,
  architecture: 2400,
  code: 3200,
  multi_file: 4000,
}

export const COPILOT_LIMITS = {
  maxMessagesPerConversation: 500,
  maxConversations: 200,
  maxArtifactsPerConversation: 100,
  contextBudget: 6000,
  sourceExcerpt: 1200,
  maxToolIterations: 8,
  toolTimeoutMs: 8000,
  maxHighlightedNodes: 80,
  diffLineLimit: 600,
}

export const COPILOT_STORAGE_KEYS = {
  session: 'reactviz_copilot_session',
}

export const WORKFLOW_KEYS = {
  architectureReview: 'complete_architecture_review',
  impactInvestigation: 'impact_investigation',
  cycleInvestigation: 'circular_dependency_investigation',
  refactorPreparation: 'refactoring_preparation',
  folderRestructuring: 'folder_restructuring',
  architectureComparison: 'architecture_comparison',
  repositoryOnboarding: 'repository_onboarding',
  healthInvestigation: 'architectural_health_investigation',
}
