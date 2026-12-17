import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Seamlessly upgrade legacy HashRouter URLs (e.g. /#/portal, /#/careers) to clean indexable paths
if (typeof window !== 'undefined' && window.location.hash.startsWith('#/')) {
  const cleanTarget = window.location.hash.slice(1);
  window.history.replaceState(null, '', cleanTarget);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
