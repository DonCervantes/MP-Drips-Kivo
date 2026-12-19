import { StrKey } from '@stellar/stellar-sdk'

export const PLATFORM_ADDRESS_ERROR =
  'KIVO_PLATFORM_ADDRESS no está configurada o no es una dirección Stellar válida.'

export function getEscrowConfig(env = import.meta.env) {
  const platformAddress = env.VITE_KIVO_PLATFORM_ADDRESS?.trim() || ''
  if (!StrKey.isValidEd25519PublicKey(platformAddress)) {
    throw new Error(PLATFORM_ADDRESS_ERROR)
  }

  const platformFee = Number(env.VITE_KIVO_PLATFORM_FEE ?? '1')
  if (!Number.isFinite(platformFee) || platformFee < 0) {
    throw new Error('VITE_KIVO_PLATFORM_FEE debe ser un número mayor o igual a cero.')
  }

  return { platformAddress, platformFee }
}

export function buildEscrowPayload(
  formData,
  walletAddress,
  trustline,
  engagementId,
  env = import.meta.env,
) {
  const { platformAddress, platformFee } = getEscrowConfig(env)

  return {
    signer: walletAddress,
    engagementId,
    title: formData.title,
    description: formData.description,
    amount: Number(formData.amount),
    platformFee,
    roles: {
      approver: walletAddress,
      serviceProvider: formData.serviceProvider,
      platformAddress,
      releaseSigner: walletAddress,
      disputeResolver: formData.disputeResolver,
      receiver: formData.receiver || formData.serviceProvider,
    },
    milestones: [
      { description: formData.milestoneDesc || formData.description },
    ],
    trustline,
  }
}
