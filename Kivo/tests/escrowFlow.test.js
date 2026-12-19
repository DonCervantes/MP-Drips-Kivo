import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { after, before, test } from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { StrKey } from '@stellar/stellar-sdk'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'

const resolver = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 1))
const seller = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 2))
const buyer = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 3))
let server
let useEscrowFlow
let BuyPage
let calls

before(async () => {
  globalThis.__escrowTest = { walletAddress: buyer }
  server = await createServer({
    configFile: false,
    envFile: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    ssr: { noExternal: ['@trustless-work/escrow', 'accesly'] },
    define: { 'import.meta.env.VITE_KIVO_DISPUTE_RESOLVER': JSON.stringify(resolver) },
    plugins: [react(), {
      name: 'escrow-test-boundaries',
      enforce: 'pre',
      resolveId(id) {
        if (id.endsWith('/context/WalletContext')) return '\0test:wallet'
        if (id.endsWith('/context/NetworkContext')) return '\0test:network'
        if (id.endsWith('/context/LanguageContext')) return '\0test:language'
        if (id === '@trustless-work/escrow/hooks') return '\0test:escrow'
        if (id === 'accesly') return '\0test:accesly'
      },
      load(id) {
        if (id === '\0test:wallet') return `export const useWallet = () => globalThis.__escrowTest`
        if (id === '\0test:network') return `export const useNetwork = () => ({ network: 'testnet' })`
        if (id === '\0test:language') return `
          export const useLanguage = () => ({
            t: { buy: { resolverLabel: 'Platform arbitrator', resolverConflict: 'Resolver conflict' } },
            setLang: () => {},
          })`
        if (id === '\0test:accesly') return `export const ConnectButton = () => null`
        if (id === '\0test:escrow') return `
          export const useInitializeEscrow = () => ({ deployEscrow: globalThis.__escrowTest.deployEscrow })
          export const useSendTransaction = () => ({ sendTransaction: globalThis.__escrowTest.sendTransaction })
          export const useFundEscrow = () => ({})
          export const useReleaseFunds = () => ({})
          export const useApproveMilestone = () => ({})`
      },
    }],
    server: { middlewareMode: true, watch: null, hmr: false },
  })
  ;({ useEscrowFlow } = await server.ssrLoadModule('/src/hooks/useEscrowFlow.js'))
  ;({ BuyPage } = await server.ssrLoadModule('/src/pages/BuyPage.jsx'))
})

after(async () => {
  await server?.close()
  delete globalThis.__escrowTest
  delete globalThis.window
})

function captureFlow() {
  calls = []
  Object.assign(globalThis.__escrowTest, {
    walletAddress: buyer,
    deployEscrow: async payload => {
      calls.push(['deploy', payload])
      return { unsignedTransaction: 'unsigned', status: 'SUCCESS' }
    },
    signTransaction: async () => {
      calls.push(['sign'])
      return { signedXdr: 'signed' }
    },
    sendTransaction: async () => {
      calls.push(['send'])
      return { contractId: 'contract', status: 'SUCCESS' }
    },
  })
  let flow
  function Harness() {
    // eslint-disable-next-line react-hooks/globals -- Capture the hook from this single test-only server render.
    flow = useEscrowFlow()
    return null
  }
  renderToStaticMarkup(React.createElement(Harness))
  return flow
}

for (const invalid of ['', 'bad-address', seller, buyer]) {
  test(`creation blocks invalid/conflicting resolver before any SDK or wallet call: ${invalid.slice(0, 8)}`, async () => {
    const flow = captureFlow()
    await assert.rejects(flow.createEscrow({ disputeResolver: invalid, serviceProvider: seller }, buyer))
    assert.deepEqual(calls, [])
  })
}

test('valid neutral resolver reaches the deployment payload and signing flow', async () => {
  const flow = captureFlow()
  await flow.createEscrow({ disputeResolver: resolver, serviceProvider: seller, amount: '1', platformFee: '1' }, buyer)
  assert.deepEqual(calls.map(call => call[0]), ['deploy', 'sign', 'send'])
  assert.equal(calls[0][1].roles.disputeResolver, resolver)
  assert.equal(calls[0][1].roles.approver, buyer)
  assert.equal(calls[0][1].roles.serviceProvider, seller)
})

test('purchase preview shows full configured resolver, ignoring an arbitrary URL resolver', () => {
  captureFlow()
  globalThis.window = { location: { search: `?seller=${seller}&resolver=attacker-controlled` } }
  const html = renderToStaticMarkup(React.createElement(BuyPage))
  assert.ok(html.includes('Platform arbitrator'))
  assert.ok(html.includes(resolver))
  assert.ok(!html.includes('attacker-controlled'))
  assert.ok(!html.includes('disabled=""'))
})

test('purchase preview blocks a seller matching the configured resolver', () => {
  captureFlow()
  globalThis.window = { location: { search: `?seller=${resolver}` } }
  const html = renderToStaticMarkup(React.createElement(BuyPage))
  assert.ok(html.includes('Resolver conflict'))
  assert.ok(html.includes('disabled=""'))
})

test('purchase preview blocks a connected buyer matching the configured resolver', () => {
  captureFlow()
  globalThis.__escrowTest.walletAddress = resolver
  globalThis.window = { location: { search: `?seller=${seller}` } }
  const html = renderToStaticMarkup(React.createElement(BuyPage))
  assert.ok(html.includes('Resolver conflict'))
  assert.ok(html.includes('disabled=""'))
})
