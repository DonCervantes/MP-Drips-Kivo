import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { LanguageProvider } from '../context/LanguageContext'
import { BuyPage } from './BuyPage'

const mocks = vi.hoisted(() => ({
  signTransaction: vi.fn(),
  deployEscrow: vi.fn(),
  sendTransaction: vi.fn(),
  walletAddress: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  seller: 'GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
}))

vi.mock('accesly', () => ({ ConnectButton: () => null }))

vi.mock('../context/WalletContext', () => ({
  useWallet: () => ({
    walletAddress: mocks.walletAddress,
    connectFreighter: vi.fn(),
    freighterLoading: false,
    freighterAddr: null,
    disconnectFreighter: vi.fn(),
    signTransaction: mocks.signTransaction,
  }),
}))

vi.mock('../context/NetworkContext', () => ({
  useNetwork: () => ({ network: 'testnet' }),
}))

vi.mock('@trustless-work/escrow/hooks', () => ({
  useInitializeEscrow: () => ({ deployEscrow: mocks.deployEscrow }),
  useFundEscrow: () => ({ fundEscrow: vi.fn() }),
  useReleaseFunds: () => ({ releaseFunds: vi.fn() }),
  useApproveMilestone: () => ({ approveMilestone: vi.fn() }),
  useSendTransaction: () => ({ sendTransaction: mocks.sendTransaction }),
}))

const renderPage = () =>
  render(
    <LanguageProvider>
      <BuyPage />
    </LanguageProvider>,
  )

const clickBuy = async () => {
  const button = await screen.findByRole('button', { name: /25 USDC/ })
  fireEvent.click(button)
}

const trackUnhandledRejections = () => {
  const reasons = []
  const listener = (reason) => reasons.push(reason)
  globalThis.process.on('unhandledRejection', listener)
  return {
    reasons,
    stop: () => globalThis.process.off('unhandledRejection', listener),
  }
}

describe('BuyPage money handlers', () => {
  let consoleError

  beforeEach(() => {
    vi.resetAllMocks()
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    window.history.replaceState({}, '', `/?seller=${mocks.seller}&amount=25&title=Curso`)
  })

  afterEach(() => {
    consoleError.mockRestore()
    window.history.replaceState({}, '', '/')
  })

  it('shows the wallet signature rejection without an unhandled rejection', async () => {
    mocks.deployEscrow.mockResolvedValue({
      unsignedTransaction: 'unsigned-xdr',
      status: 'SUCCESS',
    })
    mocks.signTransaction.mockRejectedValue(new Error('User rejected the request'))
    const tracker = trackUnhandledRejections()

    renderPage()
    await clickBuy()

    expect(await screen.findByText('User rejected the request')).toBeTruthy()
    await new Promise((resolve) => setTimeout(resolve, 0))
    tracker.stop()

    expect(tracker.reasons).toHaveLength(0)
    expect(mocks.sendTransaction).not.toHaveBeenCalled()
  })

  it('shows the API 500 error without an unhandled rejection', async () => {
    mocks.deployEscrow.mockResolvedValue({
      unsignedTransaction: 'unsigned-xdr',
      status: 'SUCCESS',
    })
    mocks.signTransaction.mockResolvedValue({ signedXdr: 'signed-xdr' })
    mocks.sendTransaction.mockRejectedValue({
      response: { status: 500, data: { message: 'Internal Server Error' } },
    })
    const tracker = trackUnhandledRejections()

    renderPage()
    await clickBuy()

    expect(await screen.findByText('Internal Server Error')).toBeTruthy()
    await new Promise((resolve) => setTimeout(resolve, 0))
    tracker.stop()

    expect(tracker.reasons).toHaveLength(0)
  })
})
