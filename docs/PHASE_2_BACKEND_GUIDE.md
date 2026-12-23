# AURA Spa & Wellness — Phase 2 Backend Setup & Deployment Guide

## 1. Provisioned Firebase Project
- **Project ID**: `starlit-seeker-bhl8x`
- **Firestore Database ID**: `ai-studio-auraspawellness-ceff485b-3816-4c39-b5e4-35a037541d99`
- **Storage Bucket**: `starlit-seeker-bhl8x.firebasestorage.app`
- **Timezone**: `Africa/Addis_Ababa` (strict 24-hour `HH:mm`)
- **Currency**: `ETB`
- **Rules Status**: Hardened `firestore.rules` deployed via `DeployRules` RPC covering all 21 collections.

## 2. Environments (Development / Staging / Production)
1. Copy `.firebaserc.example` to `.firebaserc` and assign separate Firebase project IDs for `development`, `staging`, and `production`.
2. Copy `.env.example` to `.env.local` for local development.
3. For local testing without touching cloud data, run:
   ```bash
   firebase emulators:start
   ```
   and set `VITE_USE_FIREBASE_EMULATORS="true"`.
4. **Vercel Deployments**: Set `VITE_APP_ENV="production"` and optional `VITE_FIREBASE_*` overrides in Vercel Project Settings. **Never** store service-account private keys in `VITE_*` variables.

## 3. Google Authentication & Customer Profile Sync
- Enable **Google** provider in Firebase Console → Authentication → Sign-in method.
- Add your preview domain, localhost, and production domain to **Authorized domains**.
- On sign-in, `AuthProvider` syncs Google identity safely into `users/{uid}` and creates `customerPreferences/{uid}` while preserving `phoneNumber`, `phoneVerified`, `preferredLanguage`, `accountType`, `status`, and `createdAt`.
- Phone verification is intentionally separated from Google email verification. To enable live SMS OTP in Ethiopia (`+251`):
  1. Upgrade project to Blaze billing plan.
  2. Enable **Phone** provider in Firebase Authentication.
  3. Allowlist `+251` in SMS Region Policy.

## 4. Super Admin Bootstrap Procedure
- Initial verified Super Admin access in `firestore.rules` is anchored strictly to `request.auth.token.email_verified == true && request.auth.token.email == 'thefeeddaily9@gmail.com'`.
- For Cloud Functions deployments on Blaze, configure the server-side secret:
  ```bash
  firebase functions:secrets:set AURA_BOOTSTRAP_ADMIN_EMAIL
  firebase deploy --only functions
  ```
- After deployment, invoke callable function `bootstrapSuperAdmin` once while signed in with the matching verified Google account.

## 5. Cloud Functions API (`functions/src/index.ts`)
| Function | Access | Purpose |
| --- | --- | --- |
| `bootstrapSuperAdmin` | Matching verified `AURA_BOOTSTRAP_ADMIN_EMAIL` | Activates first `SUPER_ADMIN` staff record and claims |
| `createStaffInvitation` | `SUPER_ADMIN` | Creates `PENDING` invitation & writes immutable `auditLogs` |
| `acceptStaffInvitation` | Matching verified invited email | Atomic transaction activating `staff/{uid}` + custom claims |
| `revokeStaffInvitation` | `SUPER_ADMIN` | Revokes pending invitation + logs audit entry |
| `assignStaffRole` | `SUPER_ADMIN` | Changes role, updates claims, revokes stale refresh tokens |
| `setStaffStatus` | `SUPER_ADMIN` | Suspends/reactivates/deactivates staff + revokes tokens |
| `updateProtectedBusinessSettings` | `SUPER_ADMIN` | Updates `businessSettings/main` + writes audit log |

## 6. Storage Rules & Indexes
- Deploy Storage rules and Firestore composite indexes via Firebase CLI:
  ```bash
  firebase deploy --only storage,firestore:indexes
  ```
- Folders secured in `storage.rules`:
  - `/customer-avatars/{uid}/` (owner read/write, max 5 MB)
  - `/staff-avatars/{uid}/` (signed-in read, owner/admin write, max 5 MB)
  - `/services/{serviceId}/` (public read, admin write, max 10 MB)
  - `/wellness-gallery/{imageId}/` (public read, admin write, max 10 MB)
  - `/website-content/{contentId}/` (public read, admin write, max 10 MB)
  - `/documents/{uid}/` (NEVER public; owner or Super Admin only, max 15 MB)

## 7. App Check & Gradual Enforcement
1. Create a reCAPTCHA Enterprise site key in Google Cloud Console.
2. Add it to `VITE_FIREBASE_RECAPTCHA_SITE_KEY`.
3. Register the web app in Firebase Console → App Check and observe metrics in **Unenforced / Monitor** mode first.
4. Enable enforcement only after confirming real traffic passes verification cleanly.

## 8. Google Analytics (GA4)
- Link a GA4 property in Firebase Console and set `VITE_FIREBASE_MEASUREMENT_ID`.
- No PII (email, phone, name, notes) is ever transmitted; `aura_env` separates dev/staging/prod events.

## 9. Backups, Retention & Billing Requirements
- Scheduled Firestore backups, Cloud Functions, live SMS Phone Auth, and Storage egress beyond free tier require the **Firebase Blaze (Pay-as-you-go)** plan.
- Recommended production setup (not yet active until Blaze is attached):
  - Daily scheduled Firestore exports to a dedicated GCS backup bucket (30-day retention).
  - Storage bucket Object Versioning enabled for recovery.
  - Quarterly restore drill into the `staging` project.

## 10. Phase 2 Exclusions (Planned for Phases 3 & 4)
- Live resource capacity slot math & atomic double-booking prevention (Phase 3).
- Real Chapa / Telebirr payment transactions, deposit math, and live webhooks (Phase 4).
