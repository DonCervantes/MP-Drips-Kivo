import { Networks } from '@stellar/stellar-sdk'

export const TESTNET = 'testnet'
export const MAINNET = 'mainnet'
export const DEFAULT_NETWORK = TESTNET
export const SUPPORTED_NETWORKS = [TESTNET, MAINNET]

const USDC_ISSUERS = {
  [TESTNET]: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
  [MAINNET]: 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN',
}

const HORIZON_URLS = {
  [TESTNET]: 'https://horizon-testnet.stellar.org',
  [MAINNET]: 'https://horizon.stellar.org',
}

const TRUSTLESS_WORK_URLS = {
  [TESTNET]: 'https://dev.api.trustlesswork.com',
  [MAINNET]: 'https://api.trustlesswork.com',
}

const ETHERFUSE_SANDBOX_URL = 'https://api.sand.etherfuse.com'

const ETHERFUSE_SANDBOX_IDS = {
  customerId: 'e6d34608-26b5-4246-89d4-658a227b16ae',
  walletId: '5ca25f69-0fc3-4099-8d44-4575b27d15a9',
}

export const MAINNET_REQUIREMENTS = [
  { key: 'VITE_TRUSTLESS_API_KEY_MAINNET', label: 'API key de Trustless Work' },
  { key: 'VITE_ACCESLY_APP_ID_MAINNET', label: 'App ID de Accesly' },
  { key: 'VITE_KIVO_PLATFORM_ADDRESS_MAINNET', label: 'dirección de la plataforma Kivo' },
  { key: 'VITE_ETHERFUSE_API_KEY_MAINNET', label: 'API key de Etherfuse' },
  { key: 'VITE_ETHERFUSE_BASE_URL_MAINNET', label: 'endpoint de Etherfuse' },
  { key: 'VITE_ETHERFUSE_CUSTOMER_ID_MAINNET', label: 'customer ID de Etherfuse' },
  { key: 'VITE_ETHERFUSE_WALLET_ID_MAINNET', label: 'wallet ID de Etherfuse' },
]

function readEnv(source, key) {
  const value = source?.[key]
  return value == null ? '' : String(value).trim()
}

function defaultEnv() {
  return typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {}
}

export function getMissingMainnetDependencies(source = defaultEnv()) {
  return MAINNET_REQUIREMENTS.filter(({ key }) => !readEnv(source, key))
}

export function canUseMainnet(source = defaultEnv()) {
  return getMissingMainnetDependencies(source).length === 0
}

export function describeMainnetBlockers(blockers = getMissingMainnetDependencies()) {
  if (blockers.length === 0) return 'Mainnet disponible'
  return `Mainnet bloqueada: faltan ${blockers.map(({ label }) => label).join(', ')}`
}

export function isSupportedNetwork(network) {
  return SUPPORTED_NETWORKS.includes(network)
}

export function getNetworkConfig(network = DEFAULT_NETWORK, source = defaultEnv()) {
  const id = isSupportedNetwork(network) ? network : DEFAULT_NETWORK
  const usdcIssuer = USDC_ISSUERS[id]

  const base = {
    id,
    horizonUrl: HORIZON_URLS[id],
    passphrase: id === MAINNET ? Networks.PUBLIC : Networks.TESTNET,
    usdcIssuer,
    usdcId: `USDC:${usdcIssuer}`,
    missingDependencies: id === MAINNET ? getMissingMainnetDependencies(source) : [],
  }

  if (id === MAINNET) {
    return {
      ...base,
      available: canUseMainnet(source),
      trustlessWork: {
        baseURL: TRUSTLESS_WORK_URLS[MAINNET],
        apiKey: readEnv(source, 'VITE_TRUSTLESS_API_KEY_MAINNET'),
      },
      accesly: {
        network: 'mainnet',
        appId: readEnv(source, 'VITE_ACCESLY_APP_ID_MAINNET'),
      },
      platformAddress: readEnv(source, 'VITE_KIVO_PLATFORM_ADDRESS_MAINNET'),
      etherfuse: {
        baseUrl: readEnv(source, 'VITE_ETHERFUSE_BASE_URL_MAINNET'),
        apiKey: readEnv(source, 'VITE_ETHERFUSE_API_KEY_MAINNET'),
        customerId: readEnv(source, 'VITE_ETHERFUSE_CUSTOMER_ID_MAINNET'),
        walletId: readEnv(source, 'VITE_ETHERFUSE_WALLET_ID_MAINNET'),
      },
    }
  }

  return {
    ...base,
    available: true,
    trustlessWork: {
      baseURL: TRUSTLESS_WORK_URLS[TESTNET],
      apiKey: readEnv(source, 'VITE_TRUSTLESS_API_KEY'),
    },
    accesly: {
      network: 'testnet',
      appId: readEnv(source, 'VITE_ACCESLY_APP_ID'),
    },
    platformAddress: readEnv(source, 'VITE_KIVO_PLATFORM_ADDRESS'),
    etherfuse: {
      baseUrl: readEnv(source, 'VITE_ETHERFUSE_BASE_URL') || ETHERFUSE_SANDBOX_URL,
      apiKey: readEnv(source, 'VITE_ETHERFUSE_API_KEY'),
      customerId: readEnv(source, 'VITE_ETHERFUSE_CUSTOMER_ID') || ETHERFUSE_SANDBOX_IDS.customerId,
      walletId: readEnv(source, 'VITE_ETHERFUSE_WALLET_ID') || ETHERFUSE_SANDBOX_IDS.walletId,
    },
  }
}

let activeNetwork = DEFAULT_NETWORK

export function getActiveNetwork() {
  return activeNetwork
}

export function setActiveNetwork(network) {
  if (!isSupportedNetwork(network)) {
    throw new Error(`Red no soportada: ${network}`)
  }
  activeNetwork = network
  return activeNetwork
}

export function getActiveConfig(source = defaultEnv()) {
  return getNetworkConfig(activeNetwork, source)
}
