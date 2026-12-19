import { StrKey } from '@stellar/stellar-sdk'

// Return translation keys so callers can explain why creation is blocked.
export function disputeResolverError(disputeResolver, serviceProvider, approver) {
  if (!disputeResolver) return 'resolverMissing'
  if (typeof disputeResolver !== 'string' || !StrKey.isValidEd25519PublicKey(disputeResolver)) {
    return 'resolverInvalid'
  }
  if (disputeResolver === serviceProvider || disputeResolver === approver) {
    return 'resolverConflict'
  }
  return null
}
