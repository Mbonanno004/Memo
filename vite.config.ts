import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import vercel from './vercel.json' with { type: 'json' }

// Browser tests run under the same rules as the real site, plus the stand-in server.
const headers = Object.fromEntries(
  vercel.headers[0].headers.map(({ key, value }) => [key, value.replace("connect-src 'self'", "connect-src 'self' http://localhost:4174")]),
)

export default defineConfig({
  preview: { headers },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icons/*'],
      manifest: {
        name: 'Memo',
        short_name: 'Memo',
        description: 'Tasks, built around a semester of classes.',
        start_url: '/',
        display: 'standalone',
        background_color: '#f3f4f6',
        theme_color: '#f3f4f6',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts', 'supabase/**/*.test.ts'],
  },
})
