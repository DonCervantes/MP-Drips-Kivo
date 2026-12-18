import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { LanguageProvider } from '../context/LanguageContext'
import { EscrowDetailModal } from './EscrowDetailModal'

const mocks = vi.hoisted(() => ({
  fundEscrow: vi.fn(),
  approveMilestone: vi.fn(),
  releaseFunds: vi.fn(),
  walletAddress: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  seller: 'GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  error: 'Error al financiar el escrow.',
}))

vi.mock('../hooks/useEscrowFlow', () => ({
  useEscrowFlow: () => ({
    fundEscrow: mocks.fundEscrow,
    approveMilestone: mocks.approveMilestone,
    releaseFunds: mocks.releaseFunds,
    loading: false,
    error: mocks.error,
  }),
}))

const escrow = {
  contractId: 'CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC',
  title: 'Curso',
  description: 'Curso de prueba',
  amount: '100',
  balance: '0',
  type: 'single-release',
  trustline: { symbol: 'USDC' },
  flags: {},
  milestones: [{ description: 'Entrega', approved: false }],
  roles: {
    approver: mocks.walletAddress,
    serviceProvider: mocks.seller,
    releaseSigner: mocks.walletAddress,
    disputeResolver: mocks.seller,
    receiver: mocks.seller,
    platformAddress: mocks.walletAddress,
  },
}

describe('EscrowDetailModal money handlers', () => {
  let consoleError

  beforeEach(() => {
    vi.resetAllMocks()
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleError.mockRestore()
  })

  it('captures a funding rejection and keeps the error visible', async () => {
    mocks.fundEscrow.mockRejectedValue(new Error('User rejected the request'))
    const reasons = []
    const listener = (reason) => reasons.push(reason)
    globalThis.process.on('unhandledRejection', listener)
    const onActionDone = vi.fn()

    const { container } = render(
      <LanguageProvider>
        <EscrowDetailModal
          escrow={escrow}
          walletAddress={mocks.walletAddress}
          onClose={vi.fn()}
          onActionDone={onActionDone}
        />
      </LanguageProvider>,
    )

    fireEvent.click(container.querySelector('.btn-action-fund'))

    expect(await screen.findByText(mocks.error)).toBeTruthy()
    await new Promise((resolve) => setTimeout(resolve, 0))
    globalThis.process.off('unhandledRejection', listener)

    expect(mocks.fundEscrow).toHaveBeenCalledTimes(1)
    expect(onActionDone).not.toHaveBeenCalled()
    expect(reasons).toHaveLength(0)
  })
})
