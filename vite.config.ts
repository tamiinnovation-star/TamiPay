import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['Apple-touch-icon(1).png'],
      manifest: {
        name: 'TamiPay Smart Digital Wallet',
        short_name: 'TamiPay',
        description: 'Smart Wallet for Everyday Payments',
        theme_color: '#087443',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/Apple-touch-icon(1).png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/Apple-touch-icon(1).png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      }
    })
  ]
})
