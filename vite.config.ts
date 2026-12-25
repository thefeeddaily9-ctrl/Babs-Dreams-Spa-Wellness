import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({command}) => {
  const isBuild = command === 'build';
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'favicon-16x16.png',
          'favicon-32x32.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'offline.html',
        ],
        devOptions: {
          enabled: false,
          type: 'module',
          suppressWarnings: true,
        },
        manifest: {
          id: '/',
          name: "Bab's Dreams Spa & Wellness",
          short_name: "Bab's Dreams",
          description: "Bab's Dreams — 24/7 spa and wellness care in Bole Atlas, Addis Ababa, Ethiopia.",
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          theme_color: '#1E4228',
          background_color: '#F5F1E7',
          lang: 'en',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          globPatterns: isBuild ? ['**/*.{js,css,html,ico,svg,woff2}'] : [],
          globIgnores: ['**/assets/aistudio/**', '**/offline.html'],
          navigateFallback: isBuild ? '/index.html' : null,
          navigateFallbackDenylist: [/^\/api\//, /^\/__\//, /^\/offline\.html$/],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          runtimeCaching: [
            // PRIVACY SAFEGUARD: NEVER cache Firestore, Firebase Auth, Cloud Storage, Functions, or API calls
            {
              urlPattern: /^https:\/\/(firestore|firebase|firebaseio|identitytoolkit|securetoken|firebasestorage|cloudfunctions)\.googleapis\.com\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^\/api\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'google-fonts-stylesheets',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-webfonts',
                expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: ({request, url}) =>
                request.destination === 'image' &&
                !url.pathname.includes('proof') &&
                !url.hostname.includes('firebasestorage'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'public-images',
                expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 14 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      target: 'es2020',
      rollupOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                priority: 40,
                test: /node_modules\/(react|react-dom|scheduler|react-router|react-router-dom)\//,
              },
              {
                name: 'vendor-firebase',
                priority: 30,
                test: /node_modules\/(firebase|@firebase)\//,
              },
              {
                name: 'vendor-motion',
                priority: 25,
                test: /node_modules\/(framer-motion|motion-dom|motion-utils)\//,
              },
              {
                name: 'vendor-maps',
                priority: 22,
                test: /node_modules\/(@vis\.gl\/react-google-maps)\//,
              },
              {
                name: 'vendor-i18n',
                priority: 22,
                test: /node_modules\/(i18next|react-i18next)\//,
              },
              {
                name: 'vendor-xlsx',
                priority: 20,
                test: /node_modules\/xlsx\//,
              },
              {
                name: 'vendor-charts',
                priority: 20,
                test: /node_modules\/(recharts|recharts-scale|d3-[^/]+|victory-vendor)\//,
              },
            ],
          },
        },
      },
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
