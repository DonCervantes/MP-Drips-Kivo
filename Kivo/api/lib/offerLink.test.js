import { describe, expect, it, beforeAll } from 'vitest'
import {
  buildDeepBuyUrl,
  decodeOfferToken,
  renderInvalidLinkHtml,
  renderOfferOgHtml,
  sellerAlias,
} from './offerLink.js'
// El token lo genera la MISMA librería que usa el navegador, así el test
// valida la compatibilidad firma frontend ↔ verificación BFF.
import { buildShortOfferUrl, encodeOfferLink } from '../../src/lib/offerLink.js'

const OFFER = {
  seller: 'GSELLAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALLER',
  amount: '150.50',
  title: 'Bolsa de café orgánico 1 kg',
  desc: 'Café de altura ☕',
  resolver: 'GKEEPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEPER',
  inspectionDays: 7,
  lang: 'es',
}

let token = ''

beforeAll(async () => {
  token = await encodeOfferLink(OFFER)
})

describe('verificación server-side del token firmado', () => {
  it('acepta el token generado en el navegador', () => {
    const decoded = decodeOfferToken(token)
    expect(decoded.ok).toBe(true)
    expect(decoded.offer.seller).toBe(OFFER.seller)
    expect(decoded.offer.amount).toBe(150.5)
    expect(decoded.offer.title).toBe(OFFER.title)
    expect(decoded.offer.desc).toBe(OFFER.desc)
    expect(decoded.offer.inspectionDays).toBe(7)
  })

  it('rechaza tokens alterados (monto cambiado, firma inventada)', () => {
    const [payload, signature] = token.split('.')
    expect(decodeOfferToken(`${payload}.${'0'.repeat(64)}`).reason).toBe('invalid-signature')

    const tampered = `${payload.slice(0, -3)}AAA.${signature}`
    expect(decodeOfferToken(tampered).reason).toBe('invalid-signature')
  })

  it('rechaza tokens malformados', () => {
    expect(decodeOfferToken('').reason).toBe('malformed-token')
    expect(decodeOfferToken('nodot').reason).toBe('malformed-token')
    expect(decodeOfferToken('a.b').reason).toBe('malformed-token')
  })

  it('rechaza un secreto distinto al usado para firmar', () => {
    expect(decodeOfferToken(token, 'otro-secreto').reason).toBe('invalid-signature')
  })
})

describe('html Open Graph', () => {
  it('incluye título, monto, alias del vendedor y el sello de escrow', () => {
    const offer = decodeOfferToken(token).offer
    const shortUrl = buildShortOfferUrl(token, 'https://kivo.app')
    const html = renderOfferOgHtml({ offer, shortUrl, origin: 'https://kivo.app' })

    expect(html).toContain('property="og:title"')
    expect(html).toContain('Bolsa de café orgánico 1 kg · 150.50 USDC')
    expect(html).toContain('Vendedor GSELL…LLER')
    expect(html).toContain('Protegido con escrow')
    expect(html).toContain(`property="og:url" content="${shortUrl}"`)
    expect(html).toContain('name="twitter:card"')
    expect(html).toContain('name="twitter:image"')
    // redirect inmediato al link profundo para humanos
    expect(html).toContain('http-equiv="refresh"')
    expect(html).toContain('window.location.replace(')
  })

  it('escapa contenido peligroso en los tags', () => {
    const hostile = decodeOfferToken(token)
    hostile.offer = { ...hostile.offer, title: '<script>alert(1)</script>' }
    const html = renderOfferOgHtml({
      offer: hostile.offer,
      shortUrl: 'https://kivo.app/o/x.y',
      origin: 'https://kivo.app',
    })
    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('construye el link profundo con todos los parámetros de la oferta', () => {
    const offer = decodeOfferToken(token).offer
    const url = new URL(buildDeepBuyUrl(offer, 'https://kivo.app'))
    expect(url.pathname).toBe('/buy')
    expect(url.searchParams.get('seller')).toBe(OFFER.seller)
    expect(url.searchParams.get('amount')).toBe('150.5')
    expect(url.searchParams.get('title')).toBe(OFFER.title)
    expect(url.searchParams.get('inspection')).toBe('7')
    expect(url.searchParams.get('lang')).toBe('es')
  })

  it('acorta el alias del vendedor y renderiza el html de error', () => {
    expect(sellerAlias(OFFER.seller)).toBe('GSELL…LLER')
    expect(sellerAlias('')).toBe('—')
    const html = renderInvalidLinkHtml('https://kivo.app')
    expect(html).toContain('Enlace inválido o alterado')
    expect(html).toContain('https://kivo.app')
  })
})
