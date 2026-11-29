import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const { getCredentialStatusMock, setSessionCredentialMock, removeSessionCredentialMock } = vi.hoisted(() => ({
  getCredentialStatusMock: vi.fn(),
  setSessionCredentialMock: vi.fn(),
  removeSessionCredentialMock: vi.fn(),
}))

vi.mock('../../services/aiCredentialApi.js', () => ({
  getCredentialStatus: () => getCredentialStatusMock(),
  setSessionCredential: (value) => setSessionCredentialMock(value),
  removeSessionCredential: () => removeSessionCredentialMock(),
}))

const { default: SessionCredentialPanel } = await import('./SessionCredentialPanel.jsx')

describe('SessionCredentialPanel', () => {
  it('reports status, saves a session credential and clears the input', async () => {
    getCredentialStatusMock.mockResolvedValue({ configured: false, last4: null })
    setSessionCredentialMock.mockResolvedValue({ configured: true, last4: '1234' })
    render(<SessionCredentialPanel />)

    await waitFor(() => expect(screen.getByText('Not configured')).toBeTruthy())
    const input = screen.getByTestId('session-credential-input')
    fireEvent.change(input, { target: { value: 'sk-or-synthetic-credential' } })
    fireEvent.click(screen.getByTestId('save-session-credential'))

    await waitFor(() => expect(setSessionCredentialMock).toHaveBeenCalledWith('sk-or-synthetic-credential'))
    await waitFor(() => expect(screen.getByText(/Configured \(ending 1234\)/)).toBeTruthy())
    expect(input.value).toBe('')
  })
})
