import { useState } from 'react'
import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { COLORS } from '../styles/constants.js'
import CopilotLayout from '../features/copilot/layouts/CopilotLayout.jsx'
import ArchitectureLayout from '../components/architecture/ArchitectureLayout.jsx'

function StatefulChild({ label }) {
  const [count, setCount] = useState(0)
  return (
    <button type="button" onClick={() => setCount((c) => c + 1)}>
      {label}:{count}
    </button>
  )
}

describe('Design system single source of truth & layout state preservation', () => {
  it('reads CSS custom properties dynamically from :root in COLORS', () => {
    document.documentElement.style.setProperty('--color-action-primary', '#123456')
    expect(COLORS.primary.DEFAULT).toBe('#123456')
    document.documentElement.style.removeProperty('--color-action-primary')
  })

  it('preserves conversation state across CopilotLayout view changes when state is owned by parent', () => {
    function Harness() {
      const [view, setView] = useState('chat')
      const [draft, setDraft] = useState('Check src/config.js')
      return (
        <>
          <button type="button" onClick={() => setView('split')}>to-split</button>
          <button type="button" onClick={() => setView('canvas')}>to-canvas</button>
          <CopilotLayout
            view={view}
            conversationPane={<input aria-label="draft" value={draft} onChange={(e) => setDraft(e.target.value)} />}
            previewStage={<div>stage</div>}
          />
        </>
      )
    }

    render(<Harness />)
    expect(screen.getByLabelText('draft')).toHaveValue('Check src/config.js')
    fireEvent.change(screen.getByLabelText('draft'), { target: { value: 'Updated prompt' } })
    fireEvent.click(screen.getByText('to-split'))
    expect(screen.getByLabelText('draft')).toHaveValue('Updated prompt')
  })

  it('preserves canvas state when ArchitectureLayout sidebars collapse or expand', () => {
    const { rerender } = render(
      <ArchitectureLayout
        leftCollapsed={false}
        rightCollapsed={false}
        explorer={<div>explorer</div>}
        canvas={<StatefulChild label="canvas" />}
        inspector={<div>inspector</div>}
      />,
    )
    fireEvent.click(screen.getByText('canvas:0'))
    expect(screen.getByText('canvas:1')).toBeInTheDocument()

    rerender(
      <ArchitectureLayout
        leftCollapsed={true}
        rightCollapsed={true}
        explorer={<div>explorer</div>}
        canvas={<StatefulChild label="canvas" />}
        inspector={<div>inspector</div>}
      />,
    )
    expect(screen.getByText('canvas:1')).toBeInTheDocument()
  })
})
