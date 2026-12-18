import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { NetworkProvider } from './context/NetworkContext'
import { TrustlessWorkProvider } from './provider/TrustlessWorkProvider'
import { AcceslyProvider } from 'accesly'
import { WalletProvider } from './context/WalletContext'
import { LanguageProvider } from './context/LanguageContext'
import './index.css'
import App from './App.jsx'
import { BuyPage } from './pages/BuyPage.jsx'
import { ReceiptPage } from './pages/ReceiptPage.jsx'

// Routing por query params (sin router):
//   ?seller=...  → página de compra de una oferta (QR / deep link)
//   ?r=...       → recibo compartible público
const params = new URLSearchParams(window.location.search)
const isBuyPage = params.has('seller')
const isReceipt = params.has('r')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <NetworkProvider>
      <TrustlessWorkProvider>
        <AcceslyProvider
          appId={import.meta.env.VITE_ACCESLY_APP_ID}
          network="testnet"
          theme="dark"
        >
          {/* WalletProvider debe estar dentro de AcceslyProvider para usar useAccesly */}
          <WalletProvider>
            <LanguageProvider>
              {isBuyPage ? <BuyPage /> : isReceipt ? <ReceiptPage /> : <App />}
            </LanguageProvider>
          </WalletProvider>
        </AcceslyProvider>
      </TrustlessWorkProvider>
    </NetworkProvider>
  </StrictMode>,
)

// PWA: registro del service worker solo en build de producción
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // registro fallido: la app sigue funcionando como web normal
    })
  })
}
