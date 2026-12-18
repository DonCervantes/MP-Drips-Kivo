/**
 * Links cortos con firma para compartir ofertas (#155).
 *
 * Ruta pública: `/o/:token`, donde `token = <base64url(payloadJSON)>.<hmac>`.
 *
 * - El payload compacto viaja en el propio link, así el BFF (api/offer.js)
 *   puede resolver la oferta sin base de datos y renderizar los tags de
 *   Open Graph que necesitan WhatsApp, Telegram y X.
 * - La firma HMAC-SHA256 (`VITE_OFFER_LINK_SECRET` en el frontend,
 *   `OFFER_LINK_SECRET` en el serverless) garantiza que un link alterado
 *   (monto o vendedor cambiados) se rechaza tanto en el BFF como en la
 *   página de compra.
 *
 * Nota de seguridad: firmar en el cliente expone el secreto en el bundle, así
 * que hoy el HMAC funciona como integridad + anti-tampering básico. docs/
 * SHORT_LINKS_OG.md documenta la migración a firmado 100% server-side.
 */

const DEFAULT_OFFER_SECRET = 'kivo-dev-offer-secret'

export function getOfferSecret() {
  return import.meta.env.VITE_OFFER_LINK_SECRET || DEFAULT_OFFER_SECRET
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

function bytesToBase64Url(bytes) {
  let binary = ''
  bytes.forEach(b => { binary += String.fromCharCode(b) })
  // base64 estándar → URL-safe (sin '+', '/' ni '=')
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlToBytes(str) {
  const normalized = str.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/** Objeto de oferta → payload compacto con claves cortas y orden estable. */
export function packOffer(offer = {}) {
  const packed = { s: String(offer.seller || '') }
  packed.a = Number(offer.amount)
  packed.t = String(offer.title || '')
  if (offer.desc)     packed.d = String(offer.desc)
  if (offer.resolver) packed.r = String(offer.resolver)
  if (offer.inspectionDays) packed.i = Number(offer.inspectionDays)
  if (offer.lang)     packed.l = String(offer.lang)
  return packed
}

/** Payload compacto → objeto de oferta legible. */
export function unpackOffer(packed = {}) {
  const offer = {
    seller:   String(packed.s || ''),
    amount:   Number(packed.a ?? 0),
    title:    String(packed.t || ''),
    desc:     packed.d ? String(packed.d) : '',
    resolver: packed.r ? String(packed.r) : '',
    inspectionDays: packed.i ? Number(packed.i) : undefined,
    lang:     packed.l ? String(packed.l) : '',
  }
  return offer
}

/** Serialización canónica: mismas claves, mismo orden, siempre. */
export function serializePackedOffer(packed) {
  return JSON.stringify(packed)
}

async function hmacHex(payloadString, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadString))
  return Array.from(new Uint8Array(signature))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
}

/** Valida campos mínimos de una oferta antes de firmarla. */
export function validateOffer(offer) {
  if (!offer || typeof offer !== 'object') return 'missing-offer'
  if (!/^G[0-9A-Z]{55}$/.test(String(offer.seller || ''))) return 'invalid-seller'
  if (!Number.isFinite(Number(offer.amount)) || Number(offer.amount) <= 0) return 'invalid-amount'
  if (!String(offer.title || '').trim()) return 'invalid-title'
  return null
}

/** Firma el payload y devuelve el token del link corto. */
export async function encodeOfferLink(offer) {
  const problem = validateOffer(offer)
  if (problem) {
    const err = new Error(`Oferta inválida: ${problem}`)
    err.code = problem
    throw err
  }
  const packed = packOffer(offer)
  const payload = serializePackedOffer(packed)
  const signature = await hmacHex(payload, getOfferSecret())
  return `${bytesToBase64Url(encoder.encode(payload))}.${signature}`
}

/** Verifica la firma y devuelve la oferta embebida, o el motivo del rechazo. */
export async function decodeOfferLink(token, secret = getOfferSecret()) {
  if (typeof token !== 'string' || !token.includes('.')) return { ok: false, reason: 'malformed-token' }
  const [payloadPart, signature] = token.split('.')
  if (!payloadPart || !signature) return { ok: false, reason: 'malformed-token' }
  if (!/^[0-9a-f]{64}$/.test(signature.toLowerCase())) return { ok: false, reason: 'malformed-token' }

  let payload
  try {
    payload = decoder.decode(base64UrlToBytes(payloadPart))
  } catch {
    return { ok: false, reason: 'malformed-token' }
  }

  const expected = await hmacHex(payload, secret)
  if (expected !== signature.toLowerCase()) return { ok: false, reason: 'invalid-signature' }

  let packed
  try {
    packed = JSON.parse(payload)
  } catch {
    return { ok: false, reason: 'malformed-token' }
  }

  const offer = unpackOffer(packed)
  const problem = validateOffer(offer)
  if (problem) return { ok: false, reason: problem }
  return { ok: true, offer, token }
}

/** URL corta canonical: `<origin>/o/<token>`. */
export function buildShortOfferUrl(token, base) {
  const origin = base || import.meta.env.VITE_APP_URL || (typeof window !== 'undefined' ? window.location.origin : '')
  return `${String(origin).replace(/\/$/, '')}/o/${token}`
}

/** Link profundo de compra (POST-firma) que consume BuyPage. */
export function buildDeepBuyUrl(offer, base) {
  const origin = base || import.meta.env.VITE_APP_URL || (typeof window !== 'undefined' ? window.location.origin : '')
  const url = new URL('/buy', String(origin).replace(/\/$/, '') || 'https://kivo.app')
  url.searchParams.set('seller', offer.seller)
  url.searchParams.set('amount', String(offer.amount))
  url.searchParams.set('title', offer.title)
  if (offer.desc) url.searchParams.set('desc', offer.desc)
  if (offer.resolver) url.searchParams.set('resolver', offer.resolver)
  if (offer.inspectionDays) url.searchParams.set('inspection', String(offer.inspectionDays))
  if (offer.lang) url.searchParams.set('lang', offer.lang)
  return url.toString()
}

/** Mensaje prellenado para el botón "Compartir por WhatsApp". */
export function buildWhatsAppMessage(offer, shortUrl, template) {
  const text = template || 'Mira esta oferta protegida con escrow: {title} · {amount} USDC · {url}'
  return text
    .replace('{title}', offer.title)
    .replace('{amount}', String(offer.amount))
    .replace('{url}', shortUrl)
}

/** `https://wa.me/?text=...` con el mensaje prellenado. */
export function buildWhatsAppUrl(message) {
  return `https://wa.me/?text=${encodeURIComponent(message)}`
}
