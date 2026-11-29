import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './styles/base.css'
import './styles/app.css'
import { initTheme } from './lib/theme'
import { initUiMode } from './lib/uiMode'
import App from './App'

initTheme()
initUiMode()

// O app usa rotas com hash (#/...). Um endereço como /configuracoes/conta,
// digitado sem o "#", é convertido para a rota equivalente.
if (window.location.pathname !== '/' && !window.location.hash) {
  window.history.replaceState(null, '', `/#${window.location.pathname}${window.location.search}`)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
