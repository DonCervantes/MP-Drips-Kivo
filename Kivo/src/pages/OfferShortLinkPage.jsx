import { useEffect, useState } from 'react'
import { decodeOfferLink } from '../lib/offerLink'
import { useLanguage } from '../context/LanguageContext'
import { BuyPage } from './BuyPage'

/**
 * Resuelve un link corto `/o/:token` (#155).
 *
 * 1. Verifica la firma HMAC del token embebido en el link.
 * 2. Si la firma es válida renderiza el flujo de compra con la oferta resuelta.
 * 3. Si el token fue alterado o está malformado, muestra un error claro en
 *    lugar de dejar pasar una oferta manipulada.
 */
export function OfferShortLinkPage({ token }) {
  const { t } = useLanguage()
  const b = t.buy
  const [state, setState] = useState({ status: 'loading' })

  useEffect(() => {
    let alive = true
    decodeOfferLink(token)
      .then(result => {
        if (!alive) return
        if (result.ok) setState({ status: 'ready', offer: result.offer })
        else setState({ status: 'invalid', reason: result.reason })
      })
      .catch(() => alive && setState({ status: 'invalid', reason: 'unexpected' }))
    return () => { alive = false }
  }, [token])

  if (state.status === 'ready') return <BuyPage offer={state.offer} />

  return (
    <div className="app">
      <div className="buy-container">
        <div className="buy-card">
          <span className="modal-tag">{b.invalidLinkTag}</span>
          <h2 className="buy-title">{b.invalidLinkTitle}</h2>
          <p className="buy-desc">{b.invalidLinkBody}</p>
          <div className="buy-flow-info">
            <div className="flow-step"><span className="flow-n">1</span> {b.invalidLinkStep1}</div>
            <div className="flow-step"><span className="flow-n">2</span> {b.invalidLinkStep2}</div>
          </div>
          <a className="btn-primary buy-btn" href="/">{b.invalidLinkHome}</a>
        </div>
      </div>
    </div>
  )
}
