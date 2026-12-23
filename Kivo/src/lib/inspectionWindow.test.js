import { describe, expect, it } from 'vitest'
import {
  DAY_MS,
  DEFAULT_INSPECTION_DAYS,
  computeInspectionDeadline,
  encodeInspectionMetadata,
  formatCountdown,
  getDeliveredAtMs,
  getInspectionActions,
  getInspectionState,
  isMilestoneDelivered,
  normalizeInspectionDays,
  parseInspectionDays,
} from './inspectionWindow'

const DAY = DAY_MS
const DELIVERED_AT = 1_800_000_000_000 // instante fijo de referencia
const SELLER = 'GSELLERSELLERSELLERSELLERSELLERSELLERSELLERSELLER'
const BUYER = 'GBUYERBUYERBUYERBUYERBUYERBUYERBUYERBUYERBUYER'
const KEEPER = 'GKEEPERKEEPERKEEPERKEEPERKEEPERKEEPERKEEPERKEEPER'

function escrow(overrides = {}) {
  return {
    contractId: 'CCONTRACTCONTRACTCONTRACTCONTRACTCONTRACTCONTRACT',
    engagementId: 'kivo-eng-1',
    title: 'Diseño de landing',
    description: 'Servicio de diseño [inspection-window:7d]',
    amount: 100,
    balance: 100,
    platformFee: 1,
    roles: {
      approver: BUYER,
      serviceProvider: SELLER,
      releaseSigner: BUYER,
      disputeResolver: KEEPER,
      receiver: SELLER,
      platformAddress: KEEPER,
    },
    milestones: [{ description: 'Entrega final', approved: false }],
    flags: {},
    trustline: { symbol: 'USDC', address: 'GA...USDC' },
    ...overrides,
  }
}

describe('normalización de días', () => {
  it('acepta enteros positivos', () => {
    expect(normalizeInspectionDays(3)).toBe(3)
    expect(normalizeInspectionDays('5')).toBe(5)
  })

  it('rechaza valores inválidos y usa el fallback', () => {
    expect(normalizeInspectionDays(undefined)).toBe(DEFAULT_INSPECTION_DAYS)
    expect(normalizeInspectionDays(0)).toBe(DEFAULT_INSPECTION_DAYS)
    expect(normalizeInspectionDays('abc')).toBe(DEFAULT_INSPECTION_DAYS)
    expect(normalizeInspectionDays(null, 4)).toBe(4)
  })

  it('acota el rango configurable por oferta', () => {
    expect(normalizeInspectionDays(0.4)).toBe(1)
    expect(normalizeInspectionDays(99)).toBe(30)
  })
})

describe('metadato embebido en la descripción', () => {
  it('codifica y decodifica el metadato', () => {
    const encoded = encodeInspectionMetadata(10)
    expect(encoded).toBe('[inspection-window:10d]')
    expect(parseInspectionDays(`Servicio web ${encoded}`)).toBe(10)
  })

  it('usa el default cuando no hay metadato', () => {
    expect(parseInspectionDays('Servicio sin metadato')).toBe(DEFAULT_INSPECTION_DAYS)
    expect(parseInspectionDays('')).toBe(DEFAULT_INSPECTION_DAYS)
    expect(parseInspectionDays(null)).toBe(DEFAULT_INSPECTION_DAYS)
  })
})

describe('countdown de la ventana', () => {
  it('calcula la fecha límite como deliveredAt + N días', () => {
    expect(computeInspectionDeadline(DELIVERED_AT, 7)).toBe(DELIVERED_AT + 7 * DAY)
    expect(computeInspectionDeadline(DELIVERED_AT, '2')).toBe(DELIVERED_AT + 2 * DAY)
  })

  it('devuelve null sin timestamp de entrega', () => {
    expect(computeInspectionDeadline(undefined)).toBeNull()
    expect(computeInspectionDeadline(0)).toBeNull()
    expect(computeInspectionDeadline(Number.NaN)).toBeNull()
  })

  it('recorre los tres estados: espera → inspección → vencida', () => {
    const deliveredAt = DELIVERED_AT
    expect(getInspectionState({ deliveredAtMs: deliveredAt, days: 7, nowMs: deliveredAt - DAY }).phase)
      .toBe('inspection')
    expect(getInspectionState({ deliveredAtMs: deliveredAt, days: 7, nowMs: deliveredAt + 6 * DAY }).phase)
      .toBe('inspection')
    expect(getInspectionState({ deliveredAtMs: deliveredAt, days: 7, nowMs: deliveredAt + 7 * DAY }).phase)
      .toBe('expired')
    expect(getInspectionState({ deliveredAtMs: null, days: 7, nowMs: deliveredAt }).phase)
      .toBe('awaiting-delivery')
  })

  it('el resto decrece y llega exactamente a cero al vencer', () => {
    const state = getInspectionState({ deliveredAtMs: DELIVERED_AT, days: 1, nowMs: DELIVERED_AT + 6 * 60 * 60 * 1000 })
    expect(state.remainingMs).toBe(18 * 60 * 60 * 1000)
    expect(getInspectionState({ deliveredAtMs: DELIVERED_AT, days: 1, nowMs: DELIVERED_AT + DAY }).remainingMs)
      .toBe(0)
  })

  it('respeta la ventana configurable por oferta (3 días vs 7 días)', () => {
    const now = DELIVERED_AT + 5 * DAY
    expect(getInspectionState({ deliveredAtMs: DELIVERED_AT, days: 3, nowMs: now }).phase).toBe('expired')
    expect(getInspectionState({ deliveredAtMs: DELIVERED_AT, days: 7, nowMs: now }).phase).toBe('inspection')
  })

  it('formatea el countdown de forma legible', () => {
    expect(formatCountdown(3 * DAY + 4 * 60 * 60 * 1000 + 12 * 60 * 1000)).toBe('3d 4h 12m')
    expect(formatCountdown(4 * 60 * 60 * 1000 + 5 * 60 * 1000)).toBe('4h 5m')
    expect(formatCountdown(9 * 60 * 1000)).toBe('9m')
    expect(formatCountdown(0)).toBe('0m')
    expect(formatCountdown(-5)).toBe('0m')
  })
})

describe('detección de entrega', () => {
  it('reconoce el estado delivered del hito', () => {
    expect(isMilestoneDelivered({ status: 'delivered' })).toBe(true)
    expect(isMilestoneDelivered({ status: 'Delivered ' })).toBe(true)
    expect(isMilestoneDelivered({ status: 'entregado' })).toBe(true)
    expect(isMilestoneDelivered({ status: 'approved' })).toBe(false)
    expect(isMilestoneDelivered({})).toBe(false)
  })

  it('extrae el timestamp de entrega desde el hito, el escrow o el indexer', () => {
    expect(getDeliveredAtMs({ milestones: [{ status: 'delivered', deliveredAt: 123 }], updatedAt: { _seconds: 9 } }))
      .toBe(123)
    expect(getDeliveredAtMs({ deliveredAt: 456, updatedAt: { _seconds: 9 } })).toBe(456)
    expect(getDeliveredAtMs({ updatedAt: { _seconds: 1700000000 } })).toBe(1700000000 * 1000)
    expect(getDeliveredAtMs({})).toBeNull()
  })
})

describe('reglas de liberación', () => {
  const NOW = DELIVERED_AT + 8 * DAY // ventana de 7 días vencida

  it('sin fondeo completo solo ofrece fondear al comprador', () => {
    const { actions } = getInspectionActions(escrow({ balance: 0 }), BUYER, NOW)
    expect(actions).toEqual(['fund'])
  })

  it('el vendedor marca entregado y con eso arranca el countdown', () => {
    const { actions, inspection } = getInspectionActions(escrow(), SELLER, NOW)
    expect(actions).toEqual(['deliver'])
    expect(inspection.phase).toBe('awaiting-delivery')
  })

  it('en inspección el comprador puede aprobar pero nadie libera sin aprobación', () => {
    const base = escrow({ milestones: [{ description: 'x', approved: false, status: 'delivered', deliveredAt: DELIVERED_AT }] })
    const now = DELIVERED_AT + DAY
    const buyer = getInspectionActions(base, BUYER, now)
    expect(buyer.actions).toEqual(['approve'])
    const seller = getInspectionActions(base, SELLER, now)
    expect(seller.actions).toEqual([])
    expect(seller.releaseBlockedBy).toBeNull()
  })

  it('con la ventana vencida sin disputa el comprador aprueba y libera', () => {
    const base = escrow({ milestones: [{ description: 'x', approved: false, status: 'delivered', deliveredAt: DELIVERED_AT }] })
    const buyer = getInspectionActions(base, BUYER, NOW)
    expect(buyer.actions).toEqual(['approve'])
    expect(buyer.inspection.phase).toBe('expired')

    const approved = escrow({
      milestones: [{ description: 'x', approved: true, status: 'delivered', deliveredAt: DELIVERED_AT }],
      flags: { approved: true },
    })
    expect(getInspectionActions(approved, BUYER, NOW).actions).toEqual(['release'])
  })

  it('la ventana vencida habilita al keeper de la plataforma a aprobar y liberar', () => {
    const base = escrow({ milestones: [{ description: 'x', approved: false, status: 'delivered', deliveredAt: DELIVERED_AT }] })
    expect(getInspectionActions(base, KEEPER, NOW).actions).toEqual(['approve'])

    const approved = escrow({
      milestones: [{ description: 'x', approved: true, status: 'delivered', deliveredAt: DELIVERED_AT }],
      flags: { approved: true },
    })
    expect(getInspectionActions(approved, KEEPER, NOW).actions).toEqual(['release'])
  })

  it('el keeper no interviene mientras la inspección sigue abierta', () => {
    const base = escrow({ milestones: [{ description: 'x', approved: false, status: 'delivered', deliveredAt: DELIVERED_AT }] })
    const { actions } = getInspectionActions(base, KEEPER, DELIVERED_AT + DAY)
    expect(actions).toEqual([])
  })

  it('una disputa congela la liberación aunque la ventana venza', () => {
    const disputed = escrow({
      milestones: [{ description: 'x', approved: true, status: 'delivered', deliveredAt: DELIVERED_AT }],
      flags: { disputed: true, approved: true },
    })
    expect(getInspectionActions(disputed, BUYER, NOW).actions).toEqual([])
    expect(getInspectionActions(disputed, KEEPER, NOW).actions).toEqual([])
  })

  it('un escrow liberado o resuelto no ofrece acciones', () => {
    expect(getInspectionActions(escrow({ flags: { released: true } }), BUYER, NOW).actions).toEqual([])
    expect(getInspectionActions(escrow({ flags: { resolved: true } }), SELLER, NOW).actions).toEqual([])
  })

  it('informa al vendedor que falta aprobación cuando su ventana venció', () => {
    const base = escrow({ milestones: [{ description: 'x', approved: false, status: 'delivered', deliveredAt: DELIVERED_AT }] })
    const seller = getInspectionActions(base, SELLER, NOW)
    expect(seller.releaseBlockedBy).toBe('needs-approval')
  })

  it('no ofrece liberar al vendedor aunque la ventana venza', () => {
    const approved = escrow({
      milestones: [{ description: 'x', approved: true, status: 'delivered', deliveredAt: DELIVERED_AT }],
      flags: { approved: true },
    })
    expect(getInspectionActions(approved, SELLER, NOW).actions).toEqual([])
  })

  it('usa la ventana configurable de la oferta (3 días)', () => {
    const threeDays = escrow({ description: 'Servicio [inspection-window:3d]' })
    const now = DELIVERED_AT + 4 * DAY
    const seller = getInspectionActions(threeDays, SELLER, now)
    expect(seller.inspection.phase).toBe('awaiting-delivery')

    const delivered = escrow({
      description: 'Servicio [inspection-window:3d]',
      milestones: [{ description: 'x', approved: true, status: 'delivered', deliveredAt: DELIVERED_AT }],
      flags: { approved: true },
    })
    expect(getInspectionActions(delivered, BUYER, now).inspection.phase).toBe('expired')
  })
})
