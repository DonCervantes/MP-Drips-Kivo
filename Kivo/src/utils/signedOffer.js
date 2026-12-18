export const OFFER_TTL_SECONDS = 24 * 60 * 60

const SIGNED_MESSAGE_PREFIX = 'Stellar Signed Message:\n'
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function serializeOffer(offer) {
  return JSON.stringify({
    seller: offer.seller,
    amount: offer.amount,
    fee: offer.fee,
    resolver: offer.resolver,
    expiresAt: offer.expiresAt,
    nonce: offer.nonce,
  })
}

function decodeSignature(signature) {
  if (typeof signature !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(signature)) {
    throw new Error('Invalid offer')
  }

  const decoded = atob(signature)
  const bytes = Uint8Array.from(decoded, char => char.charCodeAt(0))
  if (bytes.length !== 64) throw new Error('Invalid offer')
  return bytes
}

function validateOffer(offer, nowSeconds, isValidPublicKey) {
  if (
    typeof offer?.seller !== 'string' ||
    !isValidPublicKey(offer.seller) ||
    typeof offer.amount !== 'string' ||
    !/^(?:0|[1-9]\d*)\.\d{2}$/.test(offer.amount) ||
    !Number.isSafeInteger(Number(offer.amount.replace('.', ''))) ||
    Number(offer.amount) <= 0 ||
    offer.fee !== '1' ||
    typeof offer.resolver !== 'string' ||
    !isValidPublicKey(offer.resolver) ||
    !Number.isSafeInteger(offer.expiresAt) ||
    offer.expiresAt <= nowSeconds ||
    offer.expiresAt > nowSeconds + OFFER_TTL_SECONDS ||
    typeof offer.nonce !== 'string' ||
    !UUID_PATTERN.test(offer.nonce)
  ) {
    throw new Error('Invalid or expired offer')
  }
}

export async function verifySignedOffer(
  payload,
  signature,
  { isValidPublicKey, verifySignature },
  now = Date.now(),
) {
  if (
    typeof payload !== 'string' ||
    !payload ||
    typeof signature !== 'string' ||
    !signature
  ) {
    throw new Error('Invalid or expired offer')
  }

  let offer
  try {
    offer = JSON.parse(payload)
  } catch {
    throw new Error('Invalid or expired offer')
  }

  if (
    !offer ||
    typeof offer !== 'object' ||
    Array.isArray(offer) ||
    serializeOffer(offer) !== payload
  ) {
    throw new Error('Invalid or expired offer')
  }

  validateOffer(offer, Math.floor(now / 1000), isValidPublicKey)

  const message = new TextEncoder().encode(`${SIGNED_MESSAGE_PREFIX}${payload}`)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', message))
  const signatureBytes = decodeSignature(signature)

  if (!verifySignature(offer.seller, hash, signatureBytes)) {
    throw new Error('Invalid or expired offer')
  }

  return offer
}
