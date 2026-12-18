import { decodeReceipt } from '../utils/receipt'
import { useLanguage } from '../context/LanguageContext'

const shorten = (addr, s = 8, e = 6) =>
  !addr ? '—' : `${addr.slice(0, s)}...${addr.slice(-e)}`

/**
 * Página pública del recibo compartible (`/?r=...`).
 * No requiere wallet ni red: solo decodifica el parámetro y muestra el trato.
 */
export function ReceiptPage() {
  const params = new URLSearchParams(window.location.search)
  const payload = decodeReceipt(params.get('r'))

  const { t } = useLanguage()
  const r = t.receipt

  if (!payload) {
    return (
      <div className="app">
        <div className="buy-container">
          <div className="buy-card">
            <div className="modal-success-icon" style={{ color: 'var(--muted)' }}>⚠</div>
            <h2>{r?.invalidTitle}</h2>
            <p style={{ color: 'var(--muted)' }}>{r?.invalidBody}</p>
          </div>
        </div>
      </div>
    )
  }

  const statusLabel = payload.st === 'released' ? r.statusReleased : payload.st === 'resolved' ? r.statusResolved : r.statusActive

  return (
    <div className="app">
      <nav className="navbar">
        <div className="nav-brand">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
            <polygon points="10,1 18,5.5 18,14.5 10,19 2,14.5 2,5.5" stroke="var(--gold)" strokeWidth="1.5" fill="none"/>
          </svg>
          <span>Kivo</span>
        </div>
      </nav>

      <div className="buy-container">
        <div className="buy-card">
          <span className="modal-tag">{r.pageTag}</span>

          <div className="receipt-card">
            <div className="receipt-head">
              <svg width="22" height="22" viewBox="0 0 20 20" fill="none">
                <polygon points="10,1 18,5.5 18,14.5 10,19 2,14.5 2,5.5" stroke="var(--gold)" strokeWidth="1.5" fill="none"/>
              </svg>
              <span className="receipt-brand">Kivo</span>
              <span className="receipt-status">{statusLabel}</span>
            </div>

            <div className="receipt-title">{payload.t || r.untitled}</div>
            {payload.d && <p className="receipt-desc">{payload.d}</p>}

            <div className="receipt-rows">
              <div className="receipt-row">
                <span className="receipt-row-label">{r.amountLabel}</span>
                <span className="receipt-row-value receipt-row-value--strong">{payload.a} USDC</span>
              </div>
              <div className="receipt-row">
                <span className="receipt-row-label">{r.sellerLabel}</span>
                <code className="modal-wallet-addr">{shorten(payload.s)}</code>
              </div>
              <div className="receipt-row">
                <span className="receipt-row-label">{r.buyerLabel}</span>
                <code className="modal-wallet-addr">{shorten(payload.b)}</code>
              </div>
              {payload.at && (
                <div className="receipt-row">
                  <span className="receipt-row-label">{r.dateLabel}</span>
                  <span className="receipt-row-value">
                    {new Date(Number(payload.at) * 1000).toLocaleDateString(t?.drawer?.dateLocale || 'es-MX')}
                  </span>
                </div>
              )}
            </div>

            {payload.cid && (
              <div className="receipt-contract">
                <span className="contract-label">Contract ID</span>
                <code className="contract-value" style={{ fontSize: '0.63rem', wordBreak: 'break-all' }}>
                  {payload.cid}
                </code>
              </div>
            )}
          </div>

          <p className="receipt-page-note">{r.pageNote}</p>
        </div>
      </div>
    </div>
  )
}
