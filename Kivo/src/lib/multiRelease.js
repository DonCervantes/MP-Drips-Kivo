/**
 * Escrow multi-release por hitos (#156).
 *
 * Retoma la idea de #11 / PR #28 pero contra el contrato multi-release real de
 * Trustless Work (`deployEscrow(payload, 'multi-release')`):
 *
 * - `InitializeMultiReleaseEscrowPayload` no lleva `amount` global ni el rol
 *   `receiver`: cada hito define su propio `amount` y su `receiver`.
 * - `approveMilestone` firma el approver con `milestoneIndex`.
 * - `releaseFunds` firma el releaseSigner con `milestoneIndex`, así el pago
 *   se libera hito por hito.
 *
 * Toda la validación (suma de hitos = monto total) y el cálculo de estados
 * viven aquí como funciones puras cubiertas por tests.
 */

export const MULTI_RELEASE = 'multi-release'
export const SINGLE_RELEASE = 'single-release'
export const AMOUNT_TOLERANCE = 0.005 // medio centavo de USDC

/** Normaliza las filas del editor de hitos: [{description, amount}]. */
export function normalizeMilestoneRows(rows = []) {
  return rows
    .map(row => ({
      description: String(row?.description ?? '').trim(),
      amount: Number(row?.amount),
    }))
    .filter(row => row.description || Number.isFinite(row.amount))
}

/** Suma de los montos de los hitos (redondeada a centavos). */
export function getMilestonesSum(rows = []) {
  const sum = normalizeMilestoneRows(rows)
    .reduce((acc, row) => acc + (Number.isFinite(row.amount) ? row.amount : 0), 0)
  return Math.round(sum * 100) / 100
}

/**
 * Validación del editor: la suma de los hitos debe ser exactamente el monto
 * total del escrow.
 */
export function validateMilestoneRows(rows, totalAmount) {
  const normalized = normalizeMilestoneRows(rows)
  const total = Number(totalAmount)

  if (normalized.length === 0) {
    return { ok: false, error: 'missing-milestones', sum: 0 }
  }
  if (normalized.some(row => !row.description)) {
    return { ok: false, error: 'missing-description', sum: getMilestonesSum(normalized) }
  }
  if (normalized.some(row => !Number.isFinite(row.amount) || row.amount <= 0)) {
    return { ok: false, error: 'invalid-amount', sum: getMilestonesSum(normalized) }
  }
  if (!Number.isFinite(total) || total <= 0) {
    return { ok: false, error: 'invalid-total', sum: getMilestonesSum(normalized) }
  }

  const sum = getMilestonesSum(normalized)
  if (Math.abs(sum - total) >= AMOUNT_TOLERANCE) {
    return { ok: false, error: 'sum-mismatch', sum }
  }
  return { ok: true, error: null, sum }
}

/**
 * Payload multi-release listo para `deployEscrow(payload, 'multi-release')`.
 * Sin `amount` global ni rol `receiver`: ambos viven por hito.
 */
export function buildMultiReleasePayload({
  form,
  walletAddress,
  platformAddress = '',
  trustline,
  engagementId,
  milestones = [],
}) {
  const validation = validateMilestoneRows(milestones, form.amount)
  if (!validation.ok) {
    const err = new Error(`Hitos inválidos: ${validation.error}`)
    err.code = validation.error
    throw err
  }

  const receiver = form.receiver || form.serviceProvider

  return {
    signer: walletAddress,
    engagementId,
    title: form.title,
    description: form.description,
    platformFee: Number(form.platformFee),
    roles: {
      approver: walletAddress,
      serviceProvider: form.serviceProvider,
      platformAddress: platformAddress || walletAddress,
      releaseSigner: walletAddress,
      disputeResolver: form.disputeResolver,
    },
    milestones: normalizeMilestoneRows(milestones).map(row => ({
      description: row.description,
      amount: row.amount,
      receiver,
    })),
    trustline,
  }
}

/** Detecta escrows multi-release (por `type` o por hitos con monto). */
export function isMultiReleaseEscrow(escrow) {
  if (!escrow) return false
  if (escrow.type === MULTI_RELEASE) return true
  return Array.isArray(escrow.milestones) && escrow.milestones.some(m => m?.amount !== undefined)
}

function milestoneFlag(milestone, flag) {
  return milestone?.flags?.[flag] === true
}

function milestoneStatus(milestone) {
  const status = String(milestone?.status ?? '').toLowerCase()
  if (milestoneFlag(milestone, 'released') || status === 'released') return 'released'
  if (milestoneFlag(milestone, 'disputed') || status === 'indispute' || status === 'in dispute') return 'disputed'
  if (milestoneFlag(milestone, 'approved') || status === 'approved') return 'approved'
  return 'pending'
}

/** Estados por hito para la línea de tiempo del detalle. */
export function getMilestoneStates(escrow) {
  const milestones = Array.isArray(escrow?.milestones) ? escrow.milestones : []
  return milestones.map((milestone, index) => ({
    index,
    description: milestone?.description || `Hito ${index + 1}`,
    amount: Number(milestone?.amount ?? 0),
    receiver: milestone?.receiver ?? '',
    status: milestoneStatus(milestone),
    approved: milestoneFlag(milestone, 'approved') || milestoneStatus(milestone) === 'approved',
    released: milestoneFlag(milestone, 'released') || milestoneStatus(milestone) === 'released',
    disputed: milestoneFlag(milestone, 'disputed') || milestoneStatus(milestone) === 'disputed',
  }))
}

/** Índice del primer hito sin liberar (null si ya se liberó todo). */
export function nextMilestoneIndex(escrow) {
  const states = getMilestoneStates(escrow)
  const pending = states.find(state => !state.released)
  return pending ? pending.index : null
}

/** Avance de fondos: monto liberado, pendiente y porcentaje. */
export function getMultiReleaseProgress(escrow) {
  const states = getMilestoneStates(escrow)
  const releasedAmount = states
    .filter(state => state.released)
    .reduce((acc, state) => acc + state.amount, 0)
  const totalAmount = states.reduce((acc, state) => acc + state.amount, 0)
  const pendingAmount = Math.round((totalAmount - releasedAmount) * 100) / 100
  return {
    totalAmount: Math.round(totalAmount * 100) / 100,
    releasedAmount: Math.round(releasedAmount * 100) / 100,
    pendingAmount,
    releasedCount: states.filter(state => state.released).length,
    totalCount: states.length,
    percent: totalAmount > 0 ? Math.round((releasedAmount / totalAmount) * 100) : 0,
    allReleased: states.length > 0 && states.every(state => state.released),
  }
}

function matchesRole(escrow, walletAddress, role) {
  const roleAddr = escrow?.roles?.[role]
  return Boolean(
    roleAddr && walletAddress &&
    roleAddr.toLowerCase() === String(walletAddress).toLowerCase(),
  )
}

/**
 * Acciones multi-release por rol:
 *   fund    → approver cuando el balance no cubre el total
 *   approve → approver sobre el primer hito aprobable (sin liberar, sin disputa)
 *   release → releaseSigner sobre el primer hito aprobado sin liberar
 * Los índices correspondientes viajan en approveIndex / releaseIndex.
 */
export function getMultiReleaseActions(escrow, walletAddress) {
  const flags = escrow?.flags ?? {}
  const states = getMilestoneStates(escrow)
  const progress = getMultiReleaseProgress(escrow)

  if (progress.allReleased || flags.resolved) {
    return { actions: [], approveIndex: null, releaseIndex: null }
  }

  const isApprover = matchesRole(escrow, walletAddress, 'approver')
  const isReleaseSigner = matchesRole(escrow, walletAddress, 'releaseSigner')

  const balance = Number(escrow?.balance ?? 0)
  const total = Number(escrow?.amount ?? 0) || progress.totalAmount
  const fullyFunded = total > 0 && balance >= total

  const actions = []
  let approveIndex = null
  let releaseIndex = null

  if (!fullyFunded && (isApprover || isReleaseSigner)) actions.push('fund')

  if (fullyFunded && isApprover) {
    const target = states.find(state => !state.released && !state.approved && !state.disputed)
    if (target) {
      actions.push('approve')
      approveIndex = target.index
    }
  }

  if (fullyFunded && isReleaseSigner) {
    const target = states.find(state => state.approved && !state.released && !state.disputed)
    if (target) {
      actions.push('release')
      releaseIndex = target.index
    }
  }

  return { actions, approveIndex, releaseIndex }
}
