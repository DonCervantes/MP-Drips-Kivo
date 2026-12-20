# Evidencia de integración con Trustless Work — single-release

Estado verificado: 2026-12-20, sobre `main` (`a80330a`).
Reapertura de #46, #48, #53, #73 y #114. Cierre de #148.

## Alcance y versión

Kivo usa el SDK `@trustless-work/escrow` `^3.0.5` sobre la **API V1** de Trustless Work:

| Red | Base URL (SDK `development` / `mainNet`) | API key |
|---|---|---|
| Testnet | `https://dev.api.trustlesswork.com` | `VITE_TRUSTLESS_API_KEY` |
| Mainnet | `https://api.trustlesswork.com` | `VITE_TRUSTLESS_API_KEY_MAINNET` |

Solo se usa el tipo **single-release**. La integración vive en
`Kivo/src/hooks/useEscrowFlow.js` y `Kivo/src/provider/TrustlessWorkProvider.jsx`.

> Nota de versión: Trustless Work V2 (beta, solo testnet, sin auditoría externa)
> no es lo que usa Kivo. Este documento aplica a los contratos V1.

## IDs de contrato y hash WASM (testnet)

Contratos single-release de testnet publicados por Trustless Work en
`report/evidence-report.md` (rama `single-release-develop`). Ambos fueron
verificados en la red con la API de Stellar Expert el 2026-12-20.

| Flujo | Contract ID (testnet) | Hash WASM (on-chain) |
|---|---|---|
| Flujo principal (deploy → fund → approve → release) | `CB5FLCYCMXNRYLUB6XPPK6QWPPGWLTCTNFJNKISLP2GD5XZHVVK4LB5N` | `71f5c9d26141fa518c9012c2fb33e640b9df2fef13c9c90370883228acfe394c` |
| Flujo de disputa (dispute → resolve) | `CBTQDCRSUSUEUK2GPAWDY3F5CT6WBNT6Z5JW73E7ICYCEL55767WWGJX` | `71f5c9d26141fa518c9012c2fb33e640b9df2fef13c9c90370883228acfe394c` |

- Explorador (primer contrato):
  https://stellar.expert/explorer/testnet/contract/CB5FLCYCMXNRYLUB6XPPK6QWPPGWLTCTNFJNKISLP2GD5XZHVVK4LB5N
- Explorador (segundo contrato):
  https://stellar.expert/explorer/testnet/contract/CBTQDCRSUSUEUK2GPAWDY3F5CT6WBNT6Z5JW73E7ICYCEL55767WWGJX
- Verificación del hash: la API de Stellar Expert
  (`https://api.stellar.expert/explorer/testnet/contract/<CONTRACT_ID>`)
  devuelve `"wasm": "71f5c9d26141fa518c9012c2fb33e640b9df2fef13c9c90370883228acfe394c"`
  para los dos contratos. Es el mismo hash en ambos.
- Reporte de evidencia de Trustless Work:
  https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar/blob/single-release-develop/report/evidence-report.md

Cada escrow que se despliega desde la API V1 crea su propia instancia
`contractId` (se muestra en la app tras el deploy). Los IDs de la tabla son
instancias de testnet con el WASM indicado; no son el ID de la factory.

**Límite de la verificación:** se verificó el hash WASM en cadena. No se
recompiló el contrato desde el commit auditado para comparar bytes.

### Mainnet

No hay IDs de contrato mainnet publicados en la evidencia de Trustless Work.
La evidencia de este documento es solo de testnet. Cualquier uso en mainnet
debe verificarse por separado con los mismos pasos.

## Auditoría

| Campo | Valor |
|---|---|
| Auditor | Runtime Verification, Inc. |
| Fechas | 5 de agosto – 12 de septiembre de 2025 |
| Reporte público | https://runtimeverification.com/public-report/trustless-work |
| PDF | https://www.trustlesswork.com/20251107%20Trustless%20Work%20Audit%20Report.pdf |
| Alcance on-chain (single-release) | commit `5d4669d69ecdf1a8c788b5e644078f797f818850`, rama `develop` |
| Alcance on-chain (multi-release) | commit `68d9a9920a50a60223ec85c20400ee8af72d6e4e`, rama `multi-release-develop` |

El reporte incluye hallazgos críticos, altos e informativos sobre contratos
y backend. Kivo no usa código de backend de Trustless Work; usa la API pública.
Revisar el PDF antes de mover fondos reales a mainnet.

## Payload → roles (single-release, V1)

`deployEscrow(payload, 'single-release')` en `Kivo/src/hooks/useEscrowFlow.js`.

### Campos del payload

| Campo del payload | Valor en Kivo | Notas |
|---|---|---|
| `signer` | wallet conectada (`walletAddress`) | Firma el deploy. No es un rol del contrato. |
| `engagementId` | UUID aleatorio (`crypto.randomUUID`) | Identificador externo del escrow. |
| `title` | `form.title` | Texto. |
| `description` | `form.description` | Texto. |
| `amount` | `Number(form.amount)` | Monto total en USDC. |
| `platformFee` | `Number(form.platformFee)` (por defecto `1`) | Porcentaje, no basis points. |
| `roles` | ver tabla siguiente | Direcciones `G…`. |
| `milestones` | `[{ description: form.milestoneDesc || form.description }]` | Exactamente un hito en Kivo. |
| `trustline` | `{ symbol: 'USDC', address }` | Testnet: `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`. Mainnet: `GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN`. |

### Roles del contrato

| Rol (`roles.*`) | Qué hace en el contrato | Valor en Kivo | Acción desde Kivo |
|---|---|---|---|
| `approver` | Aprueba hitos. Puede abrir disputa. | `walletAddress` (comprador) | Fondea (cualquiera puede fondear) y llama `approveMilestone({ contractId, milestoneIndex: '0', approver })`. |
| `serviceProvider` | Actualiza estado/evidencia de hitos. Puede abrir disputa. | `form.serviceProvider` (vendedor) | Solo lectura en la UI. |
| `platformAddress` | Recibe el fee de plataforma. Puede actualizar el escrow antes de fondear. | `VITE_KIVO_PLATFORM_ADDRESS`, o `walletAddress` si la variable no está definida | Sin acción directa. |
| `releaseSigner` | Libera fondos cuando todos los hitos están aprobados. Puede abrir disputa. | `walletAddress` (mismo que `approver`) | Llama `releaseFunds({ contractId, releaseSigner })`. |
| `disputeResolver` | Resuelve disputas y redirige fondos. No puede abrir disputa. | `form.disputeResolver` (árbitro) | Sin UI de disputa todavía. |
| `receiver` | Recibe el pago al liberar. | `form.receiver || form.serviceProvider` | Sin acción directa. |

Flujo single-release en Kivo:

1. Deploy (`deployEscrow`).
2. Fondear (`fundEscrow`): `{ contractId, amount, signer }`.
3. Aprobar hito 0 (`approveMilestone`): solo `approver`.
4. Liberar (`releaseFunds`): solo `releaseSigner`, con todos los hitos aprobados.

## Riesgos y decisiones

### Árbitro (`disputeResolver`)

- Decisión: el formulario exige `disputeResolver` y lo guarda en el contrato.
- Riesgo: el árbitro puede resolver una disputa y redirigir fondos. Es un poder
  alto. Si el árbitro es la misma dirección que la plataforma o el vendedor,
  se concentra el control.
- Riesgo: no hay UI para abrir (`dispute_escrow`) ni resolver disputas. Si hay
  un conflicto, hay que hacerlo fuera de Kivo (API/CLI) con la wallet del rol.
- Mitigación actual: ninguna validación de que el árbitro sea distinto de las
  otras partes. No hay lista de árbitros permitidos.

### Fee de plataforma (`platformFee`)

- Decisión: valor por defecto `1` (1%). La UI muestra la insignia fija `1%`.
- Contrato: el fee de plataforma es un porcentaje; Trustless Work cobra 0.3%
  aparte. La suma de fee de plataforma + 0.3% no puede pasar de 100%.
  El fee de plataforma no puede pasar de 99%.
- El fee de plataforma va a `platformAddress`. El monto restante va a `receiver`.
- Riesgo: si `VITE_KIVO_PLATFORM_ADDRESS` no está definida, `platformAddress`
  toma `walletAddress` (el comprador). El fee de plataforma se paga al
  comprador en ese caso.
- Riesgo: el campo del formulario `platformFee` existe pero no se muestra como
  entrada editable; la UI siempre muestra `1%`. Si se cambia por código sin
  cambiar la UI, la UI queda desactualizada.

### Hitos (`milestones`)

- Decisión: un solo hito por escrow (`milestoneIndex: '0'`), con la descripción
  del hito o, si falta, la descripción del escrow.
- Contrato: single-release libera el monto total cuando **todos** los hitos
  están aprobados. El contrato admite hasta 50 hitos.
- Riesgo: no se usa `change_milestone_status` (el vendedor no marca progreso ni
  evidencia). El comprador aprueba directamente el hito 0.
- Riesgo: no hay flujo multi-release ni hitos con montos separados.
- Riesgo: el contrato no permite desaprobar un hito y no permite actualizar
  propiedades después de que un hito está aprobado.

### Concentración de roles

- Decisión: `approver`, `releaseSigner` y `signer` son la misma dirección
  (`walletAddress`). `receiver` cae a `serviceProvider` si el formulario no
  define `receiver`.
- Riesgo: el comprador controla la aprobación y la liberación. El vendedor no
  puede liberar fondos por sí mismo. Es simple, pero concentra autoridad.
- Riesgo: no se usa `disputeResolver` en el flujo normal; queda como autoridad
  de resolución sin interfaz.

### Otros riesgos técnicos

- La API key de Trustless Work (`VITE_TRUSTLESS_*`) se expone en el bundle del
  navegador porque es una variable `VITE_*`. La autorización real está en la
  firma de la wallet, pero la API key debe tratarse como pública.
- El `contractId` se toma de `txResult` después del deploy. Si el indexador
  tarda, puede llegar `null`; la UI muestra el estado pendiente.
- La lista de escrows depende del indexador de Trustless Work y de que la
  wallet aparezca como `signer` o `serviceProvider`.

## Referencias

- SDK: `@trustless-work/escrow` `3.0.5` (`development` = `https://dev.api.trustlesswork.com`).
- Documentación de roles:
  https://docs.trustlesswork.com/trustless-work/introduction/technology-overview/roles-in-trustless-work
- Payload de deploy (V1):
  https://docs.trustlesswork.com/trustless-work/api-rest/deploy/initialize-escrow
- Referencia del contrato single-release:
  https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar/blob/single-release-develop/docs/CONTRACT_REFERENCE.md
- Evidencia de fees y flujo en testnet:
  https://github.com/Trustless-Work/trustlesswork-smart-contract-stellar/blob/single-release-develop/report/evidence-report.md
