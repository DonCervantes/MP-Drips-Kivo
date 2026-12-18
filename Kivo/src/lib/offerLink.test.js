import { describe, expect, it } from 'vitest'
import {
  buildDeepBuyUrl,
  buildShortOfferUrl,
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  decodeOfferLink,
  encodeOfferLink,
  packOffer,
  unpackOffer,
  validateOffer,
} from './offerLink'

const OFFER = {
  seller: 'GSELLAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALLER',
  amount: '150.50',
  title: 'Bolsa de café orgánico 1 kg',
  desc: 'Café de altura, tostión media ☕',
  resolver: 'GKEEPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEPER',
  inspectionDays: 7,
  lang: 'es',
}

describe('payload compacto', () => {
  it('empaca y desempaca conservando los datos (incluye unicode)', async () => {
    const packed = packOffer(OFFER)
    expect(Object.keys(packed)).toEqual(['s', 'a', 't', 'd', 'r', 'i', 'l'])
    const offer = unpackOffer(packed)
    expect(offer.seller).toBe(OFFER.seller)
    expect(offer.amount).toBe(150.5)
    expect(offer.title).toBe(OFFER.title)
    expect(offer.desc).toBe(OFFER.desc)
    expect(offer.resolver).toBe(OFFER.resolver)
    expect(offer.inspectionDays).toBe(7)
    expect(offer.lang).toBe('es')
  })

  it('omite los campos opcionales vacíos', () => {
    const packed = packOffer({ seller: OFFER.seller, amount: 10, title: 'x' })
    expect(packed).toEqual({ s: OFFER.seller, a: 10, t: 'x' })
    expect(unpackOffer(packed).desc).toBe('')
  })
})

describe('validación de oferta', () => {
  it('rechaza vendedor inválido, monto inválido y título vacío', () => {
    expect(validateOffer(OFFER)).toBeNull()
    expect(validateOffer({ ...OFFER, seller: 'no-es-stellar' })).toBe('invalid-seller')
    expect(validateOffer({ ...OFFER, amount: 0 })).toBe('invalid-amount')
    expect(validateOffer({ ...OFFER, title: '   ' })).toBe('invalid-title')
    expect(validateOffer(null)).toBe('missing-offer')
  })
})

describe('token firmado', () => {
  it('genera un token base64url + hmac y lo verifica', async () => {
    const token = await encodeOfferLink(OFFER)
    const [payload] = token.split('.')
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[0-9a-f]{64}$/)
    // charset URL-safe: sin '+', '/' ni '='
    expect(payload).not.toMatch(/[+/=]/)

    const decoded = await decodeOfferLink(token)
    expect(decoded.ok).toBe(true)
    expect(decoded.offer.title).toBe(OFFER.title)
    expect(decoded.offer.amount).toBe(150.5)
    expect(decoded.offer.desc).toBe(OFFER.desc)
    expect(decoded.offer.inspectionDays).toBe(7)
  })

  it('rechaza un token con la firma alterada o el monto cambiado', async () => {
    const token = await encodeOfferLink(OFFER)
    const [payload, signature] = token.split('.')

    const badSignature = await decodeOfferLink(`${payload}.${'0'.repeat(64)}`)
    expect(badSignature).toEqual({ ok: false, reason: 'invalid-signature' })

    // monto manipulado dentro del payload: la firma deja de cuadrar
    const rawJson = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
    rawJson.a = 999999
    const forged = btoa(JSON.stringify(rawJson))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(await decodeOfferLink(`${forged}.${signature}`))
      .toEqual({ ok: false, reason: 'invalid-signature' })
  })

  it('rechaza tokens malformados y ofertas inválidas embebidas', async () => {
    expect(await decodeOfferLink('')).toEqual({ ok: false, reason: 'malformed-token' })
    expect(await decodeOfferLink('sin-punto')).toEqual({ ok: false, reason: 'malformed-token' })
    expect(await decodeOfferLink('abc.def')).toEqual({ ok: false, reason: 'malformed-token' })
  })

  it('rechaza el token si el secreto no coincide', async () => {
    const token = await encodeOfferLink(OFFER)
    const decoded = await decodeOfferLink(token, 'otro-secreto')
    expect(decoded.ok).toBe(false)
    expect(decoded.reason).toBe('invalid-signature')
  })

  it('falla el encode cuando la oferta es inválida', async () => {
    await expect(encodeOfferLink({ seller: 'x', amount: 1, title: 'y' })).rejects.toThrow('invalid-seller')
  })
})

describe('urls de compartir', () => {
  it('construye la url corta /o/:token', () => {
    expect(buildShortOfferUrl('abc.def', 'https://kivo.app/')).toBe('https://kivo.app/o/abc.def')
    expect(buildShortOfferUrl('abc.def', 'https://kivo.app')).toBe('https://kivo.app/o/abc.def')
  })

  it('construye el link profundo de compra con todos los parámetros', () => {
    const url = new URL(buildDeepBuyUrl(unpackOffer(packOffer(OFFER)), 'https://kivo.app'))
    expect(url.pathname).toBe('/buy')
    expect(url.searchParams.get('seller')).toBe(OFFER.seller)
    expect(url.searchParams.get('amount')).toBe('150.5')
    expect(url.searchParams.get('title')).toBe(OFFER.title)
    expect(url.searchParams.get('desc')).toBe(OFFER.desc)
    expect(url.searchParams.get('resolver')).toBe(OFFER.resolver)
    expect(url.searchParams.get('inspection')).toBe('7')
    expect(url.searchParams.get('lang')).toBe('es')
  })

  it('prellena el mensaje y la url de WhatsApp', () => {
    const shortUrl = buildShortOfferUrl('tok.sig', 'https://kivo.app')
    const message = buildWhatsAppMessage(
      { title: 'Café 1 kg', amount: 150.5 },
      shortUrl,
      'Compra "{title}" por {amount} USDC con escrow: {url}',
    )
    expect(message).toBe('Compra "Café 1 kg" por 150.5 USDC con escrow: https://kivo.app/o/tok.sig')
    expect(buildWhatsAppUrl(message))
      .toBe(`https://wa.me/?text=${encodeURIComponent(message)}`)
  })
})
