# AURA Spa & Wellness — Firebase Security Review

**Project:** `starlit-seeker-bhl8x`
**Database:** `ai-studio-auraspawellness-ceff485b-3816-4c39-b5e4-35a037541d99`
**Scope:** Firestore Rules (deployed), Storage Rules (hardened in repo), Cloud Functions v2 (hardened in repo), App Check, Analytics Privacy, and Client SDK boundaries.

---

## 1. Threat Model & Key Controls

| Threat | Mitigation | Layer |
|---|---|---|
| Unverified email impersonating Super Admin | Every privileged helper checks `request.auth.token.email_verified == true` AND lowercase `email` (`authEmailLower()`) | Firestore Rules, Storage Rules, Cloud Functions |
| Customer escalating to Staff/Admin | `users/{uid}` forces `accountType == 'CUSTOMER'` on create and blocks editing `accountType`/`status`; `staff/{uid}` writes restricted to `SUPER_ADMIN` | Firestore Rules + Cloud Functions |
| Spoofing verified phone number | Owner may never set `phoneVerified: false -> true`; `true -> false` is permitted only when `phoneNumber` actually changes | Firestore Rules + `customerRepository.ts` |
| Fake payment confirmation on booking | Customers creating `ONLINE` bookings must use `paymentStatus in ['UNPAID','PENDING']`, `bookingStatus in ['PENDING','PENDING_PAYMENT']`, and `amountPaidETB == 0` | Firestore Rules |
| Reopening cancelled/completed bookings | `isTerminalBookingStatus(existing().bookingStatus)` blocks updates from non-Super Admins | Firestore Rules |
| Tampering with `auditLogs` / `payments` / `paymentEvents` / `refunds` | All client writes (`create`, `update`, `delete`) unconditionally denied (`if false`) | Firestore Rules |
| Operator reading business financials | `payments`, `paymentEvents`, `refunds` require `isFinanceAuthorized()` (`ACCOUNTANT`, `MANAGER`, `SUPER_ADMIN`) or customer owner | Firestore Rules |
| XSS via CMS links (`javascript:` / `data:`) | `isSafeHttpUrl()` enforces `^https?://` in Firestore rules, `catalogRepository.ts`, and `updateProtectedBusinessSettings` | Firestore + Client + Functions |
| Malicious file upload disguised as image | Extension regex (`jpg|jpeg|png|webp|avif` or `pdf`) AND MIME type AND size caps AND `..` traversal rejection | Storage Rules + `storageService.ts` |
| Suspended staff retaining Storage write access | `isStaffAdminClaim()` requires BOTH `staffStatus == 'ACTIVE'` AND `auraRole in ['SUPER_ADMIN','MANAGER']`; `setStaffStatus` calls `revokeRefreshTokens()` | Storage Rules + Cloud Functions |
| PII leaking to GA4 / Analytics | `BLOCKED_PII_KEYS` strips email, phone, name, notes, token, uid, address, IP, secret, apiKey, authorization | `analytics.ts` + `analyticsEvents` rules |

---

## 2. Known Security Caveats & Operational Limitations

1. **Custom Claim Propagation Window (Storage Rules):**
   Firebase Storage Rules cannot call `get()` on Firestore documents, so `isStaffAdminClaim()` relies on custom claims (`auraRole`, `staffStatus`). When a manager is suspended via `setStaffStatus`, Functions update claims and revoke refresh tokens — however, already-issued ID tokens remain valid for up to **1 hour** unless verified via backend revocation checks or shorter session TTL. For Firestore (which checks `exists()/get()` on `staff/{uid}` in real time), suspension takes effect **immediately**.
2. **Starter/Spark Tier Invitation Audit Logs:**
   While Cloud Functions are not yet deployed on a Blaze plan, Super Admin invitations created via `staffRepository.ts` write directly to `staffInvitations` (allowed by rules) without generating an immutable `auditLogs` entry, because clients are strictly forbidden from writing to `auditLogs`. Once Blaze is enabled, switch `AdminStaffPage` to prefer `callCreateStaffInvitation` / `callRevokeStaffInvitation` / `callAssignStaffRole` / `callSetStaffStatus`.
3. **App Check Status:**
   `appCheck.ts` prepares reCAPTCHA Enterprise monitoring but is currently **NOT CONFIGURED** (`VITE_FIREBASE_RECAPTCHA_SITE_KEY` is blank). Enable monitoring first, verify zero false positives across Cloud Run domains, and only then enforce App Check in Firebase Console.
4. **Admin SDK Boundary:**
   Never install or run `firebase-admin` service-account keys inside frontend bundles or `VITE_*` variables. Server-side admin operations live exclusively in `/functions/src/index.ts`.
5. **Owner Review Before Launch:**
   Although hardened `/firestore.rules` (now covering all 27 collections including Phase 2.02 shop collections) have been redeployed via `fax.DeployRules`, the project owner should review rules alongside Firebase Console Authentication settings and run the 42-case emulator suite (`firestore.rules.test.ts`) locally before opening public traffic.
6. **Phase 2.02 Shop Controls:**
   See `docs/SHOP_SECURITY_REVIEW.md` for threat modeling covering draft product isolation (`/product-drafts/`), server-authoritative order pricing/totals, immutable `inventoryMovements`, `orders` client-write denial, and product archive enforcement.

