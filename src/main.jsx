import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import useStore from './store/useStore.js'
import { initNative } from './services/native.js'
import './styles/globals.css'

initNative(useStore.getState().settings).catch(() => {})

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

if ('serviceWorker' in navigator && !import.meta.env.VITE_CAPACITOR) {
  window.addEventListener('load', () => {
    const swPath = import.meta.env.PROD ? '/Lucent/sw.js' : '/sw.js'
    navigator.serviceWorker.register(swPath).catch(() => {})
    // Auto-reload when a new SW takes control — ensures standalone app always
    // gets the latest version without the user having to force-close and reopen.
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      window.location.reload()
    })
  })
}
