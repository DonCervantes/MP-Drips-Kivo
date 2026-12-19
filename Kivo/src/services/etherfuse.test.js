import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listWallets } from './etherfuse'
import { MAINNET, TESTNET, setActiveNetwork } from '../config/network'

const fetchMock = vi.fn()

function jsonResponse(body) {
  return { ok: true, text: async () => JSON.stringify(body) }
}

describe('etherfuse service', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    vi.stubEnv('VITE_ETHERFUSE_API_KEY', 'testnet-key')
    vi.stubEnv('VITE_ETHERFUSE_BASE_URL', 'https://testnet.example')
    vi.stubEnv('VITE_ETHERFUSE_API_KEY_MAINNET', 'mainnet-key')
    vi.stubEnv('VITE_ETHERFUSE_BASE_URL_MAINNET', 'https://mainnet.example')
    setActiveNetwork(TESTNET)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    setActiveNetwork(TESTNET)
  })

  it('usa el endpoint y la API key de la red activa', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ wallets: [] }))

    await listWallets()
    expect(fetchMock).toHaveBeenCalledWith(
      'https://testnet.example/ramp/wallet',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'testnet-key' }),
      }),
    )

    setActiveNetwork(MAINNET)
    fetchMock.mockClear()

    await listWallets()
    expect(fetchMock).toHaveBeenCalledWith(
      'https://mainnet.example/ramp/wallet',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'mainnet-key' }),
      }),
    )
  })
})
