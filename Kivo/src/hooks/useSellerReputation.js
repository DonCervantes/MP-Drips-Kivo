import { useCallback, useEffect, useRef, useState } from 'react'
import { useGetEscrowsFromIndexerByRole } from '@trustless-work/escrow/hooks'
import { computeSellerReputation } from '../utils/escrowStats'

/**
 * Reputación pública de un vendedor: escrows indexados donde su dirección
 * es serviceProvider. Se usa en la página de compra para que el comprador
 * vea el historial del vendedor antes de pagar.
 */
export function useSellerReputation(sellerAddress) {
  const [reputation, setReputation] = useState(null)
  const [loading, setLoading]       = useState(false)

  const { getEscrowsByRole } = useGetEscrowsFromIndexerByRole()
  const roleRef = useRef(getEscrowsByRole)
  roleRef.current = getEscrowsByRole

  const fetchReputation = useCallback(async (address) => {
    if (!address) return
    setLoading(true)
    try {
      const escrows = await roleRef.current({
        role: 'serviceProvider',
        roleAddress: address,
      })
      const list = Array.isArray(escrows) ? escrows : []
      setReputation(computeSellerReputation(list, address))
    } catch {
      setReputation(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    setReputation(null)
    fetchReputation(sellerAddress)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sellerAddress])

  return { reputation, loading }
}
