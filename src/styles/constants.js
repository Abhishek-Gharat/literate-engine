/* ── Single-Source-of-Truth Token Bridge ─────────────────────────────────────
 * Canonical values live in src/styles/tokens/colors.css.
 * In browser environments, COLORS properties dynamically read computed CSS
 * custom properties from :root so editing colors.css updates JS consumers too.
 * Fallbacks below are used only in non-DOM (Node/SSR) environments.
 * ──────────────────────────────────────────────────────────────────────────── */

export function readCssToken(name, fallback) {
  if (typeof document !== 'undefined' && typeof getComputedStyle === 'function') {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    if (value) return value
  }
  return fallback
}

function tokenObj(entries) {
  const obj = {}
  for (const [key, [cssVar, fallback]] of Object.entries(entries)) {
    Object.defineProperty(obj, key, {
      enumerable: true,
      get: () => readCssToken(cssVar, fallback),
    })
  }
  return obj
}

export const COLORS = {
  primary: tokenObj({
    DEFAULT: ['--color-action-primary', '#075C68'],
    light: ['--color-action-primary-light', '#0E7490'],
    dark: ['--color-action-primary-hover', '#064B55'],
    muted: ['--color-action-primary-muted', '#E1F0F2'],
    border: ['--color-action-primary-border', '#8FBFC6'],
  }),
  bg: tokenObj({
    main: ['--color-bg-app', '#E4E8ED'],
    canvas: ['--color-surface-canvas', '#E8EDF2'],
    panel: ['--color-surface-primary', '#FFFFFF'],
    card: ['--color-surface-primary', '#FFFFFF'],
    input: ['--color-surface-input', '#F8FAFC'],
    hover: ['--color-surface-hover', '#E5EAF0'],
    surface: ['--color-surface-primary', '#FFFFFF'],
    elevated: ['--color-surface-elevated', '#FFFFFF'],
  }),
  border: tokenObj({
    DEFAULT: ['--color-border-subtle', '#CBD4DD'],
    light: ['--color-border-default', '#AAB5C0'],
    muted: ['--color-border-muted', '#D8E0E7'],
    medium: ['--color-border-strong', '#7D8C9B'],
    subtle: ['--color-border-subtle', '#CBD4DD'],
  }),
  text: tokenObj({
    primary: ['--color-text-primary', '#101820'],
    secondary: ['--color-text-secondary', '#394653'],
    muted: ['--color-text-muted', '#4E5D6C'],
    dark: ['--color-text-muted', '#4E5D6C'],
  }),
  accent: tokenObj({
    DEFAULT: ['--color-action-primary', '#075C68'],
    dim: ['--color-action-primary-hover', '#064B55'],
    bright: ['--color-action-primary-light', '#0E7490'],
  }),
  node: tokenObj({
    root: ['--color-graph-node-root', '#18242F'],
    entry: ['--color-graph-node-page', '#075C68'],
    component: ['--color-graph-node-component', '#0F766E'],
    hook: ['--color-graph-node-hook', '#A16207'],
    context: ['--color-graph-node-context', '#335C7A'],
    page: ['--color-graph-node-page', '#075C68'],
    external: ['--color-graph-node-external', '#526273'],
    index: ['--color-graph-node-index', '#335C7A'],
  }),
  status: tokenObj({
    success: ['--color-status-success', '#0F766E'],
    error: ['--color-status-error', '#B42318'],
    warning: ['--color-status-warning', '#A16207'],
    info: ['--color-status-info', '#075C68'],
  }),
  edge: tokenObj({
    DEFAULT: ['--color-graph-edge', '#5D6E7E'],
    cyclic: ['--color-graph-edge-cyclic', '#B42318'],
    proposed: ['--color-graph-edge-proposed', '#0F766E'],
    cyclicBg: ['--color-graph-edge-cyclic-bg', '#FDECEC'],
  }),
  glass: tokenObj({
    bg: ['--color-surface-primary', '#FFFFFF'],
    bgHeavy: ['--color-surface-primary', '#FFFFFF'],
    border: ['--color-border-subtle', '#CBD4DD'],
    borderHeavy: ['--color-border-default', '#AAB5C0'],
  }),
  glow: {
    accent: 'rgba(7,92,104,0.10)',
    accentStrong: 'rgba(7,92,104,0.18)',
    accentPulse: 'rgba(7,92,104,0.24)',
  },
}

/* ── CSS Variable names ── */
export const CSS_VARS = {
  primary:        'var(--color-action-primary)',
  primaryLight:   'var(--color-action-primary-light)',
  primaryDark:    'var(--color-action-primary-hover)',
  primaryMuted:   'var(--color-action-primary-muted)',
  primaryBorder:  'var(--color-action-primary-border)',
  bgMain:         'var(--color-bg-app)',
  bgPanel:        'var(--color-surface-primary)',
  bgCard:         'var(--color-surface-primary)',
  bgInput:        'var(--color-surface-input)',
  bgHover:        'var(--color-surface-hover)',
  bgSurface:      'var(--color-surface-primary)',
  bgElevated:     'var(--color-surface-elevated)',
  borderDefault:  'var(--color-border-default)',
  borderLight:    'var(--color-border-subtle)',
  borderMuted:    'var(--color-border-muted)',
  borderMedium:   'var(--color-border-strong)',
  borderSubtle:   'var(--color-border-subtle)',
  textPrimary:    'var(--color-text-primary)',
  textSecondary:  'var(--color-text-secondary)',
  textMuted:      'var(--color-text-muted)',
  accentDefault:  'var(--color-action-primary)',
  accentDim:      'var(--color-action-primary-hover)',
  accentBright:   'var(--color-action-primary-light)',
  nodeRoot:       'var(--color-graph-node-root)',
  nodeComponent:  'var(--color-graph-node-component)',
  nodeHook:       'var(--color-graph-node-hook)',
  nodePage:       'var(--color-graph-node-page)',
  nodeExternal:   'var(--color-graph-node-external)',
  nodeIndex:      'var(--color-graph-node-index)',
  statusSuccess:  'var(--color-status-success)',
  statusError:    'var(--color-status-error)',
  statusWarning:  'var(--color-status-warning)',
  statusInfo:     'var(--color-status-info)',
  edgeDefault:    'var(--color-graph-edge)',
  edgeCyclic:     'var(--color-graph-edge-cyclic)',
  glassBg:        'var(--color-surface-primary)',
  glassBgHeavy:   'var(--color-surface-primary)',
  glassBorder:    'var(--color-border-subtle)',
  glassBorderHeavy: 'var(--color-border-default)',
  glowAccent:     'var(--glow-accent)',
  glowAccentStrong: 'var(--glow-accent-strong)',
  glowAccentPulse: 'var(--glow-accent-pulse)',
}

export const SPACING = {
  xs: '4px',
  sm: '8px',
  md: '12px',
  lg: '16px',
  xl: '20px',
  '2xl': '24px',
  '3xl': '32px',
  '4xl': '40px',
}

export const LAYOUT = {
  sidebar: {
    left: '222px',
    right: '270px',
    project: '440px',
    runs: '280px',
    detail: '380px',
  },
  height: {
    topBar: '56px',
    statusBar: '28px',
    panel: '100dvh',
  },
  zIndex: {
    base: 0,
    dropdown: 20,
    sticky: 30,
    modal: 60,
    overlay: 100,
  },
}

export const BORDER_RADIUS = {
  sm: '4px',
  md: '6px',
  lg: '8px',
  xl: '10px',
  full: '999px',
}

export const TYPOGRAPHY = {
  fontFamily: {
    sans: "Inter, 'Segoe UI', system-ui, -apple-system, sans-serif",
    mono: "'JetBrains Mono', 'SFMono-Regular', Consolas, monospace",
  },
  size: {
    xs: '12px',
    sm: '13px',
    base: '14px',
    md: '15px',
    lg: '16px',
    xl: '18px',
  },
  weight: {
    light: '300',
    normal: '400',
    medium: '500',
    semibold: '600',
  },
}

export const SHADOWS = {
  xs: '0 1px 2px rgba(16, 24, 32, 0.06)',
  sm: '0 2px 6px rgba(16, 24, 32, 0.08)',
  md: '0 6px 16px rgba(16, 24, 32, 0.12)',
  lg: '0 12px 28px rgba(16, 24, 32, 0.16)',
}

export const TRANSITIONS = {
  fast: '0.15s',
  normal: '0.2s',
  slow: '0.3s',
}

export const NODE_TYPE_CONFIG = {
  root: { icon: '⚡', color: COLORS.node.root, label: 'Root' },
  entry: { icon: '🚪', color: COLORS.node.page, label: 'Entry Point' },
  page: { icon: '📄', color: COLORS.node.page, label: 'Page' },
  component: { icon: '🧩', color: COLORS.node.component, label: 'Component' },
  hook: { icon: '🪝', color: COLORS.node.hook, label: 'Hook' },
  index: { icon: '📦', color: COLORS.node.index, label: 'Index' },
  ghost: { icon: '👻', color: COLORS.node.external, label: 'External' },
}

export const commonStyles = {
  panel: {
    background: COLORS.bg.panel,
    borderColor: COLORS.border.subtle,
  },
  card: {
    background: COLORS.bg.card,
    borderRadius: BORDER_RADIUS.lg,
    border: `1px solid ${COLORS.border.subtle}`,
  },
  button: {
    base: {
      borderRadius: BORDER_RADIUS.md,
      fontWeight: TYPOGRAPHY.weight.medium,
      cursor: 'pointer',
      transition: `all ${TRANSITIONS.normal}`,
    },
    primary: {
      background: 'rgba(255,255,255,0.13)',
      color: COLORS.accent.bright,
      border: `1px solid ${COLORS.border.medium}`,
    },
    secondary: {
      background: COLORS.bg.elevated,
      border: `1px solid ${COLORS.border.subtle}`,
      color: COLORS.text.secondary,
    },
  },
  input: {
    background: COLORS.bg.input,
    border: `1px solid ${COLORS.border.subtle}`,
    borderRadius: BORDER_RADIUS.md,
    color: COLORS.text.primary,
    outline: 'none',
  },
}

export const NODE_LEGEND_ITEMS = [
  { label: 'Root', color: COLORS.node.root },
  { label: 'Entry Point', color: COLORS.node.entry },
  { label: 'Component', color: COLORS.node.component },
  { label: 'Hook', color: COLORS.node.hook },
  { label: 'Context', color: COLORS.node.context },
  { label: 'Page', color: COLORS.node.page },
  { label: 'External', color: COLORS.node.external },
]
