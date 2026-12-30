import { createHash } from 'node:crypto'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const REPO_NAME = 'Lucent'
const isCapacitor = process.env.VITE_CAPACITOR === 'true'

// Lista miejsc, z którymi aplikacja może się łączyć. Wszystko inne blokuje przeglądarka,
// więc nawet podmieniona biblioteka nie wyśle danych gdzie indziej.
function contentSecurityPolicy(supabaseUrl) {
  const supabase = supabaseUrl ? new URL(supabaseUrl).origin : ''
  const policy = (scripts, dev) => [
    "default-src 'self'",
    `script-src 'self' ${scripts} 'wasm-unsafe-eval'`,
    "worker-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    ['connect-src', "'self'", supabase, !isCapacitor && 'https://generativelanguage.googleapis.com', dev && 'ws:'].filter(Boolean).join(' '),
    `img-src 'self' data: blob:${isCapacitor ? '' : ' https://*.googleusercontent.com'}`,
    "font-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')

  return {
    name: 'content-security-policy',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const dev = Boolean(ctx.server)
        const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
          .map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)
        // Starsze WebView na Androidzie: Capacitor wstawia swój skrypt do strony, stąd unsafe-inline
        const scripts = dev || isCapacitor ? "'unsafe-inline'" : hashes.join(' ')
        return html.replace('%CSP%', policy(scripts, dev))
      },
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), contentSecurityPolicy(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL)],
  base: isCapacitor ? '/' : (process.env.NODE_ENV === 'production' ? `/${REPO_NAME}/` : '/'),
  server: {
    port: 3000,
    host: true,
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'supabase':     ['@supabase/supabase-js'],
          'charts':       ['recharts'],
          'motion':       ['framer-motion'],
        },
      },
    },
  },
}))
