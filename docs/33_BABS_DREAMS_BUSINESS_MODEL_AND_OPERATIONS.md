# 33 — Bab's Dreams Business Model & Operations (Phase 1.06)

**Brand:** `Bab's Dreams`  
**Location:** `Bole Atlas, in front of Sapphire Hotel, Addis Ababa, Ethiopia`  
**Official Maps Link:** `https://maps.app.goo.gl/sBC1epR4XqYZsJGbA`  
**Timezone / Format / Currency:** `Africa/Addis_Ababa` · **24-hour `HH:mm`** · **ETB**  
**Operating Model:** **Method 1 — Public Website + Receptionist System + Super Admin System** (plus internal `/staff` Service Operator view)

---

## 1. Summary of Scope Shift (Phase 1.06)

| Area | Before (Phases 1.01–1.05) | Phase 1.06 (`Bab's Dreams`) |
| --- | --- | --- |
| Brand identity | AURA Spa & Wellness | **Bab's Dreams** |
| Customer booking | Online self-service checkout | **Phone-led enquiry → Receptionist-managed booking** |
| Customer login / portal | `/account` + Google Sign-In | **Removed from active UI** (redirects to `/book`) |
| Online shop / cart / checkout | `/shop`, `/cart`, `/checkout`, `/orders`, `/admin/shop` | **Removed from active UI** (redirects cleanly) |
| Communication | Limited contact info | **Manual WhatsApp click-to-chat, Telegram link/copy, 4-lang editable templates, local audit log** |
| Payment flow | Simulated Chapa checkout | **Manual payment instructions (Bank/Telebirr/Cash) + private proof upload & staff verification** |
| Revenue reporting | Combined spa + shop orders | **Spa bookings only; revenue strictly from `Completed` + verified `Paid` bookings** |

---

## 2. Core Honesty & Safety Guarantees

1. **Zero Fabricated Contact or Payment Data:**
   - Business phone, WhatsApp number, Telegram handle, email, bank names, account numbers, Telebirr numbers, merchant codes, and QR codes are **NOT invented**.
   - Public `tel:`, `wa.me`, `t.me`, and `mailto:` links stay **hidden** until genuinely configured in `/admin/business` and validated by `isRealConfiguredPhone` / `isRealConfiguredTelegram` / `isRealConfiguredEmail`.
2. **Manual Messaging Transparency:**
   - WhatsApp and Telegram actions are explicitly labeled **manual only**. Delivery is not tracked automatically. Every click or copy logs an entry locally for reception handoff.
3. **Immutable Manual Payment Verification:**
   - Uploading a payment screenshot **NEVER** confirms a payment or booking automatically.
   - Duplicate transaction references are blocked by `findDuplicateTransactionRef` (excluding previously `Rejected` proofs).
   - Reviewing a proof (`Under review` / `Verify Payment` / `Reject Proof` / `New proof requested`) records reviewer name, role, timestamp, verified amount, and notes.
   - Pending or `Proof received` amounts are **never** counted as collected revenue.
4. **Private Storage Rules (`storage.rules`):**
   - `match /payment-proofs/{bookingId}/{fileName}` requires authenticated active staff claim (`RECEPTIONIST`, `ACCOUNTANT`, `MANAGER`, `SUPER_ADMIN`, or bootstrap admin).
   - Validates `<= 10 MB`, `JPG`/`PNG`/`WEBP`/`PDF`. `update` and `delete` are forbidden (`allow update, delete: if false;`).

---

## 3. Active Routes

### Public Website (`PublicLayout`)
- `/` — HomePage (`Bab's Dreams` hero, `Call to Book` + `Message Us`, **6-step How to Book**, `AuraGoogleMap`, `HoloMosaic` footer)
- `/services`, `/services/:serviceId` — Services catalog & detail (configured ETB prices & durations only)
- `/wellness`, `/about`, `/contact` — Discovery & contact page (honest config-gated links)
- `/book` — 6-step **How to Book & Contact Reception** guide
- `/login` — **Staff & Admin Sign-In only** (role-based redirect)

### Receptionist Workspace (`/reception`)
- `/reception` — Overview (includes **Proofs Review** KPI)
- `/reception/calendar` — Phase 1.05 Google Calendar-inspired workspace (with `CustomerCommunicationPanel` + `PaymentProofPanel` inside `AppointmentDetailSheet`)
- `/reception/bookings`, `/reception/bookings/new`, `/reception/walk-ins`
- `/reception/customers` — Phone-normalized search, booking ref search, Add Customer modal with duplicate phone protection
- `/reception/payments` — **Proof Review Queue** tab + **Payment Ledger** tab

### Service Operator Workspace (`/staff`)
- Preserved intact (`/staff`, `/staff/calendar`, `/staff/appointments`, `/staff/appointments/:bookingId`, `/staff/customers`).

### Super Admin Workspace (`/admin`)
- `/admin` (Super Admin only), `/admin/analytics` (Super Admin only, spa-only Excel export `babs-analytics-*.xlsx`), `/admin/reports` (spa & proof audit CSVs `babs-*.csv`)
- `/admin/bookings`, `/admin/calendar`, `/admin/customers`, `/admin/services`, `/admin/resources`, `/admin/staff`
- `/admin/payments`, `/admin/payment-proofs`, `/admin/refunds`
- `/admin/business`, `/admin/payment-instructions`, `/admin/templates`
- `/admin/audit-logs`, `/admin/settings`

### Legacy Redirects
- `/shop`, `/shop/*` → `/services`
- `/cart`, `/checkout`, `/orders`, `/booking/success`, `/account`, `/account/*` → `/book`
- `/admin/shop`, `/admin/products/*`, `/admin/product-categories`, `/admin/inventory` → `/admin/services`
- `/admin/orders/*` → `/admin/bookings`
- `/admin/shop-settings`, `/admin/website` → `/admin/business`

---

## 4. Deprecated Backend Collections & Cleanup Proposal (NOT Deleted)

Per mandatory backend preservation rules, **NO Firestore collections, security rules, historical records, or Cloud Functions were deleted** in Phase 1.06.

The following items are now **deprecated / unused by the active UI**:
- **Firestore Collections:**
  - `products`
  - `productCategories`
  - `carts`
  - `orders`
  - `inventoryMovements`
  - `shopSettings`
  - `customerPreferences`
- **Unused Frontend Modules (unrouted, retained for reference):**
  - `src/features/shop/*`
  - `src/features/admin/AdminShopManagementPage.tsx`
  - `src/features/admin/AdminInventoryAndOrders.tsx`
  - `src/features/customer/*`
  - `src/app/providers/CartProvider.tsx`
  - `src/app/layouts/CustomerIslandLayout.tsx`
  - `src/hooks/useCustomerIdentity.tsx`

### Safe Cleanup Migration Proposal (Future Step)
1. Export full Firestore backups of deprecated collections to cold Cloud Storage (`gs://.../archive/pre-babs-phase106/`).
2. Confirm no active Cloud Functions trigger on `orders` / `carts` / `products`.
3. Update `firestore.rules` to lock deprecated collections read-only (`allow write: if false;`) for a 30-day verification window.
4. Only after explicit owner sign-off, archive/delete unused documents and remove unrouted frontend files.

---

## 5. Implementation Status Matrix

| Component | Status |
| --- | --- |
| Rebrand active UI & locales (`en`, `am`, `fr`, `ar` RTL) to `Bab's Dreams` | **Implemented & Parity Verified** (972 keys each) |
| Remove shop/cart/checkout/customer-portal active routes & nav | **Implemented** |
| Business & Contact config page + honest link gating | **Implemented (Preview localStorage)** |
| Manual WhatsApp click-to-chat, Telegram link/copy & 4-lang templates | **Implemented (Manual only, local log)** |
| Manual Payment Proof panel, duplicate ref blocking & review queue | **Implemented (Preview localStorage)** |
| Private `storage.rules` for `/payment-proofs/{bookingId}/{fileName}` | **Updated locally — Pending Firebase Deploy** |
| Live Firestore persistence for `businessProfile`, `paymentMethods`, `messageTemplates`, `paymentProofs` | **Pending Backend Cloud Function / Repo wiring** |
| Official phone number, WhatsApp, Telegram, email, Bank/Telebirr accounts | **Pending Management Input (Placeholders only)** |
