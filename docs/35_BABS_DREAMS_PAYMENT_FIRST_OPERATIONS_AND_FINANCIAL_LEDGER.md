# 35 — Bab's Dreams Payment-First Operations & Digital Financial Ledger (Phase 1.08)

## Overview
Phase 1.08 transforms Bab's Dreams into a cohesive **receptionist-managed, payment-first** operating system backed by an **immutable integer-santim Financial Ledger** (`financialLedger`), preserving all 11 Bab's Dreams services, separate VIP capacities, 24/7 continuous `00:00–24:00` scheduling (`Africa/Addis_Ababa`, strict 24-hour `HH:mm`), and historical Firestore collections.

## Core Operating Workflow
1. **Telephone Booking (`PHONE`)**: Saved in `bookings` as `PAYMENT_PENDING` (not confirmed yet). Receptionist collects full name, phone, optional alternative phone, participants, per-participant service selection, date, 24H time, and notes, checks capacity, and shares official bank details manually via WhatsApp/Telegram.
2. **Temporary Capacity Hold Policy**: Disabled by default (`holdEnabled: false`, `holdMinutes: 30`) so unpaid phone requests do not block physical rooms/stations. Configurable by Super Admin under **Business & Contact**.
3. **Payment Evidence & Verification**: Receptionist reviews WhatsApp/Telegram payment screenshots or records direct payments (supports partial & multiple payments per booking) in **Reception → Payments**. Screenshots never count as revenue until manually verified and posted to `financialLedger` as `PAYMENT_RECEIVED`.
4. **Capacity Recheck Before Confirmation**: Verifying payment rechecks service capacity across all participants before transitioning `PAYMENT_PENDING → CONFIRMED`. If a slot became unavailable, verified payments remain preserved while reception reschedules.
5. **Walk-in Workflow (`WALK_IN`)**: Uses the exact same booking, payment, and immutable `financialLedger` system with optional immediate payment verification, slot confirmation, and check-in.
6. **Arrival Phone Check-in (`/reception/checkin`)**: Normalized Ethiopian phone matching (`09...` ↔ `+2519...`) across organizer phone, alternative phone, customer profile, and participant phones, supporting whole-group and individual participant check-in.

## Financial Integrity & Immutable Ledger
- **Integer Minor Units**: All monetary calculations run in integer **ETB santim** (`1 ETB = 100 santim`, `src/utils/money.ts`). Zero floating-point math.
- **Immutable `financialLedger` Collection**: Entry types `PAYMENT_RECEIVED`, `REFUND_ISSUED`, `EXPENSE_RECORDED`, `ADJUSTMENT`, `REVERSAL`. Firestore rules disallow all client writes (`allow create, update, delete: if false;`) and restrict reads to finance-authorized roles (`SUPER_ADMIN`, `MANAGER`, `ACCOUNTANT`).
- **Honest Empty Default**: `financialLedger` initializes empty (`[]`) until real verified payments exist. Owner Dashboard charts show `"No verified financial transactions recorded yet."` rather than fabricated revenue.
- **Reconciliation Engine (`src/services/finance/ledgerEngine.ts`)**: Surfaces 8 exception classes (`UNVERIFIED_PROOF`, `AMOUNT_MISMATCH`, `DUPLICATE_REFERENCE`, `ORPHAN_PAYMENT`, `PAYMENT_ON_CANCELLED`, `REFUND_PENDING`, `MISSING_EVIDENCE`, `LEDGER_DISCREPANCY`).
- **CSV Export**: Formula-injection safe (`=`, `+`, `-`, `@`, `\t`, `\r` neutralized) matching active ledger filters.

## Calendar Upgrades
- Shows **confirmed appointments only by default**, with a `"Show pending requests"` toggle displaying `PAYMENT_PENDING` requests with distinct dashed amber non-reserving styling.
- **Desktop HTML5 Drag-and-Drop Rescheduling**: Dropping a confirmed card onto an hour slot rechecks capacity across all participants, shows a confirmation dialog with old vs new time and preserved verified payments, and commits atomically (or rejects on conflict). Mobile continues to use `<RescheduleModal />`.

## Backend & Security Artifacts
- `firestore.rules`: Extended `isValidBooking` with optional Phase 1.08 fields + immutable `/financialLedger/{entryId}` rules.
- `storage.rules`: Unchanged private `/payment-proofs/{bookingId}/{fileName}` blocking overwrite/delete (≤10 MB PDF/JPG/PNG/WEBP).
- `firestore.indexes.json`: Added 3 `financialLedger` composite indexes.
- `firebase-blueprint.json`: Added `FinancialLedgerEntry` entity and path.
- `functions/src/index.ts`: Added 4 privileged callables (`recordVerifiedPaymentAndLedger`, `createLedgerReversalOrAdjustment`, `confirmPaymentFirstBooking`, `rescheduleBookingAtomic`). Note: deploying Cloud Functions requires Firebase Blaze plan CLI deployment.

## Honest Boundaries
- Bank statements, WhatsApp Business API, and Telegram bots are **manual** in this phase — staff verify transfers manually and launch pre-filled messages.
- Prices, durations, phone, WhatsApp, Telegram, email, and bank account numbers remain placeholders/`TBD` until configured by Super Admin.
- In preview mode, UI state runs locally; live Firestore writes are gated by security rules and Cloud Functions callables.

## Phase 1.08 Acceptance Matrix
| Feature | Implemented | Configured | Deployed | Tested |
|---|---|---|---|---|
| Payment-first phone booking (`PAYMENT_PENDING`) | Yes | Yes (hold disabled default) | Rules/Frontend | Yes |
| Walk-in unified booking + ledger + check-in | Yes | Yes | Frontend | Yes |
| Arrival phone check-in (`/reception/checkin`) | Yes | Yes | Frontend | Yes |
| Immutable `financialLedger` (integer ETB santim) | Yes | Yes | Rules pending deploy | Yes |
| Direct partial/multiple payments & discrepancy queue | Yes | Yes | Frontend | Yes |
| Reconciliation (8 exception types) & CSV export | Yes | Yes | Frontend | Yes |
| Owner Dashboard (`/admin`) with ledger-only Recharts | Yes | Yes | Frontend | Yes |
| Calendar confirmed-only default + desktop drag-and-drop | Yes | Yes | Frontend | Yes |
| Temporary hold policy toggle in Business Config | Yes | Yes (default `false`) | Frontend | Yes |
| 4-language parity (`en`, `am`, `fr`, `ar` RTL) | Yes | Yes | Frontend | Yes |
| Cloud Functions callables (`functions/src/index.ts`) | Yes | Yes | No (Blaze CLI required) | Compiled |
| Automated bank/WhatsApp/Telegram integrations | Manual only | N/A | N/A | N/A |
