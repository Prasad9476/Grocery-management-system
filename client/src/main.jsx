import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

// Register the service worker for PWA / offline-first support. The virtual
// module is inlined by vite-plugin-pwa at build time (autoUpdate mode); in
// dev it enables the sw ready for iterative preview.
if (import.meta.env.PROD || import.meta.env.DEV) {
  import('virtual:pwa-register').then(({ registerSW }) => {
    registerSW({ immediate: true })
  })
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
