import { useState } from 'react'
import { useEscrowFlow } from '../hooks/useEscrowFlow'
import { useLanguage } from '../context/LanguageContext'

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
 * Flujo single-release:
 *   1. Fondear        (approver,      balance === 0)
 *   2. Aprobar        (approver,      balance > 0 y hito sin aprobar)
 *   3. Liberar        (releaseSigner, balance > 0 y todos los hitos aprobados)
 *   4. Abrir disputa  (approver/serviceProvider, si no released/resolved/disputed)
 */
function getActions(escrow, walletAddress) {
  const flags        = escrow?.flags ?? {}
  const roles        = escrow?.roles ?? {}
  const balance      = Number(escrow?.balance ?? 0)
  const totalAmount  = Number(escrow?.amount ?? 0)
  const addr         = walletAddress?.toLowerCase() ?? ''
  const milestones   = escrow?.milestones ?? []
  const allApproved  = milestones.length > 0 && milestones.every(m => m.approved)
  const fullyFunded  = totalAmount > 0 && balance >= totalAmount

  if (flags.released || flags.resolved || flags.disputed) return []

  const actions = []

  if (!fullyFunded && roles.approver?.toLowerCase() === addr)
    actions.push('fund')

  if (fullyFunded && !allApproved && roles.approver?.toLowerCase() === addr)
    actions.push('approve')

  if (fullyFunded && allApproved && roles.releaseSigner?.toLowerCase() === addr)
    actions.push('release')

  // Abrir disputa: comprador (approver) o vendedor (serviceProvider) pueden hacerlo
  // cuando el escrow está fondeado y no está ya en disputa/resuelto/liberado
  if (fullyFunded && (roles.approver?.toLowerCase() === addr || roles.serviceProvider?.toLowerCase() === addr))
    actions.push('openDispute')

  return actions
}

/* ── Componente principal ───────────────────────────────────────────── */
export function EscrowDetailModal({ escrow, walletAddress, onClose, onActionDone }) {
  const { fundEscrow, approveMilestone, releaseFunds, openDispute, resolveDisputeEscrow, loading, error } = useEscrowFlow()
  const { t } = useLanguage()
  const d = t.detail

  const totalAmount    = Number(escrow?.amount ?? 0)
  const currentBalance = Number(escrow?.balance ?? 0)
  const remaining      = Math.max(0, totalAmount - currentBalance)
  const [fundAmount, setFundAmount] = useState(String(remaining || totalAmount || ''))
  const [actionDone, setActionDone] = useState(null)
  const [disputeReason, setDisputeReason] = useState('')
  const [distributions, setDistributions] = useState([
    { address: escrow.roles?.approver || '', amount: '' },
    { address: escrow.roles?.serviceProvider || '', amount: '' },
  ])
  const [showDisputeForm, setShowDisputeForm] = useState(false)
  const [showResolveForm, setShowResolveForm] = useState(false)

  const statusKey   = getStatusKey(escrow)
  const statusEntry = d.statusLabels?.[statusKey] ?? { label: statusKey, color: 'status-active' }
  const actions     = getActions(escrow, walletAddress)
  const isDisputeResolver = isMe(escrow.roles?.disputeResolver, walletAddress)
  const isDisputed = escrow?.flags?.disputed === true

  const actionLabels = {
    funded:   d.successFunded,
    approved: d.successApproved,
    released: d.successReleased,
    disputed: d.successDisputed,
    resolved: d.successResolved,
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

  async function handleOpenDispute() {
    if (!disputeReason.trim()) return
    await openDispute(escrow.contractId, walletAddress, disputeReason)
    setActionDone('disputed')
    setShowDisputeForm(false)
    setDisputeReason('')
    onActionDone?.()
  }

  function updateDistributionAmount(index, value) {
    const newDistributions = [...distributions]
    newDistributions[index] = { ...newDistributions[index], amount: value }
    setDistributions(newDistributions)
  }

  function updateDistributionAddress(index, value) {
    const newDistributions = [...distributions]
    newDistributions[index] = { ...newDistributions[index], address: value }
    setDistributions(newDistributions)
  }

  function addDistribution() {
    setDistributions([...distributions, { address: '', amount: '' }])
  }

  function removeDistribution(index) {
    if (distributions.length <= 2) return // Mínimo 2 destinatarios
    const newDistributions = distributions.filter((_, i) => i !== index)
    setDistributions(newDistributions)
  }

  async function handleResolveDispute() {
    // Filtrar distribuciones válidas y convertir amounts a números
    const validDistributions = distributions
      .filter(d => d.address && d.amount && Number(d.amount) > 0)
      .map(d => ({ address: d.address, amount: Number(d.amount) }))

    if (validDistributions.length === 0) return

    // Verificar que la suma coincide con el balance
    const totalDistributed = validDistributions.reduce((sum, d) => sum + d.amount, 0)
    if (Math.abs(totalDistributed - currentBalance) > 0.01) {
      // El error se mostrará en el UI
      return
    }

    await resolveDisputeEscrow(escrow.contractId, walletAddress, validDistributions)
    setActionDone('resolved')
    setShowResolveForm(false)
    onActionDone?.()
  }

  // Calcular total de distribuciones para validación
  const totalDistributed = distributions
    .filter(d => d.amount)
    .reduce((sum, d) => sum + Number(d.amount || 0), 0)
  const balanceMatches = Math.abs(totalDistributed - currentBalance) <= 0.01
  const validDistributionsCount = distributions.filter(d => d.address && d.amount && Number(d.amount) > 0).length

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

            {/* Paso 4: Abrir disputa */}
            {actions.includes('openDispute') && (
              <div className="action-block">
                <div className="action-step-header">
                  <span className="action-step-num">4</span>
                  <span className="detail-section-label">{d.openDisputeTitle}</span>
                </div>
                {!showDisputeForm ? (
                  <button
                    className="btn-action-dispute"
                    onClick={() => setShowDisputeForm(true)}
                    disabled={loading}
                  >
                    {d.openDisputeBtn}
                  </button>
                ) : (
                  <div className="dispute-form">
                    <p className="action-warn">{d.openDisputeWarn}</p>
                    <textarea
                      className="dispute-reason-input"
                      value={disputeReason}
                      onChange={e => setDisputeReason(e.target.value)}
                      placeholder={d.disputeReasonPlaceholder}
                      rows={3}
                      disabled={loading}
                    />
                    <div className="dispute-form-actions">
                      <button
                        className="btn-modal-ghost"
                        onClick={() => { setShowDisputeForm(false); setDisputeReason('') }}
                        disabled={loading}
                      >
                        {d.cancel}
                      </button>
                      <button
                        className="btn-action-dispute"
                        onClick={handleOpenDispute}
                        disabled={loading || !disputeReason.trim()}
                      >
                        {loading ? <><span className="spinner" /> {d.signing}</> : d.confirmDisputeBtn}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

          </div>
        )}

        {/* Resolver disputa - solo para el árbitro cuando el escrow está en disputa */}
        {isDisputed && isDisputeResolver && !actionDone && (
          <div className="detail-actions resolve-dispute-section">
            <div className="action-block">
              <div className="action-step-header">
                <span className="action-step-num">⚖</span>
                <span className="detail-section-label">{d.resolveDisputeTitle}</span>
              </div>
              <p className="action-warn">{d.resolveDisputeWarn}</p>

              {!showResolveForm ? (
                <button
                  className="btn-action-resolve"
                  onClick={() => setShowResolveForm(true)}
                  disabled={loading}
                >
                  {d.resolveDisputeBtn}
                </button>
              ) : (
                <div className="resolve-form">
                  <div className="resolve-balance-info">
                    <span>{d.balanceToDistribute}</span>
                    <strong>{currentBalance} {escrow.trustline?.symbol ?? 'USDC'}</strong>
                  </div>
                  <p className="resolve-hint">{d.distributeHint}</p>

                  <div className="distributions-list">
                    {distributions.map((dist, index) => (
                      <div key={index} className="distribution-row">
                        <div className="distribution-input-group">
                          <input
                            type="text"
                            className="distribution-address"
                            value={dist.address}
                            onChange={e => updateDistributionAddress(index, e.target.value)}
                            placeholder={d.addressPlaceholder}
                            disabled={loading}
                          />
                          <input
                            type="number"
                            className="distribution-amount"
                            value={dist.amount}
                            onChange={e => updateDistributionAmount(index, e.target.value)}
                            placeholder={d.amountPlaceholder}
                            min="0.01"
                            step="0.01"
                            disabled={loading}
                          />
                          <span className="fund-sym">{escrow.trustline?.symbol ?? 'USDC'}</span>
                        </div>
                        {distributions.length > 2 && (
                          <button
                            className="btn-remove-distribution"
                            onClick={() => removeDistribution(index)}
                            disabled={loading}
                            title={d.removeDistribution}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <button
                    className="btn-add-distribution"
                    onClick={addDistribution}
                    disabled={loading}
                  >
                    + {d.addRecipient}
                  </button>

                  <div className="distribution-total">
                    <span>{d.totalDistributed}</span>
                    <strong className={balanceMatches ? 'total-ok' : 'total-error'}>
                      {totalDistributed.toFixed(2)} {escrow.trustline?.symbol ?? 'USDC'}
                    </strong>
                    {!balanceMatches && currentBalance > 0 && (
                      <span className="total-error-msg">
                        {d.totalMustEqual} {currentBalance} {escrow.trustline?.symbol ?? 'USDC'}
                      </span>
                    )}
                  </div>

                  <div className="dispute-form-actions">
                    <button
                      className="btn-modal-ghost"
                      onClick={() => setShowResolveForm(false)}
                      disabled={loading}
                    >
                      {d.cancel}
                    </button>
                    <button
                      className="btn-action-resolve"
                      onClick={handleResolveDispute}
                      disabled={loading || !balanceMatches || validDistributionsCount === 0}
                    >
                      {loading ? <><span className="spinner" /> {d.signing}</> : d.confirmResolveBtn}
                    </button>
                  </div>
                </div>
              )}
            </div>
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
