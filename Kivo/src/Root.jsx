import { lazy, StrictMode, Suspense } from 'react'
import { NetworkProvider } from './context/NetworkContext'
import { TrustlessWorkProvider } from './provider/TrustlessWorkProvider'
import { AcceslyGateway } from './provider/AcceslyGateway'
import { WalletProvider } from './context/WalletContext'
import { LanguageProvider } from './context/LanguageContext'
import App from './App.jsx'

const BuyPage = lazy(() => import('./pages/BuyPage').then(module => ({ default: module.BuyPage })))

const isBuyPage = new URLSearchParams(window.location.search).has('seller')

export default function Root() {
  return (
    <StrictMode>
      <NetworkProvider>
        <TrustlessWorkProvider>
          <AcceslyGateway>
            <WalletProvider>
              <LanguageProvider>
                <Suspense fallback={<div className="app-loading">Cargando…</div>}>
                  {isBuyPage ? <BuyPage /> : <App />}
                </Suspense>
              </LanguageProvider>
            </WalletProvider>
          </AcceslyGateway>
        </TrustlessWorkProvider>
      </NetworkProvider>
    </StrictMode>
  )
}
