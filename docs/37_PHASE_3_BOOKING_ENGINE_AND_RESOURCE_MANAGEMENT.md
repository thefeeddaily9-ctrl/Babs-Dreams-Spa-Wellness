# Bab's Dreams — Phase 3: Booking Engine & Resource Management

## Business Model (Strict)
- Three experiences only: **Public website**, **Receptionist workspace**, and **Super Admin / Owner dashboard**.
- Receptionist-managed, **payment-first** workflow (`PHONE CALL → RECORD DETAILS → BANK INSTRUCTIONS → WHATSAPP/TELEGRAM PROOF → MANUAL VERIFICATION → CONFIRMED → ARRIVAL CHECK-IN`).
- Walk-ins share the exact same booking, capacity, payment, and immutable ledger infrastructure as telephone bookings.
- Excluded by design: customer portal/accounts, online checkout, Chapa checkout, product shop/cart, and service operator assignments.

## 24/7 Service Capacity Configuration (11 Pools)
| Service | Service ID | Configured Units | Unit Labels |
| :--- | :--- | :---: | :--- |
| Single Body Massage | `single-body-massage` | 3 | Room 1–3 |
| Couple Body Massage | `couple-body-massage` | 1 | Couple Suite 1 |
| Single Morocco | `single-morocco` | 2 | Hammam 1–2 |
| Couple Morocco | `couple-morocco` | 2 | Couple Hammam 1–2 |
| Feet Massage | `feet-massage` | 7 | Chair 1–7 |
| Woman Hair Dressing | `woman-hair-dressing` | 8 | Station 1–8 |
| Woman Hair Dressing VIP | `woman-hair-dressing-vip` | 1 | VIP Suite 1 |
| Women Pedicure | `women-pedicure` | 3 | Station 1–3 |
| Women Pedicure VIP | `women-pedicure-vip` | 1 | VIP Station 1 |
| Men Pedicure | `men-pedicure` | 5 | Station 1–5 |
| Men Pedicure VIP | `men-pedicure-vip` | 1 | VIP Station 1 |

Prices and durations remain configurable by Super Admin — no unverified prices or durations are invented.

## Core Engine Guarantees (`src/services/bookings/capacityEngine.ts` & `src/utils/timeFormat.ts`)
- **Strict 24-hour `HH:mm`** across all pickers and schedules (zero AM/PM).
- **48 half-hour slots (`00:00`–`23:30`)**: Fixed boundary in `generateTimeSlots24(0, 23, 30)` so `23:30` is included in every 24/7 day.
- **Overnight date wrap**: `addMinutesWithDateWrap` computes explicit `endDate`, `endTime`, `crossesMidnight`, and `dayOffset`. Bookings from `23:30` to `00:30` properly block `00:00` on the following calendar day.
- **VIP pool isolation**: Standard and VIP service pools never mix (e.g., occupying `women-pedicure-vip` leaves all 3 `women-pedicure` stations free).
- **All-or-nothing group allocation**: `allocateGroupCapacity` returns zero assignments if any participant in a group lacks capacity, and `suggestAlternativeSlots` proposes earlier/later same-day and next-day 24H slots.
- **Atomic backend callables (`functions/src/index.ts`)**: `createCapacityBookingAtomic` (multi-participant `1..12`, capacity-locked, idempotency replay safe, server-side integer ETB santim math, saved as `PAYMENT_PENDING`) and `rescheduleBookingAtomic` (overnight `endDate` support).

## Verification Performed
- Automated `npx tsx` tests passed for: 11 capacity counts, 48 strict 24H slots (`00:00..23:30`), overnight wrap & overlap conflict blocking, VIP pool isolation, group rollback, distinct multi-guest unit IDs, and alternative slot suggestions.
- **Deployment status note**: `functions/node_modules` is not installed in this container; Cloud Functions source is ready and requires Blaze billing + Firebase CLI deployment outside AI Studio.
