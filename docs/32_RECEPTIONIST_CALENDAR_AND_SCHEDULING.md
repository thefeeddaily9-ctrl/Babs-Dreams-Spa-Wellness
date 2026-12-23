# 32. Receptionist Calendar & Real-Time Scheduling (Phase 1.05)

**Last updated:** Phase 1.05 (2026-12-23)  
**Route:** `/reception/calendar` (`ReceptionCalendarPage` → `<ReceptionCalendarWorkspace />`)  
**Preserved existing calendar:** `src/components/calendar/ScheduleCalendar.tsx` remains untouched for Admin (`/admin/calendar`) and Service Operator (`/staff/calendar`) routes.

---

## 1. Design Direction & Reference Synthesis

The Receptionist Calendar synthesizes all three Phase 1.05 design references using the AURA botanical, ivory, wood, and golden LED brand system:

- **Light SaaS scheduling grid (Default):** Soft category-tinted appointment cards, dark botanical active day highlight (`#203D2A`), live current-time indicator line with dark `HH:mm` pill timestamp (strict 24-hour `Africa/Addis_Ababa`), status indicator pills inside cards (icon/dot + label — never color alone), horizontal category filter pills.
- **Google Calendar-inspired workspace layout:** Clear `Calendar` heading + booking/hours/alerts summary, `View by` tabs (`Appointments`, `Staff`, `Rooms & Resources`), compact toolbar (`Search`, `Filter` with active count badge, Light/Dark toggle, `Walk-ins`, `+ New booking`), date navigation (`<`, `>`, range title, `Today`, date picker), and `Day | Week | Month | Schedule` switcher.
- **Optional Dark calendar surface mode:** Available via the sun/moon toggle in the header while keeping Light mode as the default. Subtle start-side accent bars (`start-0`, RTL-safe) and crisp dark-mode contrast palettes.

---

## 2. Component Architecture

| File | Responsibility |
|---|---|
| `src/components/calendar/calendarTypes.ts` | Shared types (`CalendarViewMode`, `CalendarOrganizeMode`, `CalendarThemeMode`, `CalendarFilterState`, `PrefillSlot`). |
| `src/services/bookings/calendarEngine.ts` | Pure, unit-testable scheduling engine: date math, Monday-first weeks, 42-cell month grid, business hours resolution (`cms.openingHours`), overlap column packing, brand category palettes (light & dark), conflict detector, 6-facet filter, group display helpers, Firestore booking mapper. |
| `src/hooks/useRealtimeCalendarBookings.ts` | Real-time Firestore `onSnapshot` subscription using existing composite index `(bookingDate ASC, startTime ASC)`, gated behind `authReady`, `isAuthenticated`, and role permissions. |
| `src/components/calendar/CalendarFilterPanel.tsx` | 6-facet combined filter bar (desktop inline) and slide-up drawer (mobile). |
| `src/components/calendar/AppointmentDetailSheet.tsx` | Desktop slide-over drawer / mobile bottom sheet showing booking info, group participants breakdown, payment summary, conflict alerts, editable notes, contact links (`tel:` / `mailto:`), and working lifecycle actions. |
| `src/components/calendar/QuickBookingModal.tsx` | Modal launched from `+ New booking`, `Walk-ins`, or clicking any empty time slot. Supports customer phone lookup, group participants, real `checkGroupSlotAvailability` validation, alternative 24H slots, and live ETB pricing. |
| `src/components/calendar/ReceptionCalendarWorkspace.tsx` | Main workspace combining all 4 views, 3 organization modes, live Addis Ababa time indicator, mobile 7-day strip, floating FAB, and honest error/connection states. |

---

## 3. Views & Organization Modes

### Views
- **Week (Desktop default `>=768px`):** Mon–Sun 7 columns, vertical hour grid derived from `cms.openingHours` (expands if a booking falls outside configured hours), true minute-based vertical positioning and heights, side-by-side column packing for overlapping appointments.
- **Day:** Full business-hours single-day grid with current-time indicator and click-to-book empty slots.
- **Month:** 42-cell Monday-first calendar grid with per-day appointment counts, category-tinted compact pills, group icons, and `+N more` action switching directly to Day view.
- **Schedule / List (Mobile default `<768px`):** Chronological date-grouped cards optimized for touch screens, paired with a horizontal 7-day strip picker and floating `+ New booking` button.

### Organization Modes (`View by`)
- **Appointments:** Standard date-column schedule.
- **Staff:** Active service operator lanes displaying role/availability badge, 24-hour shift range, assigned bookings (including group participant matches), conflict markers, and empty slot click prefilling `staffId`.
- **Rooms & Resources:** Real configured resources from `resources` state (never inventing unconfigured room counts) showing capacity label, category, reservations, conflict markers, and empty slot click prefilling `resourceId`.

---

## 4. Data Source, Security & Real-Time Firestore Query

- **Query pattern:** `collection(db, 'bookings')`, `where('bookingDate', '>=', startDate)`, `where('bookingDate', '<=', endDate)`, `orderBy('bookingDate', 'asc')`, `orderBy('startTime', 'asc')`, `limit(200)`.
- **Existing Composite Index reused:** `bookings (bookingDate ASC, startTime ASC)` already present in `firestore.indexes.json` — zero index changes required.
- **Permission gating:** `useRealtimeCalendarBookings` only attaches `onSnapshot` when `firebaseConfigured && authReady && isAuthenticated` and the user has `SUPER_ADMIN`, `MANAGER`, `RECEPTIONIST`, `edit_bookings`, or `create_bookings`.
- **Honest error handling:** If an authenticated live query fails (e.g. network or rules error), the calendar displays a clear error banner with a **Retry** button and renders `[]` — it **never** silently substitutes sample/preview data.
- **Preview mode:** When unauthenticated or offline, the calendar clearly displays the `Demo Preview` badge and operates on session preview state with audit entries tagged `Completed (Demo)`.

---

## 5. Actions, Rescheduling & Honest Limitations

### Implemented Actions (in `AppointmentDetailSheet` & `AuraProvider`)
- **Check In**, **Start Service**, **Complete**
- **Validated Click-to-Reschedule:** Runs `checkGroupSlotAvailability` (excluding the booking itself to prevent self-conflict) before updating date/time and suggests alternative 24-hour slots when unavailable. Logs an audit record.
- **Record Cash Payment (Demo):** Marks `Paid` or `Partially Paid` with honest non-live notice and logs an audit entry.
- **Cancel Booking (with explicit confirmation step)** and **No-show**
- **Editable Notes** + `tel:` / `mailto:` contact links + link to `/reception/bookings`.

### Honest Limitations (NOT Implemented)
- **Drag-and-drop rescheduling:** **Not implemented.** Live rescheduling should execute atomically through a dedicated server-side Cloud Function (`rescheduleBooking`) to guarantee transaction safety across `bookings` and `resourceReservations`. Until that callable is deployed, validated click-to-reschedule is provided inside the detail drawer.
- **Live server-side booking mutations:** When connected to live Firebase records (`source === 'live'`), client-side status/reschedule/cash buttons intentionally warn that verified backend endpoints are required rather than faking writes or bypassing security rules.

---

## 6. Conflict Detection, Accessibility & Localization

- **Conflict detector (`detectBookingConflicts`):** Flags `STAFF_OVERLAP`, `RESOURCE_OVERLAP` (respecting configured `capacity`), `OUTSIDE_HOURS`, and `STAFF_UNAVAILABLE` (`Suspended` / `Off Shift`). Surfaced both visually on cards (`AlertTriangle` + subtle border highlight) and in full detail inside `AppointmentDetailSheet`.
- **Group bookings:** Rendered as a single parent booking card (`Organizer + N`), participant count badge, distinct service count, and complete per-guest breakdown inside the detail drawer.
- **Strict time & terminology:** `Africa/Addis_Ababa`, strict 24-hour `HH:mm` (zero AM/PM), zero `"Ritual"`/`"Rituals"`.
- **RTL & i18n:** 76 new `calWorkspace.*` keys added to `en.json`, `am.json`, `fr.json`, and `ar.json` (total **893 keys each, 100% parity**). Uses logical Tailwind utilities (`start`, `end`, `ms-`, `me-`, `ps-`, `pe-`, `text-start`, `insetInlineStart`) and `.ltr-isolate` on dates, times, phones, and references.
- **Accessibility:** Keyboard focus rings, `aria-label`s on icon buttons and empty hour slots, `role="dialog"` / `aria-modal="true"` on the detail sheet, and status dots/icons paired with text labels.
