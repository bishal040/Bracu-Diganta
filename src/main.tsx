import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Redirect apex bracudiganta.com -> www.bracudiganta.com safely (with loop protection
// in case GitHub Pages edge still redirects www -> apex until org Pages setting is updated)
if (typeof window !== 'undefined' && window.location.hostname === 'bracudiganta.com') {
  const guardKey = 'diganta_www_redirect_checked';
  if (!sessionStorage.getItem(guardKey)) {
    sessionStorage.setItem(guardKey, '1');
    const targetUrl = `https://www.bracudiganta.com${window.location.pathname}${window.location.search}${window.location.hash}`;
    fetch('https://www.bracudiganta.com/robots.txt', { method: 'HEAD', cache: 'no-store' })
      .then((res) => {
        if (res.ok && new URL(res.url).hostname === 'www.bracudiganta.com') {
          window.location.replace(targetUrl);
        }
      })
      .catch(() => undefined);
  }
}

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
