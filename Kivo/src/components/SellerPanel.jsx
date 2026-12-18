import { useEffect, useState } from 'react'
import { useMyEscrows } from '../hooks/useMyEscrows'
import {
  computeSellerReputation,
  computeEscrowSummary,
  getStatusKey,
  getRoleKey,
  downloadEscrowsCsv,
} from '../utils/escrowStats'
import { ReceiptModal } from './ReceiptModal'
import { useLanguage } from '../context/LanguageContext'

const shorten = (addr, s = 8, e = 6) =>
  !addr ? '—' : `${addr.slice(0, s)}...${addr.slice(-e)}`

function formatDate(escrow, locale) {
  const s = escrow?.createdAt?._seconds
  return s
    ? new Date(s * 1000).toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' })
    : '—'
}

/**
 * Panel de vendedor: reputación on-chain derivada de los escrows donde
 * el usuario es serviceProvider, métricas de sus ventas, lista de ventas,
 * exportación CSV y recibo compartible.
 */
export function SellerPanel({ walletAddress, onClose }) {
  const { escrows, loading, error, fetchEscrows } = useMyEscrows()
  const [receiptFor, setReceiptFor] = useState(null)
  const { t } = useLanguage()
  const s = t.sellerPanel
  const dt = t.detail

  useEffect(() => {
    fetchEscrows(walletAddress)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletAddress])

  const reputation = computeSellerReputation(escrows, walletAddress)
  const summary = computeEscrowSummary(escrows, walletAddress)
  const sales = escrows.filter(e => getRoleKey(e, walletAddress) === 'serviceProvider')

  return (
    <>
      <div className="seller-overlay" onClick={e => { if (e.target === e.currentTarget) onClose() }} />
      <aside className="seller-panel">
        <div className="drawer-header">
          <div>
            <span className="drawer-tag">{s?.tag}</span>
            <h2 className="drawer-title">{s?.title}</h2>
          </div>
          <div className="drawer-header-right">
            <button
              className="drawer-refresh"
              onClick={() => fetchEscrows(walletAddress)}
              disabled={loading}
              title={t.drawer.refresh}
            >↻</button>
            <button className="drawer-close" onClick={onClose} aria-label={t.drawer.close}>×</button>
          </div>
        </div>

        <div className="drawer-wallet">
          <span className="status-dot" />
          <span className="drawer-wallet-addr">{shorten(walletAddress, 8, 6)}</span>
        </div>

        <div className="drawer-body">
          {loading && (
            <div className="drawer-loading">
              <span className="spinner" style={{ width: 18, height: 18 }} />
              <span>{s?.loading}</span>
            </div>
          )}

          {!loading && error && <div className="drawer-error">{error}</div>}

          {!loading && !error && (
            <>
              {/* ── Reputación ── */}
              <div className="reputation-card">
                <div className="reputation-top">
                  <span className="reputation-stars">
                    {stars(reputation.stars)}{' '}
                    <span className="reputation-score">{reputation.stars.toFixed(1)}</span>
                  </span>
                  <span className="reputation-level">
                    {levelLabel(reputation.total, s)}
                  </span>
                </div>
                <div className="reputation-stats">
                  <ReputationStat label={s?.statSales}    value={String(reputation.total)} />
                  <ReputationStat label={s?.statDone}     value={String(reputation.completed)} />
                  <ReputationStat label={s?.statDisputed} value={String(reputation.disputed)} />
                  <ReputationStat label={s?.statVolume}
                    value={`${Number(reputation.volume).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${reputation.symbol}`} />
                </div>
                {reputation.total > 0 && (
                  <div className="reputation-bar">
                    <div className="reputation-bar-fill"
                      style={{ width: `${Math.round(reputation.rate * 100)}%` }} />
                  </div>
                )}
                <p className="reputation-note">
                  {reputation.total > 0
                    ? `${Math.round(reputation.rate * 100)}% ${s?.releasedRateSuffix}`
                    : s?.noHistory}
                </p>
              </div>

              {/* ── Métricas generales ── */}
              <div className="seller-metrics">
                <Metric label={s?.metricTotal}     value={String(summary.total)} />
                <Metric label={s?.metricSeller}    value={String(summary.asSeller.length)} />
                <Metric label={s?.metricBuyer}     value={String(summary.asBuyer.length)} />
                <Metric label={s?.metricCustody}
                  value={`${Number(summary.inCustody).toLocaleString('en-US', { maximumFractionDigits: 2 })} USDC`} />
              </div>

              {/* ── Ventas ── */}
              <div className="seller-section-label">{s?.salesSection}</div>

              {sales.length === 0 && (
                <div className="drawer-empty">
                  <span className="drawer-empty-icon">⬡</span>
                  <p>{s?.empty}</p>
                  <p className="drawer-empty-sub">{s?.emptySub}</p>
                </div>
              )}

              {sales.map(e => {
                const statusKey = getStatusKey(e)
                const statusEntry = dt.statusLabels?.[statusKey] ?? { label: statusKey, color: 'status-active' }
                return (
                  <div key={e.engagementId || e.contractId} className="seller-sale">
                    <div className="ec-top">
                      <span className="ec-title">{e.title || t.drawer.noTitle}</span>
                      <span className={`ec-status ${statusEntry.color}`}>{statusEntry.label}</span>
                    </div>
                    <div className="seller-sale-meta">
                      <span>{e.amount} {e.trustline?.symbol ?? 'USDC'}</span>
                      <span>·</span>
                      <span>{formatDate(e, t.drawer.dateLocale)}</span>
                    </div>
                    {(statusKey === 'released' || statusKey === 'resolved') && (
                      <button className="seller-receipt-btn" onClick={() => setReceiptFor(e)}>
                        {s?.shareReceipt}
                      </button>
                    )}
                  </div>
                )
              })}
            </>
          )}
        </div>

        {/* ── Exportar CSV ── */}
        <div className="seller-footer">
          <button
            className="btn-my-escrows"
            onClick={() => downloadEscrowsCsv(escrows, walletAddress)}
            disabled={loading || escrows.length === 0}
          >
            {t.csv?.exportAll}
          </button>
          <button
            className="btn-my-escrows"
            onClick={() => downloadEscrowsCsv(sales, walletAddress, 'kivo-sales.csv')}
            disabled={loading || sales.length === 0}
          >
            {t.csv?.exportSales}
          </button>
        </div>
      </aside>

      {receiptFor && (
        <ReceiptModal escrow={receiptFor} onClose={() => setReceiptFor(null)} />
      )}
    </>
  )
}

function stars(value) {
  const full = Math.max(0, Math.min(5, Math.round(value)))
  return '★'.repeat(full) + '☆'.repeat(5 - full)
}

function levelLabel(total, s) {
  const levels = s?.levels ?? []
  let label = levels[0]?.label ?? ''
  for (const lv of levels) if (total >= lv.min) label = lv.label
  return label
}

function ReputationStat({ label, value }) {
  return (
    <div className="rep-stat">
      <span className="rep-stat-value">{value}</span>
      <span className="rep-stat-label">{label}</span>
    </div>
  )
}

function Metric({ label, value }) {
  return (
    <div className="seller-metric">
      <span className="seller-metric-value">{value}</span>
      <span className="seller-metric-label">{label}</span>
    </div>
  )
}
