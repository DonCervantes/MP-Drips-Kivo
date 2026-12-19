import { describe, expect, it } from 'vitest'
import {
  buildEscrowPayload,
  getEscrowConfig,
  PLATFORM_ADDRESS_ERROR,
} from './escrow'

const VALID_PLATFORM_ADDRESS =
  'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5'
const WALLET_ADDRESS =
  'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN'

describe('escrow configuration', () => {
  it('reads the platform address and fee from configuration', () => {
    expect(getEscrowConfig({
      VITE_KIVO_PLATFORM_ADDRESS: VALID_PLATFORM_ADDRESS,
      VITE_KIVO_PLATFORM_FEE: '2.5',
    })).toEqual({
      platformAddress: VALID_PLATFORM_ADDRESS,
      platformFee: 2.5,
    })
  })

  it.each([
    ['missing', {}],
    ['empty', { VITE_KIVO_PLATFORM_ADDRESS: '' }],
    ['malformed', { VITE_KIVO_PLATFORM_ADDRESS: 'not-a-stellar-address' }],
    ['invalid-checksum', {
      VITE_KIVO_PLATFORM_ADDRESS: `G${'A'.repeat(55)}`,
    }],
  ])('rejects a %s platform address', (_, env) => {
    expect(() => getEscrowConfig(env)).toThrow(PLATFORM_ADDRESS_ERROR)
  })

  it('does not build a payload without a valid platform address', () => {
    expect(() => buildEscrowPayload(
      {
        title: 'Offer',
        description: 'Description',
        amount: '100',
        serviceProvider: WALLET_ADDRESS,
      },
      WALLET_ADDRESS,
      { symbol: 'USDC', address: VALID_PLATFORM_ADDRESS },
      'engagement-1',
      {},
    )).toThrow(PLATFORM_ADDRESS_ERROR)
  })

  it('uses the configured fee in the escrow payload', () => {
    const payload = buildEscrowPayload(
      {
        title: 'Offer',
        description: 'Description',
        amount: '100',
        serviceProvider: WALLET_ADDRESS,
      },
      WALLET_ADDRESS,
      { symbol: 'USDC', address: VALID_PLATFORM_ADDRESS },
      'engagement-1',
      {
        VITE_KIVO_PLATFORM_ADDRESS: VALID_PLATFORM_ADDRESS,
        VITE_KIVO_PLATFORM_FEE: '3',
      },
    )

    expect(payload.platformFee).toBe(3)
    expect(payload.roles.platformAddress).toBe(VALID_PLATFORM_ADDRESS)
  })
})
