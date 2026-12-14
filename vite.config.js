import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['mong192.png', 'mong512.png'],
      manifest: {
        name: 'Absensi Mongcafe',
        short_name: 'Absensi',
        description: 'Aplikasi Absensi Selfie Barista & Kitchen',
        theme_color: '#1c1917',
        background_color: '#f5f5f4',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          {
            src: '/mong192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/mong512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],
});