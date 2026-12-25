# Bab's Dreams (formerly AURA Spa & Wellness) — Master Project Documentation

> **Phase 1.07 Update (2026-12-24):** **Bab's Dreams** now operates **24/7 (`00:00–24:00`, `Africa/Addis_Ababa`, strict 24H `HH:mm`)** with **service-capacity scheduling** across all 11 services (separate VIP pools), **overnight/midnight projection**, **no Service Operator role/assignments**, upgraded receptionist **Overview / All Bookings search-filter-sort / Available Rooms & Stations / Reschedule modal / Edit Customer**, and **4-locale parity (980 keys)**. See [34_BABS_DREAMS_24_7_SERVICE_CAPACITY_AND_RECEPTION_OPERATIONS.md](./34_BABS_DREAMS_24_7_SERVICE_CAPACITY_AND_RECEPTION_OPERATIONS.md).  
> **Phase 1.06 Update (2026-12-24):** Business identity updated to **Bab's Dreams** and operating model simplified to **Method 1 (Public Website + Receptionist System + Super Admin System)** with manual WhatsApp/Telegram communication and manual payment proof verification. Online shop, customer portal, and Chapa checkout routes were removed from the active UI while backend collections remain preserved. See [33_BABS_DREAMS_BUSINESS_MODEL_AND_OPERATIONS.md](./33_BABS_DREAMS_BUSINESS_MODEL_AND_OPERATIONS.md).

**Last audited:** Phase 1.07 (2026-12-24)  
**Scope:** Complete source-verified technical, architectural, security, operational, and phase-status record covering Phases 1.01, 1.02, 1.03, 2.01, 2.02, 1.04, 1.05, 1.06, and 1.07.  
**Security note:** Zero secrets, private keys, service-account credentials, or payment gateway tokens are included in this document.

> **Verification Legend**
> - **Implemented in code** — Present in source files (`src/`, `functions/src/`, `firestore.rules`, etc.).
> - **Configured locally** — Defined in repository config files (`firebase.json`, `firestore.indexes.json`, `.env.example`).
> - **Configured in Firebase** — Project/database binding active in `firebase-applet-config.json`.
> - **Deployed** — Explicitly pushed to the live Firebase project in this session.
> - **Tested** — Exercised via automated build, typecheck, parity script, or unit tests.
> - **Not yet verified** — Requires real device/browser QA, Firebase Blaze deployment, or confirmed business inputs.

---

## Companion Documentation Index (Existing Files Preserved)

The following 13 domain documents remain in `/docs/` and complement this master audit:

- [BACKUP_AND_RECOVERY.md](./BACKUP_AND_RECOVERY.md)
- [FIREBASE_SECURITY_REVIEW.md](./FIREBASE_SECURITY_REVIEW.md)
- [FIRESTORE_DATA_DICTIONARY.md](./FIRESTORE_DATA_DICTIONARY.md)
- [ORDER_AND_INVENTORY_WORKFLOW.md](./ORDER_AND_INVENTORY_WORKFLOW.md)
- [PHASE_2_01_AUDIT_REPORT.md](./PHASE_2_01_AUDIT_REPORT.md)
- [PHASE_2_01_DEPLOYMENT_CHECKLIST.md](./PHASE_2_01_DEPLOYMENT_CHECKLIST.md)
- [PHASE_2_02_ACCEPTANCE_REPORT.md](./PHASE_2_02_ACCEPTANCE_REPORT.md)
- [PHASE_2_BACKEND_GUIDE.md](./PHASE_2_BACKEND_GUIDE.md)
- [PRODUCT_MANAGEMENT_GUIDE.md](./PRODUCT_MANAGEMENT_GUIDE.md)
- [SHOP_ARCHITECTURE.md](./SHOP_ARCHITECTURE.md)
- [SHOP_DEPLOYMENT_CHECKLIST.md](./SHOP_DEPLOYMENT_CHECKLIST.md)
- [SHOP_SECURITY_REVIEW.md](./SHOP_SECURITY_REVIEW.md)
- [STAFF_ROLES_AND_PERMISSIONS.md](./STAFF_ROLES_AND_PERMISSIONS.md)
- [32_RECEPTIONIST_CALENDAR_AND_SCHEDULING.md](./32_RECEPTIONIST_CALENDAR_AND_SCHEDULING.md) *(Phase 1.05)*
- [33_BABS_DREAMS_BUSINESS_MODEL_AND_OPERATIONS.md](./33_BABS_DREAMS_BUSINESS_MODEL_AND_OPERATIONS.md) *(Phase 1.06)*
- [34_BABS_DREAMS_24_7_SERVICE_CAPACITY_AND_RECEPTION_OPERATIONS.md](./34_BABS_DREAMS_24_7_SERVICE_CAPACITY_AND_RECEPTION_OPERATIONS.md) *(Phase 1.07)*

---

## 01. Product Overview

**AURA Spa & Wellness** is a multilingual web platform and operations suite for a wellness center located at **Bole Atlas, in front of Sapphire Hotel, Addis Ababa, Ethiopia** (`https://maps.app.goo.gl/sBC1epR4XqYZsJGbA`). It serves four audiences:

1. **Public visitors & customers** — browse active treatments, view the cosmetic boutique (`/shop`), submit solo or multi-person booking requests (`/book`), manage bookings/orders (`/account`, `/orders`).
2. **Receptionists** (`/reception`) — front-desk scheduling, walk-ins, group reservations, customer directory, and payment tracking.
3. **Service Operators** (`/staff`) — mobile-first daily schedule and privacy-filtered assigned appointments.
4. **Admins (`MANAGER`), Accountants, and Super Admins (`SUPER_ADMIN`)** (`/admin`) — bookings, calendar, customers, services, unified one-page shop management, orders, resources, staff roles, payments, refunds, reports, audit logs, and settings. Overview (`/admin`) and Excel-exportable Analytics (`/admin/analytics`) are restricted exclusively to `SUPER_ADMIN`.

**Core non-negotiable standards:**
- Timezone: `Africa/Addis_Ababa` (EAT), strict **24-hour `HH:mm`** formatting (zero AM/PM).
- Currency: Ethiopian Birr (**ETB**).
- Terminology: The terms `"Ritual"` and `"Rituals"` are strictly excluded across `src/` and `functions/src/`.
- Languages: English (`en`), Amharic (`am`), French (`fr`), and Arabic (`ar`, full RTL layout).

---

## 02. Architecture & Technology Stack

| Layer | Technology | Status |
|---|---|---|
| Frontend Framework | React 19 + TypeScript + Vite | Implemented, Tested (`vite build`, `tsc --noEmit`) |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) + botanical glass system (`src/index.css`, `src/components/glass/GlassSystem.tsx`) | Implemented |
| Routing | `react-router-dom` v7 (`BrowserRouter`) | Implemented |
| Animations & Visuals | `framer-motion` (wrapped in `<MotionConfig reducedMotion="user">`), custom zero-dependency WebGL2 `HoloMosaic` footer shader | Implemented |
| Charts & Export | `recharts` + `xlsx` (v0.18.5 Excel export in Analytics) | Implemented |
| Internationalization | `i18next` + `react-i18next` (`en`, `am`, `fr`, `ar` RTL) | Implemented, Tested (817 keys, 100% parity) |
| Icons | `lucide-react` + custom brand SVGs (`BrandIcons.tsx`) | Implemented |
| Backend / Data | Firebase Auth (Google Sign-In), named Firestore DB, Firebase Storage, Cloud Functions v2 (TypeScript) | Firestore Rules **Deployed**; Functions **Configured locally only** |

---

## 03. Repository & Directory Structure

- `src/App.tsx` — Complete route tree and role-gated navigation (`RECEPTION_NAV`, `OPERATOR_NAV`, `ADMIN_NAV`, `SuperAdminOnlyRoute`).
- `src/app/layouts/` — `PublicLayout.tsx` (mounts `AuraHoloFooter` ONLY here), `CustomerIslandLayout.tsx`, `PortalLayout.tsx`.
- `src/app/providers/` — `AuraProvider.tsx`, `AuthProvider.tsx`, `CartProvider.tsx`.
- `src/components/footer/` — `HoloMosaic.tsx`, `HoloMosaic.css`, `AuraHoloFooter.tsx`.
- `src/components/common/`, `customer/`, `forms/`, `glass/`, `insights/`, `navigation/`, `shop/`, `wellness/`, `calendar/`, `auth/`.
- `src/features/website/` — `HomePage`, `ServicesPage`, `ServiceDetailPage`, `EditorialPages`, `BookingPage` (7-step solo + multi-person flow).
- `src/features/shop/` — `ShopStorefrontPages`, `ShopCheckoutAndOrdersPages`.
- `src/features/customer/` — `CustomerPages`.
- `src/features/receptionist/` — `ReceptionPages`.
- `src/features/operator/` — `OperatorPages`.
- `src/features/admin/` — `AdminOverviewAndAnalytics`, `AdminOperationsAndCms`, `AdminShopManagementPage`, `AdminInventoryAndOrders`, and legacy unrouted `AdminProductsAndCategories.tsx`.
- `src/services/` — `auth/`, `bookings/` (`bookingRepository.ts`, `groupBooking.ts`), `firebase/`, `firestore/`, `shop/`.
- `src/locales/` — `en.json`, `am.json`, `fr.json`, `ar.json`.
- `functions/src/index.ts` — 16 Firebase callable Cloud Functions.
- `firestore.rules`, `storage.rules`, `firestore.indexes.json`, `firebase.json`, `firebase-blueprint.json`, `firestore.rules.test.ts`.
- `docs/` — 13 existing guides + this master doc.

---

## 04. Design System & Brand Identity

- **Colors:** Grass Green `#65A84F`, Botanical Green `#315B36`, Dark Green `#203D2A`, Golden LED `#D5AA55`, Champagne Gold `#C9A66B`, Natural Wood `#A8794F`, Light Natural Wood `#C39A70`, Warm Ivory `#F5F1E7`, White `#FFFFFF`, Dark Text `#292E29`, Muted Text `#777B73`, Border `#E8E5DA`.
- **Surfaces:** Light/dark morphic glass panels, golden LED hairline rules, botanical green accents, `tabular-nums`, and `.ltr-isolate` wrappers for phone numbers, SKUs, prices, and 24-hour times inside RTL Arabic views.
- **Footer effect (`HoloMosaic`):** Uses `#4b7b02` base + `#eab308` metallic sheen with a dark botanical readability gradient overlay so text contrast remains high.

---

## 05. Routes & Portal Inventory (`src/App.tsx`)

| Portal | Layout | Routes |
|---|---|---|
| **Public & Shop** | `PublicLayout` *(includes `AuraHoloFooter`)* | `/`, `/services`, `/services/:serviceId`, `/shop`, `/shop/:productId`, `/cart`, `/checkout`, `/orders`, `/wellness`, `/about`, `/contact`, `/book`, `/booking/success`, `/login` |
| **Customer** | `CustomerIslandLayout` *(NO HoloMosaic footer)* | `/account`, `/account/bookings`, `/account/bookings/:bookingId`, `/account/payments`, `/account/profile` |
| **Operator** | `PortalLayout` *(mobile bottom nav)* | `/staff`, `/staff/calendar`, `/staff/appointments`, `/staff/appointments/:bookingId`, `/staff/customers` |
| **Reception** | `PortalLayout` | `/reception`, `/reception/calendar`, `/reception/bookings`, `/reception/bookings/new`, `/reception/walk-ins`, `/reception/customers`, `/reception/payments` |
| **Admin / Super Admin** | `PortalLayout` | `/admin` *(Super Admin only)*, `/admin/analytics` *(Super Admin only)*, `/admin/bookings`, `/admin/calendar`, `/admin/customers`, `/admin/services`, `/admin/shop` *(one-page shop management)*, `/admin/orders`, `/admin/orders/:orderId`, `/admin/resources`, `/admin/staff`, `/admin/payments`, `/admin/refunds`, `/admin/reports`, `/admin/audit-logs`, `/admin/settings` |
| **Redirects** | — | `/admin/products`, `/admin/products/new`, `/admin/products/:productId`, `/admin/product-categories`, `/admin/inventory`, `/admin/shop-settings` → `/admin/shop`; `/admin/website` → `/admin/bookings`; `*` → `/` |

---

## 06. HoloMosaic Premium Footer (`Phase 1.04`)

- **Files:** `src/components/footer/HoloMosaic.tsx`, `src/components/footer/HoloMosaic.css`, `src/components/footer/AuraHoloFooter.tsx`.
- **Scope:** Mounted exclusively in `src/app/layouts/PublicLayout.tsx`. Authenticated portals (`CustomerIslandLayout`, `PortalLayout`) do NOT render the WebGL canvas.
- **Transparency note on source:** The verbatim React Bits `HoloMosaic` GLSL paste in the Phase 1.04 prompt was truncated during context compaction. A clean, zero-dependency WebGL2 shader implementation was built to match all 17 exact configured props:
  `color="#4b7b02"`, `metalColor="#eab308"`, `spectrum="full"`, `tileSize={1}`, `gap={0.08}`, `scatter={0.3}`, `tilt={0.35}`, `saturation={0.1}`, `intensity={1.25}`, `ripple={0.6}`, `glitter={0.85}`, `sheen={0.8}`, `grain={0.08}`, `speed={0.5}`, `intro={true}`, `mouseInteraction={true}`, `flipOnClick={true}`.
- **Lifecycle & accessibility:** `ResizeObserver`, `IntersectionObserver` pause off-screen, `document.visibilitychange` pause, `prefers-reduced-motion` static mode, `webglcontextlost` handling, CSS botanical gradient fallback when WebGL2 is unavailable, touch-safe click-to-flip ignoring interactive controls, complete GPU buffer/program disposal on unmount.
- **Content truthfulness:** Displays active services only, configured contact phone/email only (shows `footer.contactPending` when unconfigured), valid `https://` social links only, Google Maps link (`https://maps.app.goo.gl/sBC1epR4XqYZsJGbA`), legal policy modals (Privacy, Terms, Booking Policy), upward-opening language switcher.
- **Status:** Implemented in code, compiled cleanly, TypeScript passed. Real-device GPU frame-rate QA: **Not yet verified**.

---

## 07. Mobile-First Customer Experience & Responsive Audit

- **Header & navigation:** Safe-area top inset (`env(safe-area-inset-top)`) in `PublicLayout.tsx`, mobile cart & menu buttons sized `h-11 w-11` (44×44 px), `aria-expanded` on drawer toggle.
- **Shop & cart polish (Phase 1.04):**
  - `ShopStorefrontPages.tsx`: category chips `min-h-[40px] flex-wrap` (no horizontal scrollbar); `ProductDetailPage` quantity stepper buttons bumped to `h-12 w-12` (48×48 px) with `h-12` Add to Cart button.
  - `ShopCheckoutAndOrdersPages.tsx`: `CartPage` rows stack vertically on narrow screens (`flex-col sm:flex-row`) so product titles never collapse at 360px width, with `h-10 w-10` stepper and delete controls.
- **Booking flow:** Compact mobile progress stepper, `min-h-[44px]` interactive tiles and buttons, 24-hour slot grid, state preserved across language switching and back navigation.
- **RTL Arabic:** Logical Tailwind utilities (`start`, `end`, `ms-`, `me-`, `ps-`, `pe-`, `text-start`) and `.ltr-isolate` on numeric/time/URL strings.
- **Known performance issue:** Main bundle is currently single-chunk (`dist/assets/index-DjUEpa1S.js` ≈ **5.2 MB**). Route-level lazy loading for admin/charts/`xlsx` is recommended for faster 3G/4G mobile load times.
- **Status:** Implemented in code & built cleanly; real iOS Safari / Android Chrome device testing: **Not yet verified**.

---

## 08. Multi-Person (Group) Booking Engine (`Phase 1.04`)

- **Core module:** `src/services/bookings/groupBooking.ts` (pure TypeScript, zero browser-only dependencies).
- **Capabilities:**
  - Audience modes: `JUST_ME`, `ME_AND_ANOTHER`, `OTHER_PEOPLE`.
  - Effective group limit computed from active `Service Operator` staff & configured resource capacities (`DEFAULT_GROUP_BOOKING_CONFIG.maxParticipants = 6`; marks `capacityEstimated = true` when physical room counts are not yet entered in Admin — never fabricates room quantities).
  - **Constraint-ordered backtracking allocator** (`checkGroupSlotAvailability`): orders most-constrained guests first (fewest eligible free operators, then fewest free rooms) and assigns distinct non-overlapping operators and resource slots atomically for every participant. **Never returns partial confirmations.**
  - Note: Initial greedy allocator missed valid mixed-service assignments (caught by Phase 1.04 unit tests and replaced with backtracking).
  - Alternative slot finder (`suggestedSlots`) returns nearby 24-hour slots fitting the entire group when the requested time is full.
  - Exact ETB pricing/deposit aggregation (`computeBookingPricingSummary`): returns `null` when any service price is unconfirmed (TBD); **zero invented group discounts**.
  - Idempotency key generator (`createIdempotencyKey`).
  - Operator privacy filter (`filterParticipantsForOperator`): limits operator views to assigned participants only without leaking organizer payment/email info.
- **UI integration:**
  - `BookingPage.tsx`: 7-step flow (`Service` → `Guests` → `Date` → `Time (24H)` → `Details` → `Review` → `Payment`), live `buildSlotAvailabilityMap`, per-guest name/optional phone/service fields, participant list on `BookingSuccessPage`.
  - `ReceptionPages.tsx`: guest count badges, group-aware `QuickReservationForm` enforcing availability and surfacing alternative slots.
  - `OperatorPages.tsx`: assigned participants only via `filterParticipantsForOperator`.
  - `CustomerPages.tsx`: guest-count badge, participant breakdown card, and status-clarity notice.
- **Unit test results (16/16 PASSED via esbuild + Node assert):**
  1. Time parsing & overlap detection — PASS
  2. Idempotency key uniqueness — PASS
  3. 1-person booking available — PASS
  4. 2-person same-service distinct staff & rooms — PASS
  5. 3-person same-service blocked when only 2 massage rooms exist — PASS
  6. 4-person mixed-service succeeds via backtracking — PASS
  7. Existing confirmed booking blocks overlap & returns alternatives — PASS
  8. Inactive service rejected atomically — PASS
  9. Exceeding max capacity rejected atomically — PASS
  10. Pricing aggregation exact ETB & zero invented discounts — PASS
  11. Pricing returns `null` when any service price is TBD — PASS
  12. `buildSlotAvailabilityMap` marks occupied hour unavailable — PASS
  13. Unconfigured resources mark `capacityEstimated = true` — PASS
  14. Input validation (organizer fields, min 2 guests, guest names) — PASS
  15. `buildGroupParticipants` snapshots price, duration & assignments — PASS
  16. `filterParticipantsForOperator` enforces privacy — PASS

---

## 09. Booking Lifecycle & Status Clarity

Honest status lifecycle enforced across UI copy (`groupBooking.statusClarityNote`, `footer.bookingPolicyBody`):
- **Requested / Awaiting Deposit (`PENDING` / `PENDING_PAYMENT`)** — Initial state upon customer submission; no live payment has been charged.
- **Confirmed (`CONFIRMED`)** — Assigned only after reception/staff verification or verified payment provider webhook.
- **Checked In (`CHECKED_IN`) → In Service (`IN_SERVICE`) → Completed (`COMPLETED`)**.
- **Cancelled (`CANCELLED`) / No Show (`NO_SHOW`)** — Excluded from active slot occupancy calculations (`ACTIVE_OCCUPYING_STATUSES`).

---

## 10. E-Commerce Shop, Cart & Unified One-Page Admin (`Phase 2.02` + `1.03`)

- **Starter catalog:** 3 starter cosmetic products (`src/services/shop/starterCosmetics.ts`) with bundled local imagery (`aura_argan_oil_*.jpg`, `aura_botanical_serum_*.jpg`, `aura_green_clay_mask_*.jpg`) ensure `/shop` and `/admin/shop` render real product cards immediately even when Firestore returns empty or read-gated results.
- **Customer flows:** `/shop` (search, category filter, sort, quick-add), `/shop/:productId` (variants, gallery, cosmetic details), `/cart` (revalidation, quantity stepper, remove), `/checkout` (signed-in customer, Ethiopian phone normalization, collection/delivery choice, honest non-live payment notice calling `createOrder`), `/orders` (history + timeline).
- **Admin management:** Unified single-page `/admin/shop` (`AdminShopManagementPage.tsx`) handles products, categories, inventory, and shop settings. Orders managed at `/admin/orders` and `/admin/orders/:orderId`.

---

## 11. Role-Based Access Control (RBAC) & Staff Management

Defined in `src/services/auth/permissions.ts`:
- `SUPER_ADMIN` — Full governance, protected staff/role changes, audit logs, settings, Overview, and Analytics.
- `MANAGER` (UI label: **Admin**) — Daily operations, bookings, services, resources, schedules, inventory, orders, reports. **Explicitly blocked from `/admin` Overview and `/admin/analytics`** via `SuperAdminOnlyRoute` and `superAdminOnly` sidebar filtering (redirects to `/admin/bookings`).
- `RECEPTIONIST` — Front-desk bookings, customers, walk-ins, order viewing.
- `MASSAGE_OPERATOR`, `WELLNESS_OPERATOR`, `NAIL_TECHNICIAN`, `MENS_GROOMING_OPERATOR` — Own profile, assigned appointments, status updates only.
- `ACCOUNTANT` — Financials, refunds, reports, orders, shop reports.
- **Bootstrap Super Admin email:** `thefeeddaily9@gmail.com` (referenced in `firestore.rules` & `storage.rules`).

---

## 12. Firebase Project & Environment Configuration

- **Project ID:** `starlit-seeker-bhl8x` *(Configured in Firebase)*
- **Named Firestore Database:** `ai-studio-auraspawellness-ceff485b-3816-4c39-b5e4-35a037541d99` *(Configured in `firebase.json` & `firebase-applet-config.json`)*
- **Storage Bucket:** `starlit-seeker-bhl8x.firebasestorage.app`
- **Local Emulator Ports (`firebase.json`):** Auth `9099`, Functions `5001`, Firestore `8080`, Storage `9199`, UI `4000`.
- **Env vars:** Template defined in `.env.example`; no secrets committed.

---

## 13. Firestore Collections (27 Registered)

Source of truth: `src/services/firestore/collections.ts`

1. `users`
2. `customerPreferences`
3. `staff`
4. `staffInvitations`
5. `roles`
6. `services`
7. `serviceCategories`
8. `resources`
9. `staffSchedules`
10. `bookings` *(supports optional group fields in Phase 1.04)*
11. `payments`
12. `paymentEvents`
13. `refunds`
14. `auditLogs`
15. `businessSettings`
16. `websiteContent`
17. `promotions`
18. `notifications`
19. `analyticsEvents`
20. `resourceReservations`
21. `systemSettings`
22. `products` *(Phase 2.02)*
23. `productCategories` *(Phase 2.02)*
24. `carts` *(Phase 2.02)*
25. `orders` *(Phase 2.02)*
26. `inventoryMovements` *(Phase 2.02)*
27. `shopSettings` *(Phase 2.02)*

See [FIRESTORE_DATA_DICTIONARY.md](./FIRESTORE_DATA_DICTIONARY.md) for field-level schemas.

---

## 14. Firestore Composite Indexes (17 Configured)

Source of truth: `firestore.indexes.json` *(Configured locally — deploy status: verify via Firebase CLI if running outside AI Studio)*:
- `services` (2 indexes)
- `bookings` (3 indexes: `customerUid+bookingDate`, `assignedStaffUids+bookingDate`, `bookingDate+startTime`)
- `staffInvitations` (1)
- `staffSchedules` (1)
- `auditLogs` (2)
- `payments` (1)
- `refunds` (1)
- `notifications` (1)
- `products` (2)
- `productCategories` (1)
- `orders` (1)
- `inventoryMovements` (1)

---

## 15. Firestore Security Rules (`firestore.rules`) — **DEPLOYED**

- **Status:** Deployed to Firebase in Phase 1.04 via `deploy_firebase`.
- Global default-deny safety net (`allow read, write: if false`).
- Strict email-verified identity helpers (`isVerifiedUser`, `isOwner`, `isBootstrappedAdmin`, active staff claim checks).
- **Phase 1.04 `isValidBooking` update:** Strictly typed optional group fields — `isGroupBooking` (bool), `bookingAudience` (`JUST_ME` | `ME_AND_ANOTHER` | `OTHER_PEOPLE`), `participantCount` (int `1..12`), `participants` (list ≤ 12), `idempotencyKey` (string ≤ 128). Zero permission checks loosened.

---

## 16. Firebase Storage Rules (`storage.rules`)

- **Status:** Configured locally; **manual deploy verification recommended** via Firebase CLI (`firebase deploy --only storage`).
- Default deny; image-only size/MIME checks across 9 match blocks:
  - `customer-avatars` (5 MB, owner/admin)
  - `staff-avatars` (5 MB, signed-in read, owner/admin write)
  - `services` (10 MB, public read, admin write)
  - `wellness-gallery` (10 MB, public read, admin write)
  - `website-content` (10 MB, public read, admin write)
  - `documents` (15 MB, private owner/Super Admin only)
  - `products` (10 MB, public read, admin write)
  - `product-drafts` (10 MB, **admin-only read/write**)
  - `product-categories` (10 MB, public read, admin write)

---

## 17. Cloud Functions (`functions/src/index.ts`) — **16 Callable Functions**

- **Status:** Implemented locally — **NOT deployed** (requires Firebase Blaze plan + `firebase deploy --only functions`).
- **Phase 2.01 (7):** `bootstrapSuperAdmin`, `createStaffInvitation`, `acceptStaffInvitation`, `revokeStaffInvitation`, `assignStaffRole`, `setStaffStatus`, `updateProtectedBusinessSettings`.
- **Phase 2.02 (8):** `createOrder`, `cancelOrder`, `updateOrderFulfillment`, `adjustInventory`, `publishProduct`, `updateProduct`, `manageProductCategory`, `releaseExpiredInventoryReservations`.
- **Phase 1.04 (1):** `createGroupBooking` (idempotency check, `email_verified` auth, atomic Firestore transaction checking active services/staff/resources overlaps, server-side ETB pricing/deposit math, writes `bookings` + `resourceReservations` + immutable `auditLogs`).

---

## 18. Internationalization (i18n) & RTL Audit

- **Locales:** `src/locales/en.json`, `am.json`, `fr.json`, `ar.json`.
- **Key count:** **893 keys per file** (28 top-level namespaces including Phase 1.04 `footer`, `groupBooking`, and Phase 1.05 `calWorkspace`).
- **Parity check:** Verified 0 missing / 0 extra keys across all 4 languages.
- **Compliance:** Zero `"Ritual"` / `"Rituals"`, zero `AM`/`PM` strings in locale/UI files.
- **Minor cleanup note:** `navigation.websiteCms` remains as an unused legacy key in all 4 JSON files.

---

## 19. Analytics, Reporting & Excel Export

- `AdminOverviewPage` (`/admin`, `SUPER_ADMIN` only) — Simplified executive summary.
- `AdminAnalyticsPage` (`/admin/analytics`, `SUPER_ADMIN` only) — Sortable, filterable analytics tables with real **Excel (`.xlsx`) export** powered by `xlsx` v0.18.5.
- `trackAuraEvent` (`src/services/firebase/analytics.ts`) records lightweight storefront/checkout events (`shop_view`, `product_view`, `begin_checkout`, `order_created`).

---

## 20. Audit Logging & Governance

- Immutable `auditLogs` collection records staff role changes, bookings, shop/inventory mutations, and protected settings updates.
- Dedicated view at `/admin/audit-logs` (`AdminAuditLogsPage`).
- Composite indexes configured for filtering by `actorRole` and `targetCollection` ordered by `timestamp DESC`.

---

## 21. Authentication & Security Posture

- Google Sign-In via Firebase Auth (`src/services/auth/googleAuthService.ts`).
- Client Firestore queries in admin views gated behind `authReady`, `isAuthenticated`, and role permission checks to eliminate unauthenticated permission-denied errors.
- Ethiopian phone normalization (`normalizeEthiopianPhone`) applied in checkout; SMS OTP verification is not yet connected to a live SMS provider.
- **Secret scan (Phase 1.04):** Verified zero private keys, service accounts, or gateway secrets committed in `src/`, `functions/src/`, or `docs/` (only prose warnings prohibiting them).

---

## 22. Payments & Gateways (Chapa / Telebirr)

- **Status:** **NOT live yet** (planned Phase 4).
- Checkout, booking review, terms modal, and payment labels explicitly inform users that online gateways (Chapa and Telebirr) are not yet connected and no automatic charges occur.
- Zero fabricated successful payment confirmations.

---

## 23. Media, Construction Gallery & Assets

- Official center location: `Bole Atlas, in front of Sapphire Hotel, Addis Ababa, Ethiopia` (`https://maps.app.goo.gl/sBC1epR4XqYZsJGbA`).
- Bundled spa & cosmetic photography lives in `src/assets/images/` (15 images, including 3 cosmetic product photos ~654–664 KB each).
- Real construction/progress photography will be uploaded via Firebase Storage (`wellness-gallery/`) once captured; `WellnessPage` stale CMS message was removed in Phase 1.04.

---

## 24. Build, Bundle & Performance Baseline

Measured from `vite build` (`compile_applet`) in Phase 1.04:
- `dist/assets/index-DjUEpa1S.js` — **5.2 MB** *(recommended future improvement: lazy-load admin routes, Recharts, and `xlsx`)*
- `dist/assets/index-DIuzqjJ3.css` — **102 KB**
- Cosmetic product JPGs bundled in `dist/assets/` — ~654–664 KB each *(recommended future improvement: WebP compression / responsive sizes)*
- `tsc --noEmit` (`lint_applet`) — **0 errors**

---

## 25. Automated Checks & Test Summary

| Check | Result | Notes |
|---|---|---|
| `compile_applet` (`vite build`) | **PASS** | Compiled cleanly |
| `lint_applet` (`tsc --noEmit`) | **PASS** | Zero TypeScript errors |
| Locale parity (`en`/`am`/`fr`/`ar`) | **PASS** | 817 keys each, 0 missing / 0 extra |
| `groupBooking.ts` unit tests | **16 / 16 PASS** | Caught & fixed greedy scheduling bug |
| `ZERO_RITUALS` grep | **PASS** | 0 matches in `src/` & `functions/src/` |
| `ZERO_AMPM` grep | **PASS** | 0 matches in locales/features/components |
| Secret scan | **PASS** | 0 secrets/private keys in code or docs |
| `deploy_firebase` (`firestore.rules`) | **PASS** | Rules deployed to Firebase |
| `firestore.rules.test.ts` (emulator) | **Not yet run in this env** | Requires local Firebase Emulator |

---

## 26. Known Technical Debt & Orphaned Files

1. `src/features/admin/AdminProductsAndCategories.tsx` — Unrouted legacy file referencing deprecated `/admin/products` routes. Safe to archive/remove in a future cleanup turn.
2. `src/features/admin/AdminInventoryAndOrders.tsx` — Still exports unused `AdminInventoryPage` and `AdminShopSettingsPage` alongside active `AdminOrdersPage` and `AdminOrderDetailPage`.
3. `src/locales/*.json` — Contains unused legacy key `navigation.websiteCms`.
4. Single-chunk JS bundle (**5.2 MB**) — Code splitting not yet implemented.
5. Three bundled cosmetic product JPGs (~655 KB each) — Can be compressed to WebP/AVIF.

---

## 27. Operational Runbook

- **Start development:** Managed automatically on port `3000` (`npm run dev`).
- **Type-check:** `npm run lint` (`tsc --noEmit`).
- **Production build:** `npm run build` (`vite build`).
- **Deploy Firestore rules:** Run via AI Studio `deploy_firebase` or `firebase deploy --only firestore:rules`.
- **Deploy Storage rules & Indexes (Blaze/CLI):** `firebase deploy --only storage,firestore:indexes`.
- **Deploy Cloud Functions (requires Blaze plan):** `firebase deploy --only functions`.
- **Manage products/shop:** `/admin/shop` (one-page console).
- **Change staff roles:** `/admin/staff` (Super Admin only; supports `MANAGER`/Admin, `RECEPTIONIST`, operators, `ACCOUNTANT`).

---

## 28. Backup, Recovery & Incident Response

See [BACKUP_AND_RECOVERY.md](./BACKUP_AND_RECOVERY.md). Recommended before go-live: enable scheduled Firestore managed exports to a private GCS bucket, configure budget alerts in GCP, and verify restore drills against a staging database.

---

## 29. Go-Live Readiness Checklist

- [x] Phase 1.01–1.04 frontend & booking engine compiled and type-checked
- [x] 4-language parity (`en`, `am`, `fr`, `ar` RTL) verified at 817 keys
- [x] `firestore.rules` updated & deployed with strict group-booking validation
- [x] Zero secrets, zero `"Ritual"`, zero `AM`/`PM`
- [ ] Upgrade Firebase project to **Blaze** & deploy 16 Cloud Functions (`functions/src/index.ts`)
- [ ] Deploy `storage.rules` & verify `firestore.indexes.json` live status
- [ ] Enter confirmed business phone, email, social URLs, room capacities, and final service prices in Admin
- [ ] Upload real construction/spa/product photos
- [ ] Connect Chapa & Telebirr payment gateways with server-side webhook verification (Phase 4)
- [ ] Execute real-device QA (iOS Safari, Android Chrome, WebGL fallback, RTL Arabic)
- [ ] Implement route-level code splitting for mobile bundle performance

---

## 30. Outstanding Risks & Honest Limitations

- **Cloud Functions undeployed:** `createOrder`, `createGroupBooking`, `adjustInventory`, and staff-invitation callables return errors until deployed on a Blaze-enabled Firebase project. Front-end flows surface honest error notices and never fabricate success.
- **Estimated capacity fallback:** When physical room capacities are empty in Admin, `computeEffectiveMaxParticipants` marks `capacityEstimated: true` so reception/customers understand capacity must still be confirmed.
- **No live payment processing:** Neither Chapa nor Telebirr is live.
- **HoloMosaic verbatim paste:** Because the prompt paste was truncated across compaction, the shader is a faithful custom WebGL2 implementation matching all 17 exact props rather than a byte-for-byte copy of the truncated snippet.

---

## 31. Phase Changelog

- **Phase 1.01 / 1.02:** Core luxury brand design system, public website, 4-language i18n with Arabic RTL, 24-hour `Africa/Addis_Ababa` scheduling, customer morphic glass island, receptionist/operator/admin portals.
- **Phase 2.01:** Firebase Auth (Google Sign-In), named Firestore DB (27 collections), strict `firestore.rules` & `storage.rules`, 17 composite indexes, 7 governance Cloud Functions, audit docs.
- **Phase 2.02:** Full e-commerce architecture (`/shop`, `/cart`, `/checkout`, `/orders`), 8 commerce Cloud Functions, inventory movement audit trail, starter cosmetic catalog.
- **Phase 1.03:** ContextMeter-inspired management visuals, unified one-page `/admin/shop`, 3 starter cosmetic products, Website CMS removal, `MANAGER` (Admin) role restriction (hiding Overview & Analytics), simplified Overview, sortable/filterable Excel-exportable Analytics (`xlsx`), auth-gated Firestore queries fixing permission errors.
- **Phase 1.04 (Current):**
  - `HoloMosaic` WebGL2 footer (`PublicLayout` only) with all 17 exact props, dark readability overlay, active services, legal modals, reduced motion, IO/visibility pause, fallback CSS.
  - Mobile polish across public header (safe-area, 44px controls), shop category filters, product detail quantity stepper (48px), and cart row wrapping.
  - Multi-person (group) booking engine (`groupBooking.ts` with constraint-ordered backtracking, `createGroupBooking` Cloud Function, strict `firestore.rules` update deployed, 7-step `BookingPage`, `ReceptionPages`, privacy-filtered `OperatorPages`, `CustomerPages`).
  - Added `footer.*` & `groupBooking.*` translations across all 4 locales (817 keys each, 100% parity).
  - Verified build, TypeScript, 16/16 unit tests, compliance checks, and produced this master documentation.
- **Google Maps Integration Fix:** Replaced static placeholder in `HomePage` Section 8 with live `@vis.gl/react-google-maps` component (`AuraGoogleMap.tsx`, exact coordinates `9.000303, 38.783766`), linked official short URL (`https://maps.app.goo.gl/sBC1epR4XqYZsJGbA`), provisioned `VITE_GOOGLE_MAPS_API_KEY`, added quota error handling banner.
- **Phase 1.05 (Current):**
  - Replaced Receptionist Calendar (`/reception/calendar`) with flagship Google Calendar-inspired `ReceptionCalendarWorkspace` while keeping `ScheduleCalendar.tsx` untouched for Admin & Operator routes.
  - Added pure unit-testable `src/services/bookings/calendarEngine.ts` (date math, Mon-start weeks, 42-cell month grid, business-hours bounds, overlap column packing, brand light/dark category palettes, conflict detector, 6-facet filter, group helpers, Firestore mapper).
  - Added `src/hooks/useRealtimeCalendarBookings.ts` using existing composite index `(bookingDate ASC, startTime ASC)` gated behind auth/role permissions with honest error handling (no silent sample fallback).
  - Built `CalendarFilterPanel`, `AppointmentDetailSheet` (working status actions, validated click-to-reschedule, cash record, editable notes, group breakdown, conflict warnings), and `QuickBookingModal` (phone/walk-in, customer lookup, group booking, availability check, live ETB pricing).
  - Extended `AuraProvider` with `rescheduleBooking`, `updateBookingPaymentStatus`, and `updateBookingNotes` + audit logging.
  - Added `calWorkspace.*` translations across all 4 locales (**893 keys each, 100% parity**).
  - Drag-and-drop rescheduling honestly documented as not implemented pending server-side callable (`docs/32_RECEPTIONIST_CALENDAR_AND_SCHEDULING.md`).
- **Phase 1.06:**
  - Full rebrand from `AURA Spa & Wellness` to **Bab's Dreams** across website, portals, metadata, templates, and documentation.
  - Simplified operating model to **Method 1 (Public Website + Receptionist System + Super Admin System)** with WhatsApp/Telegram communication templates and manual payment screenshot verification (no auto-confirm).
  - Removed online shop, customer portal, and Chapa checkout from active UI while preserving historical Firestore collections and rules.
- **Phase 1.07 (Current):**
  - Configured **24/7 operating hours (`00:00–24:00`, Monday–Sunday)**, `Africa/Addis_Ababa`, strict 24-hour `HH:mm` formatting, and midnight/overnight appointment projection across Day/Week/Month views without duplicating records.
  - Built pure **service-capacity scheduling engine** (`capacityEngine.ts`) covering all 11 Bab's Dreams services with exact concurrent unit counts and strictly separate VIP pools (`Single Body Massage`: 3, `Couple Body Massage`: 1, `Single Morocco`: 2, `Couple Morocco`: 2, `Feet Massage`: 7, `Woman Hair Dressing`: 8, `Woman Hair Dressing VIP`: 1, `Women Pedicure`: 3, `Women Pedicure VIP`: 1, `Men Pedicure`: 5, `Men Pedicure VIP`: 1). All prices and durations remain `TBD` (`null`).
  - Removed `Service Operator` role/assignments from active UI, navigation (`/staff` redirects to `/reception`), filters, booking forms, detail sheets, and preview switchers.
  - Upgraded **Receptionist Portal** (8 nav routes): date-selectable Overview with clickable KPIs & live room snapshot, full 24-hour Calendar with `Available Rooms & Stations` tab, `All Bookings` directory (search, 10 date presets, 9 sorts, multi-facet filters, pagination, row actions), shared capacity-validated `New Booking`/`Walk-ins` forms, dedicated `Available Rooms` page, `Customers` editor with clickable booking history, and `RescheduleModal` with self-exclusion, suggested slots, and audit trail (`rescheduleHistory`).
  - Updated Super Admin service & capacity editors, 24H business-hours toggles, and `reschedule_updated` WhatsApp/Telegram template.
  - Verified **4-locale parity (`en`, `am`, `fr`, `ar` RTL) at 980 keys each**, Phase 1.07 unit tests (24/7 wrap, overnight overlap, VIP isolation, reschedule self-exclusion, atomic group allocation), `vite build`, and `tsc --noEmit` (**0 errors**). See [34_BABS_DREAMS_24_7_SERVICE_CAPACITY_AND_RECEPTION_OPERATIONS.md](./34_BABS_DREAMS_24_7_SERVICE_CAPACITY_AND_RECEPTION_OPERATIONS.md).



---

## Phase 1.08 Update — Payment-First Operations, Reception Check-In, Immutable Financial Ledger & Owner Dashboard
See [35_BABS_DREAMS_PAYMENT_FIRST_OPERATIONS_AND_FINANCIAL_LEDGER.md](./35_BABS_DREAMS_PAYMENT_FIRST_OPERATIONS_AND_FINANCIAL_LEDGER.md) for full details and the Phase 1.08 acceptance matrix.
- Payment-first phone booking workflow (`PAYMENT_PENDING`, temporary holds disabled by default via `holdEnabled: false`, `holdMinutes: 30`).
- Unified walk-in booking + payment + immutable ledger + optional immediate check-in.
- Dedicated phone-search arrival check-in page (`/reception/checkin`).
- Immutable integer-santim `financialLedger` collection (`PAYMENT_RECEIVED`, `REFUND_ISSUED`, `EXPENSE_RECORDED`, `ADJUSTMENT`, `REVERSAL`), starts empty (`[]`), zero fake revenue.
- Owner Dashboard (`/admin`) and Financial Ledger (`/admin/ledger`) with reconciliation (8 exception classes), formula-safe CSV export, Recharts trends, Service Performance, and Receptionist Activity.
- Calendar confirmed-only default with `"Show pending requests"` toggle and desktop HTML5 drag-and-drop rescheduling with capacity recheck and confirmation dialog.
- Cloud Functions callables added in `functions/src/index.ts` (requires Blaze plan CLI deployment).


---

## Phases 2–5 Update — Mobile-First PWA, Booking Hardening, Rules Deploy & Performance Audit

- See [37_PHASE_3_BOOKING_ENGINE_AND_RESOURCE_MANAGEMENT.md](./37_PHASE_3_BOOKING_ENGINE_AND_RESOURCE_MANAGEMENT.md)
- See [38_PHASE_4_FINANCIAL_OPERATIONS_AND_RECEPTION_WORKFLOW.md](./38_PHASE_4_FINANCIAL_OPERATIONS_AND_RECEPTION_WORKFLOW.md)
- See [39_PHASE_5_SUPER_ADMIN_SECURITY_AND_PRODUCTION_LAUNCH.md](./39_PHASE_5_SUPER_ADMIN_SECURITY_AND_PRODUCTION_LAUNCH.md)
- See [40_FINAL_PERFORMANCE_AUDIT.md](./40_FINAL_PERFORMANCE_AUDIT.md)
- Added route-level `React.lazy()` code splitting, PWA manifest & branded icons, privacy-first Workbox `NetworkOnly` rules for all Firebase/API endpoints, offline indicator (RTL-safe), and mobile 5-step booking wizard with offline save guard.
- Fixed Vite 8 / Rolldown chunking so `vendor-charts` (`462.57 kB`) and `vendor-xlsx` (`278.42 kB`) are **not** preloaded on the public homepage (`740.99 kB` raw / `223.55 kB` gzip saved).
- Fixed `generateTimeSlots24(0, 23, 30)` to emit all **48** half-hour slots (`00:00`–`23:30`).
- Deployed hardened `firestore.rules` (explicit `paymentSettings`, `paymentProofs`, and `serviceCapacities` rules).
- Verified **4-locale parity (`en`, `am`, `fr`, `ar` RTL) at 1,004 leaf keys each** (0 missing, 0 extra) and all 7 automated `npx tsx` functional/security test groups passing.
