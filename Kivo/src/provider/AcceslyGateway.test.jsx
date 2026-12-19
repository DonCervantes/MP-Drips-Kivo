import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { AcceslyGateway } from './AcceslyGateway'
import { NetworkProvider } from '../context/NetworkContext'
import { useNetwork } from '../context/network-context'
import { MAINNET_REQUIREMENTS, TESTNET, setActiveNetwork } from '../config/network'

vi.mock('accesly', () => ({
  AcceslyProvider: ({ network, appId, children }) => (
    <div data-testid="accesly" data-network={network} data-app-id={appId}>{children}</div>
  ),
  ConnectButton: () => null,
  useAccesly: () => ({ wallet: null, connect: () => {}, loading: false, error: null, signTransaction: () => {} }),
}))

function Probe() {
  const { toggleNetwork } = useNetwork()
  return <button onClick={toggleNetwork}>toggle</button>
}

describe('AcceslyGateway', () => {
  beforeEach(() => {
    setActiveNetwork(TESTNET)
    for (const { key } of MAINNET_REQUIREMENTS) {
      vi.stubEnv(key, key === 'VITE_ACCESLY_APP_ID_MAINNET' ? 'accesly-main-id' : `value-${key}`)
    }
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllEnvs()
    setActiveNetwork(TESTNET)
  })

  it('sigue la red activa en lugar de quedar fija en testnet', () => {
    render(
      <NetworkProvider>
        <AcceslyGateway>
          <Probe />
        </AcceslyGateway>
      </NetworkProvider>,
    )

    expect(screen.getByTestId('accesly')).toHaveAttribute('data-network', 'testnet')

    fireEvent.click(screen.getByRole('button', { name: 'toggle' }))

    expect(screen.getByTestId('accesly')).toHaveAttribute('data-network', 'mainnet')
    expect(screen.getByTestId('accesly')).toHaveAttribute('data-app-id', 'accesly-main-id')
  })
})
