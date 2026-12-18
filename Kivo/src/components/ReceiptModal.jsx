import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { receiptPayloadFromEscrow, buildReceiptUrl } from '../utils/receipt'
import { useLanguage } from '../context/LanguageContext'

const shorten = (addr, s = 8, e = 6) =>
  !addr ? '—' : `${addr.slice(0, s)}...${addr.slice(-e)}`

/**
 * Recibo compartible de un escrow: resumen del trato + QR con la URL
 * pública del recibo. El destinatario abre la URL sin necesidad de wallet.
 */
export function ReceiptModal({ escrow, onClose }) {
  const { t } = useLanguage()
  const r = t.receipt
  const [copied, setCopied] = useState(false)

  const payload = receiptPayloadFromEscrow(escrow)
  const receiptUrl = buildReceiptUrl(payload)

  async function handleCopy() {
    await navigator.clipboard.writeText(receiptUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const statusLabel = payload.st === 'released' ? r?.statusReleased : payload.st === 'resolved' ? r?.statusResolved : r?.statusActive

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal-box">
        <div className="modal-form">
          <div className="modal-header">
            <div>
              <span className="modal-tag">{r?.tag}</span>
              <h2 className="modal-title">{r?.title}</h2>
            </div>
            <button type="button" className="modal-x" onClick={onClose} aria-label={r?.close}>×</button>
          </div>

          <div className="receipt-card">
            <div className="receipt-head">
              <svg width="22" height="22" viewBox="0 0 20 20" fill="none">
                <polygon points="10,1 18,5.5 18,14.5 10,19 2,14.5 2,5.5" stroke="var(--gold)" strokeWidth="1.5" fill="none"/>
              </svg>
              <span className="receipt-brand">Kivo</span>
              <span className="receipt-status">{statusLabel}</span>
            </div>

            <div className="receipt-title">{payload.t || r?.untitled}</div>
            {payload.d && <p className="receipt-desc">{payload.d}</p>}

            <div className="receipt-rows">
              <ReceiptRow label={r?.amountLabel} value={`${payload.a} USDC`} strong />
              <ReceiptRow label={r?.sellerLabel} value={shorten(payload.s)} />
              <ReceiptRow label={r?.buyerLabel}  value={shorten(payload.b)} />
              {payload.at && (
                <ReceiptRow
                  label={r?.dateLabel}
                  value={new Date(Number(payload.at) * 1000).toLocaleDateString(t?.drawer?.dateLocale || 'es-MX')}
                />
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

          <div className="receipt-qr-wrap">
            <div style={{ background: '#fff', padding: '1rem', borderRadius: '12px', display: 'inline-block' }}>
              <QRCodeSVG value={receiptUrl} size={168} />
            </div>
            <p className="receipt-qr-note">{r?.qrNote}</p>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-modal-ghost" onClick={onClose}>{r?.close}</button>
            <button type="button" className="btn-modal-primary" onClick={handleCopy}>
              {copied ? r?.copied : r?.copyLink}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function ReceiptRow({ label, value, strong }) {
  return (
    <div className="receipt-row">
      <span className="receipt-row-label">{label}</span>
      <span className={`receipt-row-value ${strong ? 'receipt-row-value--strong' : ''}`}>{value}</span>
    </div>
  )
}
