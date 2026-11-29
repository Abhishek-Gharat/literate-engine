import React, { useEffect, useMemo, useRef, useState } from 'react'
import GraphCanvas from '../GraphCanvas'
import { StatsDisplay } from '../StatBadge'
import { getRun } from '../../services/runsApi'
import { resolveShare } from '../../services/sharesApi'
import { isAuthMode } from '../../services/runtimeConfig.js'
import { adaptAnalysisToGraph } from '../../utils/graphAdapter'

/**
 * ShareViewer - Public read-only view of a single saved run,
 * rendered at /share/:runId without any project context.
 */
export default function ShareViewer({ runId, token = null }) {
  const [state, setState] = useState({ status: 'loading', run: null })
  const generationRef = useRef(0)

  const graph = useMemo(() => {
    if (!state.run?.snapshot?.nodes) return null
    return adaptAnalysisToGraph({
      nodes: state.run.snapshot.nodes,
      edges: state.run.snapshot.edges || [],
      depMap: state.run.depMap || {},
      cyclicEdges: state.run.snapshot.cyclicEdges || [],
    })
  }, [state.run])

  useEffect(() => {
    const generation = ++generationRef.current
    let cancelled = false
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    const isCurrent = () => !cancelled && generationRef.current === generation
    const loader = token && isAuthMode() ? resolveShare(token, controller?.signal) : getRun(runId)
    queueMicrotask(() => {
      if (isCurrent()) setState({ status: 'loading', run: null })
    })
    loader
      .then((run) => {
        if (isCurrent()) {
          setState({ status: 'ready', run: { ...run, depMap: run.depMap || run.snapshot?.depMap || {} } })
        }
      })
      .catch(() => {
        if (isCurrent()) setState({ status: 'error', run: null })
      })
    return () => {
      cancelled = true
      controller?.abort()
    }
  }, [runId, token])

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      background: 'var(--bg-main)',
      color: 'var(--text-primary)',
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      overflow: 'hidden'
    }}>
      <header style={{
        height: '56px',
        flexShrink: 0,
        background: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-default)',
        display: 'flex',
        alignItems: 'center',
        padding: '0 18px',
        gap: '16px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <div style={{
            width: '24px', height: '24px',
            background: '#e9f1f2',
            borderRadius: '6px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--color-primary)',
            flexShrink: 0
          }}>
            <svg width="14" height="14" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <circle cx="4.5" cy="4.5" r="2" stroke="currentColor" strokeWidth="1.6" />
              <circle cx="13.5" cy="9" r="2" stroke="currentColor" strokeWidth="1.6" />
              <circle cx="4.5" cy="13.5" r="2" stroke="currentColor" strokeWidth="1.6" />
              <path d="M6.4 5.4L11.6 8.1M6.4 12.6L11.6 9.9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
          <span style={{ fontWeight: '700', fontSize: '14px', letterSpacing: '-0.015em' }}>ReactViz</span>
          {state.run?.id && <span data-testid="shared-run-id" style={{ color: 'var(--text-muted)', fontSize: '11px' }}>{state.run.id}</span>}
          <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
            {token && isAuthMode()
              ? 'private share link · read-only · expires and can be revoked by its owner'
              : 'shared architecture · read-only · anyone with this link can view it'}
          </span>
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '10px' }}>
          {state.run && (
            state.run.stats
              ? <StatsDisplay stats={state.run.stats} />
              : <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
                  Statistics unavailable for this snapshot
                </span>
          )}
          <a
            href="/"
            style={{
              padding: '5px 12px',
              background: 'var(--accent-default)',
              border: 'none',
              borderRadius: '6px',
              color: 'var(--bg-surface)',
              fontSize: '11px',
              fontWeight: '700',
              textDecoration: 'none'
            }}
          >Open ReactViz →</a>
        </div>
      </header>

      <div style={{ flex: 1, minHeight: 0 }}>
        {state.status === 'loading' && (
          <div style={{
            height: '100%',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--text-secondary)', fontSize: '14px'
          }}>Loading shared run…</div>
        )}
        {state.status === 'error' && (
          <div style={{
            height: '100%',
            display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: '12px'
          }}>
            <div style={{ color: 'var(--status-error)', fontSize: '14px', fontWeight: 500 }}>
              {token && isAuthMode() ? 'This share link is invalid, expired or revoked.' : 'This shared run could not be found.'}
            </div>
            <a href="/" style={{
              padding: '8px 16px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-light)',
              borderRadius: '7px',
              color: 'var(--text-primary)',
              fontSize: '12px',
              fontWeight: '600',
              textDecoration: 'none'
            }}>Go to ReactViz</a>
          </div>
        )}
        {state.status === 'ready' && (
          graph && graph.nodes.length > 0 ? (
            <GraphCanvas
              ref={() => {}}
              initialNodes={graph.nodes}
              initialEdges={graph.edges}
              stats={state.run.stats}
              cyclicEdges={state.run.snapshot.cyclicEdges || []}
            />
          ) : (
            <div style={{
              height: '100%',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--text-secondary)', fontSize: '14px'
            }}>This run has no graph data.</div>
          )
        )}
      </div>
    </div>
  )
}
