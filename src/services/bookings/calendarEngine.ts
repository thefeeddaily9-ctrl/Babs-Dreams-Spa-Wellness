import type {
  BookingRecord,
  BookingSource,
  BookingStatus,
  OpeningHoursItem,
  PaymentStatus,
  ServiceCategory,
  SpaResource,
  SpaService,
  StaffMember,
} from '@/src/types';
import type { FirestoreBookingDoc } from './bookingRepository';
import { parseTimeToMinutes, timeRangesOverlap } from './groupBooking';
import { formatAddisDateIso, pad2 } from '@/src/utils/timeFormat';
import type { CalendarFilterState, CalendarViewMode } from '@/src/components/calendar/calendarTypes';

// ---------------------------------------------------------------------------
// 1. Date & Range Helpers (timezone-safe YYYY-MM-DD arithmetic)
// ---------------------------------------------------------------------------

export function parseIsoDate(iso: string): Date {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return new Date();
  }
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
}

export function formatIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function addDaysIso(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + days);
  return formatIsoDate(d);
}

export function addMonthsIso(iso: string, months: number): string {
  const d = parseIsoDate(iso);
  const targetDay = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(targetDay, maxDay));
  return formatIsoDate(d);
}

/**
 * Returns the Monday YYYY-MM-DD of the week containing `isoDate` (ISO 8601 week).
 */
export function getWeekStartMonday(isoDate: string): string {
  const d = parseIsoDate(isoDate);
  const dow = d.getDay(); // 0=Sun..6=Sat
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diff);
  return formatIsoDate(d);
}

export function getWeekDates(isoDate: string): string[] {
  const start = getWeekStartMonday(isoDate);
  return Array.from({ length: 7 }, (_, i) => addDaysIso(start, i));
}

/**
 * Returns 42 ISO dates (6 weeks, Monday-first) covering the month of `isoDate`.
 */
export function getMonthGridDates(isoDate: string): string[] {
  const d = parseIsoDate(isoDate);
  const firstOfMonth = formatIsoDate(new Date(d.getFullYear(), d.getMonth(), 1, 12, 0, 0));
  const gridStart = getWeekStartMonday(firstOfMonth);
  return Array.from({ length: 42 }, (_, i) => addDaysIso(gridStart, i));
}

export function isSameMonth(isoA: string, isoB: string): boolean {
  return isoA.slice(0, 7) === isoB.slice(0, 7);
}

export function getVisibleDateRange(
  anchorDate: string,
  view: CalendarViewMode
): { startDate: string; endDate: string } {
  if (view === 'day') {
    return { startDate: anchorDate, endDate: anchorDate };
  }
  if (view === 'week') {
    const week = getWeekDates(anchorDate);
    return { startDate: week[0], endDate: week[6] };
  }
  if (view === 'month') {
    const grid = getMonthGridDates(anchorDate);
    return { startDate: grid[0], endDate: grid[grid.length - 1] };
  }
  // Schedule/list view covers 30 days centered slightly forward from anchor
  return {
    startDate: addDaysIso(anchorDate, -3),
    endDate: addDaysIso(anchorDate, 27),
  };
}

export function getLocaleDayShort(isoDate: string, locale: string): string {
  const map: Record<string, string> = {
    en: 'en-GB',
    am: 'am-ET',
    fr: 'fr-FR',
    ar: 'ar-EG',
  };
  try {
    return new Intl.DateTimeFormat(map[locale] ?? 'en-GB', { weekday: 'short' }).format(
      parseIsoDate(isoDate)
    );
  } catch {
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][parseIsoDate(isoDate).getDay()];
  }
}

export function getLocaleMonthYear(isoDate: string, locale: string): string {
  const map: Record<string, string> = {
    en: 'en-GB',
    am: 'am-ET',
    fr: 'fr-FR',
    ar: 'ar-EG',
  };
  try {
    return new Intl.DateTimeFormat(map[locale] ?? 'en-GB', {
      month: 'long',
      year: 'numeric',
    }).format(parseIsoDate(isoDate));
  } catch {
    return isoDate.slice(0, 7);
  }
}

export function getLocaleDayMonth(isoDate: string, locale: string): string {
  const map: Record<string, string> = {
    en: 'en-GB',
    am: 'am-ET',
    fr: 'fr-FR',
    ar: 'ar-EG',
  };
  try {
    return new Intl.DateTimeFormat(map[locale] ?? 'en-GB', {
      day: 'numeric',
      month: 'short',
    }).format(parseIsoDate(isoDate));
  } catch {
    return isoDate.slice(5);
  }
}

export function getAddisTodayIso(): string {
  return formatAddisDateIso(new Date());
}

// ---------------------------------------------------------------------------
// 2. Business Operating Hours Resolution (never assumes 24-hour operation)
// ---------------------------------------------------------------------------

export interface ResolvedDayHours {
  open: string;
  close: string;
  closed: boolean;
  openHour: number;
  closeHour: number;
  openMinutes: number;
  closeMinutes: number;
}

const DAY_INDEX_TO_NAMES: Record<number, string[]> = {
  0: ['sun', 'sunday'],
  1: ['mon', 'monday'],
  2: ['tue', 'tuesday'],
  3: ['wed', 'wednesday'],
  4: ['thu', 'thursday'],
  5: ['fri', 'friday'],
  6: ['sat', 'saturday'],
};

export function resolveBusinessHoursForDate(
  isoDate: string,
  openingHours: OpeningHoursItem[]
): ResolvedDayHours {
  const dow = parseIsoDate(isoDate).getDay();
  const keys = DAY_INDEX_TO_NAMES[dow] ?? [];
  const matched = openingHours.find((oh) => {
    const label = oh.day.trim().toLowerCase();
    return keys.some((k) => label === k || label.startsWith(k));
  });

  if (matched) {
    const openMin = parseTimeToMinutes(matched.open);
    const closeMin = parseTimeToMinutes(matched.close);
    const safeOpen = openMin >= 0 ? openMin : 8 * 60;
    const safeClose = closeMin > safeOpen ? closeMin : 21 * 60;
    return {
      open: matched.open || '08:00',
      close: matched.close || '21:00',
      closed: matched.closed,
      openHour: Math.floor(safeOpen / 60),
      closeHour: Math.ceil(safeClose / 60),
      openMinutes: safeOpen,
      closeMinutes: safeClose,
    };
  }

  return {
    open: '08:00',
    close: '21:00',
    closed: false,
    openHour: 8,
    closeHour: 21,
    openMinutes: 8 * 60,
    closeMinutes: 21 * 60,
  };
}

export function getGridHourBounds(
  dates: string[],
  openingHours: OpeningHoursItem[],
  bookings: BookingRecord[]
): { startHour: number; endHour: number } {
  let startHour = 23;
  let endHour = 0;

  for (const d of dates) {
    const h = resolveBusinessHoursForDate(d, openingHours);
    if (!h.closed) {
      startHour = Math.min(startHour, h.openHour);
      endHour = Math.max(endHour, h.closeHour);
    }
  }

  if (startHour > endHour) {
    startHour = 8;
    endHour = 21;
  }

  // Expand cleanly if any real booking falls slightly outside configured hours
  const dateSet = new Set(dates);
  for (const bk of bookings) {
    if (!dateSet.has(bk.date)) continue;
    const s = parseTimeToMinutes(bk.startTime);
    const e = parseTimeToMinutes(bk.endTime);
    if (s >= 0) startHour = Math.min(startHour, Math.floor(s / 60));
    if (e >= 0) endHour = Math.max(endHour, Math.ceil(e / 60));
  }

  return {
    startHour: Math.max(0, startHour),
    endHour: Math.min(23, Math.max(startHour + 1, endHour)),
  };
}

// ---------------------------------------------------------------------------
// 3. Google Calendar-Style Overlap Column Packing Algorithm
// ---------------------------------------------------------------------------

export interface PositionedBooking {
  booking: BookingRecord;
  startMin: number;
  endMin: number;
  laneIndex: number;
  totalLanes: number;
  topPx: number;
  heightPx: number;
}

/**
 * Packs overlapping bookings on a single day or lane into side-by-side columns
 * so no appointment ever obscures another.
 */
export function computeOverlapLayout(
  dayBookings: BookingRecord[],
  gridStartHour: number,
  hourHeightPx = 68,
  minHeightPx = 44
): PositionedBooking[] {
  const normalized = dayBookings
    .map((booking) => {
      const s = parseTimeToMinutes(booking.startTime);
      const e = parseTimeToMinutes(booking.endTime);
      const startMin = s >= 0 ? s : gridStartHour * 60;
      const endMin = e > startMin ? e : startMin + 45;
      return { booking, startMin, endMin };
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  // Build connected clusters of overlapping events
  const clusters: Array<typeof normalized> = [];
  for (const item of normalized) {
    const lastCluster = clusters[clusters.length - 1];
    if (lastCluster && lastCluster.some((other) => item.startMin < other.endMin)) {
      lastCluster.push(item);
    } else {
      clusters.push([item]);
    }
  }

  const results: PositionedBooking[] = [];
  const originMin = gridStartHour * 60;

  for (const cluster of clusters) {
    const laneEndTimes: number[] = [];
    const assigned = cluster.map((item) => {
      let laneIndex = laneEndTimes.findIndex((endT) => endT <= item.startMin);
      if (laneIndex === -1) {
        laneIndex = laneEndTimes.length;
        laneEndTimes.push(item.endMin);
      } else {
        laneEndTimes[laneIndex] = item.endMin;
      }
      return { ...item, laneIndex };
    });
    const totalLanes = Math.max(1, laneEndTimes.length);

    for (const entry of assigned) {
      const rawTop = ((entry.startMin - originMin) / 60) * hourHeightPx;
      const rawHeight = ((entry.endMin - entry.startMin) / 60) * hourHeightPx;
      results.push({
        booking: entry.booking,
        startMin: entry.startMin,
        endMin: entry.endMin,
        laneIndex: entry.laneIndex,
        totalLanes,
        topPx: Math.max(0, rawTop),
        heightPx: Math.max(minHeightPx, rawHeight - 2),
      });
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// 4. Category Color System & Separate Status Indicators (never color alone!)
// ---------------------------------------------------------------------------

export interface CategoryPalette {
  key: string;
  label: string;
  cardBg: string;
  cardBorder: string;
  accentBar: string;
  textPrimary: string;
  textMuted: string;
  darkBg: string;
  darkBorder: string;
  darkText: string;
  dotColor: string;
}

export interface CategoryVisual {
  bgClass: string;
  borderClass: string;
  accentClass: string;
  titleClass: string;
  metaClass: string;
  dotHex: string;
}

export function getCategoryPalette(
  serviceId: string,
  services: SpaService[],
  isDark = false
): CategoryVisual & { key: string } {
  const svc = services.find((s) => s.id === serviceId);
  const category: ServiceCategory | 'Other' = svc?.category ?? 'Other';
  const idLower = serviceId.toLowerCase();

  let key = 'neutral';
  if (idLower.includes('couple')) key = 'couples';
  else if (idLower.includes('moroccan') || idLower.includes('hammam')) key = 'moroccan';
  else if (category === 'Massage') key = 'massage';
  else if (category === 'Bath & Thermal') key = 'thermal';
  else if (category === 'Hands & Feet') key = 'hands';
  else if (category === 'Grooming') key = 'grooming';

  const palettes: Record<string, { light: CategoryVisual; dark: CategoryVisual }> = {
    massage: {
      light: {
        bgClass: 'bg-[#E9F3E5]/95 hover:bg-[#E1EEDB]',
        borderClass: 'border-[#65A84F]/40',
        accentClass: 'bg-[#315B36]',
        titleClass: 'text-[#1E3926]',
        metaClass: 'text-[#315B36]/85',
        dotHex: '#315B36',
      },
      dark: {
        bgClass: 'bg-[#1f3926]/95 hover:bg-[#26452e]',
        borderClass: 'border-[#65A84F]/45',
        accentClass: 'bg-[#65A84F]',
        titleClass: 'text-[#EBF5E7]',
        metaClass: 'text-[#A8CFA0]',
        dotHex: '#65A84F',
      },
    },
    couples: {
      light: {
        bgClass: 'bg-[#F8F0DD]/95 hover:bg-[#F3E7CC]',
        borderClass: 'border-[#D5AA55]/55',
        accentClass: 'bg-[#C9A66B]',
        titleClass: 'text-[#5A4217]',
        metaClass: 'text-[#74551B]/88',
        dotHex: '#C9A66B',
      },
      dark: {
        bgClass: 'bg-[#3a301c]/95 hover:bg-[#473a21]',
        borderClass: 'border-[#D5AA55]/50',
        accentClass: 'bg-[#D5AA55]',
        titleClass: 'text-[#F8ECCE]',
        metaClass: 'text-[#DFC48A]',
        dotHex: '#D5AA55',
      },
    },
    moroccan: {
      light: {
        bgClass: 'bg-[#F4EAE1]/95 hover:bg-[#EDE0D3]',
        borderClass: 'border-[#A8794F]/45',
        accentClass: 'bg-[#A8794F]',
        titleClass: 'text-[#4E341E]',
        metaClass: 'text-[#725033]/88',
        dotHex: '#A8794F',
      },
      dark: {
        bgClass: 'bg-[#3a2a1e]/95 hover:bg-[#463325]',
        borderClass: 'border-[#C39A70]/45',
        accentClass: 'bg-[#C39A70]',
        titleClass: 'text-[#F5E7DA]',
        metaClass: 'text-[#D7B99D]',
        dotHex: '#C39A70',
      },
    },
    thermal: {
      light: {
        bgClass: 'bg-[#E5F0EE]/95 hover:bg-[#DAE9E6]',
        borderClass: 'border-[#54837E]/40',
        accentClass: 'bg-[#3E6B66]',
        titleClass: 'text-[#21423F]',
        metaClass: 'text-[#3B625D]/88',
        dotHex: '#3E6B66',
      },
      dark: {
        bgClass: 'bg-[#1d3432]/95 hover:bg-[#24403d]',
        borderClass: 'border-[#6FA19B]/45',
        accentClass: 'bg-[#6FA19B]',
        titleClass: 'text-[#E1F1EF]',
        metaClass: 'text-[#A6CCC7]',
        dotHex: '#6FA19B',
      },
    },
    hands: {
      light: {
        bgClass: 'bg-[#F6E9EB]/95 hover:bg-[#F0DDE0]',
        borderClass: 'border-[#BD7B86]/40',
        accentClass: 'bg-[#A3646F]',
        titleClass: 'text-[#522D34]',
        metaClass: 'text-[#74454E]/88',
        dotHex: '#A3646F',
      },
      dark: {
        bgClass: 'bg-[#3a2428]/95 hover:bg-[#462c31]',
        borderClass: 'border-[#CC909A]/45',
        accentClass: 'bg-[#CC909A]',
        titleClass: 'text-[#F7E5E8]',
        metaClass: 'text-[#DDB5BC]',
        dotHex: '#CC909A',
      },
    },
    grooming: {
      light: {
        bgClass: 'bg-[#ECEEEB]/95 hover:bg-[#E2E5E0]',
        borderClass: 'border-[#697367]/40',
        accentClass: 'bg-[#465044]',
        titleClass: 'text-[#272D26]',
        metaClass: 'text-[#4F574D]/90',
        dotHex: '#465044',
      },
      dark: {
        bgClass: 'bg-[#282d27]/95 hover:bg-[#323831]',
        borderClass: 'border-[#8D968A]/45',
        accentClass: 'bg-[#8D968A]',
        titleClass: 'text-[#E7EAE6]',
        metaClass: 'text-[#BAC1B8]',
        dotHex: '#8D968A',
      },
    },
    neutral: {
      light: {
        bgClass: 'bg-[#F2EFE8]/95 hover:bg-[#EAE5DB]',
        borderClass: 'border-[#C8C2B4]',
        accentClass: 'bg-[#777B73]',
        titleClass: 'text-[#292E29]',
        metaClass: 'text-[#61655D]',
        dotHex: '#777B73',
      },
      dark: {
        bgClass: 'bg-[#2a2d27]/95 hover:bg-[#343831]',
        borderClass: 'border-[#6e7268]/45',
        accentClass: 'bg-[#9a9f94]',
        titleClass: 'text-[#EAECE6]',
        metaClass: 'text-[#BDC2B7]',
        dotHex: '#9a9f94',
      },
    },
  };

  return { ...(isDark ? palettes[key].dark : palettes[key].light), key };
}

// ---------------------------------------------------------------------------
// 5. Conflict Detection (Staff, Resource, Business Hours, Off-Shift)
// ---------------------------------------------------------------------------

export interface BookingConflict {
  bookingId: string;
  type: 'STAFF_OVERLAP' | 'RESOURCE_OVERLAP' | 'OUTSIDE_HOURS' | 'STAFF_UNAVAILABLE';
  message: string;
}

const NON_BLOCKING_STATUSES = new Set<BookingStatus>(['Cancelled', 'No-show', 'Expired']);

export function detectBookingConflicts(
  bookings: BookingRecord[],
  staff: StaffMember[],
  resources: SpaResource[],
  openingHours: OpeningHoursItem[]
): Map<string, BookingConflict[]> {
  const conflicts = new Map<string, BookingConflict[]>();
  const add = (bookingId: string, c: BookingConflict) => {
    const arr = conflicts.get(bookingId) ?? [];
    arr.push(c);
    conflicts.set(bookingId, arr);
  };

  const staffMap = new Map(staff.map((s) => [s.id, s]));
  const active = bookings.filter((b) => !NON_BLOCKING_STATUSES.has(b.bookingStatus));

  // Business hours & staff status checks
  for (const bk of active) {
    const hrs = resolveBusinessHoursForDate(bk.date, openingHours);
    const sMin = parseTimeToMinutes(bk.startTime);
    const eMin = parseTimeToMinutes(bk.endTime);
    if (hrs.closed) {
      add(bk.id, {
        bookingId: bk.id,
        type: 'OUTSIDE_HOURS',
        message: 'Scheduled on a closed day.',
      });
    } else if (sMin >= 0 && eMin >= 0 && (sMin < hrs.openMinutes || eMin > hrs.closeMinutes)) {
      add(bk.id, {
        bookingId: bk.id,
        type: 'OUTSIDE_HOURS',
        message: `Outside business hours (${hrs.open}–${hrs.close}).`,
      });
    }

    const member = staffMap.get(bk.assignedStaffId);
    if (member && (member.status === 'Suspended' || member.availability === 'Off Shift')) {
      add(bk.id, {
        bookingId: bk.id,
        type: 'STAFF_UNAVAILABLE',
        message: `${member.name} is ${member.status === 'Suspended' ? 'suspended' : 'off shift'}.`,
      });
    }
  }

  // Pairwise overlap checks per date
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      if (a.date !== b.date) continue;
      if (!timeRangesOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) continue;

      const staffIdsA = new Set(
        a.participants && a.participants.length > 0
          ? a.participants.map((p) => p.assignedOperatorId).filter(Boolean)
          : [a.assignedStaffId]
      );
      const staffIdsB = new Set(
        b.participants && b.participants.length > 0
          ? b.participants.map((p) => p.assignedOperatorId).filter(Boolean)
          : [b.assignedStaffId]
      );

      for (const sid of staffIdsA) {
        if (sid && staffIdsB.has(sid)) {
          const stfName = staffMap.get(sid)?.name ?? sid;
          add(a.id, {
            bookingId: a.id,
            type: 'STAFF_OVERLAP',
            message: `Staff conflict: ${stfName} also assigned to ${b.reference}.`,
          });
          add(b.id, {
            bookingId: b.id,
            type: 'STAFF_OVERLAP',
            message: `Staff conflict: ${stfName} also assigned to ${a.reference}.`,
          });
        }
      }

      const resA = (a.participants?.flatMap((p) => p.assignedResourceIds) ?? [a.resourceName]).filter(
        (r) => r && !r.toLowerCase().includes('tbd') && !r.toLowerCase().includes('spaces held')
      );
      const resB = new Set(
        (b.participants?.flatMap((p) => p.assignedResourceIds) ?? [b.resourceName]).filter(
          (r) => r && !r.toLowerCase().includes('tbd') && !r.toLowerCase().includes('spaces held')
        )
      );

      for (const r of resA) {
        if (!resB.has(r)) continue;
        const baseId = r.split('#')[0];
        const cfg = resources.find((x) => x.id === baseId || x.name === r);
        const cap = typeof cfg?.capacity === 'number' && cfg.capacity > 0 ? cfg.capacity : 1;
        if (cap === 1 || r.includes('#')) {
          add(a.id, {
            bookingId: a.id,
            type: 'RESOURCE_OVERLAP',
            message: `Resource conflict with ${b.reference} (${r}).`,
          });
          add(b.id, {
            bookingId: b.id,
            type: 'RESOURCE_OVERLAP',
            message: `Resource conflict with ${a.reference} (${r}).`,
          });
        }
      }
    }
  }

  return conflicts;
}

// ---------------------------------------------------------------------------
// 6. Combined Multi-Facet Filter
// ---------------------------------------------------------------------------

export function countActiveFilters(filters: CalendarFilterState): number {
  let n = 0;
  if (filters.staffId !== 'all') n++;
  if (filters.serviceId !== 'all') n++;
  if (filters.category !== 'all') n++;
  if (filters.resourceId !== 'all') n++;
  if (filters.bookingStatus !== 'all') n++;
  if (filters.paymentStatus !== 'all') n++;
  if (filters.source !== 'all') n++;
  return n;
}

export function filterCalendarBookings(
  bookings: BookingRecord[],
  filters: CalendarFilterState,
  services: SpaService[],
  resources: SpaResource[]
): BookingRecord[] {
  const serviceMap = new Map(services.map((s) => [s.id, s]));
  const query = filters.search.trim().toLowerCase();
  const targetResource =
    filters.resourceId !== 'all'
      ? resources.find((r) => r.id === filters.resourceId)
      : undefined;

  return bookings.filter((bk) => {
    if (filters.staffId !== 'all') {
      const assignedMatches = bk.assignedStaffId === filters.staffId;
      const participantMatches =
        bk.participants?.some((p) => p.assignedOperatorId === filters.staffId) ?? false;
      if (!assignedMatches && !participantMatches) return false;
    }

    if (filters.serviceId !== 'all') {
      const svcMatches = bk.serviceId === filters.serviceId;
      const participantSvcMatches =
        bk.participants?.some((p) => p.serviceId === filters.serviceId) ?? false;
      if (!svcMatches && !participantSvcMatches) return false;
    }

    if (filters.category !== 'all') {
      const svc = serviceMap.get(bk.serviceId);
      const participantCatMatches =
        bk.participants?.some((p) => serviceMap.get(p.serviceId)?.category === filters.category) ??
        false;
      if (svc?.category !== filters.category && !participantCatMatches) return false;
    }

    if (filters.resourceId !== 'all') {
      const needle = (targetResource?.name.split(' ')[0] ?? filters.resourceId).toLowerCase();
      const idNeedle = filters.resourceId.toLowerCase();
      const directMatch =
        bk.resourceName.toLowerCase().includes(needle) ||
        bk.resourceName.toLowerCase().includes(idNeedle);
      const participantMatch =
        bk.participants?.some((p) =>
          p.assignedResourceIds.some(
            (rid) => rid.toLowerCase().includes(idNeedle) || rid.toLowerCase().includes(needle)
          )
        ) ?? false;
      if (!directMatch && !participantMatch) return false;
    }

    if (filters.bookingStatus !== 'all' && bk.bookingStatus !== filters.bookingStatus) {
      return false;
    }

    if (filters.paymentStatus !== 'all' && bk.paymentStatus !== filters.paymentStatus) {
      return false;
    }

    if (filters.source !== 'all' && bk.source !== filters.source) {
      return false;
    }

    if (query) {
      const haystack = [
        bk.reference,
        bk.customerName,
        bk.customerPhone,
        bk.customerEmail,
        bk.serviceName,
        bk.assignedStaffName,
        bk.resourceName,
        ...(bk.participants?.map((p) => `${p.fullName} ${p.phone ?? ''} ${p.serviceNameSnapshot}`) ?? []),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

// ---------------------------------------------------------------------------
// 7. Group Booking Display Helpers
// ---------------------------------------------------------------------------

export function getBookingParticipantCount(bk: BookingRecord): number {
  if (typeof bk.participantCount === 'number' && bk.participantCount > 0) {
    return bk.participantCount;
  }
  if (bk.participants && bk.participants.length > 0) return bk.participants.length;
  return 1;
}

export function getBookingDistinctServiceCount(bk: BookingRecord): number {
  if (bk.participants && bk.participants.length > 0) {
    return new Set(bk.participants.map((p) => p.serviceId)).size;
  }
  return 1;
}

export function getBookingDisplayCustomer(bk: BookingRecord): string {
  const count = getBookingParticipantCount(bk);
  const cleanName = bk.customerName.replace(/\s*\(Sample\)|\s*\(Demo\)/gi, '').trim() || bk.customerName;
  if (count > 1) {
    return `${cleanName} + ${count - 1}`;
  }
  return cleanName;
}

export function getBookingDurationMinutes(bk: BookingRecord): number {
  const s = parseTimeToMinutes(bk.startTime);
  const e = parseTimeToMinutes(bk.endTime);
  if (s >= 0 && e > s) return e - s;
  return 60;
}

// ---------------------------------------------------------------------------
// 8. Firestore Booking -> Calendar BookingRecord Mapper
// ---------------------------------------------------------------------------

const FS_STATUS_MAP: Record<string, BookingStatus> = {
  PENDING: 'Draft',
  PENDING_PAYMENT: 'Awaiting Deposit',
  CONFIRMED: 'Confirmed',
  CHECKED_IN: 'Checked In',
  IN_SERVICE: 'In Service',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'No-show',
  EXPIRED: 'Expired',
};

const FS_PAYMENT_MAP: Record<string, PaymentStatus> = {
  UNPAID: 'Not Started',
  PENDING: 'Pending',
  DEPOSIT_PAID: 'Partially Paid',
  PARTIALLY_PAID: 'Partially Paid',
  PAID: 'Paid',
  FAILED: 'Failed',
  REFUNDED: 'Refunded',
  PARTIALLY_REFUNDED: 'Partially Refunded',
};

export function mapFirestoreBookingToRecord(
  doc: FirestoreBookingDoc & {
    isGroupBooking?: boolean;
    bookingAudience?: BookingRecord['bookingAudience'];
    participantCount?: number;
    participants?: BookingRecord['participants'];
    idempotencyKey?: string;
    createdAt?: unknown;
  },
  staff: StaffMember[],
  resources: SpaResource[]
): BookingRecord {
  const firstStaffId = doc.assignedStaffUids?.[0] ?? '';
  const firstStaff = staff.find((s) => s.id === firstStaffId);
  const firstResourceId = doc.resourceIds?.[0] ?? '';
  const firstResource = resources.find((r) => r.id === firstResourceId);
  const formatMoney = (v: number | null | undefined) =>
    typeof v === 'number' ? `ETB ${v.toLocaleString('en-US')}` : 'TBD';

  const source: BookingSource =
    doc.bookingSource === 'ONLINE' || doc.bookingSource === 'PHONE' || doc.bookingSource === 'WALK_IN'
      ? doc.bookingSource
      : 'PHONE';

  return {
    id: doc.id,
    reference: doc.bookingReference,
    serviceId: doc.serviceIds?.[0] ?? 'single-massage',
    serviceName:
      doc.serviceNameSnapshots?.join(', ') || doc.serviceIds?.join(', ') || 'Spa Treatment',
    customerId: doc.customerUid,
    customerName: doc.customerNameSnapshot || 'Guest',
    customerFirstName: (doc.customerNameSnapshot || 'Guest').split(' ')[0],
    customerPhone: doc.customerPhoneSnapshot || '—',
    customerEmail: doc.customerEmailSnapshot || '—',
    date: doc.bookingDate,
    startTime: doc.startTime,
    endTime: doc.endTime,
    assignedStaffId: firstStaffId || 'unassigned',
    assignedStaffName: firstStaff?.name || (doc.assignedStaffUids?.length ? `${doc.assignedStaffUids.length} assigned` : 'Unassigned'),
    resourceName: firstResource?.name || firstResourceId || 'Unassigned',
    source,
    bookingStatus: FS_STATUS_MAP[doc.bookingStatus] ?? 'Awaiting Deposit',
    paymentStatus: FS_PAYMENT_MAP[doc.paymentStatus] ?? 'Pending',
    priceLabel: formatMoney(doc.priceETB),
    depositLabel: formatMoney(doc.depositRequiredETB),
    paidLabel: formatMoney(doc.amountPaidETB),
    remainingLabel: formatMoney(doc.remainingBalanceETB),
    notes: doc.customerNotes || undefined,
    isGroupBooking: doc.isGroupBooking ?? ((doc.participantCount ?? 1) > 1),
    bookingAudience: doc.bookingAudience,
    participantCount: doc.participantCount ?? doc.participants?.length ?? 1,
    participants: doc.participants,
    totalPriceETB: doc.priceETB ?? null,
    totalDepositRequiredETB: doc.depositRequiredETB ?? null,
    remainingBalanceETB: doc.remainingBalanceETB ?? null,
    idempotencyKey: doc.idempotencyKey,
    createdAt: `${doc.bookingDate} ${doc.startTime}`,
    isSampleData: true,
  };
}
