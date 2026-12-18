import { decodeOfferToken, renderInvalidLinkHtml, renderOfferOgHtml } from './lib/offerLink.js'

/**
 * BFF de links cortos (#155): `GET /api/offer?id=<token>`.
 *
 * Vercel reescribe `/o/:id` → `/api/offer?id=:id` (Kivo/vercel.json) para que
 * los crawlers de WhatsApp / Telegram / X lean los tags Open Graph mientras
 * las personas son redirigidas al flujo de compra.
 */
export default async function handler(req, res) {
  const host = req.headers && req.headers.host
  const proto = (req.headers && req.headers['x-forwarded-proto']) || 'https'
  const origin = process.env.VITE_APP_URL || (host ? `${proto}://${host}` : 'https://kivo.app')

  const token = req.query && req.query.id

  if (!token) {
    res.statusCode = 400
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    return res.end(renderInvalidLinkHtml(origin))
  }

  const decoded = decodeOfferToken(token)

  if (!decoded.ok) {
    res.statusCode = decoded.reason === 'invalid-signature' ? 403 : 400
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    return res.end(renderInvalidLinkHtml(origin))
  }

  const shortUrl = `${String(origin).replace(/\/$/, '')}/o/${token}`
  res.statusCode = 200
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, max-age=60')
  return res.end(renderOfferOgHtml({ offer: decoded.offer, shortUrl, origin }))
}
