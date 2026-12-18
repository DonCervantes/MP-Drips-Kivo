/**
 * Recibo compartible de un escrow.
 *
 * El recibo se serializa en un parámetro `r` (base64url de JSON) para que
 * la URL sea corta y escaneable por QR, sin depender de backend.
 */

const RECEIPT_KEYS = ['cid', 't', 'd', 'a', 's', 'b', 'st', 'at']

/** Construye el payload mínimo del recibo a partir de un escrow */
export function receiptPayloadFromEscrow(escrow) {
  const amount = escrow?.amount
  return {
    cid: escrow?.contractId ?? '',
    t: String(escrow?.title ?? '').slice(0, 80),
    d: String(escrow?.description ?? '').slice(0, 200),
    a: amount === undefined ? '' : String(amount),
    s: escrow?.roles?.serviceProvider ?? '',
    b: escrow?.roles?.approver ?? '',
    st: escrow?.flags?.released ? 'released' : escrow?.flags?.resolved ? 'resolved' : 'active',
    at: escrow?.createdAt?._seconds ? String(escrow.createdAt._seconds) : '',
  }
}

function base64UrlEncode(str) {
  const bytes = new TextEncoder().encode(str)
  let bin = ''
  bytes.forEach(b => { bin += String.fromCharCode(b) })
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlDecode(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64)
  const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

/** Serializa el payload y devuelve el parámetro `r` de la URL */
export function encodeReceipt(payload) {
  const clean = {}
  RECEIPT_KEYS.forEach(k => { if (payload?.[k]) clean[k] = payload[k] })
  return base64UrlEncode(JSON.stringify(clean))
}

/** Deserializa el parámetro `r`; devuelve null si es inválido */
export function decodeReceipt(param) {
  if (!param) return null
  try {
    const obj = JSON.parse(base64UrlDecode(param))
    if (!obj || typeof obj !== 'object') return null
    return obj
  } catch {
    return null
  }
}

/** URL pública del recibo (misma base que las ofertas) */
export function buildReceiptUrl(payload, base) {
  const origin = base || import.meta.env.VITE_APP_URL || window.location.origin
  return `${origin.replace(/\/$/, '')}/?r=${encodeReceipt(payload)}`
}
