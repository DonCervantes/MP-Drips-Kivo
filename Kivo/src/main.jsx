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
import { OfferShortLinkPage } from './pages/OfferShortLinkPage.jsx'

// Routing client-side sin librerías externas:
//   /buy?seller=…  → página de compra clásica
//   /o/:token      → link corto firmado (#155), verificado antes de comprar
//   cualquier otra → landing
const pathname = window.location.pathname
const shortLinkToken = pathname.startsWith('/o/') ? pathname.slice(3) : null
const isBuyPage = !shortLinkToken && new URLSearchParams(window.location.search).has('seller')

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
              {shortLinkToken
                ? <OfferShortLinkPage token={shortLinkToken} />
                : (isBuyPage ? <BuyPage /> : <App />)}
            </LanguageProvider>
          </WalletProvider>
        </AcceslyProvider>
      </TrustlessWorkProvider>
    </NetworkProvider>
  </StrictMode>,
)
