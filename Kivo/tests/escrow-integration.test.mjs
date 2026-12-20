import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const docPath = fileURLToPath(new URL('../../docs/escrow-integration.md', import.meta.url))
const doc = readFileSync(docPath, 'utf8')

test('documenta los IDs de contrato de testnet', () => {
  assert.match(doc, /CB5FLCYCMXNRYLUB6XPPK6QWPPGWLTCTNFJNKISLP2GD5XZHVVK4LB5N/)
  assert.match(doc, /CBTQDCRSUSUEUK2GPAWDY3F5CT6WBNT6Z5JW73E7ICYCEL55767WWGJX/)
})

test('documenta el hash WASM verificado', () => {
  assert.match(doc, /71f5c9d26141fa518c9012c2fb33e640b9df2fef13c9c90370883228acfe394c/)
})

test('documenta el link a la auditoría', () => {
  assert.match(doc, /runtimeverification\.com\/public-report\/trustless-work/)
  assert.match(doc, /Audit%20Report\.pdf/)
})

test('documenta la tabla de payload y roles single-release', () => {
  assert.match(doc, /## Payload → roles \(single-release, V1\)/)
  for (const key of [
    'approver',
    'serviceProvider',
    'platformAddress',
    'releaseSigner',
    'disputeResolver',
    'receiver',
  ]) {
    assert.match(doc, new RegExp(`\\\`${key}\\\``))
  }
})

test('documenta riesgos y decisiones de árbitro, fee e hitos', () => {
  assert.match(doc, /### Árbitro/)
  assert.match(doc, /### Fee de plataforma/)
  assert.match(doc, /### Hitos/)
  assert.match(doc, /0\.3%/)
  assert.match(doc, /milestoneIndex: '0'/)
})
