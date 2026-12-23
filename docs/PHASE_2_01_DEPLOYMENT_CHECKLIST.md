# AURA Spa & Wellness — Phase 2.01 Deployment Checklist

Use this checklist to complete external Firebase Console configuration and CLI deployments that cannot be executed from the AI Studio sandbox.

---

## 1. Firebase Console Manual Verification

- [ ] **Authentication → Sign-in method:** Enable **Google** provider and confirm support email.
- [ ] **Authentication → Settings → Authorized domains:** Confirm both preview/production domains are registered:
  - `ais-dev-srcmydwtbzevehkjev6mw7-80909927315.europe-west3.run.app`
  - `ais-pre-srcmydwtbzevehkjev6mw7-80909927315.europe-west3.run.app`
  - Plus any custom production domain (e.g., `auraspa.et`) once purchased.
- [ ] **Authentication → Phone (optional until live SMS OTP):** Enable only after upgrading to Blaze and allowlisting Ethiopia (`+251`).
- [ ] **Billing Plan:** Upgrade `starlit-seeker-bhl8x` from Starter/Spark to **Blaze** before deploying Cloud Functions, Phone Auth SMS, or automated backups.
- [ ] **App Check (optional recommended before launch):** Register reCAPTCHA Enterprise key, set `VITE_FIREBASE_RECAPTCHA_SITE_KEY`, verify metrics in *Monitoring* mode, then enable *Enforce*.
- [ ] **Google Analytics / GA4 (optional):** Add `measurementId` in Firebase Web App config / `VITE_FIREBASE_MEASUREMENT_ID`.

---

## 2. CLI Deployments

Ensure you are authenticated locally (`firebase login`) and targeting `starlit-seeker-bhl8x`:

```bash
# 1. Verify project & copy .firebaserc.example -> .firebaserc if needed
firebase use starlit-seeker-bhl8x

# 2. Deploy Firestore rules (already deployed from AI Studio in Phase 2.01, safe to re-run)
firebase deploy --only firestore:rules

# 3. Deploy composite Firestore indexes (17 indexes incl. Phase 2.02 shop)
firebase deploy --only firestore:indexes

# 4. Deploy hardened Storage rules (incl. private /product-drafts/)
firebase deploy --only storage

# 5. Configure server-only secrets & deploy Cloud Functions (15 total; requires Blaze!)
firebase functions:secrets:set AURA_BOOTSTRAP_ADMIN_EMAIL
# Enter: thefeeddaily9@gmail.com
cd functions && npm install && npm run build && cd ..
firebase deploy --only functions
```

---

## 3. Initial Data Bootstrap (Post-Deploy)

- [ ] Sign in to the app with `thefeeddaily9@gmail.com`.
- [ ] Run `bootstrapSuperAdmin` callable once to populate `staff/{uid}` and attach custom claims.
- [ ] Seed `businessSettings/main` (`currency: "ETB"`, `timezone: "Africa/Addis_Ababa"`, location `Bole Atlas, in front of Sapphire Hotel, Addis Ababa`).
- [ ] Publish `websiteContent/main` from `/admin/website` (upload images via Firebase Storage rather than inline base64).
- [ ] Confirm and seed real service prices, durations, resource capacities, and opening hours — leave unconfirmed fields `null`.
- [ ] Complete Phase 2.02 shop setup steps in `docs/SHOP_DEPLOYMENT_CHECKLIST.md`.

---

## 4. Security Emulator Verification (Local Machine with Java)

Because Java Runtime is not installed in the AI Studio sandbox, run the 42-case suite locally:

```bash
# Requires Java 17+ (e.g., OpenJDK) and Node 20+
npm install -D @firebase/rules-unit-testing
firebase emulators:exec --only firestore,storage "npx tsx firestore.rules.test.ts"
```
