import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'logo.png',
        'splash.png',
        'apple-touch-icon.png',
        'icon-192.png',
        'icon-512.png',
        'icon-any-192.png',
        'icon-any-512.png',
      ],
      workbox: {
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,woff2,webp,png}'],
      },
      manifest: {
        name: 'WCAMBIOS — Panel Admin',
        short_name: 'WCAMBIOS Admin',
        description: 'Panel administrativo de tasas, Binance P2P, publicidad y utilidades.',
        // Sobrescribe el valor por defecto de vite-plugin-pwa (#42b883) para omitir theme_color en manifest.webmanifest
        // y evitar que Android WebAPK congele la barra inferior en un solo color
        theme_color: undefined,
        background_color: '#040d3a',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: '/icon-any-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-any-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  optimizeDeps: {
    exclude: ['@wcambios/ui', '@wcambios/domain'],
  },
  server: {
    host: true,
    port: 5174,
    strictPort: true,
    fs: {
      allow: ['../..'],
    },
    proxy: {
      '/api': { target: 'http://127.0.0.1:8787', changeOrigin: true },
      '/health': { target: 'http://127.0.0.1:8787', changeOrigin: true },
    },
  },
});
