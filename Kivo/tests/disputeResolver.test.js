import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { test } from 'node:test'
import { StrKey } from '@stellar/stellar-sdk'
import { disputeResolverError } from '../src/utils/disputeResolver.js'

const resolver = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 1))
const seller = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 2))
const buyer = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 3))

test('accepts a valid neutral arbitrator', () => {
  assert.equal(disputeResolverError(resolver, seller, buyer), null)
})

for (const missing of ['', undefined, null]) {
  test(`blocks missing arbitrator: ${missing}`, () => {
    assert.equal(disputeResolverError(missing, seller, buyer), 'resolverMissing')
  })
}

for (const invalid of ['not-an-address', 'G'.repeat(56), ` ${resolver}`, `${resolver} `, resolver.toLowerCase(), StrKey.encodeEd25519SecretSeed(Buffer.alloc(32, 4)), 123]) {
  test(`blocks malformed arbitrator: ${String(invalid).slice(0, 12)}`, () => {
    assert.equal(disputeResolverError(invalid, seller, buyer), 'resolverInvalid')
  })
}

test('blocks the seller from arbitrating', () => {
  assert.equal(disputeResolverError(seller, seller, buyer), 'resolverConflict')
})

test('blocks the buyer/approver from arbitrating', () => {
  assert.equal(disputeResolverError(buyer, seller, buyer), 'resolverConflict')
})

test('blocks an arbitrator holding both party roles', () => {
  assert.equal(disputeResolverError(resolver, resolver, resolver), 'resolverConflict')
})

test('checks the seller before a wallet connects, then checks the connected buyer', () => {
  assert.equal(disputeResolverError(resolver, seller, ''), null)
  assert.equal(disputeResolverError(resolver, seller, resolver), 'resolverConflict')
})
