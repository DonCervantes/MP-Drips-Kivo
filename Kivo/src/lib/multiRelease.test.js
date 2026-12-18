import { describe, expect, it } from 'vitest'
import {
  buildMultiReleasePayload,
  getMilestoneStates,
  getMilestonesSum,
  getMultiReleaseActions,
  getMultiReleaseProgress,
  isMultiReleaseEscrow,
  nextMilestoneIndex,
  normalizeMilestoneRows,
  validateMilestoneRows,
} from './multiRelease'

const WALLET = 'GBUYERBUYERBUYERBUYERBUYERBUYERBUYERBUYERBUYER'
const SELLER = 'GSELLAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALLER'
const KEEPER = 'GKEEPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEPER'
const PLATFORM = 'GPLATFORMPLATFORMPLATFORMPLATFORMPLATFORMPLATFORMPLAT'

const TRUSTLINE = {
  symbol: 'USDC',
  address: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
}

function form(overrides = {}) {
  return {
    title: 'Rediseño de landing',
    description: 'Servicio por etapas',
    serviceProvider: SELLER,
    receiver: '',
    disputeResolver: KEEPER,
    amount: '300',
    platformFee: '1',
    ...overrides,
  }
}

function rows(overrides = []) {
  return [
    { description: 'Wireframes', amount: '100' },
    { description: 'Diseño final', amount: '150' },
    { description: 'Implementación', amount: '50' },
    ...overrides,
  ]
}

describe('editor de hitos', () => {
  it('normaliza descripciones y montos', () => {
    expect(normalizeMilestoneRows([
      { description: '  Wireframes  ', amount: '100' },
      { description: '', amount: '' },
      null,
    ])).toEqual([
      { description: 'Wireframes', amount: 100 },
      { description: '', amount: Number('') },
    ])
  })

  it('suma los montos con redondeo a centavos', () => {
    expect(getMilestonesSum(rows())).toBe(300)
    expect(getMilestonesSum([{ description: 'a', amount: 0.1 }, { description: 'b', amount: 0.2 }])).toBe(0.3)
    expect(getMilestonesSum([])).toBe(0)
  })

  it('valida que la suma de los hitos sea exactamente el monto total', () => {
    expect(validateMilestoneRows(rows(), 300)).toEqual({ ok: true, error: null, sum: 300 })
    expect(validateMilestoneRows(rows(), 299).error).toBe('sum-mismatch')
    expect(validateMilestoneRows(rows(), 301).error).toBe('sum-mismatch')
    // tolerancia de medio centavo
    expect(validateMilestoneRows(rows(), 300.004).ok).toBe(true)
    expect(validateMilestoneRows(rows(), 300.01).ok).toBe(false)
  })

  it('rechaza hitos sin descripción o con montos inválidos', () => {
    expect(validateMilestoneRows([], 100).error).toBe('missing-milestones')
    expect(validateMilestoneRows([{ description: '', amount: 100 }], 100).error).toBe('missing-description')
    expect(validateMilestoneRows([{ description: 'x', amount: 0 }], 0).error).toBe('invalid-amount')
    expect(validateMilestoneRows([{ description: 'x', amount: 'nada' }], 100).error).toBe('invalid-amount')
    expect(validateMilestoneRows(rows(), 'no-num').error).toBe('invalid-total')
  })
})

describe('payload multi-release', () => {
  it('arma el payload del contrato multi-release', () => {
    const payload = buildMultiReleasePayload({
      form: form(),
      walletAddress: WALLET,
      platformAddress: PLATFORM,
      trustline: TRUSTLINE,
      engagementId: 'kivo-eng-1',
      milestones: rows(),
    })

    expect(payload).toEqual({
      signer: WALLET,
      engagementId: 'kivo-eng-1',
      title: 'Rediseño de landing',
      description: 'Servicio por etapas',
      platformFee: 1,
      roles: {
        approver: WALLET,
        serviceProvider: SELLER,
        platformAddress: PLATFORM,
        releaseSigner: WALLET,
        disputeResolver: KEEPER,
      },
      milestones: [
        { description: 'Wireframes', amount: 100, receiver: SELLER },
        { description: 'Diseño final', amount: 150, receiver: SELLER },
        { description: 'Implementación', amount: 50, receiver: SELLER },
      ],
      trustline: TRUSTLINE,
    })

    // contrato multi-release: sin amount global ni rol receiver
    expect(payload).not.toHaveProperty('amount')
    expect(payload.roles).not.toHaveProperty('receiver')
    expect(payload.milestones.every(m => m.amount > 0 && m.receiver === SELLER)).toBe(true)
  })

  it('usa el receiver explícito cuando el formulario lo trae', () => {
    const payload = buildMultiReleasePayload({
      form: form({ receiver: KEEPER }),
      walletAddress: WALLET,
      trustline: TRUSTLINE,
      engagementId: 'eng',
      milestones: rows(),
    })
    expect(payload.milestones.every(m => m.receiver === KEEPER)).toBe(true)
  })

  it('lanza error cuando la suma de hitos no cuadra con el total', () => {
    expect(() => buildMultiReleasePayload({
      form: form({ amount: '500' }),
      walletAddress: WALLET,
      trustline: TRUSTLINE,
      engagementId: 'eng',
      milestones: rows(),
    })).toThrow('sum-mismatch')
  })

  it('cae al platformAddress del wallet cuando no hay plataforma configurada', () => {
    const payload = buildMultiReleasePayload({
      form: form(),
      walletAddress: WALLET,
      platformAddress: '',
      trustline: TRUSTLINE,
      engagementId: 'eng',
      milestones: rows(),
    })
    expect(payload.roles.platformAddress).toBe(WALLET)
  })
})

describe('estados por hito', () => {
  it('detecta escrows multi-release', () => {
    expect(isMultiReleaseEscrow({ type: 'multi-release' })).toBe(true)
    expect(isMultiReleaseEscrow({ type: 'single-release', milestones: [{ description: 'x' }] })).toBe(false)
    expect(isMultiReleaseEscrow({ milestones: [{ description: 'x', amount: 10 }] })).toBe(true)
    expect(isMultiReleaseEscrow(null)).toBe(false)
  })

  it('deriva el estado de cada hito desde flags y status', () => {
    const escrow = {
      type: 'multi-release',
      milestones: [
        { description: 'Wireframes', amount: 100, flags: { released: true } },
        { description: 'Diseño', amount: 100, flags: { approved: true } },
        { description: 'Build', amount: 100, status: 'approved' },
        { description: 'Entrega', amount: 100, status: 'inDispute' },
        { description: 'Docs', amount: 100 },
      ],
    }
    const states = getMilestoneStates(escrow)
    expect(states.map(s => s.status)).toEqual([
      'released', 'approved', 'approved', 'disputed', 'pending',
    ])
    expect(states[1].approved).toBe(true)
    expect(states[0].released).toBe(true)
    expect(states[3].disputed).toBe(true)
    expect(states[4].amount).toBe(100)
  })

  it('calcula el avance de fondos liberados', () => {
    const escrow = {
      amount: 300,
      milestones: [
        { description: 'a', amount: 100, flags: { released: true } },
        { description: 'b', amount: 150 },
        { description: 'c', amount: 50, flags: { released: true } },
      ],
    }
    expect(getMultiReleaseProgress(escrow)).toEqual({
      totalAmount: 300,
      releasedAmount: 150,
      pendingAmount: 150,
      releasedCount: 2,
      totalCount: 3,
      percent: 50,
      allReleased: false,
    })
  })

  it('marca todo liberado cuando cada hito quedó released', () => {
    const escrow = {
      milestones: [
        { description: 'a', amount: 10, status: 'released' },
        { description: 'b', amount: 10, flags: { released: true } },
      ],
    }
    expect(getMultiReleaseProgress(escrow).allReleased).toBe(true)
    expect(nextMilestoneIndex(escrow)).toBeNull()
  })

  it('apunta al primer hito pendiente para aprobar/liberar', () => {
    const escrow = {
      milestones: [
        { description: 'a', amount: 10, flags: { released: true } },
        { description: 'b', amount: 10, flags: { approved: true } },
        { description: 'c', amount: 10 },
      ],
    }
    expect(nextMilestoneIndex(escrow)).toBe(1)
  })
})

describe('acciones multi-release por rol', () => {
  const BASE = {
    type: 'multi-release',
    amount: 300,
    balance: 300,
    roles: {
      approver: WALLET,
      serviceProvider: SELLER,
      releaseSigner: WALLET,
      disputeResolver: KEEPER,
      platformAddress: PLATFORM,
    },
    milestones: [
      { description: 'Wireframes', amount: 100 },
      { description: 'Diseño final', amount: 200 },
    ],
    flags: {},
  }

  it('comprador aprueba el primer hito pendiente', () => {
    const result = getMultiReleaseActions(BASE, WALLET)
    expect(result.actions).toEqual(['approve'])
    expect(result.approveIndex).toBe(0)
    expect(result.releaseIndex).toBeNull()
  })

  it('con el hito aprobado, el comprador libera ese hito', () => {
    const escrow = { ...BASE, milestones: [{ description: 'a', amount: 300, flags: { approved: true } }] }
    const result = getMultiReleaseActions(escrow, WALLET)
    expect(result.actions).toEqual(['release'])
    expect(result.releaseIndex).toBe(0)
  })

  it('avanza hito por hito hasta liberar todo', () => {
    let escrow = {
      ...BASE,
      milestones: [
        { description: 'a', amount: 100, flags: { approved: true, released: true } },
        { description: 'b', amount: 200 },
      ],
    }
    let step = getMultiReleaseActions(escrow, WALLET)
    expect(step.actions).toEqual(['approve'])
    expect(step.approveIndex).toBe(1)

    escrow = {
      ...escrow,
      milestones: [
        { description: 'a', amount: 100, flags: { approved: true, released: true } },
        { description: 'b', amount: 200, flags: { approved: true } },
      ],
    }
    step = getMultiReleaseActions(escrow, WALLET)
    expect(step.actions).toEqual(['release'])
    expect(step.releaseIndex).toBe(1)

    escrow = {
      ...escrow,
      milestones: [
        { description: 'a', amount: 100, flags: { approved: true, released: true } },
        { description: 'b', amount: 200, flags: { approved: true, released: true } },
      ],
    }
    expect(getMultiReleaseActions(escrow, WALLET).actions).toEqual([])
  })

  it('sin fondeo completo solo ofrece fondear', () => {
    const result = getMultiReleaseActions({ ...BASE, balance: 100 }, WALLET)
    expect(result.actions).toEqual(['fund'])
  })

  it('el vendedor no aprueba ni libera', () => {
    expect(getMultiReleaseActions(BASE, SELLER).actions).toEqual([])
  })

  it('un hito en disputa no se aprueba ni se libera', () => {
    const escrow = {
      ...BASE,
      milestones: [{ description: 'a', amount: 300, status: 'inDispute', flags: { approved: true } }],
    }
    const result = getMultiReleaseActions(escrow, WALLET)
    expect(result.actions).toEqual([])
  })
})
