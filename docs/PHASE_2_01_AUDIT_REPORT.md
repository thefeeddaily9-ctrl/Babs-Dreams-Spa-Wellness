# AURA Spa & Wellness — Phase 2.01 Audit Report

**Audit Date:** 2026-12-22
**Firebase Project ID:** `starlit-seeker-bhl8x`
**Named Firestore Database ID:** `ai-studio-auraspawellness-ceff485b-3816-4c39-b5e4-35a037541d99`
**Storage Bucket:** `starlit-seeker-bhl8x.firebasestorage.app`
**Auth Domain:** `starlit-seeker-bhl8x.firebaseapp.com`
**Business Context:** Bole Atlas, in front of Sapphire Hotel, Addis Ababa (`Africa/Addis_Ababa`, `ETB`, strict 24-hour `HH:mm`)
**Initial Super Admin Email (bootstrap):** `thefeeddaily9@gmail.com`

---

## 1. Executive Summary

Phase 2.01 audited the actual Phase 2 Firebase backend source files, security rules, Cloud Functions, Storage rules, Firestore indexes, repositories, and React integrations without redesigning any Phase 1.01/1.02 UI. Several real defects and security gaps were discovered, remediated directly in code, and hardened Firestore rules were **redeployed** to `starlit-seeker-bhl8x`.

Items that depend on external Firebase Console configuration, Blaze billing, or Java-backed Emulator execution are explicitly marked `NOT CONFIGURED` or `NOT TESTED` rather than assumed complete.

---

## 2. Classification Matrix

| # | Area | Finding Before Phase 2.01 | Action Taken | Status |
|---|---|---|---|---|
| 1 | Firebase Initialization (`config.ts`) | `getFunctions(app)` omitted explicit region; no warning if `starlit-seeker-bhl8x` fell back to `(default)` | Added `functionsRegion` (`VITE_FIREBASE_FUNCTIONS_REGION`, default `us-central1`) and explicit named-DB warning | **PASS** |
| 2 | Environment Hygiene (`.env.example`) | Missing `VITE_FIREBASE_FUNCTIONS_REGION`, `AURA_FIRESTORE_DATABASE_ID`, `AURA_FUNCTIONS_REGION` | Updated `.env.example` cleanly with zero secrets | **PASS** |
| 3 | Firestore Security Rules (`firestore.rules`) | Case-sensitive bootstrap email check; owner could not reset `phoneVerified: true -> false` when changing phone; `emailVerified` not matched against token; `bookings` lacked terminal status lock and initial `paymentStatus` guard; `websiteContent.googleMapsUrl` lacked `https?://` check; `analyticsEvents` optional fields lacked type checks | Hardened all rules and **redeployed** via `fax.DeployRules` | **PASS** |
| 4 | Storage Security Rules (`storage.rules`) | No file extension check; no `..` path traversal guard; `isStaffAdminClaim()` did not check `staffStatus == 'ACTIVE'` | Hardened `/storage.rules` in repo; deployment requires Firebase CLI | **PARTIAL** (code hardened; live deploy `NOT TESTED`) |
| 5 | Cloud Functions (`functions/src/index.ts`) | `createStaffInvitation` omitted `permissions`; `bootstrapSuperAdmin` overwrote `createdAt` on repeat calls; `revokeStaffInvitation` / `assignStaffRole` / `setStaffStatus` skipped existence/transaction checks; no region pinning; no `requestId` correlation; `updateProtectedBusinessSettings` had no key allowlist | Rewrote all 7 callables with `setGlobalOptions`, canonical `ROLE_DEFAULT_PERMISSIONS`, transactions, bootstrap demotion guard, `requestId`, and strict allowlist | **PARTIAL** (code ready; requires Blaze plan to deploy) |
| 6 | Firestore Indexes (`firestore.indexes.json`) | Missing composite indexes for `bookings.assignedStaffUids` (`CONTAINS`), `services (active, category, displayOrder)`, `staffInvitations (emailNormalized, status, expiresAt)`, `auditLogs (targetCollection, timestamp)`, and `refunds (customerUid, createdAt)` | Aligned all 12 composite indexes in `firestore.indexes.json` | **PARTIAL** (file updated; live deploy via CLI `NOT CONFIGURED`) |
| 7 | `catalogRepository.ts` DTOs | Live Firestore `auditLogs` were stamped `isSampleData: true` / `Completed (Demo)` and hardcoded `category: 'System'`; live `resources` were stamped `isPlaceholder: true`; `saveWebsiteContentMain` silently dropped `data:` photos without reporting | Returned honest live DTOs (`isSampleData: false`, `Success`/`Denied`/`Failed`), inferred categories, preserved resource `capacity`/`location`, validated URLs, and returned dropped counts | **PASS** |
| 8 | `customerRepository.ts` | Empty `identity.email` could overwrite existing email; `updateCustomerOwnedProfileInFirestore` wrote invalid phones without throwing and did not reset `phoneVerified: true -> false` | Guarded email/photo URL updates, validated Ethiopian phones before writes, and reset `phoneVerified` only on actual phone change | **PASS** |
| 9 | `staffRepository.ts` | No duplicate active invite check; expired `PENDING` invites rendered as `PENDING`; `listStaffInvitations` lacked `orderBy('createdAt', 'desc')`; `revokeStaffInvitationDoc` did not check doc existence or `PENDING` state | Fixed all 4 defects with expiry evaluation and precondition checks | **PASS** |
| 10 | `storageService.ts` | Only checked MIME type (not extension); did not sanitize `..`; did not verify returned `downloadURL` scheme | Matched hardened `storage.rules` checks client-side | **PASS** |
| 11 | `appCheck.ts` & `AdminSettingsPage` | `AdminSettingsPage` re-called `initAuraAppCheck()` inside render | Added read-only `getAppCheckStatus()` and switched component | **PASS** |
| 12 | `analytics.ts` | Missing PII keys (`uid`, `emailnormalized`, `address`, `ip`, `secret`, `apikey`, `authorization`) and no duplicate event guard | Expanded `BLOCKED_PII_KEYS` and added 1500ms dedupe guard | **PASS** |
| 13 | `AdminWebsiteCmsPage` bottom save button | Bottom button called `updateCms(draft)` instead of `handleApplyWebsite()`, skipping Firestore publish | Wired both buttons to `handleApplyWebsite()` and surfaced skipped-item warnings | **PASS** |
| 14 | `CustomerProfilePage` save flow | Did not `await updateCustomerOwnedFields()`, showing success toast even if Firestore failed | Converted `handleSave` to `async` with `try/catch` error toast | **PASS** |
| 15 | Live vs Preview Data Separation (`AuraProvider.tsx`) | Always initialized solely from `INITIAL_*` preview fixtures with no live read attempt | Added non-destructive hydration of `services` and `websiteContent/main` from Firestore with explicit `liveServicesLoaded` / `liveCmsLoaded` flags | **PARTIAL** (catalog & CMS hydrated; bookings/payments/customers intentionally stay preview until Phases 3 & 4) |
| 16 | Legacy `CustomerProfileService.ts` | Still contains `localStorage` helpers (`aura_customer_profile_*`) from Phase 1.02 | Only `DEFAULT_CUSTOMER_PREFERENCES` is imported by Firestore code; retained cleanly without breaking legacy types | **PASS** |
| 17 | Google Sign-In Provider & Authorized Domains | External Firebase Console toggle cannot be inspected from sandbox | Documented in Deployment Checklist | **NOT CONFIGURED** (unverified externally) |
| 18 | Live SMS OTP Phone Verification | Requires Firebase Phone Auth provider + Ethiopia (+251) allowlist + Blaze billing | Phone normalization implemented; fake OTPs avoided | **NOT CONFIGURED** |
| 19 | Firebase App Check Enforcement | Requires reCAPTCHA Enterprise site key (`VITE_FIREBASE_RECAPTCHA_SITE_KEY`) | Monitoring hook ready (`appCheck.ts`); enforcement off | **NOT CONFIGURED** |
| 20 | GA4 / Firebase Analytics | Requires `measurementId` in Firebase config / env | Privacy-safe logger ready | **NOT CONFIGURED** |
| 21 | Automated Backups / PITR | Requires Blaze plan + Cloud Scheduler / Firestore PITR configuration | Plan documented in `docs/BACKUP_AND_RECOVERY.md` | **NOT CONFIGURED** |
| 22 | Emulator Rules Unit Tests (`firestore.rules.test.ts`) | Sandbox has Firebase CLI `15.39.0`, **no Java runtime**, and **no `@firebase/rules-unit-testing`** | Expanded suite to 30 adversarial + positive cases; exact run command documented | **NOT TESTED** (Java missing in sandbox) |

---

## 3. Verified Live Findings vs. Unverified External State

- **Verified via tool output:**
  - `firebase-applet-config.json` matches expected project ID, named DB ID, storage bucket, and auth domain.
  - Hardened `/firestore.rules` deployed cleanly to `starlit-seeker-bhl8x` via `fax.DeployRules` (`{}`).
  - No `serviceAccount` / private keys / hardcoded Chapa/Telebirr secrets exist in client code or `VITE_*` vars.
  - Zero occurrences of `"Ritual"` / `"Rituals"` and zero AM/PM formatting in application code.
- **Cannot be verified from this sandbox (marked honestly as `NOT CONFIGURED` / `NOT TESTED`):**
  - Whether Google Sign-In is enabled in Firebase Console and whether both Cloud Run URLs are listed under Authorized Domains.
  - Whether the project is upgraded from Spark/Starter to Blaze billing.
  - Whether `storage.rules`, `firestore.indexes.json`, or `functions/` have been deployed via `firebase deploy`.
  - Whether automated Firestore/Storage backups or PITR are enabled.
  - Live execution of `firestore.rules.test.ts` against the Firebase Emulator Suite (requires Java Runtime + `@firebase/rules-unit-testing`).

---

## 4. Recommended Next Actions Before Phase 3

1. Verify Google Auth + Authorized Domains in Firebase Console (`ais-dev-...` and `ais-pre-...`).
2. Upgrade to Blaze when ready for Cloud Functions, Phone Auth SMS, and automated backups.
3. Deploy `storage.rules`, `firestore.indexes.json`, and `functions/` using `docs/PHASE_2_01_DEPLOYMENT_CHECKLIST.md`.
4. Install Java + `@firebase/rules-unit-testing` locally to execute all 30 cases in `firestore.rules.test.ts`.
5. Keep `src/features/admin/AdminOverviewAndAnalytics.tsx` sample charts labeled clearly as preview data until Phase 3/4 live booking & payment collections are populated.
