import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import ChatInputArea from './ChatInputArea.jsx'

describe('ChatInputArea privacy disclosure', () => {
  it('states provider, scope and included source when context has source', () => {
    render(<ChatInputArea
      input=""
      loading={false}
      contextMeta={{ scope: 'file', focusId: 'src/App.jsx', sourceAvailable: true, approxTokens: 180, omissions: [] }}
      onInputChange={vi.fn()}
      onSend={vi.fn()}
    />)
    const text = screen.getByText(/OpenRouter/).textContent
    expect(text).toMatch(/OpenRouter/)
    expect(text).toMatch(/file context/)
    expect(text).toMatch(/src\/App\.jsx/)
    expect(text).toMatch(/excerpt included/)
    expect(text).toMatch(/180 tokens/)
  })

  it('states that source is not included and names omissions', () => {
    render(<ChatInputArea
      input=""
      loading={false}
      contextMeta={{ scope: 'repository', focusId: null, sourceAvailable: false, approxTokens: 90, omissions: ['context truncated'] }}
      onInputChange={vi.fn()}
      onSend={vi.fn()}
    />)
    const text = screen.getByText(/OpenRouter/).textContent
    expect(text).toMatch(/source not included/)
    expect(text).toMatch(/repository context/)
    expect(text).toMatch(/context truncated/)
    expect(screen.queryByText(/Only file structure sent/)).toBeNull()
  })
})
