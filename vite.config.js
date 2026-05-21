import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const REPO_NAME = 'Lucent'
const isCapacitor = process.env.VITE_CAPACITOR === 'true'

export default defineConfig({
  plugins: [react()],
  base: isCapacitor ? './' : (process.env.NODE_ENV === 'production' ? `/${REPO_NAME}/` : '/'),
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
})
