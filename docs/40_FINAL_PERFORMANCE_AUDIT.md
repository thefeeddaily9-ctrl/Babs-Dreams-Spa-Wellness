# Bab's Dreams — Final Performance & PWA Audit

## Production Build Measurements (`npm run build` / Vite v8.4.5)
Measured directly from the production build output (built in **2.20s**, 2,851 modules transformed):

| Asset / Chunk | Raw Size | Gzip Size | Loaded On Initial Homepage? |
| :--- | :---: | :---: | :---: |
| `dist/index.html` | 2.67 kB | 0.97 kB | Yes |
| `dist/registerSW.js` | 0.13 kB | — | Yes |
| `dist/manifest.webmanifest` | 0.57 kB | — | Yes |
| `dist/assets/index-*.css` | 117.94 kB | 20.18 kB | Yes |
| `dist/assets/index-*.js` (app shell + eager `HomePage`) | 389.24 kB | 109.44 kB | Yes |
| `dist/assets/vendor-react-*.js` | 470.00 kB | 142.74 kB | Yes (modulepreload) |
| `dist/assets/vendor-motion-*.js` | 155.57 kB | 54.59 kB | Yes (modulepreload) |
| `dist/assets/vendor-firebase-*.js` | 638.27 kB | 192.51 kB | Yes (modulepreload) |
| `dist/assets/GlassMotion-*.js` | 163.83 kB | 49.04 kB | Yes (modulepreload) |
| `dist/assets/UiPrimitives-*.js` | 9.33 kB | 2.58 kB | Yes (modulepreload) |
| `dist/assets/vendor-charts-*.js` (`recharts` / `d3-*`) | **462.57 kB** | **130.72 kB** | **No (Admin lazy only)** |
| `dist/assets/vendor-xlsx-*.js` (`xlsx`) | **278.42 kB** | **92.83 kB** | **No (Admin lazy only)** |
| `dist/assets/ReceptionPages-*.js` | 309.07 kB | 62.23 kB | No (lazy) |
| `dist/assets/AdminOverviewAndAnalytics-*.js` | 74.93 kB | 14.17 kB | No (lazy) |
| `dist/assets/AdminOperationsAndCms-*.js` | 59.72 kB | 10.58 kB | No (lazy) |
| `dist/assets/AdminFinanceAndLedgerPages-*.js` | 34.57 kB | 7.15 kB | No (lazy) |
| `dist/assets/EditorialPages-*.js` | 31.63 kB | 6.91 kB | No (lazy) |
| `dist/assets/AdminBusinessConfigPages-*.js` | 30.68 kB | 6.78 kB | No (lazy) |
| `dist/assets/BookingPage-*.js` | 14.36 kB | 3.30 kB | No (lazy) |
| `dist/assets/ledgerEngine-*.js` | 12.63 kB | 4.17 kB | No (lazy) |
| `dist/assets/ReceptionCheckInPage-*.js` | 11.45 kB | 3.00 kB | No (lazy) |
| `dist/assets/ServiceDetailPage-*.js` | 9.11 kB | 2.10 kB | No (lazy) |
| `dist/assets/ServicesPage-*.js` | 3.48 kB | 1.33 kB | No (lazy) |

## Key Optimization Caught & Fixed During Audit
- **Problem found in `dist/index.html`:** Initial Vite 8 / Rolldown `manualChunks` placed `react@19.3.1` inside `vendor-charts`, causing the public homepage to modulepreload `462.57 kB` (`130.72 kB` gzip) of `recharts`.
- **Fix applied (`vite.config.ts`):** Switched to explicit prioritized `codeSplitting.groups` (`vendor-react` priority 40 before `vendor-charts` priority 20).
- **Verified result:** `dist/index.html` now contains **zero references** to `vendor-charts` or `vendor-xlsx`, removing **740.99 kB raw / 223.55 kB gzip** from the initial public mobile download.

## Additional Mobile Performance Optimizations
- Eagerly loaded `HomePage` with hero image `loading="eager"` + `fetchPriority="high"` and tightened hero viewport height (`min-h-[72svh] sm:min-h-[84vh]`) for faster mobile LCP.
- `useDeferredValue(query)` on `ServicesPage` search for responsive typing on mid-range mobile devices.
- Future opportunity: lazily import Firebase Auth/Firestore sub-packages on public read-only routes to reduce `vendor-firebase` (`192.51 kB` gzip) from initial homepage preload if live Lighthouse mobile testing flags TBT/LCP.

## PWA Manifest, Icons & Service Worker Verification
- **Manifest (`dist/manifest.webmanifest`):** Verified `id: "/"`, `start_url: "/"`, `scope: "/"`, `display: "standalone"`, `short_name: "Bab's Dreams"` (12 chars), `theme_color: "#203D2A"`, `background_color: "#F5F1E7"`, separate `any` and `maskable` icons.
- **Branded PNG Icons (verified via PNG signature & IHDR headers):**
  - `public/pwa-192x192.png` — `192×192`, `21,751 bytes`
  - `public/pwa-512x512.png` — `512×512`, `95,781 bytes`
  - `public/pwa-maskable-512x512.png` — `512×512`, `77,378 bytes` (safe-zone padded)
  - `public/apple-touch-icon.png` — `180×180`, `15,953 bytes`
- **Service Worker (`dist/sw.js`):** Workbox `generateSW`, 41 precached entries (`3,211.62 KiB`), `/offline.html` navigation fallback (denylisting `/^\/api\//` and `/^\/__\//`).
- **Privacy Guarantee:** Verified `NetworkOnly` runtime caching routes for `/^https:\/\/(firestore|firebase|firebaseio|identitytoolkit|securetoken|firebasestorage|cloudfunctions)\.googleapis\.com\/.*/i` and `/^\/api\/.*/i`, plus exclusion of `proof` / `firebasestorage` URLs from image caching.

## Lighthouse Mobile Status (Honest Reporting)
- **Not executed inside this container:** Headless Chromium / Lighthouse CLI is not installed in the sandbox environment. No Lighthouse scores are estimated or fabricated.
- **Recommended live test command after deployment:**
  ```bash
  npx lighthouse https://<production-domain> --preset=perf --form-factor=mobile --view
  ```
