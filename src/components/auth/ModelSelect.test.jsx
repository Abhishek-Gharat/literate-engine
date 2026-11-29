import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ModelSelect from './ModelSelect.jsx'
import { OPENROUTER_MODELS } from '../../utils/aiProvider.js'

describe('ModelSelect', () => {
  it('lists validated models and reports changes', () => {
    const onChange = vi.fn()
    render(<ModelSelect value={OPENROUTER_MODELS[0]} onChange={onChange} />)
    const select = screen.getByTestId('ai-model-select')
    expect(select.options.length).toBe(OPENROUTER_MODELS.length)
    fireEvent.change(select, { target: { value: OPENROUTER_MODELS[1] } })
    expect(onChange).toHaveBeenCalledWith(OPENROUTER_MODELS[1])
  })
})
