import { afterEach, describe, expect, it, vi } from 'vitest'
import { registerWallet } from './etherfuse'

describe('Etherfuse client', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends wallet registration through the BFF', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ walletId: 'wallet-1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      registerWallet('stellar', 'GCLIENT'),
    ).resolves.toEqual({ walletId: 'wallet-1' })

    expect(fetchMock).toHaveBeenCalledOnce()
    const [url, options] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/etherfuse/ramp/wallet')
    expect(options.method).toBe('POST')
    expect(options.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(options.body)).toEqual({
      blockchain: 'stellar',
      publicKey: 'GCLIENT',
    })
  })

  it('throws the API error returned by the BFF', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'Invalid wallet' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    ))

    await expect(
      registerWallet('stellar', 'GCLIENT'),
    ).rejects.toThrow('Invalid wallet')
  })
})
