import test from 'node:test'
import assert from 'node:assert/strict'
import {
  generateKeyPairSync,
  sign,
  verify,
} from 'node:crypto'
import {
  serializeOffer,
  verifySignedOffer,
} from './signedOffer.js'

const now = 1_700_000_000_000
const { privateKey, publicKey } = generateKeyPairSync('ed25519')

async function signPayload(payload) {
  const message = new TextEncoder().encode(
    `Stellar Signed Message:\n${payload}`,
  )
  const hash = new Uint8Array(await awaitHash(message))
  return sign(null, hash, privateKey).toString('base64')
}

function awaitHash(message) {
  return globalThis.crypto.subtle.digest('SHA-256', message)
}

function verifier() {
  return {
    isValidPublicKey: () => true,
    verifySignature: (_seller, hash, signature) =>
      verify(null, hash, publicKey, signature),
  }
}

test('accepts a valid signed offer', async () => {
  const offer = {
    seller: 'seller',
    amount: '15.00',
    fee: '1',
    resolver: 'resolver',
    expiresAt: 1_700_000_100,
    nonce: '123e4567-e89b-42d3-a456-426614174000',
  }
  const payload = serializeOffer(offer)
  const signature = await signPayload(payload)

  const result = await verifySignedOffer(
    payload,
    signature,
    verifier(),
    now,
  )

  assert.deepEqual(result, offer)
})

test('rejects an altered amount', async () => {
  const offer = {
    seller: 'seller',
    amount: '15.00',
    fee: '1',
    resolver: 'resolver',
    expiresAt: 1_700_000_100,
    nonce: '123e4567-e89b-42d3-a456-426614174000',
  }
  const signature = await signPayload(serializeOffer(offer))
  const altered = serializeOffer({ ...offer, amount: '16.00' })

  await assert.rejects(
    verifySignedOffer(altered, signature, verifier(), now),
    /Invalid or expired offer/,
  )
})

test('rejects an expired offer', async () => {
  const offer = {
    seller: 'seller',
    amount: '15.00',
    fee: '1',
    resolver: 'resolver',
    expiresAt: 1_699_999_999,
    nonce: '123e4567-e89b-42d3-a456-426614174000',
  }
  const payload = serializeOffer(offer)
  const signature = await signPayload(payload)

  await assert.rejects(
    verifySignedOffer(payload, signature, verifier(), now),
    /Invalid or expired offer/,
  )
})
