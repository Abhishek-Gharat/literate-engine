import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ShareViewer from './components/share/ShareViewer.jsx'
import StageshowDemo from './demo/stageshow'

const DesignSystemPlayground = import.meta.env.DEV
  ? lazy(() => import('./dev/DesignSystemPlayground.jsx'))
  : null

const shareMatch = window.location.pathname.match(/^\/share\/([^/]+)$/)
const stageshowMatch = window.location.pathname.startsWith('/stageshow')
const designSystemMatch = import.meta.env.DEV && window.location.pathname.startsWith('/dev/design-system')
const Root = designSystemMatch && DesignSystemPlayground
  ? (
      <Suspense fallback={null}>
        <DesignSystemPlayground />
      </Suspense>
    )
  : stageshowMatch
    ? <StageshowDemo />
    : shareMatch
      ? <ShareViewer token={decodeURIComponent(shareMatch[1])} runId={decodeURIComponent(shareMatch[1])} />
      : <App />

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {Root}
  </StrictMode>,
)
