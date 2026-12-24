import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { startSync } from './lib/accounts'
// Self-hosted rather than loaded from a font CDN, which would send every
// visitor's IP to a third party — the landing page promises there's none.
import '@fontsource-variable/figtree'
import '@fontsource-variable/bricolage-grotesque/opsz.css'
import './index.css'

startSync()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
