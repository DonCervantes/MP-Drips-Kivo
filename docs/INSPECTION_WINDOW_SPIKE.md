# Spike — Ventana de inspección con liberación automática al vendedor (issue #153)

Fecha: implementación sobre `@trustless-work/escrow` **3.0.5** (el paquete instalado en `Kivo/package.json`).

## 1. Qué soporta Trustless Work hoy

Revisamos los tipos exportados por el SDK (`node_modules/@trustless-work/escrow/dist/index-*.d.ts`, `types/index.d.ts` y `hooks/index.d.ts`) y la respuesta del indexer:

| Necesidad del issue | Soporte nativo | Detalle |
|---|---|---|
| Deadline / expiración del escrow | ❌ No | No existe ningún campo `deadline`, `expiration` ni similar en `InitializeSingleReleaseEscrowPayload`, `UpdateSingleReleaseEscrowPayload`, `SingleReleaseEscrow` ni en `Flags`. Una búsqueda de `deadline|expir` sobre los `.d.ts` del SDK no devuelve resultados. |
| Roles configurables | ⚠️ Parcial | `Roles` es fijo: `approver`, `serviceProvider`, `platformAddress`, `releaseSigner`, `disputeResolver`, `receiver`. Se pueden asignar libremente (por ejemplo `approver = platformAddress`), pero no hay rol "auto-release". |
| Estado del hito con timestamp | ✅ Sí | El hook `useChangeMilestoneStatus` permite al `serviceProvider` cambiar `milestone.status` (texto libre) y adjuntar `newEvidence`. El indexer expone `milestones[].status` y `updatedAt` (`{_seconds, _nanoseconds}`). |
| Release condicionado | ⚠️ Parcial | `useReleaseFunds` exige firma del `releaseSigner` y, on-chain, el flag de hito aprobado (`useApproveMilestone` con el `approver`). No existe "release programado por tiempo". |
| Disputas | ✅ Sí | `useStartDispute` / `useResolveDispute` con `flags.disputed` visible en el indexer. |
| Estados observables | ✅ Sí | Status single-release: `working | pendingRelease | released | resolved | inDispute`. |

**Conclusión del spike:** no hay soporte nativo de countdown. La alternativa viable (documentada en la sección 3) es una **política de liberación basada en el timestamp de entrega** más un **keeper** que puede ejecutar `approve + release` cuando la ventana vence sin disputa.

## 2. Diseño implementado

Toda la aritmética y las reglas viven en `Kivo/src/lib/inspectionWindow.js` (funciones puras, cubiertas por `Kivo/src/lib/inspectionWindow.test.js`):

- `normalizeInspectionDays` — ventana configurable por oferta, acotada a 1–30 días, default 7.
- `encodeInspectionMetadata` / `parseInspectionDays` — como el payload de Trustless Work no tiene campo de metadata, la política viaja embebida en la `description` del escrow como `[inspection-window:7d]`, visible para ambas partes y sobrevive al indexer.
- `computeInspectionDeadline` / `getInspectionState` — countdown en ms con fases `awaiting-delivery | inspection | expired`.
- `formatCountdown` — texto legible (`3d 4h 12m`).
- `getDeliveredAtMs` — resuelve el timestamp de entrega desde el hito (`status: delivered` + `deliveredAt`), el escrow (`deliveredAt`) o el `updatedAt` del indexer.
- `getWalletCapabilities` / `getInspectionActions` — reglas de acción por rol y fase.

Flujo de producto:

1. **Crear oferta** (`CreateOfferModal`): campo "Ventana de inspección (días)" (1–30, default 7) que viaja en el link como `?inspection=7`.
2. **Comprar** (`BuyPage` → `useEscrowFlow.createEscrow`): el payload del escrow incluye el metadato `[inspection-window:Nd]` en la `description`, así el detalle lo puede leer cualquiera de las dos partes.
3. **Vendedor marca entregado**: nueva acción `markDelivered` en `useEscrowFlow` usando `useChangeMilestoneStatus` (`newStatus: 'delivered'`, evidencia opcional, firma del `serviceProvider`). El countdown arranca para ambos desde ese momento.
4. **Countdown visible**: `EscrowDetailModal` muestra la fase de la ventana (esperando entrega / tiempo restante / vencida / pausada por disputa) y se recalcula cada minuto.
5. **Liberación**:
   - Comprador (approver/releaseSigner): aprueba y libera cuando quiera (reclamo temprano) o al vencer la ventana.
   - Vendedor: no puede liberar por sí solo — el contrato exige aprobación previa; cuando su ventana vence sin disputa ve el mensaje "el comprador o el keeper de Kivo puede liberar los fondos".
   - Keeper de la plataforma: cuando `platformAddress` (env `VITE_KIVO_PLATFORM_ADDRESS`) es también la wallet conectada, la UI le habilita aprobar y liberar solo cuando la ventana venció sin disputa. Esta es la "política automática" recomendada: si Kivo fija `approver` y `releaseSigner` a su dirección de plataforma en la creación del escrow, un job del keeper puede ejecutar `approveMilestone` + `releaseFunds` automáticamente al vencer la ventana.

## 3. Alternativa recomendada para el release 100% automático

1. Crear los escrow con `approver = releaseSigner = VITE_KIVO_PLATFORM_ADDRESS` (los roles del SDK lo permiten).
2. Correr un keeper (cron / Cloud Function) que consulte el indexer, detecte ventanas vencidas sin `flags.disputed` y firme `approveMilestone` + `releaseFunds` con la wallet de la plataforma.
3. En el contrato la aprobación sigue siendo explícita; la automatización queda del lado de Kivo y es auditable (cada release es una transacción firmada por la plataforma).

## 4. Tests

`Kivo/src/lib/inspectionWindow.test.js` (24 casos, `npm test`):

- normalización y rango de días (1–30) con fallbacks;
- codificación/decodificación del metadato `[inspection-window:Nd]`;
- countdown: deadline = entrega + N días, fases espera → inspección → vencida, resto decreciente hasta 0, ventana configurable (3 vs 7 días) y formato `3d 4h 12m`;
- detección de entrega (estados `delivered`/`entregado`, `deliveredAt`, `updatedAt._seconds`);
- reglas de liberación por rol: comprador aprueba/libera, keeper solo con ventana vencida, disputa congela todo, escrow liberado/resuelto sin acciones, vendedor nunca libera y recibe `needs-approval`.
