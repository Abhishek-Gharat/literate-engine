import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import AuthScreen from './AuthScreen.jsx'

describe('AuthScreen', () => {
  it('shows a loading state', () => {
    render(<AuthScreen status="loading" error={null} provider={null} onLogin={vi.fn()} onRetry={vi.fn()} />)
    expect(screen.getByTestId('auth-loading')).toBeTruthy()
    expect(screen.getByText('Checking your session')).toBeTruthy()
  })

  it('shows the sign-in entry point and provider', () => {
    const onLogin = vi.fn()
    render(<AuthScreen status="unauthenticated" error={null} provider="mock" onLogin={onLogin} onRetry={vi.fn()} />)
    expect(screen.getByTestId('auth-provider').textContent).toContain('mock')
    fireEvent.click(screen.getByTestId('auth-sign-in'))
    expect(onLogin).toHaveBeenCalledOnce()
  })

  it('shows a backend-unavailable error with retry', () => {
    const onRetry = vi.fn()
    render(
      <AuthScreen
        status="error"
        error={{ code: 'AUTH_BACKEND_UNAVAILABLE', message: 'Authentication service is unavailable.' }}
        provider="workos"
        onLogin={vi.fn()}
        onRetry={onRetry}
      />,
    )
    expect(screen.getByTestId('auth-error')).toBeTruthy()
    expect(screen.getByText(/will not fall back/i)).toBeTruthy()
    fireEvent.click(screen.getByText('Retry'))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('shows session expiration state', () => {
    render(
      <AuthScreen
        status="expired"
        error={{ code: 'SESSION_EXPIRED', message: 'Session expired.' }}
        provider="workos"
        onLogin={vi.fn()}
        onRetry={vi.fn()}
      />,
    )
    expect(screen.getByText('Your session has ended')).toBeTruthy()
  })
})
