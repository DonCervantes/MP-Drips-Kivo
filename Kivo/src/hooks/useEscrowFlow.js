import { useState } from 'react'
import {
  useInitializeEscrow,
  useFundEscrow,
  useReleaseFunds,
  useApproveMilestone,
  useSendTransaction,
} from '@trustless-work/escrow/hooks'
import { useWallet } from '../context/WalletContext'
import { useNetwork } from '../context/NetworkContext'
import {
  MULTI_RELEASE,
  SINGLE_RELEASE,
  buildMultiReleasePayload,
} from '../lib/multiRelease'

const USDC_TESTNET = {
  symbol: 'USDC',
  address: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
}

const USDC_MAINNET = {
  symbol: 'USDC',
  address: 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN',
}

const KIVO_PLATFORM_ADDRESS = import.meta.env.VITE_KIVO_PLATFORM_ADDRESS || ''

/**
 * Extrae el mensaje de error real de una respuesta Axios 4xx/5xx.
 * La API de TrustlessWork devuelve el detalle en err.response.data.message
 */
function extractError(err, fallback) {
  const apiMsg =
    err?.response?.data?.message ||
    err?.response?.data?.error  ||
    (typeof err?.response?.data === 'string' ? err.response.data : null)
  return apiMsg || err?.message || fallback
}

export function useEscrowFlow() {
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState(null)
  const [result, setResult]   = useState(null)

  const { signTransaction } = useWallet()
  const { network } = useNetwork()
  const USDC = network === 'mainnet' ? USDC_MAINNET : USDC_TESTNET

  const { deployEscrow }            = useInitializeEscrow()
  const { fundEscrow: fund }        = useFundEscrow()
  const { releaseFunds: release }   = useReleaseFunds()
  const { approveMilestone: approv }= useApproveMilestone()
  const { sendTransaction }         = useSendTransaction()

  async function createEscrow(formData, walletAddress) {
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const engagementId = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `kivo-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

      const payload = formData.releaseType === MULTI_RELEASE
        ? buildMultiReleasePayload({
            form: formData,
            walletAddress,
            platformAddress: KIVO_PLATFORM_ADDRESS,
            trustline: USDC,
            engagementId,
            milestones: formData.milestones ?? [],
          })
        : {
            signer: walletAddress,
            engagementId,
            title: formData.title,
            description: formData.description,
            amount: Number(formData.amount),
            platformFee: Number(formData.platformFee),
            roles: {
              approver:        walletAddress,
              serviceProvider: formData.serviceProvider,
              platformAddress: KIVO_PLATFORM_ADDRESS || walletAddress,
              releaseSigner:   walletAddress,
              disputeResolver: formData.disputeResolver,
              receiver:        formData.receiver || formData.serviceProvider,
            },
            milestones: [
              { description: formData.milestoneDesc || formData.description },
            ],
            trustline: USDC,
          }

      const releaseType = formData.releaseType === MULTI_RELEASE ? MULTI_RELEASE : SINGLE_RELEASE
      const { unsignedTransaction, status } = await deployEscrow(payload, releaseType)
      if (status === 'FAILED' || !unsignedTransaction)
        throw new Error('El despliegue del escrow falló. Revisa tu API Key y conexión.')

      const { signedXdr } = await signTransaction(unsignedTransaction)
      const txResult      = await sendTransaction(signedXdr)

      const contractId = txResult?.contractId || txResult?.data?.contractId || null
      const outcome = { contractId, status: txResult?.status }
      setResult(outcome)
      return outcome
    } catch (err) {
      const msg = extractError(err, 'Error desconocido al crear el escrow.')
      setError(msg)
      throw new Error(msg)
    } finally {
      setLoading(false)
    }
  }

  async function fundEscrow(contractId, amount, walletAddress, releaseType = SINGLE_RELEASE) {
    setLoading(true)
    setError(null)
    try {
      const { unsignedTransaction, status } = await fund(
        { contractId, amount: Number(amount), signer: walletAddress },
        releaseType
      )
      if (status === 'FAILED' || !unsignedTransaction)
        throw new Error('No se pudo financiar el escrow.')

      const { signedXdr } = await signTransaction(unsignedTransaction)
      const txResult      = await sendTransaction(signedXdr)
      setResult({ funded: true, status: txResult?.status })
    } catch (err) {
      const msg = extractError(err, 'Error al financiar el escrow.')
      setError(msg)
      throw new Error(msg)
    } finally {
      setLoading(false)
    }
  }

  /**
   * Aprobación de hito. En single-release aprueba el hito único; en
   * multi-release (#156) aprueba el hito indicado por milestoneIndex.
   */
  async function approveMilestone(contractId, milestoneIndex, walletAddress, releaseType = SINGLE_RELEASE) {
    setLoading(true)
    setError(null)
    try {
      const { unsignedTransaction, status } = await approv(
        {
          contractId,
          milestoneIndex: String(milestoneIndex),
          approver: walletAddress,
        },
        releaseType
      )
      if (status === 'FAILED' || !unsignedTransaction)
        throw new Error('No se pudo aprobar el hito.')

      const { signedXdr } = await signTransaction(unsignedTransaction)
      const txResult      = await sendTransaction(signedXdr)
      setResult({ approved: true, status: txResult?.status })
    } catch (err) {
      const msg = extractError(err, 'Error al aprobar el hito.')
      setError(msg)
      throw new Error(msg)
    } finally {
      setLoading(false)
    }
  }

  /**
   * Liberación de fondos. En multi-release (#156) libera únicamente el hito
   * indicado; en single-release libera el total del escrow.
   */
  async function releaseFunds(contractId, releaseSigner, milestoneIndex = null, releaseType = SINGLE_RELEASE) {
    setLoading(true)
    setError(null)
    try {
      const payload = releaseType === MULTI_RELEASE
        ? { contractId, releaseSigner, milestoneIndex: String(milestoneIndex) }
        : { contractId, releaseSigner }
      const { unsignedTransaction, status } = await release(payload, releaseType)
      if (status === 'FAILED' || !unsignedTransaction)
        throw new Error('No se pudo liberar los fondos.')

      const { signedXdr } = await signTransaction(unsignedTransaction)
      const txResult      = await sendTransaction(signedXdr)
      setResult({ released: true, status: txResult?.status })
    } catch (err) {
      const msg = extractError(err, 'Error al liberar los fondos.')
      setError(msg)
      throw new Error(msg)
    } finally {
      setLoading(false)
    }
  }

  return { createEscrow, fundEscrow, approveMilestone, releaseFunds, loading, error, result }
}
