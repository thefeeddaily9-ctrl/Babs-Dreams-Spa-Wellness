# Bab's Dreams — Phase 5: Super Admin, Security & Production Launch

## Super Admin & Analytics Mobile Readiness
- Owner KPI cards use responsive `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6` so `ETB` values never clip on 320px viewports.
- Financial Ledger, Service Performance, Receptionist Activity Summary, and Admin Bookings tables convert to readable mobile card lists (`md:hidden`) with `44×44px` minimum action controls (e.g., `Reverse`).
- `recharts` (`vendor-charts`) and `xlsx` (`vendor-xlsx`) are lazy-loaded strictly inside Admin routes.

## Security Rules & Access Control
### Firestore Rules (`firestore.rules` — **Deployed**)
Deployed to database `ai-studio-auraspawellness-ceff485b-3816-4c39-b5e4-35a037541d99`:
- **`paymentSettings`**: Private bank account details readable by `isReceptionOrAbove() || isFinanceAuthorized()`, writable only by `isSuperAdmin()`, delete denied (`false`).
- **`paymentProofs`**: Staff-read only, client create/update/delete denied (`false` — backend-only).
- **`financialLedger`**: Finance-authorized read only, client create/update/delete denied (`false` — immutable append-only backend writes).
- **`auditLogs`**: Manager/Admin read only, client create/update/delete denied (`false`).
- **`serviceCapacities`**: Active staff read, Manager/Admin write (`updatedAt == request.time`), delete denied (`false`).

### Storage Rules (`storage.rules`)
- `payment-proofs/{bookingId}/{fileName}` enforces `isProofReviewerClaim()`, max 10 MB image/PDF, and immutable create-only (`allow update, delete: if false;`).

### App Check
- Optional lazy initialization of `firebase/app-check` (`ReCaptchaV3Provider`) in `src/services/firebase/config.ts` activates only when a real `recaptchaSiteKey` is supplied.

## Dependency Audit Snapshot (Read-Only `bun audit`)
- **`xlsx@0.18.5`** (pre-existing direct dependency used for Admin spreadsheet export only; no untrusted uploads parsed): 2 high advisories reported by npm advisory database (`GHSA-4r6h-8v6p-xvw6`, `GHSA-5pgg-2g8v-p4x9`). Recommended future follow-up: migrate to CSV-only export (already formula-sanitized) or updated SheetJS build from official registry.
- **`glob@11.1.0` / `minimatch`** (build-time transitive devDependencies under `vite-plugin-pwa > workbox-build`): 3 moderate advisories — build-time only, not bundled into runtime client JS.

## Internationalization Parity (Verified)
- `en.json`: **1,004** leaf keys
- `am.json`: **1,004** leaf keys (0 missing, 0 extra)
- `fr.json`: **1,004** leaf keys (0 missing, 0 extra)
- `ar.json`: **1,004** leaf keys (0 missing, 0 extra) with full RTL support (including RTL-safe `OfflineIndicator` centering).

## Remaining Pre-Launch Actions (Require Business Owner / External CLI)
1. Supply real business phone number, WhatsApp number, Telegram handle, bank account details, and confirmed service prices/durations.
2. Provision Firebase **Blaze plan** and deploy Cloud Functions (`functions/`) via Firebase CLI so atomic booking/reschedule/verification/reversal/ledger endpoints run live.
3. Supply a real Google reCAPTCHA v3 site key to enable Firebase App Check enforcement in production.
4. Run live **Lighthouse Mobile** against the deployed HTTPS domain (no headless browser inside this build sandbox).
