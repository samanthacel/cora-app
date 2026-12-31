import { Component, type ReactNode } from 'react'
import { Mascot } from './Icon'

/** Shows a way back instead of a blank page if a screen crashes. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="gate">
        <Mascot size={88} /><h1>Something broke</h1><p>Your saved data is fine. Reloading usually fixes this.</p>
        <button type="button" className="primary" onClick={() => window.location.assign('/')}>Reload CORA</button>
      </main>
    )
  }
}
