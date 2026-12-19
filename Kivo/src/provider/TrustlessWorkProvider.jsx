import { TrustlessWorkConfig } from '@trustless-work/escrow'
import { useNetwork } from '../context/NetworkContext'

/**
 * Envuelve la app con el proveedor del SDK de Trustless Work.
 * Las API keys se añaden únicamente en el BFF.
 */
export function TrustlessWorkProvider({ children }) {
  const { network } = useNetwork()

  const environment = network === 'mainnet' ? 'mainnet' : 'testnet'
  const baseURL = `/api/trustless/${environment}`

  return (
    <TrustlessWorkConfig baseURL={baseURL} apiKey="">
      {children}
    </TrustlessWorkConfig>
  )
}
