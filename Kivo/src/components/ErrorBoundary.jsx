import { Component } from 'react'

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, info) {
    this.props.onError?.(error, info)
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    if (this.props.fallback) {
      return typeof this.props.fallback === 'function'
        ? this.props.fallback({ error: this.state.error, reset: this.handleReset })
        : this.props.fallback
    }

    return (
      <div className="error-boundary" role="alert">
        <h2>{this.props.title || 'Algo salió mal'}</h2>
        <p>{this.state.error?.message || this.props.message || 'Ocurrió un error inesperado.'}</p>
        <button type="button" className="btn-primary" onClick={this.handleReset}>
          {this.props.resetLabel || 'Reintentar'}
        </button>
      </div>
    )
  }
}
