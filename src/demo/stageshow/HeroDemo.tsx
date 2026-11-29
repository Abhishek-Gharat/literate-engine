// HeroDemo — a dev tool's hero: a file drops, the AST parse runs, the graph arrives.
// Light premium look: warm canvas, graphite ink, one cyan accent, semantic node colors.
import { Stage, Window, Text, Bar, Badge, Button, Icon, type Act } from './kit'
import './hero.css'

type Node = { id: string; label: string; kind: string; x: number; y: number }

const NODES: Node[] = [
  { id: 'app', label: 'App.tsx', kind: 'entry', x: 22, y: 24 },
  { id: 'home', label: 'Home.tsx', kind: 'component', x: 176, y: 20 },
  { id: 'fetch', label: 'useFetch.ts', kind: 'hook', x: 176, y: 142 },
  { id: 'api', label: 'api.ts', kind: 'page', x: 334, y: 74 },
  { id: 'auth', label: 'AuthContext', kind: 'context', x: 334, y: 192 },
]

const EDGES: [string, string][] = [
  ['app', 'home'],
  ['app', 'fetch'],
  ['fetch', 'auth'],
  ['app', 'api'],
]

type S = {
  dropped: boolean
  parsed: boolean
  terminal: boolean
  graph: boolean
  arrived: Record<string, boolean>
}

const initial: S = { dropped: false, parsed: false, terminal: false, graph: false, arrived: {} }
const POSTER: S = {
  ...initial,
  dropped: true,
  parsed: true,
  terminal: true,
  graph: true,
  arrived: NODES.reduce<Record<string, boolean>>((acc, n) => { acc[n.id] = true; return acc }, {}),
}

const REST = { wide: { x: 470, y: 452 }, compact: { x: 180, y: 380 } }

async function script(a: Act<S>) {
  await a.wait(400)

  // 1. Drop the file
  await a.move({ at: 'upload', x: 0.85, y: 0.6 })
  await a.wait(200)
  await a.click()
  await a.set({ dropped: true })
  await a.wait(700)
  await a.set({ parsed: true })
  await a.wait(400)

  // 2. The terminal comes forward while the parse runs
  await a.move('terminal')
  await a.wait(400)
  await a.set({ terminal: true })
  await a.wait(900)

  // 3. The graph arrives, node by node
  await a.set({ graph: true })
  await a.wait(600)
  for (const n of NODES) {
    await a.set((s) => ({ arrived: { ...s.arrived, [n.id]: true } }))
    await a.wait(110)
  }
  await a.wait(1000)

  // 4. Rest, then reset so the loop has no seam
  await a.move('rest')
  await a.wait(1200)
  await a.set(() => ({ ...initial }))
}

export function HeroDemo() {
  return (
    <Stage width={960} height={520} compact={{ below: 600, width: 358, height: 480 }} initial={initial} poster={POSTER} script={script} cursor={{ at: REST, idle: false }} className="gh">
      {(s) => (
        <>
          <Window url="localhost:5173/demo.tsx" className="gh-window" receded={s.terminal}>
            <div className="gh-body">
              <aside className="gh-sidebar">
                <div className="gh-wordmark">reactviz</div>
                <div className="gh-files">
                  {NODES.map((n, i) => (
                    <div key={n.id} className="gh-file-row" data-selected={i === 0 || undefined}>
                      <span className={`gh-file-dot gh-file-dot--${n.kind}`} />
                      <Text className="gh-file-name">{n.label}</Text>
                    </div>
                  ))}
                </div>
                <Bar className="gh-sidebar-filler" w={70} h={6} />
                <Bar className="gh-sidebar-filler" w={52} h={6} />
              </aside>

              <main className="gh-main">
                <div className="gh-header">
                  <div className="gh-header-left">
                    <Text className="gh-file-title">demo.tsx</Text>
                    {s.parsed && <Badge tone="success" dot className="gh-badge" data-snap>Analyzed</Badge>}
                  </div>
                  <Button size="small" icon={<Icon name="Plus" size={12} />} className="gh-upload-btn" data-target="upload" data-cursor="hand">Add files</Button>
                </div>

                {s.dropped && (
                  <Text className="gh-upload-status" data-snap data-show={s.parsed ? undefined : 'true'}>
                    {s.parsed ? 'Upload complete · 12 nodes · 3 edges' : 'Uploading demo.tsx…'}
                  </Text>
                )}

                <div className="gh-graph" data-show={s.graph ? 'true' : undefined}>
                  <svg viewBox="0 0 440 240" width={440} height={240}>
                    {EDGES.map(([from, to], i) => {
                      const a = NODES.find((n) => n.id === from)!
                      const b = NODES.find((n) => n.id === to)!
                      return <line key={i} className="gh-edge" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
                    })}
                    {NODES.map((n) => (
                      <g key={n.id} className="gh-node" data-kind={n.kind} data-target={n.id} data-show={s.arrived[n.id] ? 'true' : undefined} transform={`translate(${n.x}, ${n.y})`}>
                        <circle r={10} cx={0} cy={0} />
                        <text className="gh-node-label" x={18} y={3}>{n.label}</text>
                        <text className="gh-node-kind" x={18} y={16}>{n.kind}</text>
                      </g>
                    ))}
                  </svg>
                </div>

                <div className="gh-footer">
                  <span className="gh-footer-item">12 nodes</span>
                  <span className="gh-footer-item">3 edges</span>
                  <span className="gh-footer-item gh-footer-item--ok">0 cycles</span>
                  <Bar className="gh-footer-bar" w={60} h={5} />
                </div>
              </main>

              <aside className="gh-panel">
                <div className="gh-panel-title">Analysis</div>
                <div className="gh-health">
                  <Text className="gh-health-value">92</Text>
                  <Text className="gh-health-unit">/100</Text>
                </div>
                <Text className="gh-health-label">Health score</Text>
                <div className="gh-panel-divider" />
                <div className="gh-panel-row"><Text>Components</Text><Text>6</Text></div>
                <div className="gh-panel-row"><Text>Hooks</Text><Text>3</Text></div>
                <div className="gh-panel-row"><Text>Dead exports</Text><Text>1</Text></div>
              </aside>
            </div>
          </Window>

          <Window title="demo.tsx — reactviz" className="gh-terminal" body={{ className: 'gh-terminal__body' }} data-target="terminal" data-show={s.terminal ? 'true' : undefined}>
            <div className="gh-term-line gh-term-line--dim">$ reactviz analyze demo.tsx</div>
            <div className="gh-term-line">→ parsing AST with @babel/parser</div>
            <div className="gh-term-line gh-term-line--ok">✓ 12 nodes · 3 edges · 0 cycles</div>
          </Window>

          <span data-target="rest" style={{ position: 'absolute', ...REST }} />
        </>
      )}
    </Stage>
  )
}

export { HeroDemo as default }
