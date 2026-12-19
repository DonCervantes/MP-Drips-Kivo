import { createContext, useContext } from 'react'

export const NetworkContext = createContext(null)

export function useNetwork() {
  const value = useContext(NetworkContext)
  if (!value) throw new Error('useNetwork debe usarse dentro de NetworkProvider')
  return value
}
