import { describe, expect, it } from 'vitest'
import { Networks } from '@stellar/stellar-sdk'
import {
  DEFAULT_NETWORK,
  MAINNET,
  MAINNET_REQUIREMENTS,
  TESTNET,
  canUseMainnet,
  describeMainnetBlockers,
  getActiveConfig,
  getActiveNetwork,
  getMissingMainnetDependencies,
  getNetworkConfig,
  isSupportedNetwork,
  setActiveNetwork,
} from './network'

const completeEnv = Object.fromEntries(
  MAINNET_REQUIREMENTS.map(({ key }) => [key, `value-${key}`]),
)

describe('config/network', () => {
  it('define la configuración completa de testnet en un solo módulo', () => {
    const config = getNetworkConfig(DEFAULT_NETWORK, {})

    expect(DEFAULT_NETWORK).toBe(TESTNET)
    expect(config.horizonUrl).toBe('https://horizon-testnet.stellar.org')
    expect(config.passphrase).toBe(Networks.TESTNET)
    expect(config.usdcId).toBe('USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5')
    expect(config.trustlessWork.baseURL).toBe('https://dev.api.trustlesswork.com')
    expect(config.accesly.network).toBe('testnet')
    expect(config.etherfuse.baseUrl).toBe('https://api.sand.etherfuse.com')
    expect(config.available).toBe(true)
  })

  it('define la configuración completa de mainnet', () => {
    const config = getNetworkConfig(MAINNET, {
      ...completeEnv,
      VITE_TRUSTLESS_API_KEY_MAINNET: 'tw-main-key',
      VITE_ACCESLY_APP_ID_MAINNET: 'accesly-main-id',
      VITE_ETHERFUSE_BASE_URL_MAINNET: 'https://api.etherfuse.com',
    })

    expect(config.horizonUrl).toBe('https://horizon.stellar.org')
    expect(config.passphrase).toBe(Networks.PUBLIC)
    expect(config.usdcId).toBe('USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN')
    expect(config.trustlessWork).toMatchObject({
      baseURL: 'https://api.trustlesswork.com',
      apiKey: 'tw-main-key',
    })
    expect(config.accesly).toMatchObject({ network: 'mainnet', appId: 'accesly-main-id' })
    expect(config.etherfuse.baseUrl).toBe('https://api.etherfuse.com')
    expect(config.available).toBe(true)
  })

  it('bloquea mainnet mientras falte cualquier dependencia de producción', () => {
    for (const requirement of MAINNET_REQUIREMENTS) {
      const env = { ...completeEnv }
      delete env[requirement.key]

      expect(getMissingMainnetDependencies(env).map(({ key }) => key)).toContain(requirement.key)
      expect(canUseMainnet(env)).toBe(false)
      expect(getNetworkConfig(MAINNET, env).available).toBe(false)
    }

    expect(getMissingMainnetDependencies(completeEnv)).toEqual([])
    expect(canUseMainnet(completeEnv)).toBe(true)
  })

  it('explica qué dependencia falta', () => {
    const message = describeMainnetBlockers(getMissingMainnetDependencies({}))

    for (const requirement of MAINNET_REQUIREMENTS) {
      expect(message).toContain(requirement.label)
    }
    expect(describeMainnetBlockers([])).toBe('Mainnet disponible')
  })

  it('mantiene una única red activa para los clientes no React', () => {
    setActiveNetwork(TESTNET)
    expect(getActiveNetwork()).toBe(TESTNET)
    expect(getActiveConfig({}).accesly.network).toBe('testnet')

    setActiveNetwork(MAINNET)
    expect(getActiveNetwork()).toBe(MAINNET)
    expect(getActiveConfig(completeEnv).accesly.network).toBe('mainnet')

    expect(isSupportedNetwork('devnet')).toBe(false)
    expect(() => setActiveNetwork('devnet')).toThrow()

    setActiveNetwork(TESTNET)
  })
})
