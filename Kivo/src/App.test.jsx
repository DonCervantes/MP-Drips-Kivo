import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from './App'
import { LanguageProvider } from './context/LanguageContext'
import { NetworkProvider } from './context/NetworkContext'
import { MAINNET_REQUIREMENTS, TESTNET, setActiveNetwork } from './config/network'

vi.mock('accesly', () => ({ ConnectButton: () => null }))
vi.mock('./context/wallet-context', () => ({
  useWallet: () => ({
    walletAddress: null,
    connectAccesly: () => {},
    acceslyLoading: false,
    acceslyError: null,
    freighterAddr: null,
    freighterLoading: false,
    freighterError: null,
    connectFreighter: () => {},
    disconnectFreighter: () => {},
  }),
}))
vi.mock('./components/EscrowModal', () => ({ EscrowModal: () => null }))
vi.mock('./components/EscrowDrawer', () => ({ EscrowDrawer: () => null }))
vi.mock('./components/CreateOfferModal', () => ({ CreateOfferModal: () => null }))

function renderApp() {
  return render(
    <NetworkProvider>
      <LanguageProvider>
        <App />
      </LanguageProvider>
    </NetworkProvider>,
  )
}

describe('App network toggle', () => {
  beforeEach(() => {
    setActiveNetwork(TESTNET)
    for (const { key } of MAINNET_REQUIREMENTS) vi.stubEnv(key, '')
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllEnvs()
    setActiveNetwork(TESTNET)
  })

  it('deshabilita el toggle y explica qué falta cuando mainnet no está lista', () => {
    renderApp()

    const toggle = screen.getByRole('button', { name: 'Testnet' })
    expect(toggle).toBeDisabled()
    expect(screen.getByText(/Mainnet bloqueada/)).toBeInTheDocument()

    fireEvent.click(toggle)
    expect(screen.getByRole('button', { name: 'Testnet' })).toBeInTheDocument()
  })

  it('permite cambiar a mainnet cuando todas las dependencias están configuradas', () => {
    for (const { key } of MAINNET_REQUIREMENTS) vi.stubEnv(key, `value-${key}`)

    renderApp()

    const toggle = screen.getByRole('button', { name: 'Testnet' })
    expect(toggle).toBeEnabled()
    expect(screen.queryByText(/Mainnet bloqueada/)).not.toBeInTheDocument()

    fireEvent.click(toggle)
    expect(screen.getByRole('button', { name: 'Mainnet' })).toBeInTheDocument()
  })
})
