/**
 * Lado servidor (BFF) de los links cortos de oferta (#155).
 *
 * `GET /o/:token` se reescribe a `/api/offer?id=:token` (ver Kivo/vercel.json),
 * este módulo verifica la misma firma HMAC-SHA256 que genera el frontend en
 * src/lib/offerLink.js y renderiza el HTML con tags de Open Graph que leen
 * los crawlers de WhatsApp, Telegram y X.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

const DEFAULT_OFFER_SECRET = 'kivo-dev-offer-secret'

export function getServerOfferSecret() {
  return process.env.OFFER_LINK_SECRET || process.env.VITE_OFFER_LINK_SECRET || DEFAULT_OFFER_SECRET
}

function base64UrlToUtf8(str) {
  const normalized = str.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
  return Buffer.from(padded, 'base64').toString('utf8')
}

function hmacHex(payloadString, secret) {
  return createHmac('sha256', secret).update(payloadString, 'utf8').digest('hex')
}

function safeEqualHex(a, b) {
  const left = Buffer.from(String(a), 'utf8')
  const right = Buffer.from(String(b), 'utf8')
  return left.length === right.length && timingSafeEqual(left, right)
}

function unpackOffer(packed) {
  return {
    seller:   String(packed?.s || ''),
    amount:   Number(packed?.a ?? 0),
    title:    String(packed?.t || ''),
    desc:     packed?.d ? String(packed.d) : '',
    resolver: packed?.r ? String(packed.r) : '',
    inspectionDays: packed?.i ? Number(packed.i) : undefined,
    lang:     packed?.l ? String(packed.l) : '',
  }
}

export function validateOffer(offer) {
  if (!offer || typeof offer !== 'object') return 'missing-offer'
  if (!/^G[0-9A-Z]{55}$/.test(String(offer.seller || ''))) return 'invalid-seller'
  if (!Number.isFinite(Number(offer.amount)) || Number(offer.amount) <= 0) return 'invalid-amount'
  if (!String(offer.title || '').trim()) return 'invalid-title'
  return null
}

/**
 * Verifica un token `/o/:token`. La firma se calcula sobre el payload crudo
 * (el JSON exacto que viaja en el link), así que coincide byte a byte con la
 * firma generada en el navegador.
 */
export function decodeOfferToken(token, secret = getServerOfferSecret()) {
  if (typeof token !== 'string' || !token.includes('.')) return { ok: false, reason: 'malformed-token' }
  const [payloadPart, signature] = token.split('.')
  if (!payloadPart || !signature) return { ok: false, reason: 'malformed-token' }
  if (!/^[0-9a-f]{64}$/.test(signature.toLowerCase())) return { ok: false, reason: 'malformed-token' }

  let payload
  try {
    payload = base64UrlToUtf8(payloadPart)
  } catch {
    return { ok: false, reason: 'malformed-token' }
  }

  const expected = hmacHex(payload, secret)
  if (!safeEqualHex(expected, signature.toLowerCase())) {
    return { ok: false, reason: 'invalid-signature' }
  }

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

/** Alias corto del vendedor para la preview (`GABCD…WXYZ`). */
export function sellerAlias(seller) {
  const addr = String(seller || '')
  if (addr.length < 12) return addr || '—'
  return `${addr.slice(0, 5)}…${addr.slice(-4)}`
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, '&#96;')
}

/** Link profundo de compra que abre la app con la oferta ya resuelta. */
export function buildDeepBuyUrl(offer, origin) {
  const url = new URL('/buy', origin)
  url.searchParams.set('seller', offer.seller)
  url.searchParams.set('amount', String(offer.amount))
  url.searchParams.set('title', offer.title)
  if (offer.desc) url.searchParams.set('desc', offer.desc)
  if (offer.resolver) url.searchParams.set('resolver', offer.resolver)
  if (offer.inspectionDays) url.searchParams.set('inspection', String(offer.inspectionDays))
  if (offer.lang) url.searchParams.set('lang', offer.lang)
  return url.toString()
}

/**
 * HTML con Open Graph dinámico: título, monto, alias del vendedor y el sello
 * "Protegido con escrow". Los crawlers leen estos tags; las personas reciben
 * un redirect inmediato al link profundo de compra.
 */
export function renderOfferOgHtml({ offer, shortUrl, origin }) {
  const deepUrl = buildDeepBuyUrl(offer, origin)
  const ogImage = process.env.OG_IMAGE_URL || `${origin}/og-offer.png`
  const amount = Number(offer.amount).toFixed(2)
  const title = `${offer.title} · ${amount} USDC`
  const description = offer.desc
    ? `${offer.desc} · Vendedor ${sellerAlias(offer.seller)} · Protegido con escrow en Stellar.`
    : `Oferta de ${sellerAlias(offer.seller)} · Protegido con escrow en Stellar.`

  return `<!doctype html>
<html lang="${escapeAttr(offer.lang || 'es')}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta property="og:type" content="product" />
<meta property="og:site_name" content="Kivo" />
<meta property="og:title" content="${escapeAttr(title)}" />
<meta property="og:description" content="${escapeAttr(description)}" />
<meta property="og:url" content="${escapeAttr(shortUrl)}" />
<meta property="og:image" content="${escapeAttr(ogImage)}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${escapeAttr(title)}" />
<meta name="twitter:description" content="${escapeAttr(description)}" />
<meta name="twitter:image" content="${escapeAttr(ogImage)}" />
<meta http-equiv="refresh" content="0; url=${escapeAttr(deepUrl)}" />
<link rel="canonical" href="${escapeAttr(shortUrl)}" />
</head>
<body>
<p>Abriendo la oferta protegida con escrow…</p>
<p><a href="${escapeAttr(deepUrl)}">${escapeHtml(title)}</a></p>
<script>window.location.replace(${JSON.stringify(deepUrl)});</script>
</body>
</html>`
}

/** HTML mínimo para links inválidos o alterados. */
export function renderInvalidLinkHtml(origin) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Enlace de oferta inválido · Kivo</title>
<meta name="viewport" content="width=device-width, initial-scale=1" />
</head>
<body>
<h1>Enlace inválido o alterado</h1>
<p>La firma de esta oferta no coincide. Pídele al vendedor un enlace nuevo.</p>
<p><a href="${escapeAttr(origin)}">Volver a Kivo</a></p>
</body>
</html>`
}
