import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './styles/globals.css'

// iOS Safari full-height fix: set --app-height from actual window.innerHeight
const applyHeight = () => {
  document.documentElement.style.setProperty('--app-height', window.innerHeight + 'px')
}
applyHeight()
window.addEventListener('resize', applyHeight)
window.addEventListener('orientationchange', () => setTimeout(applyHeight, 100))

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

if ('serviceWorker' in navigator && !import.meta.env.VITE_CAPACITOR) {
  window.addEventListener('load', () => {
    const swPath = import.meta.env.PROD ? '/Lucent/sw.js' : '/sw.js'
    navigator.serviceWorker.register(swPath).catch(() => {})
  })
}
