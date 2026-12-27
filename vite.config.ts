import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command, mode }) => {
  const target = process.env.VERCEL_ENV
  if (command === 'build' && (target === 'production' || target === 'preview')) {
    const env = loadEnv(mode, process.cwd())
    const expected = target === 'production' ? 'production' : 'staging'
    if (env.VITE_APP_MODE !== expected) {
      throw new Error(`Deployment Vercel ${target} memerlukan VITE_APP_MODE=${expected}.`)
    }
    if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(env.VITE_SUPABASE_URL || '') ||
      !/^sb_publishable_\S+$/.test(env.VITE_SUPABASE_PUBLISHABLE_KEY || '')) {
      throw new Error(`Konfigurasi Supabase publik untuk Vercel ${target} belum lengkap.`)
    }
  }
  return { plugins: [react()], server: { port: 5173, strictPort: true } }
})
