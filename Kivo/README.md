# Kivo — Escrow Descentralizado en Stellar

> Plataforma de pagos seguros con escrow on-chain sobre la red Stellar, con conversión fiat/crypto vía Etherfuse.

**Construido en StellarHack por el equipo:** Onii · Alfa · Daniel

---

## ¿Qué es Kivo?

Kivo es una dApp que permite a usuarios de Latinoamérica crear y gestionar **escrows descentralizados** sobre Stellar. Resuelve el problema de confianza en transacciones digitales al mantener los fondos bloqueados en un smart contract hasta que ambas partes confirman el cumplimiento del acuerdo.

---

## Funcionalidades implementadas

### Escrow on-chain (Trustless Work)
- Creación de escrows con monto, receptor y descripción directamente desde el navegador
- Visualización de todos los escrows activos del wallet conectado (drawer lateral)
- Detalle de cada escrow con estado, montos y partes involucradas
- Integración con el SDK `@trustless-work/escrow` en testnet y mainnet

### Onramp / Offramp (Etherfuse)
- **Onramp MXN → USDC**: el usuario transfiere pesos mexicanos vía SPEI y recibe USDC en su wallet Stellar
- **Offramp USDC → MXN**: el usuario quema USDC en Stellar y recibe pesos en su cuenta bancaria
- Cotización en tiempo real con expiración de 2 minutos
- Creación automática de trustline USDC si el wallet no la tiene
- Polling de estado de orden cada 3 segundos (persiste entre cierres del modal)
- Soporte de simulación fiat en ambiente de desarrollo (sandbox Etherfuse)

### Wallets soportados
- **Accesly** — wallet social, integración con `<ConnectButton />`
- **Freighter** — extensión de browser para Stellar

### Internacionalización
- Soporte completo para Español (MX), English (US) y Português (BR)
- Selector de idioma en la barra de navegación

### Red configurable
- Un único módulo (`src/config/network.js`) define Horizon, passphrase, issuer de USDC, Trustless Work, Accesly y Etherfuse por red
- Toggle Testnet / Mainnet en la navbar
- Mainnet permanece bloqueada con una explicación visible mientras falte cualquier dependencia de producción
- Ramp y BuyPage se cargan con `React.lazy`

---

## Stack tecnológico

| Capa | Tecnología |
|---|---|
| Frontend | React 19 + Vite |
| Blockchain | Stellar (`@stellar/stellar-sdk`) |
| Escrow SDK | `@trustless-work/escrow` v3 |
| Ramp | Etherfuse FX API (sandbox) |
| Wallet social | Accesly |
| Wallet browser | Freighter (`@stellar/freighter-api`) |
| QR | `qrcode.react` |

---

## Explorador de la red

Puedes verificar transacciones en Stellar Testnet aquí:

[https://stellar.expert/explorer/testnet](https://stellar.expert/explorer/testnet)

---

## Configuración

Copia `.env.example` y completa las variables:

```bash
cp .env.example .env
```

Las variables con sufijo `_MAINNET` son obligatorias para habilitar el toggle de Mainnet: Trustless Work, Accesly, la dirección de la plataforma Kivo y el endpoint, API key, customer ID y wallet ID de Etherfuse. Sin todas ellas, el toggle queda deshabilitado y la UI indica qué falta.

---

## Instalación y desarrollo

```bash
npm install
npm run dev
```

## Verificación

```bash
npm run lint
npm test
npm run build
npm audit --omit=dev --audit-level=high
```

---

## Licencia

[MIT](../LICENSE)

---

## Equipo

| Nombre | Rol |
|---|---|
| **Onii** | Fullstack / Integración Stellar & Etherfuse |
| **Alfa** | Fullstack / Smart Contracts & Escrow SDK |
| **Daniel** | Fullstack / UI/UX & Accesly |

---

## Hackathon

Proyecto desarrollado para **StellarHack 2026**.
