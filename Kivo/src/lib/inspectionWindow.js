/**
 * Ventana de inspección con liberación automática al vendedor (issue #153).
 *
 * Trustless Work (SDK `@trustless-work/escrow` v3.0.5) NO expone ningún campo
 * `deadline` / `expiration` en `InitializeSingleReleaseEscrowPayload` ni en la
 * entidad `SingleReleaseEscrow`: los roles posibles son fijos (approver,
 * serviceProvider, platformAddress, releaseSigner, disputeResolver, receiver)
 * y el único "reloj" disponible es el estado del hito (`status`,
 * `changeMilestoneStatus`) más los timestamps del indexer.
 *
 * Por eso la ventana de inspección se modela como una POLÍTICA verificable:
 *
 *   1. El vendedor (serviceProvider) marca el hito como `delivered` con
 *      evidencia usando `changeMilestoneStatus`.
 *   2. Ambas partes ven un countdown desde ese timestamp.
 *   3. Si la ventana vence sin disputa, el comprador (o el keeper de la
 *      plataforma, cuando `approver`/`releaseSigner` apuntan a la dirección
 *      de Kivo) puede aprobar y liberar los fondos.
 *
 * Toda la aritmética es pura y está en milisegundos para poder testearla.
 */

export const DEFAULT_INSPECTION_DAYS = 7
export const MIN_INSPECTION_DAYS = 1
export const MAX_INSPECTION_DAYS = 30
export const DAY_MS = 24 * 60 * 60 * 1000
export const DELIVERED_STATUSES = ['delivered', 'entregado', 'marked-delivered']
export const DELIVERED_MILESTONE_STATUS = 'delivered'
export const INSPECTION_TAG = 'inspection-window'

/** Normaliza los días de inspección dentro del rango permitido. */
export function normalizeInspectionDays(value, fallback = DEFAULT_INSPECTION_DAYS) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback
  return Math.min(MAX_INSPECTION_DAYS, Math.max(MIN_INSPECTION_DAYS, Math.round(parsed)))
}

/** Serializa los días como metadato embebible en la descripción del escrow. */
export function encodeInspectionMetadata(days) {
  return `[${INSPECTION_TAG}:${normalizeInspectionDays(days)}d]`
}

/**
 * Recupera los días de inspección desde un texto (descripción del escrow o de
 * un hito). Si el metadato no existe devuelve el valor por defecto.
 */
export function parseInspectionDays(text, fallback = DEFAULT_INSPECTION_DAYS) {
  if (typeof text !== 'string' || !text.includes(INSPECTION_TAG)) return fallback
  const match = text.match(new RegExp(`\\[${INSPECTION_TAG}:(\\d+)d\\]`))
  if (!match) return fallback
  return normalizeInspectionDays(Number(match[1]), fallback)
}

/** Fecha límite (ms) de la ventana de inspección. */
export function computeInspectionDeadline(deliveredAtMs, days = DEFAULT_INSPECTION_DAYS) {
  if (!Number.isFinite(deliveredAtMs) || deliveredAtMs <= 0) return null
  return deliveredAtMs + normalizeInspectionDays(days) * DAY_MS
}

/**
 * Estado de la ventana para ambos participantes.
 *   awaiting-delivery → aún no hay entrega marcada
 *   inspection        → countdown corriendo
 *   expired           → ventana vencida (sin disputa ⇒ se puede liberar)
 */
export function getInspectionState({ deliveredAtMs, days = DEFAULT_INSPECTION_DAYS, nowMs }) {
  const now = Number.isFinite(nowMs) ? nowMs : Date.now()
  const deadlineMs = computeInspectionDeadline(deliveredAtMs, days)
  if (deadlineMs === null) {
    return { phase: 'awaiting-delivery', deadlineMs: null, remainingMs: null }
  }
  const remainingMs = deadlineMs - now
  if (remainingMs <= 0) return { phase: 'expired', deadlineMs, remainingMs: 0 }
  return { phase: 'inspection', deadlineMs, remainingMs }
}

/** Texto compacto del countdown: "3d 4h 12m" / "4h 12m" / "12m". */
export function formatCountdown(remainingMs) {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return '0m'
  const totalMinutes = Math.floor(remainingMs / 60000)
  const days = Math.floor(totalMinutes / 1440)
  const hours = Math.floor((totalMinutes % 1440) / 60)
  const minutes = totalMinutes % 60
  const parts = []
  if (days > 0) parts.push(`${days}d`)
  if (days > 0 || hours > 0) parts.push(`${hours}h`)
  parts.push(`${minutes}m`)
  return parts.join(' ')
}

/** true si el hito fue marcado como entregado por el vendedor. */
export function isMilestoneDelivered(milestone) {
  const status = String(milestone?.status ?? '').toLowerCase().trim()
  if (DELIVERED_STATUSES.includes(status)) return true
  return milestone?.deliveredAt !== undefined && Number(milestone.deliveredAt) > 0
}

/**
 * Extrae el timestamp (ms) en que el vendedor marcó la entrega:
 * milestone.deliveredAt > escrow.deliveredAt > updatedAt del indexer.
 */
export function getDeliveredAtMs(escrow) {
  if (!escrow) return null
  const milestone = escrow.milestones?.find?.(isMilestoneDelivered)
  const fromMilestone = Number(milestone?.deliveredAt)
  if (Number.isFinite(fromMilestone) && fromMilestone > 0) return fromMilestone

  const escrowDelivered = Number(escrow.deliveredAt)
  if (Number.isFinite(escrowDelivered) && escrowDelivered > 0) return escrowDelivered

  const seconds = Number(escrow.updatedAt?._seconds ?? escrow.milestones?.[0]?.updatedAt?._seconds)
  if (Number.isFinite(seconds) && seconds > 0) return seconds * 1000
  return null
}

const ROLE_KEYS = ['approver', 'releaseSigner', 'serviceProvider', 'platformAddress']

function matchesRole(escrow, walletAddress, role) {
  const roleAddr = escrow?.roles?.[role]
  return Boolean(
    roleAddr && walletAddress &&
    roleAddr.toLowerCase() === String(walletAddress).toLowerCase(),
  )
}

/** Roles que puede ejercer el wallet conectado dentro de la política actual. */
export function getWalletCapabilities(escrow, walletAddress) {
  return {
    isApprover: matchesRole(escrow, walletAddress, 'approver'),
    isReleaseSigner: matchesRole(escrow, walletAddress, 'releaseSigner'),
    isServiceProvider: matchesRole(escrow, walletAddress, 'serviceProvider'),
    isKeeper: matchesRole(escrow, walletAddress, 'platformAddress'),
  }
}

/**
 * Reglas de acción de la ventana de inspección.
 *
 * Devuelve un objeto con:
 *   actions: ['fund' | 'deliver' | 'approve' | 'release']
 *   inspection: estado de la ventana
 *   releaseBlockedBy: motivo cuando la ventana venció pero el release no procede
 */
export function getInspectionActions(escrow, walletAddress, nowMs) {
  const flags = escrow?.flags ?? {}
  const milestones = escrow?.milestones ?? []
  const caps = getWalletCapabilities(escrow, walletAddress)
  const deliveredAtMs = getDeliveredAtMs(escrow)
  const days = parseInspectionDays(escrow?.description)
  const inspection = getInspectionState({ deliveredAtMs, days, nowMs })

  if (flags.released || flags.resolved) {
    return { actions: [], inspection, releaseBlockedBy: null }
  }

  const totalAmount = Number(escrow?.amount ?? 0)
  const balance = Number(escrow?.balance ?? 0)
  const fullyFunded = totalAmount > 0 && balance >= totalAmount
  const allApproved = milestones.length > 0 && milestones.every(m => m.approved)
  const canRelease = caps.isReleaseSigner || caps.isKeeper

  const actions = []

  if (!fullyFunded && (caps.isApprover || caps.isKeeper)) actions.push('fund')

  // El vendedor marca la entrega: arranca el countdown para ambos.
  if (fullyFunded && caps.isServiceProvider && !allApproved && inspection.phase === 'awaiting-delivery') {
    actions.push('deliver')
  }

  // El comprador puede aprobar en cualquier momento (reclamo temprano),
  // y el keeper solo aplica la política automática cuando vence la ventana.
  if (fullyFunded && !allApproved && !flags.disputed) {
    if (caps.isApprover || (caps.isKeeper && inspection.phase === 'expired')) {
      actions.push('approve')
    }
  }

  // El release on-chain exige hito aprobado + sin disputa; además la política
  // de Kivo solo lo habilita con el hito aprobado o la ventana vencida.
  if (fullyFunded && allApproved && !flags.disputed && canRelease) {
    actions.push('release')
  }

  let releaseBlockedBy = null
  if (caps.isServiceProvider && inspection.phase === 'expired' && !flags.disputed && !allApproved) {
    releaseBlockedBy = 'needs-approval'
  }

  return { actions, inspection, releaseBlockedBy }
}
