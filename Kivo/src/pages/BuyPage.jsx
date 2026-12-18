import { useEffect, useState } from 'react'
import { ConnectButton } from 'accesly'
import { useWallet } from '../context/WalletContext'
import { useLanguage } from '../context/LanguageContext'
import { useEscrowFlow } from '../hooks/useEscrowFlow'
import { useSellerReputation } from '../hooks/useSellerReputation'
import { ReceiptModal } from '../components/ReceiptModal'

function shortenAddress(addr) {
  if (!addr) return ''
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`
}

/** Cuenta atrás legible hasta un epoch (segundos); null si no hay exp */
function useCountdown(expEpoch) {
  const [remaining, setRemaining] = useState(() => remainingSeconds(expEpoch))
  useEffect(() => {
    if (!expEpoch) return
    const id = setInterval(() => setRemaining(remainingSeconds(expEpoch)), 1000)
    return () => clearInterval(id)
  }, [expEpoch])
  return remaining
}

function remainingSeconds(expEpoch) {
  if (!expEpoch) return null
  const diff = Math.floor(expEpoch - Date.now() / 1000)
  return diff > 0 ? diff : 0
}

function formatCountdown(seconds) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function BuyPage() {
  const params   = new URLSearchParams(window.location.search)
  const seller   = params.get('seller')   || ''
  const amount   = params.get('amount')   || '0'
  const title    = params.get('title')    || 'Oferta'
  const desc     = params.get('desc')     || title
  const resolver = params.get('resolver') || seller
  const langParam = params.get('lang')
  const expParam  = Number(params.get('exp')) || 0

  const { t, setLang } = useLanguage()
  const b = t.buy

  // Aplica el idioma del vendedor al abrir la página
  useEffect(() => {
    if (langParam && ['es', 'en', 'pt'].includes(langParam)) {
      setLang(langParam)
    }
  }, [langParam, setLang])

  const {
    walletAddress,
    connectFreighter,
    freighterLoading,
    freighterAddr,
    disconnectFreighter,
    restoreFreighter,
  } = useWallet()

  const { createEscrow, loading, error, result } = useEscrowFlow()
  const countdown = useCountdown(expParam)
  const expired = expParam > 0 && countdown === 0
  const [showReceipt, setShowReceipt] = useState(false)
  const [receiptForBuy, setReceiptEscrow] = useState(null)

  // Reputación pública del vendedor, visible para el comprador
  const { reputation: sellerReputation, loading: reputationLoading } = useSellerReputation(seller)

  // Retoma una sesión previa de Freighter (deep link desde QR / PWA)
  useEffect(() => {
    restoreFreighter()
  }, [restoreFreighter])

  async function handleBuy() {
    if (!walletAddress) return
    const outcome = await createEscrow(
      {
        title,
        description:     desc,
        milestoneDesc:   desc,
        serviceProvider: seller,
        receiver:        seller,
        disputeResolver: resolver,
        amount,
        platformFee:     '1',
      },
      walletAddress,
    )
    setReceiptEscrow({
      contractId: outcome?.contractId ?? '',
      title,
      description: desc,
      amount,
      roles: { serviceProvider: seller, approver: walletAddress },
      createdAt: { _seconds: Math.floor(Date.now() / 1000) },
      flags: {},
    })
  }

  /* ── Éxito ── */
  if (result?.contractId !== undefined) {
    const receiptEscrow = receiptForBuy ?? {
      contractId: result.contractId ?? '',
      title,
      description: desc,
      amount,
      roles: { serviceProvider: seller, approver: walletAddress },
    }

    return (
      <div className="app">
        <BuyNav freighterAddr={freighterAddr} freighterLoading={freighterLoading} connectFreighter={connectFreighter} disconnectFreighter={disconnectFreighter} />
        <div className="buy-container">
          <div className="buy-card">
            <div className="modal-success-icon">✓</div>
            <h2 style={{ marginBottom: '0.5rem' }}>{b.successTitle}</h2>
            <p style={{ color: 'var(--muted)', marginBottom: '1rem' }}>{b.successSub}</p>
            {result.contractId && (
              <div className="contract-id-box">
                <span className="contract-label">Contract ID</span>
                <code className="contract-value">{result.contractId}</code>
              </div>
            )}
            <div className="buy-flow-info" style={{ marginTop: '1.25rem' }}>
              <div className="flow-step"><span className="flow-n">1</span> {b.successStep1}</div>
              <div className="flow-step"><span className="flow-n">2</span> {b.successStep2} {amount} USDC</div>
              <div className="flow-step"><span className="flow-n">3</span> {b.successStep3}</div>
            </div>
            <button
              className="btn-modal-ghost"
              style={{ marginTop: '1.25rem', width: '100%' }}
              onClick={() => setShowReceipt(true)}
            >
              {t.receipt?.shareBtn}
            </button>
          </div>
        </div>
        {showReceipt && receiptEscrow && (
          <ReceiptModal escrow={receiptEscrow} onClose={() => setShowReceipt(false)} />
        )}
      </div>
    )
  }

  /* ── Formulario de compra ── */
  return (
    <div className="app">
      <BuyNav
        freighterAddr={freighterAddr}
        freighterLoading={freighterLoading}
        connectFreighter={connectFreighter}
        disconnectFreighter={disconnectFreighter}
      />

      <div className="buy-container">
        <div className="buy-card">
          <span className="modal-tag">{b.tag}</span>
          <h2 className="buy-title">{title}</h2>
          {desc !== title && <p className="buy-desc">{desc}</p>}

          <div className="buy-details">
            <div className="buy-detail-row">
              <span className="buy-detail-label">USDC</span>
              <span className="buy-amount">{amount} USDC</span>
            </div>
            <div className="buy-detail-row">
              <span className="buy-detail-label">{t.offer?.qrSeller || 'Vendedor'}</span>
              <code className="modal-wallet-addr">{shortenAddress(seller)}</code>
            </div>
            {expParam > 0 && (
              <div className="buy-detail-row">
                <span className="buy-detail-label">{b.expiresLabel}</span>
                {expired
                  ? <span className="expiry-expired">{b.expired}</span>
                  : <span className="expiry-countdown">⏳ {formatCountdown(countdown)}</span>}
              </div>
            )}
            {!reputationLoading && sellerReputation && sellerReputation.total > 0 && (
              <div className="buy-detail-row">
                <span className="buy-detail-label">{b.sellerReputation}</span>
                <span className="seller-rep-inline">
                  {'★'.repeat(Math.round(sellerReputation.stars))}{'☆'.repeat(5 - Math.round(sellerReputation.stars))}
                  <span className="seller-rep-count">({sellerReputation.completed}/{sellerReputation.total})</span>
                </span>
              </div>
            )}
          </div>

          {expired && (
            <div className="modal-error" style={{ marginBottom: '1rem' }}>{b.expiredNote}</div>
          )}

          <div className="buy-flow-info">
            <div className="flow-step"><span className="flow-n">1</span> {b.step1}</div>
            <div className="flow-step"><span className="flow-n">2</span> {b.step2}</div>
            <div className="flow-step"><span className="flow-n">3</span> {b.step3}</div>
          </div>

          {error && <div className="modal-error">{error}</div>}

          {walletAddress ? (
            <>
              <div className="modal-wallet-row" style={{ marginBottom: '1rem' }}>
                <span className="status-dot" />
                <span className="modal-wallet-label">{b.yourWallet}</span>
                <code className="modal-wallet-addr">{shortenAddress(walletAddress)}</code>
              </div>
              <button
                className="btn-primary buy-btn"
                onClick={handleBuy}
                disabled={loading || expired}
              >
                {expired
                  ? b.expired
                  : loading
                    ? <><span className="spinner" /> {b.buying}</>
                    : `${b.buyBtn} ${amount} USDC`
                }
              </button>
            </>
          ) : (
            <div className="buy-connect-section">
              <p style={{ color: 'var(--muted)', marginBottom: '1rem' }}>{b.connectHint}</p>
              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button className="btn-connect-freighter" onClick={connectFreighter} disabled={freighterLoading}>
                  {freighterLoading ? <span className="spinner" /> : 'Freighter'}
                </button>
                <ConnectButton />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* ── Navbar ── */
function BuyNav({ freighterAddr, freighterLoading, connectFreighter, disconnectFreighter }) {
  return (
    <nav className="navbar">
      <div className="nav-brand">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <polygon points="10,1 18,5.5 18,14.5 10,19 2,14.5 2,5.5" stroke="var(--gold)" strokeWidth="1.5" fill="none"/>
        </svg>
        <span>Kivo</span>
      </div>
      <div className="nav-wallet">
        {freighterAddr ? (
          <div className="wallet-chip">
            <span className="status-dot" />
            <span className="wallet-addr">{freighterAddr.slice(0, 6)}...{freighterAddr.slice(-4)}</span>
            <button className="btn-disconnect" onClick={disconnectFreighter}>✕</button>
          </div>
        ) : (
          <button className="btn-connect-freighter" onClick={connectFreighter} disabled={freighterLoading}>
            {freighterLoading ? <span className="spinner" /> : 'Freighter'}
          </button>
        )}
        <ConnectButton />
      </div>
    </nav>
  )
}
