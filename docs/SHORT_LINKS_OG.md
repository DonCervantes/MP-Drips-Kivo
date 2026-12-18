# Links cortos con preview Open Graph para WhatsApp (issue #155)

## Diseño

- **Ruta corta:** `/o/:token`, con `token = <base64url(payloadJSON)>.<hmac-sha256>`.
  El payload compacto (`{s, a, t, d, r, i, l}`) viaja en el propio link, así el BFF
  resuelve la oferta sin base de datos.
- **Firma:** HMAC-SHA256 del payload crudo.
  - Frontend (`Kivo/src/lib/offerLink.js`): WebCrypto (`crypto.subtle`), secreto
    `VITE_OFFER_LINK_SECRET`.
  - BFF (`Kivo/api/lib/offerLink.js`): `node:crypto` con comparación
    `timingSafeEqual`, secreto `OFFER_LINK_SECRET` (acepta `VITE_OFFER_LINK_SECRET`).
  - Ambos lados firman/verifican exactamente los mismos bytes, por eso el token
    generado en el navegador es válido en el serverless y viceversa.
- **BFF:** `GET /api/offer?id=:token` (`Kivo/api/offer.js`).
  - Token válido → `200 text/html` con tags Open Graph + Twitter Card y redirect
    (meta refresh + `window.location.replace`) al link profundo `/buy?seller=…`.
  - Token alterado → `403`; token malformado/oferta inválida → `400`.
- **Rewrite:** `Kivo/vercel.json` mapea `/o/:id` → `/api/offer?id=:id` antes del
  catch-all del SPA. Los crawlers leen el HTML del serverless; las personas caen
  en el flujo de compra.
- **SPA:** `src/main.jsx` detecta `/o/:token` y renderiza
  `src/pages/OfferShortLinkPage.jsx`, que verifica la firma en el cliente
  (`decodeOfferLink`) antes de montar `BuyPage` con la oferta resuelta. Un token
  alterado muestra la pantalla "Enlace inválido o alterado". El link largo
  `/buy?seller=…` sigue funcionando.
- **Compartir por WhatsApp:** el modal del vendedor (`CreateOfferModal`) genera el
  link corto firmado (QR + copiar) y agrega el botón "Compartir por WhatsApp"
  (`https://wa.me/?text=…`) con el mensaje prellenado
  `t.offer.whatsappMsg` (`{title} · {amount} USDC · {url}`).

## Open Graph

El HTML del BFF incluye: `og:type=product`, `og:site_name=Kivo`,
`og:title = "<oferta> · <monto> USDC"`, `og:description` con la descripción, el
alias corto del vendedor (`GSELL…LLER`) y el sello **"Protegido con escrow en
Stellar"**, `og:url` canónico al link corto, `og:image` (env `OG_IMAGE_URL`,
fallback `${origin}/og-offer.png`) y las equivalentes `twitter:*` con
`twitter:card=summary_large_image`. Todo el contenido dinámico se escapa
(`escapeHtml`/`escapeAttr`) para evitar inyección en los tags.

### Cómo verificar la preview

1. `VITE_APP_URL` debe apuntar al dominio público desplegado (HTTPS), porque los
   crawlers de WhatsApp no siguen meta refresh de localhost.
2. Publicar un `og-offer.png` (1200×630) o definir `OG_IMAGE_URL`; WhatsApp,
   Telegram y X ignoran imágenes SVG y exigen HTTPS.
3. Meta Sharing Debugger: <https://developers.facebook.com/tools/debug/> → pegar
   `https://<dominio>/o/<token>` → "Scrape again" y confirmar título, descripción
   e imagen.
4. Telegram: pegar el link en un chat y confirmar la tarjeta con imagen.
   X: usar el Card Validator o publicar el link y confirmar el `summary_large_image`.
5. Prueba de integridad: editar un carácter del payload del token → el BFF
   responde 403 y la SPA muestra "Enlace inválido o alterado".

## Variables de entorno

```env
VITE_OFFER_LINK_SECRET=   # secreto HMAC en el frontend
OFFER_LINK_SECRET=         # mismo valor en el serverless (BFF)
VITE_APP_URL=              # dominio público (para construir /o/ y /buy)
OG_IMAGE_URL=              # imagen 1200x630 para la preview
```

## Limitación conocida y siguiente paso

Firmar en el navegador implica que el secreto vive en el bundle: hoy el HMAC
funciona como control de integridad y anti-tampering del link (cualquier cambio
de monto o vendedor invalida la firma en el BFF y en la compra), pero no como
secreto de plataforma. El paso siguiente es emitir los tokens desde un endpoint
del BFF (`POST /api/offer` con el secreto solo server-side) y dejar el frontend
como consumidor de `/o/:token`.

## Tests

`npm test` (vitest, node):

- `Kivo/src/lib/offerLink.test.js` — pack/unpack (unicode incluido), validación
  de seller/amount/title, token `base64url + hmac` con charset URL-safe, roundtrip
  decode, rechazo de firma/imagen alteradas (monto cambiado a 999999), tokens
  malformados, secreto distinto, encode de oferta inválida, y builders de url
  corta, link profundo y mensaje/URL de WhatsApp.
- `Kivo/api/lib/offerLink.test.js` — compatibilidad cruzada navegador↔BFF: el
  token generado por `src/lib/offerLink.js` verifica con `node:crypto`
  (`timingSafeEqual`); rechazo de alteraciones y secretos; el HTML OG contiene
  título con monto, alias del vendedor, "Protegido con escrow", `og:url`,
  `twitter:*`, redirect al deep link; escape de `<script>`; deep link con todos
  los query params; alias del vendedor y HTML de error.
