import { AcceslyProvider } from 'accesly'
import { getNetworkConfig } from '../config/network'
import { useNetwork } from '../context/network-context'

export function AcceslyGateway({ children }) {
  const { network } = useNetwork()
  const { accesly } = getNetworkConfig(network)

  return (
    <AcceslyProvider appId={accesly.appId} network={accesly.network} theme="dark">
      {children}
    </AcceslyProvider>
  )
}
