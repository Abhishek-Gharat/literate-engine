import { Component } from 'react'

export default class CopilotErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    const message = String(this.state.error?.message || 'Copilot could not render.').slice(0, 300)
    return (
      <div className="rc-error-boundary" role="alert" style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        padding: 24,
        color: 'var(--text-primary)',
        background: 'var(--bg-main)',
      }}>
        <strong>Copilot workspace stopped unexpectedly.</strong>
        <span style={{ color: 'var(--text-secondary)', fontSize: 12, maxWidth: 520, textAlign: 'center' }}>{message}</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={() => {
            this.setState({ error: null })
            this.props.onRetry?.()
          }}>Retry Copilot</button>
          <button type="button" onClick={this.props.onBack}>Back to architecture</button>
        </div>
      </div>
    )
  }
}
