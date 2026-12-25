# Bab's Dreams — Phase 1.07: 24/7 Operations, Service Capacity & Reception System

## 1. Operating Model Summary
- **Business Name:** Bab's Dreams
- **Operating Hours:** 24/7 — Monday through Sunday, `00:00–24:00` (continuous, overnight-safe)
- **Timezone:** `Africa/Addis_Ababa` (strict 24-hour `HH:mm`, zero AM/PM)
- **Currency:** `ETB` (unconfirmed prices and durations remain `null` / `TBD` — never invented)
- **Active Roles:** Public Website + Receptionist System + Super Admin System
- **Removed Role:** Service Operator portal and operator-based booking assignments are removed from active scheduling. Legacy `/staff` routes redirect to `/reception`.

## 2. Exact 11 Services & Separate VIP Capacities
| Service ID | Service Name | Concurrent Units | VIP Isolation |
|---|---|---:|---|
| `single-body-massage` | Single Body Massage | 3 | Standard |
| `couple-body-massage` | Couple Body Massage | 1 | Standard |
| `single-morocco` | Single Morocco | 2 | Standard |
| `couple-morocco` | Couple Morocco | 2 | Standard |
| `feet-massage` | Feet Massage | 7 | Standard |
| `woman-hair-dressing` | Woman Hair Dressing | 8 | Standard |
| `woman-hair-dressing-vip` | Woman Hair Dressing VIP | 1 | **VIP (Strictly Separate)** |
| `women-pedicure` | Women Pedicure | 3 | Standard |
| `women-pedicure-vip` | Women Pedicure VIP | 1 | **VIP (Strictly Separate)** |
| `men-pedicure` | Men Pedicure | 5 | Standard |
| `men-pedicure-vip` | Men Pedicure VIP | 1 | **VIP (Strictly Separate)** |

**Total Concurrent Units:** 34 active rooms/stations across 11 strictly isolated pools.

## 3. Core Scheduling Architecture
- **Authoritative Engine:** `src/services/bookings/capacityEngine.ts`
  - Calculates live availability using epoch-minute intervals so midnight-crossing sessions (e.g. `23:30–00:30` with `endDate = next day`) never miss overlaps on either day.
  - Cancelled, No-show, and Expired bookings release capacity immediately.
  - Group and mixed-service bookings use `allocateGroupCapacity` atomically — no partial allocations are committed if any service lacks capacity.
  - Unconfigured service durations default internally to a 60-minute scheduling block without displaying invented durations.
- **Overnight Calendar Projection:** `src/services/bookings/calendarEngine.ts`
  - `projectBookingsForDate` projects overnight appointments onto Day 1 (`23:30–24:00 → +1d`) and Day 2 (`00:00–00:30 cont.`) without duplicating the booking record.
- **Rescheduling:** `src/components/reception/RescheduleModal.tsx`
  - 3-step workflow (`Select` → `Confirm` → `Updated + Manual Share`) with 24-hour slot grid, smart alternatives (`Next`, `Earlier`, `Later`, other dates), self-exclusion during validation, preserved reference/payments/proofs, audit entry, and `rescheduleHistory` tracking.

## 4. Upgraded Reception Navigation (8 Items)
1. **Overview** (`/reception`) — Sortable date selector, 8 clickable KPI cards, chronological schedule, Needs Attention queue, compact live room availability.
2. **Calendar** (`/reception/calendar`) — Continuous `00:00–24:00` Day / Week / Month / Schedule views plus inline **Available Rooms & Stations** tab.
3. **All Bookings** (`/reception/bookings`) — Search by name, normalized phone, reference, or group participant; 10 date presets; 9 sorts; multi-facet filters; pagination; quick Open/Move/Check In actions.
4. **New Booking** (`/reception/bookings/new`) — Shared capacity-aware phone booking form with customer lookup, dynamic guest cap matching actual service capacity, and post-creation WhatsApp/copy share card.
5. **Walk-ins** (`/reception/walk-ins`) — Shared capacity-aware walk-in registration form.
6. **Customers** (`/reception/customers`) — Searchable directory with edit modal, duplicate phone guard, clickable booking history, reschedule shortcuts, and New Booking for Guest action.
7. **Available Rooms & Stations** (`/reception/availability`) — Dedicated read-only live unit availability page with expandable unit cards.
8. **Payments** (`/reception/payments`) — Manual payment proof verification queue and payment ledger (uploading a proof never auto-confirms payment or booking).

## 5. Super Admin Configuration
- **Services (`/admin/services`):** Edit all 11 services (`name`, `category`, `shortDescription`, `priceAmount`, `durationMinutes`, `isVip`, `allowGroupBooking`, `active`, `onlineBookingEnabled`).
- **Service Capacities (`/admin/resources`):** Edit `totalUnits`, custom `unitLabels`, maintenance `blockedUnitIndices`, and pool active status across all 11 services with audit logging.
- **Business & Contact (`/admin/business`):** Per-day `Open 24H` (`00:00–24:00`) toggle, contact placeholders kept safe from broken public links.
- **Message Templates (`/admin/templates`):** Includes `reschedule_updated` in `en`, `am`, `fr`, and `ar` (RTL).

## 6. Verification Notes
- Unit tests executed via `npx tsx` verify exact 11 capacities, VIP isolation, midnight wrapping, overnight overlap projection, cancelled booking release, atomic group allocation, and self-excluding reschedule validation.
- All 4 locales maintain 100% key parity (980 keys each).
- Production build, lint, and dev server restart verified.
