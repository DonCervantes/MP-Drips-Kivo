import { TrustlessWorkConfig } from '@trustless-work/escrow'
import { getNetworkConfig } from '../config/network'
import { useNetwork } from '../context/network-context'

export function TrustlessWorkProvider({ children }) {
  const { network } = useNetwork()
  const { trustlessWork } = getNetworkConfig(network)

  return (
    <TrustlessWorkConfig baseURL={trustlessWork.baseURL} apiKey={trustlessWork.apiKey}>
      {children}
    </TrustlessWorkConfig>
  )
}
