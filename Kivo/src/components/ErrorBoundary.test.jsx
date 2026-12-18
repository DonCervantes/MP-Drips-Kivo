import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ErrorBoundary } from './ErrorBoundary'

function Bomb() {
  throw new Error('boom')
}

describe('ErrorBoundary', () => {
  let consoleError

  beforeEach(() => {
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleError.mockRestore()
  })

  it('renders a fallback instead of crashing the tree', () => {
    render(
      <ErrorBoundary title="Fallo de prueba">
        <Bomb />
      </ErrorBoundary>,
    )

    expect(screen.getByText('Fallo de prueba')).toBeTruthy()
    expect(screen.getByText('boom')).toBeTruthy()
    expect(screen.getByRole('alert')).toBeTruthy()
  })
})
