import { useMemo, useRef, useState } from 'react'
import { Button, Badge, Panel, SectionHeader, EmptyState, StatusIndicator } from '../components/ui'
import ImpactArtifact from '../features/copilot/components/artifacts/viewers/ImpactArtifact.jsx'

const DEFAULT_OVERRIDES = {
  '--color-bg-app': '#E4E8ED',
  '--color-surface-primary': '#FFFFFF',
  '--color-text-primary': '#101820',
  '--color-action-primary': '#075C68',
  '--font-size-body': '14px',
  '--radius-md': '6px',
  '--space-4': '16px',
}

const SAMPLE_IMPACT_ARTIFACT = {
  id: 'playground-impact-1',
  type: 'impact_analysis',
  title: 'Impact · src/config.js',
  data: {
    targetPath: 'src/config.js',
    summary: '1 direct dependent and 2 total impacted modules.',
    directDependents: ['src/api/users.js'],
    impactedFiles: ['src/api/users.js', 'src/hooks/useUsers.js'],
    depths: { 'src/api/users.js': 1, 'src/hooks/useUsers.js': 2 },
  },
}

const COLOR_SWATCHES = [
  ['App Background', '--color-bg-app', '#E4E8ED'],
  ['Primary Surface', '--color-surface-primary', '#FFFFFF'],
  ['Secondary Surface', '--color-surface-secondary', '#F0F3F6'],
  ['Canvas Surface', '--color-surface-canvas', '#E8EDF2'],
  ['Dark Chrome', '--color-surface-dark', '#18242F'],
  ['Primary Text', '--color-text-primary', '#101820'],
  ['Secondary Text', '--color-text-secondary', '#394653'],
  ['Muted Text', '--color-text-muted', '#4E5D6C'],
  ['Primary Accent', '--color-action-primary', '#075C68'],
  ['Graph Edge', '--color-graph-edge', '#5D6E7E'],
  ['Cyclic Error', '--color-status-error', '#B42318'],
  ['Success', '--color-status-success', '#0F766E'],
]

export default function DesignSystemPlayground() {
  const [overrides, setOverrides] = useState(DEFAULT_OVERRIDES)
  const [sampleInput, setSampleInput] = useState('src/api/users.js')
  const [sampleSelect, setSampleSelect] = useState('repository')
  const [activeTab, setActiveTab] = useState('split')
  const [copied, setCopied] = useState(false)
  const previewRef = useRef(null)

  const cssBlock = useMemo(() => {
    const lines = Object.entries(overrides).map(([k, v]) => `  ${k}: ${v};`)
    return `:root {\n${lines.join('\n')}\n}`
  }, [overrides])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(cssBlock)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div
      ref={previewRef}
      style={{
        ...overrides,
        minHeight: '100dvh',
        height: '100dvh',
        overflowY: 'auto',
        background: 'var(--color-bg-app)',
        color: 'var(--color-text-primary)',
        fontFamily: 'var(--font-sans)',
        fontSize: 'var(--font-size-body)',
        padding: '24px',
      }}
    >
      <div style={{ maxWidth: 1180, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <Badge variant="primary">Development Only</Badge>
            <h1 style={{ fontSize: 22, fontWeight: 700, margin: '6px 0 2px' }}>ReactViz Design System Playground</h1>
            <p style={{ color: 'var(--color-text-secondary)', fontSize: 13 }}>
              Live production UI primitives, graph node states, and isolated token overrides.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="secondary" onClick={() => setOverrides(DEFAULT_OVERRIDES)}>Reset to defaults</Button>
            <Button variant="primary" onClick={handleCopy}>{copied ? 'Copied CSS' : 'Copy CSS overrides'}</Button>
          </div>
        </header>

        {/* Interactive Token Controls */}
        <Panel>
          <SectionHeader title="Interactive Token Overrides (Isolated Preview)" />
          <div style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--color-text-secondary)' }}>
              Accent Color
              <input
                type="color"
                value={overrides['--color-action-primary']}
                onChange={(e) => setOverrides((p) => ({ ...p, '--color-action-primary': e.target.value }))}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--color-text-secondary)' }}>
              App Background
              <input
                type="color"
                value={overrides['--color-bg-app']}
                onChange={(e) => setOverrides((p) => ({ ...p, '--color-bg-app': e.target.value }))}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--color-text-secondary)' }}>
              Primary Text
              <input
                type="color"
                value={overrides['--color-text-primary']}
                onChange={(e) => setOverrides((p) => ({ ...p, '--color-text-primary': e.target.value }))}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--color-text-secondary)' }}>
              Body Font Size ({overrides['--font-size-body']})
              <input
                type="range"
                min={12}
                max={17}
                value={parseInt(overrides['--font-size-body'], 10)}
                onChange={(e) => setOverrides((p) => ({ ...p, '--font-size-body': `${e.target.value}px` }))}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--color-text-secondary)' }}>
              Border Radius ({overrides['--radius-md']})
              <input
                type="range"
                min={2}
                max={14}
                value={parseInt(overrides['--radius-md'], 10)}
                onChange={(e) => setOverrides((p) => ({ ...p, '--radius-md': `${e.target.value}px` }))}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--color-text-secondary)' }}>
              Panel Spacing ({overrides['--space-4']})
              <input
                type="range"
                min={10}
                max={24}
                value={parseInt(overrides['--space-4'], 10)}
                onChange={(e) => setOverrides((p) => ({ ...p, '--space-4': `${e.target.value}px` }))}
              />
            </label>
          </div>
        </Panel>

        {/* Color Tokens */}
        <Panel>
          <SectionHeader title="Color Tokens" />
          <div style={{ padding: 'var(--space-4)', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 12 }}>
            {COLOR_SWATCHES.map(([label, token, hex]) => (
              <div key={token} style={{ border: '1px solid var(--color-border-subtle)', borderRadius: 'var(--radius-md)', padding: 10, background: 'var(--color-surface-primary)' }}>
                <div style={{ height: 32, borderRadius: 4, background: `var(${token})`, border: '1px solid var(--color-border-default)', marginBottom: 8 }} />
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>{label}</div>
                <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--color-text-muted)' }}>{token}</div>
                <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--color-text-secondary)' }}>{hex}</div>
              </div>
            ))}
          </div>
        </Panel>

        {/* Typography & Spacing */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
          <Panel>
            <SectionHeader title="Typography Scale" />
            <div style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 700 }}>Heading 2XL (20px) — Architecture Overview</div>
              <div style={{ fontSize: 'var(--text-lg)', fontWeight: 600 }}>Heading LG (16px) — Section Title</div>
              <div style={{ fontSize: 'var(--text-md)' }}>Chat MD (15px) — Copilot response prose</div>
              <div style={{ fontSize: 'var(--font-size-body)' }}>Body Base (14px) — Standard workspace copy</div>
              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)' }}>Control SM (13px) — Navigation & controls</div>
              <div style={{ fontSize: 'var(--text-xs)', fontFamily: 'var(--font-mono)', color: 'var(--color-text-muted)' }}>Code XS (12px) — src/api/users.js</div>
            </div>
          </Panel>

          <Panel>
            <SectionHeader title="Buttons, Badges & Form Controls" />
            <div style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <Button variant="primary">Primary</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger">Danger</Button>
                <Button variant="primary" loading>Loading</Button>
                <Button variant="secondary" disabled>Disabled</Button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <Badge variant="neutral">Neutral</Badge>
                <Badge variant="primary">Primary</Badge>
                <Badge variant="success">Healthy</Badge>
                <Badge variant="warning">Warning</Badge>
                <Badge variant="error">Cycle</Badge>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input className="rv-ui-input" value={sampleInput} onChange={(e) => setSampleInput(e.target.value)} aria-label="Sample input" />
                <select className="rv-ui-select" value={sampleSelect} onChange={(e) => setSampleSelect(e.target.value)} aria-label="Sample select">
                  <option value="repository">Repository</option>
                  <option value="selected_file">Selected file</option>
                  <option value="blast_radius">Blast radius</option>
                </select>
              </div>
              <div className="rc-view-switch" role="tablist" aria-label="Sample tabs" style={{ alignSelf: 'flex-start' }}>
                {['chat', 'split', 'canvas'].map((t) => (
                  <button key={t} type="button" className={activeTab === t ? 'is-active' : ''} onClick={() => setActiveTab(t)}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </Panel>
        </div>

        {/* States & Graph Nodes */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
          <Panel>
            <SectionHeader title="Graph Nodes & Edge States" />
            <div style={{ padding: 'var(--space-4)', background: 'var(--color-surface-canvas)', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <div className="rv-file-node" style={{ '--rv-node-color': 'var(--color-graph-node-component)' }}>
                  <span className="rv-file-swatch" />
                  <span className="rv-file-name">users.js</span>
                  <span className="rv-file-meta">1↓ 1↑</span>
                </div>
                <div className="rv-file-node is-selected" style={{ '--rv-node-color': 'var(--color-graph-node-page)' }}>
                  <span className="rv-file-swatch" />
                  <span className="rv-file-name">config.js</span>
                  <span className="rv-file-meta">0↓ 1↑</span>
                </div>
                <div className="rv-file-node is-cycle" style={{ '--rv-node-color': 'var(--color-status-error)' }}>
                  <span className="rv-file-swatch" />
                  <span className="rv-file-name">cycleNode.js</span>
                  <span className="rv-file-meta">2↓ 2↑</span>
                </div>
                <div className="rv-file-node is-proposed" style={{ '--rv-node-color': 'var(--color-graph-edge-proposed)' }}>
                  <span className="rv-file-swatch" />
                  <span className="rv-file-name">service.js</span>
                  <span className="rv-file-meta">1↓ 0↑</span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                <StatusIndicator status="success" label="Healthy edge (#5D6E7E)" />
                <StatusIndicator status="info" label="Highlighted path (#075C68)" />
                <StatusIndicator status="error" label="Cycle (#B42318)" />
              </div>
            </div>
          </Panel>

          <Panel>
            <SectionHeader title="Empty, Error & Artifact Viewer" />
            <div style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <EmptyState title="No snapshot loaded" description="Select a repository or import files to generate a dependency map." />
              <div style={{ padding: 10, borderRadius: 6, background: 'var(--color-status-error-bg)', border: '1px solid var(--color-status-error-border)', color: 'var(--color-status-error)', fontSize: 13 }}>
                Error state: Provider rate limit reached. Wait for reset before retrying.
              </div>
              <ImpactArtifact artifact={SAMPLE_IMPACT_ARTIFACT} />
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}
