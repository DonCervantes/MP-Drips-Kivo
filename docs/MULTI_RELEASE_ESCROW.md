# Escrow multi-release por hitos (issue #156)

Retoma la intención de #11 / PR #28, pero contra el **contrato multi-release
real** de Trustless Work en lugar de descripciones sueltas.

## Contrato

`deployEscrow(payload, 'multi-release')` con `InitializeMultiReleaseEscrowPayload`:

- El payload **no** lleva `amount` global ni el rol `receiver`: cada hito define
  su `amount` y su `receiver` (`MultiReleaseMilestonePayload`).
- `approveMilestone({contractId, milestoneIndex, approver}, 'multi-release')`
  aprueba un hito puntual.
- `releaseFunds({contractId, releaseSigner, milestoneIndex}, 'multi-release')`
  libera únicamente el monto de ese hito.
- Los hitos exponen `flags` (`approved`, `released`, `disputed`) por hito, con
  lo que el indexer permite reconstruir el estado de cada etapa.

Todo el armado y la validación del payload están en
`Kivo/src/lib/multiRelease.js` (funciones puras, sin React).

## UI

- **Crear (`EscrowModal`)**: selector "Pago único / Pago por hitos". En modo
  hitos aparece un editor con N filas (descripción + monto), botones para
  agregar/quitar hitos y un indicador `suma de hitos / total`. El submit queda
  deshabilitado hasta que `validateMilestoneRows(rows, amount)` valida:
  - al menos un hito;
  - descripción obligatoria y monto > 0 por hito;
  - **la suma de los hitos debe ser exactamente el monto total** (tolerancia de
    medio centavo de USDC).
  El título del modal refleja el contrato activo (`TrustlessWork · Multi-Release`).
- **Detalle (`EscrowDetailModal`)**: para escrows multi-release se muestra una
  línea de tiempo de hitos con número, descripción, monto y estado
  (`Pendiente / Aprobado / Liberado / En disputa`) más una barra de avance con
  monto liberado vs total y conteo de hitos liberados. Las acciones de aprobar
  y liberar indican explícitamente el hito y el monto que van a afectar
  (`"Vas a aprobar el hito 2 por 150 USDC."`). Los escrows single-release
  conservan el flujo previo.

## Hook

`useEscrowFlow` ahora acepta `formData.releaseType` (`single-release` |
`multi-release`) y `formData.milestones` (filas del editor):

- `createEscrow` arma el payload multi-release con `buildMultiReleasePayload`
  o el payload single-release existente, y llama a `deployEscrow(payload, tipo)`.
- `fundEscrow`, `approveMilestone` y `releaseFunds` reciben el tipo de
  contrato y el `milestoneIndex` correspondiente, así el approve/release
  hito por hito usa el payload correcto.

## Tests

`Kivo/src/lib/multiRelease.test.js` — 19 casos ejecutados con `npm test`
(vitest):

- editor: normalización de filas, suma con redondeo a centavos;
- validación: suma de hitos = monto total (299/301 rechazados, tolerancia
  0.0049 ok y 0.01 no), hitos sin descripción, montos inválidos, total inválido;
- payload multi-release: shape exacto (sin `amount` global, roles sin
  `receiver`, hitos con `amount` + `receiver`, trustline, platformFee),
  receiver explícito vs fallback al vendedor, error `sum-mismatch`, fallback
  del `platformAddress`;
- estados por hito: derivación desde `flags` y `status` (released / approved /
  disputed / pending), avance de fondos (monto liberado, pendiente, conteo,
  porcentaje, `allReleased`), primer hito pendiente;
- acciones por rol: comprador aprueba el siguiente hito pendiente, libera el
  hito aprobado, avanza hito por hito hasta agotarlos, fondeo parcial solo
  ofrece fondear, el vendedor no aprueba ni libera y un hito en disputa no se
  aprueba ni libera.

## Notas operativas

- El flujo de compras desde links de oferta (`BuyPage`) sigue creando escrows
  single-release: los servicios por etapas se crean desde el modal directo,
  donde vive el editor de hitos.
- El drawer ya distinguía `Multi-Release` en la columna tipo y cuenta los
  hitos por escrow; con este cambio esos hitos tienen monto y estado real.
