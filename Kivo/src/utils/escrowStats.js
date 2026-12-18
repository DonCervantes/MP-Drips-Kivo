/**
 * Utilidades para derivar información de una lista de escrows:
 * rol del usuario, estado visible, reputación del vendedor y export CSV.
 */

/** Estado visible del escrow a partir de sus flags */
export function getStatusKey(escrow) {
  const f = escrow?.flags ?? {}
  if (f.released) return 'released'
  if (f.resolved) return 'resolved'
  if (f.disputed) return 'disputed'
  if (f.approved) return 'approved'
  return 'active'
}

/** Rol del usuario dentro del escrow (clave de rol o null) */
export function getRoleKey(escrow, walletAddress) {
  if (!escrow?.roles || !walletAddress) return null
  const r = escrow.roles
  const addr = walletAddress.toLowerCase()
  if (r.approver?.toLowerCase()        === addr) return 'approver'
  if (r.serviceProvider?.toLowerCase() === addr) return 'serviceProvider'
  if (r.disputeResolver?.toLowerCase() === addr) return 'disputeResolver'
  if (r.releaseSigner?.toLowerCase()   === addr) return 'releaseSigner'
  if (r.receiver?.toLowerCase()        === addr) return 'receiver'
  if (r.platformAddress?.toLowerCase() === addr) return 'platformAddress'
  return null
}

function createdAtMs(escrow) {
  const s = escrow?.createdAt?._seconds ?? escrow?.createdAt?.seconds
  return s ? s * 1000 : 0
}

function amountOf(escrow) {
  return Number(escrow?.amount ?? 0)
}

function symbolOf(escrow) {
  return escrow?.trustline?.symbol ?? 'USDC'
}

/**
 * Reputación básica de un vendedor calculada on-chain a partir de
 * los escrows donde participa como serviceProvider.
 *
 * Devuelve:
 *   total      número de ventas (escrows como vendedor)
 *   completed  ventas liberadas o resueltas a su favor
 *   volume     volumen acumulado de las ventas completadas (en símbolo del trustline)
 *   disputed   ventas que terminaron en disputa
 *   rate       completadas / total (0..1)
 *   stars      0..5 (redondeado a .5)
 *   symbol     símbolo usado para el volumen
 */
export function computeSellerReputation(escrows, sellerAddress) {
  const sales = (escrows ?? []).filter(e =>
    e?.roles?.serviceProvider?.toLowerCase() === sellerAddress?.toLowerCase()
  )

  const completed = sales.filter(e => {
    const s = getStatusKey(e)
    return s === 'released' || s === 'resolved'
  })
  const disputed = sales.filter(e => getStatusKey(e) === 'disputed')

  const symbol = sales.length ? symbolOf(sales[0]) : 'USDC'
  const volume = completed.reduce((sum, e) => sum + amountOf(e), 0)
  const total = sales.length
  const rate = total ? completed.length / total : 0
  const stars = Math.round(rate * 5 * 2) / 2

  return { total, completed: completed.length, disputed: disputed.length, volume, rate, stars, symbol }
}

/** Métricas agregadas de la lista completa de escrows del usuario */
export function computeEscrowSummary(escrows, walletAddress) {
  const list = escrows ?? []
  const byStatus = { active: 0, approved: 0, disputed: 0, resolved: 0, released: 0 }
  let inCustody = 0
  let volume = 0

  for (const e of list) {
    const s = getStatusKey(e)
    if (s in byStatus) byStatus[s]++
    inCustody += Number(e?.balance ?? 0)
    volume += amountOf(e)
  }

  const asSeller = list.filter(e => getRoleKey(e, walletAddress) === 'serviceProvider')
  const asBuyer = list.filter(e => getRoleKey(e, walletAddress) === 'approver')

  return { total: list.length, byStatus, inCustody, volume, asSeller, asBuyer }
}

/** Fecha ISO a partir del createdAt del indexer */
export function createdAtIso(escrow) {
  const ms = createdAtMs(escrow)
  return ms ? new Date(ms).toISOString() : ''
}

/**
 * Exporta la lista de escrows como CSV (RFC 4180) y dispara la descarga.
 * Se antepone un BOM para que Excel muestre bien los acentos.
 */
export function downloadEscrowsCsv(escrows, walletAddress, filename = 'kivo-escrows.csv') {
  const header = [
    'title', 'status', 'my_role', 'amount', 'symbol', 'balance_in_custody',
    'created_at', 'milestones', 'engagement_id', 'contract_id',
    'approver', 'service_provider', 'receiver',
  ]

  const rows = (escrows ?? []).map(e => [
    e.title ?? '',
    getStatusKey(e),
    getRoleKey(e, walletAddress) ?? '',
    String(amountOf(e) ?? ''),
    symbolOf(e),
    String(e?.balance ?? ''),
    createdAtIso(e),
    String(e?.milestones?.length ?? 0),
    e.engagementId ?? '',
    e.contractId ?? '',
    e.roles?.approver ?? '',
    e.roles?.serviceProvider ?? '',
    e.roles?.receiver ?? '',
  ])

  const escapeCell = v => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = [header, ...rows].map(r => r.map(escapeCell).join(',')).join('\r\n')

  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
