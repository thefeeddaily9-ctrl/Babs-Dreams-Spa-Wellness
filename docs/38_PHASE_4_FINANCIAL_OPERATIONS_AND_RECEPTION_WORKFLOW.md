# Bab's Dreams — Phase 4: Financial Operations & Reception Workflow

## Payment-First Operational Flow
1. Receptionist records customer details (full name, phone, optional alt phone), participant list, preferred 24H date/time, and notes via the **5-step mobile wizard** (`Customer → Services → Schedule → Payment → Review`) on phones/tablets or full layout on desktop.
2. Receptionist sends configured bank payment instructions via WhatsApp or Telegram (placeholders remain blank until real accounts are configured).
3. Customer transfers payment and sends screenshot proof.
4. Authorized staff inspect the proof (`paymentProofs` metadata + `payment-proofs/{bookingId}/{fileName}` in Storage, max 10 MB image/PDF, immutable create-only).
5. Pending proofs **never** count as revenue or collected cash.
6. Only posted `PAYMENT_RECEIVED` entries inside `financialLedger` affect verified paid totals and booking confirmation state.
7. Partial payments compute `outstandingMinor = totalAmountMinor - netPaidMinor` accurately in integer **ETB santim** (`1 ETB = 100 santim`).
8. Corrections use immutable `REVERSAL` / `ADJUSTMENT` / `REFUND_ISSUED` entries — historical ledger rows are never edited or deleted.

## Offline Safety & Duplicate Guard
- Global `<OfflineIndicator />` warns immediately when disconnected (RTL-centered properly in Arabic).
- Booking creation form blocks saving/payment confirmation when offline while preserving the user's on-screen draft (`offline.bookingGuard` + toast).
- `isSubmitting` guard prevents duplicate taps/submits.
- Service worker enforces strict `NetworkOnly` for all Firebase/Firestore/Auth/Storage/Functions domains and `/api/*` — **zero private financial, customer, booking, or proof data is cached offline**.

## Receptionist Mobile UX
- Thumb-zone bottom navigation (`Overview`, `Calendar`, `Check-in`, `Payments`) on mobile; remaining routes inside `44×44px` drawer.
- Calendar defaults to agenda/schedule view on narrow mobile screens (`< 768px`).
- Receptionist ledger table automatically converts to readable stacked cards on mobile (`< md`).
- Arrival check-in normalizes Ethiopian phone numbers (`+251 9...` ↔ `09...`) across organizer, alt phone, profile, and participants.

## Verification Performed
- Automated `npx tsx` tests passed for: integer ETB santim conversion/parsing/formatting (including typographic minus `−ETB`), pending proof exclusion, empty default summary (`netOperatingResultMinor: null` without expenses), partial payments, immutable reversals, duplicate transaction reference detection, CSV formula neutralization (`'=cmd|danger`), proof file extension/traversal/size validation, and Ethiopian phone check-in lookup.
