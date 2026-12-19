import { useCallback, useState } from 'react'
import {
  DEFAULT_NETWORK,
  MAINNET,
  TESTNET,
  canUseMainnet,
  getMissingMainnetDependencies,
  setActiveNetwork,
} from '../config/network'
import { NetworkContext } from './network-context'

export function NetworkProvider({ children }) {
  const [network, setNetwork] = useState(DEFAULT_NETWORK)

  setActiveNetwork(network)

  const mainnetBlockers = getMissingMainnetDependencies()
  const mainnetAvailable = canUseMainnet()

  const toggleNetwork = useCallback(() => {
    setNetwork(current => {
      if (current === TESTNET) return canUseMainnet() ? MAINNET : current
      return TESTNET
    })
  }, [])

  return (
    <NetworkContext.Provider value={{
      network,
      toggleNetwork,
      mainnetAvailable,
      mainnetBlockers,
    }}>
      {children}
    </NetworkContext.Provider>
  )
}
