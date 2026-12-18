import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ETHERFUSE_SANDBOX_URL,
  isEtherfuseSandbox,
  resolveEtherfuseBaseUrl,
} from './etherfuseConfig.js'

test('requires an explicit Etherfuse environment', () => {
  assert.throws(
    () => resolveEtherfuseBaseUrl(undefined, undefined),
    /explicitly set/,
  )
})

test('uses the sandbox URL when sandbox is explicit', () => {
  assert.equal(
    resolveEtherfuseBaseUrl('sandbox', undefined),
    ETHERFUSE_SANDBOX_URL,
  )
})

test('requires a production URL in production', () => {
  assert.throws(
    () => resolveEtherfuseBaseUrl('production', undefined),
    /VITE_ETHERFUSE_BASE_URL/,
  )
  assert.equal(
    resolveEtherfuseBaseUrl('production', 'https://api.etherfuse.com'),
    'https://api.etherfuse.com',
  )
})

test('allows simulation only in sandbox on a local hostname', () => {
  assert.equal(isEtherfuseSandbox('sandbox', 'localhost'), true)
  assert.equal(isEtherfuseSandbox('sandbox', '127.0.0.1'), true)
  assert.equal(isEtherfuseSandbox('sandbox', '[::1]'), true)
  assert.equal(isEtherfuseSandbox('sandbox', 'preview.example.com'), false)
  assert.equal(isEtherfuseSandbox('production', 'localhost'), false)
})
