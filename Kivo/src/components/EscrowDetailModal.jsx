import { useEffect, useState } from 'react'
import { useEscrowFlow } from '../hooks/useEscrowFlow'
import { useLanguage } from '../context/LanguageContext'
import {
  formatCountdown,
  getInspectionActions,
  parseInspectionDays,
} from '../lib/inspectionWindow'

const ROLES_KEYS = ['approver', 'serviceProvider', 'releaseSigner', 'disputeResolver', 'receiver', 'platformAddress']

function shorten(addr, s = 8, e = 6) {
  if (!addr) return '—'
  return `${addr.slice(0, s)}...${addr.slice(-e)}`
}

function isMe(addr, walletAddress) {
  return addr && walletAddress && addr.toLowerCase() === walletAddress.toLowerCase()
}

/** Devuelve la clave del estado a partir de los flags del escrow */
function getStatusKey(escrow) {
  const f = escrow?.flags ?? {}
  if (f.released) return 'released'
  if (f.resolved) return 'resolved'
  if (f.disputed) return 'disputed'
  if (f.approved) return 'approved'
  return 'active'
}


/**
 * #153 — Las acciones (fondear / marcar entregado / aprobar / liberar) vienen
 * de la política de la ventana de inspección en src/lib/inspectionWindow.js,
 * cubierta por tests: el comprador aprueba, el vendedor marca la entrega y el
 * keeper de la plataforma solo interviene cuando la ventana vence sin disputa.
 */

/* ── Componente principal ───────────────────────────────────────────── */
export function EscrowDetailModal({ escrow, walletAddress, onClose, onActionDone }) {
  const { fundEscrow, approveMilestone, releaseFunds, markDelivered, loading, error } = useEscrowFlow()
  const { t } = useLanguage()
  const d = t.detail

  const totalAmount    = Number(escrow?.amount ?? 0)
  const currentBalance = Number(escrow?.balance ?? 0)
  const remaining      = Math.max(0, totalAmount - currentBalance)
  const [fundAmount, setFundAmount] = useState(String(remaining || totalAmount || ''))
  const [actionDone, setActionDone] = useState(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  // El countdown de la ventana de inspección se recalcula cada minuto.
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const statusKey   = getStatusKey(escrow)
  const statusEntry = d.statusLabels?.[statusKey] ?? { label: statusKey, color: 'status-active' }

  const inspectionDays = parseInspectionDays(escrow?.description)
  const { actions, inspection, releaseBlockedBy } = getInspectionActions(escrow, walletAddress, nowMs)
  const countdownText = inspection.phase === 'inspection'
    ? formatCountdown(inspection.remainingMs)
    : null

  const actionLabels = {
    funded:    d.successFunded,
    approved:  d.successApproved,
    released:  d.successReleased,
    delivered: d.successDelivered,
  }

  async function handleFund() {
    await fundEscrow(escrow.contractId, fundAmount, walletAddress)
    setActionDone('funded')
    onActionDone?.()
  }

  async function handleApprove() {
    await approveMilestone(escrow.contractId, 0, walletAddress)
    setActionDone('approved')
    onActionDone?.()
  }

  async function handleRelease() {
    await releaseFunds(escrow.contractId, walletAddress)
    setActionDone('released')
    onActionDone?.()
  }

  async function handleDelivered() {
    await markDelivered(escrow.contractId, 0, escrow.roles?.serviceProvider)
    setActionDone('delivered')
    onActionDone?.()
  }

  return (
    <div className="detail-overlay" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="detail-box">

        {/* ── Header ── */}
        <div className="detail-header">
          <div className="detail-header-left">
            <span className={`ec-status ${statusEntry.color}`}>{statusEntry.label}</span>
            <h2 className="detail-title">{escrow.title || d.noTitle}</h2>
            <p className="detail-type">
              {escrow.type === 'multi-release' ? 'Multi-Release' : 'Single-Release'} ·{' '}
              {escrow.trustline?.symbol ?? 'USDC'}
            </p>
          </div>
          <button className="modal-x" onClick={onClose}>×</button>
        </div>

        {/* ── Monto ── */}
        <div className="detail-amount-row">
          <div className="detail-amount">
            <span className="detail-amount-val">{escrow.amount ?? '—'}</span>
            <span className="detail-amount-sym">{escrow.trustline?.symbol ?? 'USDC'}</span>
          </div>
          {escrow.balance !== undefined && (
            <div className="detail-balance">
              <span className="detail-balance-label">{d.inCustody}</span>
              <span className="detail-balance-val">
                {escrow.balance} {escrow.trustline?.symbol ?? 'USDC'}
              </span>
            </div>
          )}
        </div>

        {/* ── Descripción ── */}
        {escrow.description && (
          <p className="detail-desc">{escrow.description}</p>
        )}

        {/* ── Ventana de inspección (#153) ── */}
        <div className="detail-section">
          <span className="detail-section-label">{d.inspectionTitle}</span>
          <div className="modal-flow-info" style={{ marginTop: 0 }}>
            {inspection.phase === 'awaiting-delivery' && (
              <div className="flow-step">
                <span className="flow-n">⏳</span>
                {d.inspectionWaitingDelivery}
              </div>
            )}
            {inspection.phase === 'inspection' && countdownText && (
              <div className="flow-step">
                <span className="flow-n">⏱</span>
                {d.inspectionCountdownPre} <strong>{countdownText}</strong> · {inspectionDays} {d.inspectionDaysWord}
              </div>
            )}
            {inspection.phase === 'expired' && !escrow.flags?.disputed && !escrow.flags?.released && (
              <div className="flow-step">
                <span className="flow-n">✓</span>
                {d.inspectionExpired}
              </div>
            )}
            {escrow.flags?.disputed && (
              <div className="flow-step">
                <span className="flow-n">⚖</span>
                {d.inspectionDisputed}
              </div>
            )}
          </div>
        </div>

        {/* ── Roles ── */}
        <div className="detail-section">
          <span className="detail-section-label">{d.rolesSection}</span>
          <div className="roles-grid">
            {ROLES_KEYS.map(key => {
              const roleEntry = d.roles?.[key] ?? { label: key, desc: '' }
              const addr = escrow.roles?.[key]
              const mine = isMe(addr, walletAddress)
              return (
                <div key={key} className={`role-card ${mine ? 'role-card-mine' : ''}`}>
                  <div className="role-top">
                    <span className="role-label">{roleEntry.label}</span>
                    {mine && <span className="role-you-badge">{d.you}</span>}
                  </div>
                  <code className="role-addr">{shorten(addr)}</code>
                  <span className="role-desc">{roleEntry.desc}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* ── Hitos ── */}
        {escrow.milestones?.length > 0 && (
          <div className="detail-section">
            <span className="detail-section-label">{d.milestonesSection}</span>
            <div className="milestones-list">
              {escrow.milestones.map((m, i) => (
                <div key={i} className="milestone-item">
                  <span className={`milestone-dot ${m.approved ? 'milestone-done' : ''}`} />
                  <span className="milestone-desc">{m.description || `${d.milestone} ${i + 1}`}</span>
                  {m.approved && <span className="milestone-check">✓</span>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Contract ID ── */}
        {escrow.contractId && (
          <div className="detail-section">
            <span className="detail-section-label">{d.contractIdLabel}</span>
            <div className="detail-contract-row">
              <code className="detail-contract-id">{escrow.contractId}</code>
              <button
                className="ec-copy"
                title={d.copy}
                onClick={() => navigator.clipboard.writeText(escrow.contractId)}
              >
                <CopyIcon />
              </button>
            </div>
          </div>
        )}

        {/* ── Acciones ── */}
        {actions.length > 0 && !actionDone && (
          <div className="detail-actions">

            {/* Paso 1: Fondear */}
            {actions.includes('fund') && (
              <div className="action-block">
                <div className="action-step-header">
                  <span className="action-step-num">1</span>
                  <span className="detail-section-label">{d.fundTitle}</span>
                </div>

                {totalAmount > 0 && (
                  <div className="fund-progress">
                    <div className="fund-progress-labels">
                      <span>{d.funded} <strong>{currentBalance} {escrow.trustline?.symbol ?? 'USDC'}</strong></span>
                      <span>{d.required} <strong>{totalAmount} {escrow.trustline?.symbol ?? 'USDC'}</strong></span>
                    </div>
                    <div className="fund-progress-bar">
                      <div
                        className="fund-progress-fill"
                        style={{ width: `${Math.min(100, (currentBalance / totalAmount) * 100)}%` }}
                      />
                    </div>
                    {currentBalance > 0 && remaining > 0 && (
                      <p className="fund-remaining-hint">
                        {d.remaining} <strong>{remaining} {escrow.trustline?.symbol ?? 'USDC'}</strong> {d.remainingFor}
                      </p>
                    )}
                  </div>
                )}

                <div className="fund-row">
                  <div className="fund-input-wrap">
                    <input
                      type="number"
                      className="fund-input"
                      value={fundAmount}
                      onChange={e => setFundAmount(e.target.value)}
                      min="0.01"
                      max={remaining || undefined}
                      step="0.01"
                      placeholder={d.amountPlaceholder}
                    />
                    <span className="fund-sym">{escrow.trustline?.symbol ?? 'USDC'}</span>
                  </div>
                  <button
                    className="btn-action-fund"
                    onClick={handleFund}
                    disabled={loading || !fundAmount || Number(fundAmount) <= 0}
                  >
                    {loading ? <><span className="spinner" /> {d.signing}</> : d.fundBtn}
                  </button>
                </div>

                {Number(fundAmount) > 0 && Number(fundAmount) < remaining && (
                  <p className="fund-partial-warn">
                    {d.partialWarnPre} <strong>{totalAmount} {escrow.trustline?.symbol ?? 'USDC'}</strong> {d.partialWarnPost}
                  </p>
                )}
              </div>
            )}

            {/* Paso 2: Marcar entregado (vendedor) — arranca el countdown */}
            {actions.includes('deliver') && (
              <div className="action-block">
                <div className="action-step-header">
                  <span className="action-step-num">2</span>
                  <span className="detail-section-label">{d.deliverTitle}</span>
                </div>
                <p className="action-warn">{d.deliverWarn}</p>
                <button
                  className="btn-action-approve"
                  onClick={handleDelivered}
                  disabled={loading}
                >
                  {loading ? <><span className="spinner" /> {d.signing}</> : d.deliverBtn}
                </button>
              </div>
            )}

            {/* Paso 2: Aprobar hito */}
            {actions.includes('approve') && (
              <div className="action-block">
                <div className="action-step-header">
                  <span className="action-step-num">2</span>
                  <span className="detail-section-label">{d.approveTitle}</span>
                </div>
                <p className="action-warn">{d.approveWarn}</p>
                <button
                  className="btn-action-approve"
                  onClick={handleApprove}
                  disabled={loading}
                >
                  {loading ? <><span className="spinner" /> {d.signing}</> : d.approveBtn}
                </button>
              </div>
            )}

            {/* Paso 3: Liberar fondos */}
            {actions.includes('release') && (
              <div className="action-block">
                <div className="action-step-header">
                  <span className="action-step-num">3</span>
                  <span className="detail-section-label">{d.releaseTitle}</span>
                </div>
                <p className="action-warn">{d.releaseWarn}</p>
                <button
                  className="btn-action-release"
                  onClick={handleRelease}
                  disabled={loading}
                >
                  {loading ? <><span className="spinner" /> {d.signing}</> : d.releaseBtn}
                </button>
              </div>
            )}

          </div>
        )}

        {/* ── Ventana vencida sin aprobación: el vendedor ve el motivo ── */}
        {releaseBlockedBy === 'needs-approval' && (
          <div className="action-success">
            <span className="action-success-icon">⏱</span>
            {d.inspectionExpiredSeller}
          </div>
        )}

        {/* ── Confirmación ── */}
        {actionDone && (
          <div className="action-success">
            <span className="action-success-icon">✓</span>
            {actionLabels[actionDone]}
          </div>
        )}

        {/* ── Error ── */}
        {error && <div className="modal-error">{error}</div>}

      </div>
    </div>
  )
}

function CopyIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
}
