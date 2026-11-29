import React from 'react'
import {
  DEMO_COLORS,
  DEMO_SPACING,
  DEMO_TYPOGRAPHY,
  DEMO_RADIUS,
  DEMO_SHADOWS,
  DEMO_TRANSITIONS
} from '../styles.js'

/**
 * DemoEntryHero - Landing screen for the demo experience
 * Clean, focused entry point that explains value before showing graph
 */
export function DemoEntryHero({ onTryDemo, onUpload, onBack }) {
  const containerStyle = {
    display: 'flex',
    flexDirection: 'column',
    minHeight: '100vh',
    background: DEMO_COLORS.bg.primary,
    color: DEMO_COLORS.text.primary,
    fontFamily: DEMO_TYPOGRAPHY.fontFamily.sans
  }

  const headerStyle = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: '64px',
    padding: `0 ${DEMO_SPACING.xl}`,
    borderBottom: `1px solid ${DEMO_COLORS.border.DEFAULT}`
  }

  const logoStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: DEMO_SPACING.md
  }

  const logoIconStyle = {
    width: '32px',
    height: '32px',
    background: `linear-gradient(135deg, ${DEMO_COLORS.accent.DEFAULT}, ${DEMO_COLORS.accent.dark})`,
    borderRadius: DEMO_RADIUS.md,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '18px'
  }

  const logoTextStyle = {
    fontSize: DEMO_TYPOGRAPHY.sizes.lg,
    fontWeight: DEMO_TYPOGRAPHY.weights.bold
  }

  const mainStyle = {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: DEMO_SPACING['3xl'],
    maxWidth: '720px',
    margin: '0 auto',
    textAlign: 'center'
  }

  const badgeStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: DEMO_SPACING.sm,
    padding: `${DEMO_SPACING.sm} ${DEMO_SPACING.md}`,
    background: DEMO_COLORS.accent.muted,
    border: `1px solid ${DEMO_COLORS.accent.DEFAULT}33`,
    borderRadius: DEMO_RADIUS.full,
    fontSize: DEMO_TYPOGRAPHY.sizes.xs,
    color: DEMO_COLORS.accent.light,
    fontWeight: DEMO_TYPOGRAPHY.weights.medium,
    marginBottom: DEMO_SPACING.xl
  }

  const titleStyle = {
    fontSize: DEMO_TYPOGRAPHY.sizes['5xl'],
    fontWeight: DEMO_TYPOGRAPHY.weights.bold,
    lineHeight: DEMO_TYPOGRAPHY.lineHeights.tight,
    margin: `0 0 ${DEMO_SPACING.xl} 0`,
    background: `linear-gradient(135deg, ${DEMO_COLORS.text.primary}, ${DEMO_COLORS.text.secondary})`,
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent'
  }

  const descriptionStyle = {
    fontSize: DEMO_TYPOGRAPHY.sizes.lg,
    color: DEMO_COLORS.text.secondary,
    lineHeight: DEMO_TYPOGRAPHY.lineHeights.relaxed,
    margin: `0 0 ${DEMO_SPACING['2xl']} 0`,
    maxWidth: '560px'
  }

  const actionsStyle = {
    display: 'flex',
    flexDirection: 'column',
    gap: DEMO_SPACING.md,
    alignItems: 'center',
    width: '100%',
    maxWidth: '360px'
  }

  const primaryButtonStyle = {
    width: '100%',
    padding: `${DEMO_SPACING.lg} ${DEMO_SPACING.xl}`,
    background: DEMO_COLORS.accent.DEFAULT,
    color: '#fff',
    border: 'none',
    borderRadius: DEMO_RADIUS.md,
    fontSize: DEMO_TYPOGRAPHY.sizes.base,
    fontWeight: DEMO_TYPOGRAPHY.weights.medium,
    cursor: 'pointer',
    transition: `all ${DEMO_TRANSITIONS.fast}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: DEMO_SPACING.sm,
    ':hover': {
      background: DEMO_COLORS.accent.dark,
      transform: 'translateY(-1px)'
    }
  }

  const secondaryButtonStyle = {
    width: '100%',
    padding: `${DEMO_SPACING.lg} ${DEMO_SPACING.xl}`,
    background: 'transparent',
    color: DEMO_COLORS.text.secondary,
    border: `1px solid ${DEMO_COLORS.border.DEFAULT}`,
    borderRadius: DEMO_RADIUS.md,
    fontSize: DEMO_TYPOGRAPHY.sizes.base,
    fontWeight: DEMO_TYPOGRAPHY.weights.medium,
    cursor: 'pointer',
    transition: `all ${DEMO_TRANSITIONS.fast}`,
    ':hover': {
      borderColor: DEMO_COLORS.border.light,
      color: DEMO_COLORS.text.primary
    }
  }

  const noteStyle = {
    fontSize: DEMO_TYPOGRAPHY.sizes.sm,
    color: DEMO_COLORS.text.muted,
    marginTop: DEMO_SPACING.lg
  }

  // Preview strip showing simplified UI
  const previewStyle = {
    marginTop: DEMO_SPACING['3xl'],
    padding: DEMO_SPACING.xl,
    background: DEMO_COLORS.bg.card,
    border: `1px solid ${DEMO_COLORS.border.DEFAULT}`,
    borderRadius: DEMO_RADIUS.xl,
    width: '100%',
    maxWidth: '600px'
  }

  const previewHeaderStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: DEMO_SPACING.md,
    marginBottom: DEMO_SPACING.lg,
    paddingBottom: DEMO_SPACING.lg,
    borderBottom: `1px solid ${DEMO_COLORS.border.subtle}`
  }

  const previewDotStyle = {
    width: '12px',
    height: '12px',
    borderRadius: DEMO_RADIUS.full,
    background: DEMO_COLORS.text.muted
  }

  const previewContentStyle = {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: DEMO_SPACING.md
  }

  const previewCardStyle = {
    height: '60px',
    background: DEMO_COLORS.bg.elevated,
    borderRadius: DEMO_RADIUS.md,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: DEMO_TYPOGRAPHY.sizes.xs,
    color: DEMO_COLORS.text.muted
  }

  return (
    <div style={containerStyle}>
      <header style={headerStyle}>
        <div style={logoStyle}>
          <div style={logoIconStyle}>⚡</div>
          <span style={logoTextStyle}>ReactViz</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: DEMO_SPACING.md }}>
          <button
            onClick={onBack}
            style={{
              padding: `${DEMO_SPACING.sm} ${DEMO_SPACING.md}`,
              background: 'transparent',
              border: `1px solid ${DEMO_COLORS.border.DEFAULT}`,
              borderRadius: DEMO_RADIUS.md,
              color: DEMO_COLORS.text.secondary,
              fontSize: DEMO_TYPOGRAPHY.sizes.sm,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: DEMO_SPACING.sm,
              transition: `all ${DEMO_TRANSITIONS.fast}`
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = DEMO_COLORS.border.light
              e.currentTarget.style.color = DEMO_COLORS.text.primary
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = DEMO_COLORS.border.DEFAULT
              e.currentTarget.style.color = DEMO_COLORS.text.secondary
            }}
          >
            <span>←</span>
            Back
          </button>
          <a
            href="#"
            style={{
              fontSize: DEMO_TYPOGRAPHY.sizes.sm,
              color: DEMO_COLORS.text.secondary,
              textDecoration: 'none',
              ':hover': { color: DEMO_COLORS.text.primary }
            }}
          >
            Documentation
          </a>
        </div>
      </header>

      <main style={mainStyle}>
        <div style={badgeStyle}>
          <span>✦</span>
          <span>AST Static Analysis • Zero Config</span>
        </div>

        <h1 style={titleStyle}>
          Map your React architecture before it tangles.
        </h1>

        <p style={descriptionStyle}>
          ReactViz parses JSX, TSX, and hooks into an interactive dependency graph.
          Spot circular imports, calculate blast radius before refactoring, and catch re-render cascades across your codebase.
        </p>

        <div style={actionsStyle}>
          <button
            style={primaryButtonStyle}
            onClick={onTryDemo}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = DEMO_COLORS.accent.dark
              e.currentTarget.style.transform = 'translateY(-1px)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = DEMO_COLORS.accent.DEFAULT
              e.currentTarget.style.transform = 'translateY(0)'
            }}
          >
            <span>▶</span>
            Launch ShopApp Demo Workspace →
          </button>

          <button
            style={secondaryButtonStyle}
            onClick={onUpload}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = DEMO_COLORS.border.light
              e.currentTarget.style.color = DEMO_COLORS.text.primary
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = DEMO_COLORS.border.DEFAULT
              e.currentTarget.style.color = DEMO_COLORS.text.secondary
            }}
          >
            Upload Your Codebase
          </button>
        </div>

        <p style={noteStyle}>
          No setup needed for demo • Zero config • Works with React 18/19 & Next.js
        </p>

        {/* Faux-UI Miniature Architecture Showcase (Stageshow Style) */}
        <div style={{
          marginTop: DEMO_SPACING['2xl'],
          background: '#0a0d14',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '680px',
          overflow: 'hidden',
          boxShadow: '0 24px 48px -12px rgba(0, 0, 0, 0.6), 0 0 24px rgba(99, 102, 241, 0.15)',
          textAlign: 'left'
        }}>
          {/* Window Chrome */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 16px',
            background: 'rgba(255, 255, 255, 0.02)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.07)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ef4444' }} />
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#eab308' }} />
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#22c55e' }} />
              <span style={{
                marginLeft: '8px',
                fontSize: '11px',
                color: '#64748b',
                fontFamily: "'JetBrains Mono', monospace"
              }}>reactviz — shopapp / CartContext.jsx</span>
            </div>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '10px',
              color: '#34d399',
              background: 'rgba(52, 211, 153, 0.1)',
              border: '1px solid rgba(52, 211, 153, 0.25)',
              padding: '2px 8px',
              borderRadius: '999px',
              fontFamily: "'JetBrains Mono', monospace"
            }}>
              <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#34d399' }} />
              AST Ready
            </div>
          </div>

          {/* Canvas Preview Area */}
          <div style={{
            position: 'relative',
            padding: '24px 20px',
            background: 'radial-gradient(ellipse at 50% 30%, rgba(99, 102, 241, 0.08) 0%, transparent 70%)',
            minHeight: '140px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px'
          }}>
            {/* SVG Connector Lines */}
            <svg style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
              zIndex: 1
            }}>
              <defs>
                <linearGradient id="edgeGlow" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.7" />
                  <stop offset="50%" stopColor="#ef4444" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.7" />
                </linearGradient>
              </defs>
              <line x1="26%" y1="50%" x2="42%" y2="50%" stroke="url(#edgeGlow)" strokeWidth="2" strokeDasharray="4 3" />
              <line x1="58%" y1="50%" x2="74%" y2="50%" stroke="#3b82f6" strokeWidth="2" strokeDasharray="4 3" />
            </svg>

            {/* Node 1: Root */}
            <div style={{
              zIndex: 2,
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '10px',
              padding: '12px 14px',
              width: '130px',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.3)'
            }}>
              <div style={{ fontSize: '10px', color: '#818cf8', fontWeight: '700', textTransform: 'uppercase' }}>Entrypoint</div>
              <div style={{ fontSize: '12px', fontWeight: '800', color: '#f8fafc', margin: '2px 0 4px' }}>App.jsx</div>
              <div style={{ fontSize: '10px', color: '#64748b' }}>Imports: 6</div>
            </div>

            {/* Node 2: Context with Cycle Warning */}
            <div style={{
              zIndex: 2,
              background: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              borderRadius: '10px',
              padding: '12px 14px',
              width: '150px',
              boxShadow: '0 0 20px rgba(239, 68, 68, 0.15)'
            }}>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '9px',
                color: '#f87171',
                fontWeight: '700',
                textTransform: 'uppercase'
              }}>
                <span>⚠</span> Cycle Warning
              </div>
              <div style={{ fontSize: '12px', fontWeight: '800', color: '#fecaca', margin: '2px 0 4px' }}>CartContext.jsx</div>
              <div style={{ fontSize: '10px', color: '#fca5a5' }}>⇄ useCart.js</div>
            </div>

            {/* Node 3: Component with Blast Radius */}
            <div style={{
              zIndex: 2,
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '10px',
              padding: '12px 14px',
              width: '130px',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.3)'
            }}>
              <div style={{ fontSize: '10px', color: '#38bdf8', fontWeight: '700', textTransform: 'uppercase' }}>Component</div>
              <div style={{ fontSize: '12px', fontWeight: '800', color: '#f8fafc', margin: '2px 0 4px' }}>ProductList.jsx</div>
              <div style={{ fontSize: '10px', color: '#94a3b8' }}>Blast: 4 modules</div>
            </div>
          </div>

          {/* Bottom HUD Bar */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 16px',
            background: 'rgba(255, 255, 255, 0.02)',
            borderTop: '1px solid rgba(255, 255, 255, 0.05)',
            fontSize: '11px',
            color: '#64748b',
            fontFamily: "'JetBrains Mono', monospace"
          }}>
            <div style={{ display: 'flex', gap: '14px' }}>
              <span>Health: <strong style={{ color: '#34d399' }}>82/100 (B)</strong></span>
              <span>Cycles: <strong style={{ color: '#f87171' }}>1</strong></span>
              <span>Blast Radius: <strong style={{ color: '#fbbf24' }}>85%</strong></span>
            </div>
            <div style={{ color: '#818cf8' }}>
              1-Click Refactor Ready
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
