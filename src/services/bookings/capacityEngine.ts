/**
 * Bab's Dreams — Phase 1.07 Authoritative 24/7 Service Capacity Engine.
 *
 * Schedules appointments purely from configured service room/station capacity.
 * - Zero operator assignments required.
 * - Strict 24-hour timeline supporting overnight appointments crossing midnight (e.g. 23:30–00:30).
 * - VIP service capacities are strictly separate from standard service pools.
 * - Cancelled, No-show, and Expired bookings release capacity immediately.
 * - Atomic group allocation: either every participant gets a valid unit or the allocation fails.
 */

import type {
  BookingRecord,
  BookingStatus,
  OpeningHoursItem,
  ServiceCapacity,
  SpaService,
} from '@/src/types';
import {
  addDaysToIsoDate,
  addMinutesWithDateWrap,
  formatBookingIntervalLabel,
  parseLocalDateTimeToEpochMin,
  resolveEffectiveEndDate,
  toMinutes24,
  formatTime24,
} from '@/src/utils/timeFormat';

export const NON_OCCUPYING_BOOKING_STATUSES: ReadonlySet<BookingStatus> = new Set([
  'Cancelled',
  'No-show',
  'Expired',
]);

/**
 * Fallback duration used ONLY for slot-collision bounding when a service's real
 * duration has not yet been configured by Super Admin. Never displayed as an
 * official service duration in UI copy.
 */
export const UNCONFIGURED_SCHEDULING_BLOCK_MINUTES = 60;

export function buildUnitLabels(totalUnits: number, prefix = 'Unit'): string[] {
  const safe = Math.max(0, Math.floor(totalUnits));
  return Array.from({ length: safe }, (_, i) => `${prefix} ${i + 1}`);
}

export const INITIAL_SERVICE_CAPACITIES: ServiceCapacity[] = [
  {
    id: 'cap-single-body-massage',
    serviceId: 'single-body-massage',
    displayName: 'Single Body Massage',
    totalUnits: 3,
    active: true,
    unitLabels: buildUnitLabels(3, 'Room'),
    blockedUnitIndices: [],
  },
  {
    id: 'cap-couple-body-massage',
    serviceId: 'couple-body-massage',
    displayName: 'Couple Body Massage',
    totalUnits: 1,
    active: true,
    unitLabels: ['Couple Suite 1'],
    blockedUnitIndices: [],
  },
  {
    id: 'cap-single-morocco',
    serviceId: 'single-morocco',
    displayName: 'Single Morocco',
    totalUnits: 2,
    active: true,
    unitLabels: buildUnitLabels(2, 'Hammam'),
    blockedUnitIndices: [],
  },
  {
    id: 'cap-couple-morocco',
    serviceId: 'couple-morocco',
    displayName: 'Couple Morocco',
    totalUnits: 2,
    active: true,
    unitLabels: buildUnitLabels(2, 'Couple Hammam'),
    blockedUnitIndices: [],
  },
  {
    id: 'cap-feet-massage',
    serviceId: 'feet-massage',
    displayName: 'Feet Massage',
    totalUnits: 7,
    active: true,
    unitLabels: buildUnitLabels(7, 'Chair'),
    blockedUnitIndices: [],
  },
  {
    id: 'cap-woman-hair-dressing',
    serviceId: 'woman-hair-dressing',
    displayName: 'Woman Hair Dressing',
    totalUnits: 8,
    active: true,
    unitLabels: buildUnitLabels(8, 'Station'),
    blockedUnitIndices: [],
  },
  {
    id: 'cap-woman-hair-dressing-vip',
    serviceId: 'woman-hair-dressing-vip',
    displayName: 'Woman Hair Dressing VIP',
    totalUnits: 1,
    active: true,
    unitLabels: ['VIP Suite 1'],
    blockedUnitIndices: [],
  },
  {
    id: 'cap-women-pedicure',
    serviceId: 'women-pedicure',
    displayName: 'Women Pedicure',
    totalUnits: 3,
    active: true,
    unitLabels: buildUnitLabels(3, 'Station'),
    blockedUnitIndices: [],
  },
  {
    id: 'cap-women-pedicure-vip',
    serviceId: 'women-pedicure-vip',
    displayName: 'Women Pedicure VIP',
    totalUnits: 1,
    active: true,
    unitLabels: ['VIP Station 1'],
    blockedUnitIndices: [],
  },
  {
    id: 'cap-men-pedicure',
    serviceId: 'men-pedicure',
    displayName: 'Men Pedicure',
    totalUnits: 5,
    active: true,
    unitLabels: buildUnitLabels(5, 'Station'),
    blockedUnitIndices: [],
  },
  {
    id: 'cap-men-pedicure-vip',
    serviceId: 'men-pedicure-vip',
    displayName: 'Men Pedicure VIP',
    totalUnits: 1,
    active: true,
    unitLabels: ['VIP Station 1'],
    blockedUnitIndices: [],
  },
];

export function resolveUnitLabels(capacity: ServiceCapacity): string[] {
  const total = Math.max(0, Math.floor(capacity.totalUnits));
  const custom = capacity.unitLabels ?? [];
  return Array.from({ length: total }, (_, i) => custom[i]?.trim() || `Unit ${i + 1}`);
}

export function getServiceCapacity(
  capacities: ServiceCapacity[],
  serviceId: string
): ServiceCapacity | undefined {
  return capacities.find((c) => c.serviceId === serviceId || c.id === serviceId);
}

export function isBookingOccupying(booking: BookingRecord): boolean {
  return !NON_OCCUPYING_BOOKING_STATUSES.has(booking.bookingStatus);
}

/**
 * Returns absolute [startEpochMin, endEpochMin) for a booking, properly supporting
 * overnight intervals crossing midnight.
 */
export function getBookingEpochInterval(booking: {
  date: string;
  startTime: string;
  endTime: string;
  endDate?: string;
}): [number, number] {
  const start = parseLocalDateTimeToEpochMin(booking.date, booking.startTime);
  const effEndDate = resolveEffectiveEndDate(
    booking.date,
    booking.startTime,
    booking.endTime,
    booking.endDate
  );
  let end = parseLocalDateTimeToEpochMin(effEndDate, booking.endTime);
  if (end <= start) {
    end = start + UNCONFIGURED_SCHEDULING_BLOCK_MINUTES;
  }
  return [start, end];
}

export function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function getEffectiveDurationMinutes(service?: SpaService | null): number {
  if (service && typeof service.durationMinutes === 'number' && service.durationMinutes > 0) {
    return service.durationMinutes;
  }
  return UNCONFIGURED_SCHEDULING_BLOCK_MINUTES;
}

export type CapacityHealthStatus = 'available' | 'limited' | 'full' | 'inactive';

export interface UnitAvailabilityDetail {
  index: number;
  unitId: string;
  unitLabel: string;
  state: 'free' | 'occupied' | 'blocked';
  bookingId?: string;
  bookingReference?: string;
  customerName?: string;
  timeRange?: string;
  bookingStatus?: BookingStatus;
}

export interface ServiceAvailabilitySnapshot {
  serviceId: string;
  capacityId: string;
  displayName: string;
  date: string;
  startTime: string;
  endTime: string;
  endDate: string;
  crossesMidnight: boolean;
  totalUnits: number;
  blockedUnits: number;
  activeUnits: number;
  reservedUnits: number;
  availableUnits: number;
  status: CapacityHealthStatus;
  unitStatuses: UnitAvailabilityDetail[];
  overlappingBookings: BookingRecord[];
}

function getDayName(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return 'Monday';
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/**
 * Checks whether an interval falls within configured operating hours.
 * When hours are 00:00–24:00 (24/7), every start time and overnight span is permitted.
 */
export function isIntervalWithinOpeningHours(
  dateIso: string,
  startTime: string,
  durationMinutes: number,
  openingHours?: OpeningHoursItem[]
): { allowed: boolean; reason?: string } {
  if (!openingHours || openingHours.length === 0) {
    return { allowed: true };
  }
  const dayRule = openingHours.find(
    (h) => h.day.toLowerCase() === getDayName(dateIso).toLowerCase()
  );
  if (!dayRule) return { allowed: true };
  if (dayRule.closed) {
    return { allowed: false, reason: `Closed on ${dayRule.day}.` };
  }
  const openMin = toMinutes24(dayRule.open);
  const closeMin = dayRule.close === '24:00' ? 1440 : toMinutes24(dayRule.close);
  if (openMin === 0 && closeMin >= 1440) {
    return { allowed: true };
  }
  const startMin = toMinutes24(startTime);
  const endMin = startMin + Math.max(1, durationMinutes);
  // Check start day hours
  if (startMin < openMin || startMin >= closeMin) {
    return {
      allowed: false,
      reason: `Outside ${dayRule.day} operating hours (${dayRule.open}–${dayRule.close}).`,
    };
  }
  if (endMin <= 1440) {
    if (endMin > closeMin) {
      return {
        allowed: false,
        reason: `Appointment runs past ${dayRule.day} closing time (${dayRule.close}).`,
      };
    }
    return { allowed: true };
  }
  // Overnight wrap — verify next day opens at 00:00
  const nextIso = addDaysToIsoDate(dateIso, 1);
  const nextRule = openingHours.find(
    (h) => h.day.toLowerCase() === getDayName(nextIso).toLowerCase()
  );
  if (nextRule && !nextRule.closed && toMinutes24(nextRule.open) === 0 && closeMin >= 1440) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: `Overnight span crosses closed hours between ${dayRule.day} and ${getDayName(nextIso)}.`,
  };
}

/**
 * Counts how many units of `serviceId` a single booking reserves.
 * Supports both single bookings and multi-person/mixed-service group bookings.
 */
function extractReservedUnitsForService(
  booking: BookingRecord,
  serviceId: string
): Array<{ participantName?: string; preferredUnitId?: string }> {
  if (booking.isGroupBooking && booking.participants && booking.participants.length > 0) {
    const activeParticipants = booking.participants.filter(
      (p) => p.participantStatus !== 'CANCELLED' && p.participantStatus !== 'NO_SHOW'
    );
    const matching = activeParticipants.filter((p) => p.serviceId === serviceId);
    if (matching.length > 0) {
      return matching.map((p) => ({
        participantName: p.fullName || booking.customerName,
        preferredUnitId: p.assignedResourceIds?.[0],
      }));
    }
    return [];
  }
  if (booking.serviceId !== serviceId) return [];
  const count = Math.max(1, booking.participantCount ?? 1);
  return Array.from({ length: count }, (_, idx) => ({
    participantName: booking.customerName,
    preferredUnitId: booking.assignedUnitIds?.[idx],
  }));
}

export function computeCapacityStatus(
  active: boolean,
  activeUnits: number,
  availableUnits: number
): CapacityHealthStatus {
  if (!active || activeUnits <= 0) return 'inactive';
  if (availableUnits <= 0) return 'full';
  if (availableUnits === 1 || availableUnits / activeUnits <= 0.35) return 'limited';
  return 'available';
}

export interface ComputeAvailabilityParams {
  serviceId: string;
  date: string;
  startTime: string;
  durationMinutes?: number;
  bookings: BookingRecord[];
  capacities: ServiceCapacity[];
  services?: SpaService[];
  excludeBookingId?: string;
}

/**
 * Computes exact live room/station availability for a single service across a requested interval.
 * Handles overnight intervals across midnight, maintenance-blocked units, and group bookings.
 */
export function computeServiceAvailabilityAt(
  params: ComputeAvailabilityParams
): ServiceAvailabilitySnapshot {
  const {
    serviceId,
    date,
    startTime,
    bookings,
    capacities,
    services,
    excludeBookingId,
  } = params;

  const service = services?.find((s) => s.id === serviceId);
  const cap = getServiceCapacity(capacities, serviceId);
  const duration =
    params.durationMinutes && params.durationMinutes > 0
      ? params.durationMinutes
      : getEffectiveDurationMinutes(service);

  const wrapped = addMinutesWithDateWrap(date, startTime, duration);
  const reqStart = parseLocalDateTimeToEpochMin(date, startTime);
  const reqEnd = reqStart + Math.max(1, duration);

  if (!cap) {
    return {
      serviceId,
      capacityId: `cap-${serviceId}`,
      displayName: service?.name ?? serviceId,
      date,
      startTime,
      endTime: wrapped.endTime,
      endDate: wrapped.endDate,
      crossesMidnight: wrapped.crossesMidnight,
      totalUnits: 0,
      blockedUnits: 0,
      activeUnits: 0,
      reservedUnits: 0,
      availableUnits: 0,
      status: 'inactive',
      unitStatuses: [],
      overlappingBookings: [],
    };
  }

  const labels = resolveUnitLabels(cap);
  const blockedSet = new Set(
    (cap.blockedUnitIndices ?? []).filter((idx) => idx >= 0 && idx < cap.totalUnits)
  );

  const unitStatuses: UnitAvailabilityDetail[] = labels.map((label, idx) => ({
    index: idx,
    unitId: `${cap.id}:${idx}`,
    unitLabel: label,
    state: blockedSet.has(idx) ? 'blocked' : 'free',
  }));

  const overlappingBookings: BookingRecord[] = [];
  const pendingUnpinned: Array<{ booking: BookingRecord; labelName: string }> = [];

  for (const bk of bookings) {
    if (excludeBookingId && bk.id === excludeBookingId) continue;
    if (!isBookingOccupying(bk)) continue;

    const claims = extractReservedUnitsForService(bk, serviceId);
    if (claims.length === 0) continue;

    const [bkStart, bkEnd] = getBookingEpochInterval(bk);
    if (!intervalsOverlap(reqStart, reqEnd, bkStart, bkEnd)) continue;

    overlappingBookings.push(bk);
    const timeRange = formatBookingIntervalLabel(bk.date, bk.startTime, bk.endTime, bk.endDate);

    // First pass: assign pinned unit IDs if free
    for (const claim of claims) {
      let assigned = false;
      if (claim.preferredUnitId) {
        const idx = unitStatuses.findIndex(
          (u) => u.unitId === claim.preferredUnitId && u.state === 'free'
        );
        if (idx >= 0) {
          unitStatuses[idx] = {
            ...unitStatuses[idx],
            state: 'occupied',
            bookingId: bk.id,
            bookingReference: bk.reference,
            customerName: claim.participantName || bk.customerName,
            timeRange,
            bookingStatus: bk.bookingStatus,
          };
          assigned = true;
        }
      }
      if (!assigned) {
        pendingUnpinned.push({ booking: bk, labelName: claim.participantName || bk.customerName });
      }
    }
  }

  // Second pass: assign remaining overlapping claims to free units in order
  let overflowCount = 0;
  for (const item of pendingUnpinned) {
    const freeIdx = unitStatuses.findIndex((u) => u.state === 'free');
    if (freeIdx >= 0) {
      const timeRange = formatBookingIntervalLabel(
        item.booking.date,
        item.booking.startTime,
        item.booking.endTime,
        item.booking.endDate
      );
      unitStatuses[freeIdx] = {
        ...unitStatuses[freeIdx],
        state: 'occupied',
        bookingId: item.booking.id,
        bookingReference: item.booking.reference,
        customerName: item.labelName,
        timeRange,
        bookingStatus: item.booking.bookingStatus,
      };
    } else {
      overflowCount += 1;
    }
  }

  const totalUnits = Math.max(0, Math.floor(cap.totalUnits));
  const blockedUnits = blockedSet.size;
  const activeUnits = Math.max(0, totalUnits - blockedUnits);
  const occupiedUnitsCount =
    unitStatuses.filter((u) => u.state === 'occupied').length + overflowCount;
  const availableUnits = cap.active ? Math.max(0, activeUnits - occupiedUnitsCount) : 0;

  const isServiceActive = cap.active && (service ? service.active : true);

  return {
    serviceId,
    capacityId: cap.id,
    displayName: service?.name ?? cap.displayName,
    date,
    startTime,
    endTime: wrapped.endTime,
    endDate: wrapped.endDate,
    crossesMidnight: wrapped.crossesMidnight,
    totalUnits,
    blockedUnits,
    activeUnits,
    reservedUnits: occupiedUnitsCount,
    availableUnits: isServiceActive ? availableUnits : 0,
    status: computeCapacityStatus(isServiceActive, activeUnits, availableUnits),
    unitStatuses,
    overlappingBookings,
  };
}

/**
 * Computes live availability across all configured services at a given date & 24h time.
 */
export function computeAllServicesAvailabilityAt(params: {
  date: string;
  startTime: string;
  services: SpaService[];
  capacities: ServiceCapacity[];
  bookings: BookingRecord[];
  excludeBookingId?: string;
}): ServiceAvailabilitySnapshot[] {
  return params.services.map((service) =>
    computeServiceAvailabilityAt({
      serviceId: service.id,
      date: params.date,
      startTime: params.startTime,
      durationMinutes: getEffectiveDurationMinutes(service),
      bookings: params.bookings,
      capacities: params.capacities,
      services: params.services,
      excludeBookingId: params.excludeBookingId,
    })
  );
}

export interface SlotAvailabilityItem {
  date: string;
  startTime: string;
  endTime: string;
  endDate: string;
  crossesMidnight: boolean;
  totalUnits: number;
  reservedUnits: number;
  availableUnits: number;
  status: CapacityHealthStatus;
  canFitRequestedGuests: boolean;
  withinOpeningHours: boolean;
  reason?: string;
}

/**
 * Builds a complete 24-hour slot availability grid (00:00 through 23:30) for a service on a date.
 */
export function findAvailableSlotsForDate(params: {
  serviceId: string;
  date: string;
  requestedUnits?: number;
  durationMinutes?: number;
  stepMinutes?: 30 | 60;
  bookings: BookingRecord[];
  capacities: ServiceCapacity[];
  services: SpaService[];
  openingHours?: OpeningHoursItem[];
  excludeBookingId?: string;
}): SlotAvailabilityItem[] {
  const step = params.stepMinutes ?? 30;
  const needed = Math.max(1, params.requestedUnits ?? 1);
  const service = params.services.find((s) => s.id === params.serviceId);
  const duration =
    params.durationMinutes && params.durationMinutes > 0
      ? params.durationMinutes
      : getEffectiveDurationMinutes(service);

  const items: SlotAvailabilityItem[] = [];
  for (let min = 0; min < 1440; min += step) {
    const startTime = formatTime24(Math.floor(min / 60), min % 60);
    const hoursCheck = isIntervalWithinOpeningHours(
      params.date,
      startTime,
      duration,
      params.openingHours
    );
    const snap = computeServiceAvailabilityAt({
      serviceId: params.serviceId,
      date: params.date,
      startTime,
      durationMinutes: duration,
      bookings: params.bookings,
      capacities: params.capacities,
      services: params.services,
      excludeBookingId: params.excludeBookingId,
    });
    const canFit = hoursCheck.allowed && snap.status !== 'inactive' && snap.availableUnits >= needed;
    items.push({
      date: params.date,
      startTime,
      endTime: snap.endTime,
      endDate: snap.endDate,
      crossesMidnight: snap.crossesMidnight,
      totalUnits: snap.activeUnits,
      reservedUnits: snap.reservedUnits,
      availableUnits: snap.availableUnits,
      status: hoursCheck.allowed ? snap.status : 'inactive',
      canFitRequestedGuests: canFit,
      withinOpeningHours: hoursCheck.allowed,
      reason: !hoursCheck.allowed
        ? hoursCheck.reason
        : snap.status === 'inactive'
          ? 'Service capacity is inactive.'
          : snap.availableUnits < needed
            ? `Only ${snap.availableUnits} of ${needed} required unit(s) free.`
            : undefined,
    });
  }
  return items;
}

export interface AlternativeSlotSuggestions {
  nextAvailable: SlotAvailabilityItem | null;
  earlierSameDay: SlotAvailabilityItem[];
  laterSameDay: SlotAvailabilityItem[];
  otherDates: SlotAvailabilityItem[];
}

/**
 * Suggests realistic alternative times when rescheduling or encountering a full slot.
 */
export function suggestAlternativeSlots(params: {
  serviceId: string;
  targetDate: string;
  preferredTime: string;
  requestedUnits?: number;
  durationMinutes?: number;
  stepMinutes?: 30 | 60;
  bookings: BookingRecord[];
  capacities: ServiceCapacity[];
  services: SpaService[];
  openingHours?: OpeningHoursItem[];
  excludeBookingId?: string;
}): AlternativeSlotSuggestions {
  const prefMin = toMinutes24(params.preferredTime);
  const sameDaySlots = findAvailableSlotsForDate({
    ...params,
    date: params.targetDate,
  }).filter((s) => s.canFitRequestedGuests);

  const earlierSameDay = sameDaySlots
    .filter((s) => toMinutes24(s.startTime) < prefMin)
    .slice(-4)
    .reverse();

  const laterSameDay = sameDaySlots
    .filter((s) => toMinutes24(s.startTime) > prefMin)
    .slice(0, 4);

  const otherDates: SlotAvailabilityItem[] = [];
  for (let d = 1; d <= 3; d += 1) {
    const nextDate = addDaysToIsoDate(params.targetDate, d);
    const daySlots = findAvailableSlotsForDate({
      ...params,
      date: nextDate,
    }).filter((s) => s.canFitRequestedGuests);
    const exactMatch = daySlots.find((s) => s.startTime === params.preferredTime);
    if (exactMatch) {
      otherDates.push(exactMatch);
    } else if (daySlots.length > 0) {
      otherDates.push(daySlots[0]);
    }
  }

  const nextAvailable = laterSameDay[0] ?? otherDates[0] ?? earlierSameDay[0] ?? null;

  return {
    nextAvailable,
    earlierSameDay,
    laterSameDay,
    otherDates,
  };
}

export interface GroupAllocationRequestItem {
  participantId: string;
  serviceId: string;
  durationMinutes?: number;
}

export interface GroupAllocationResult {
  success: boolean;
  assignments: Array<{
    participantId: string;
    serviceId: string;
    unitId: string;
    unitLabel: string;
    endDate: string;
    endTime: string;
  }>;
  failedServiceId?: string;
  error?: string;
}

/**
 * Atomic capacity allocation for single or multi-person bookings.
 * Guarantees VIP and standard pools never mix and zero partial allocations are returned.
 */
export function allocateGroupCapacity(params: {
  date: string;
  startTime: string;
  items: GroupAllocationRequestItem[];
  bookings: BookingRecord[];
  capacities: ServiceCapacity[];
  services: SpaService[];
  openingHours?: OpeningHoursItem[];
  excludeBookingId?: string;
}): GroupAllocationResult {
  const { date, startTime, items, bookings, capacities, services, openingHours, excludeBookingId } =
    params;

  if (items.length === 0) {
    return { success: false, assignments: [], error: 'At least one participant is required.' };
  }

  // Group requests by serviceId so multi-guest allocations consume distinct units atomically
  const countByService = new Map<string, GroupAllocationRequestItem[]>();
  for (const item of items) {
    const arr = countByService.get(item.serviceId) ?? [];
    arr.push(item);
    countByService.set(item.serviceId, arr);
  }

  const assignments: GroupAllocationResult['assignments'] = [];

  for (const [serviceId, reqItems] of countByService.entries()) {
    const service = services.find((s) => s.id === serviceId);
    const maxDuration = Math.max(
      ...reqItems.map((r) => r.durationMinutes ?? getEffectiveDurationMinutes(service))
    );
    const hoursCheck = isIntervalWithinOpeningHours(date, startTime, maxDuration, openingHours);
    if (!hoursCheck.allowed) {
      return {
        success: false,
        assignments: [],
        failedServiceId: serviceId,
        error: hoursCheck.reason || 'Requested time is outside operating hours.',
      };
    }

    const snap = computeServiceAvailabilityAt({
      serviceId,
      date,
      startTime,
      durationMinutes: maxDuration,
      bookings,
      capacities,
      services,
      excludeBookingId,
    });

    if (snap.status === 'inactive') {
      return {
        success: false,
        assignments: [],
        failedServiceId: serviceId,
        error: `${snap.displayName} is currently inactive or unconfigured.`,
      };
    }

    const freeUnits = snap.unitStatuses.filter((u) => u.state === 'free');
    if (freeUnits.length < reqItems.length) {
      return {
        success: false,
        assignments: [],
        failedServiceId: serviceId,
        error: `Not enough capacity for ${snap.displayName}: ${freeUnits.length} / ${snap.activeUnits} unit(s) available, ${reqItems.length} requested.`,
      };
    }

    reqItems.forEach((req, idx) => {
      const unit = freeUnits[idx];
      const wrapped = addMinutesWithDateWrap(
        date,
        startTime,
        req.durationMinutes ?? getEffectiveDurationMinutes(service)
      );
      assignments.push({
        participantId: req.participantId,
        serviceId,
        unitId: unit.unitId,
        unitLabel: unit.unitLabel,
        endDate: wrapped.endDate,
        endTime: wrapped.endTime,
      });
    });
  }

  return { success: true, assignments };
}

/**
 * Returns max selectable capacity for a service based on its real active units (never hardcoded 4).
 */
export function getMaxCapacityForService(
  capacities: ServiceCapacity[],
  serviceId: string
): number {
  const cap = getServiceCapacity(capacities, serviceId);
  if (!cap || !cap.active) return 0;
  const blocked = (cap.blockedUnitIndices ?? []).filter(
    (idx) => idx >= 0 && idx < cap.totalUnits
  ).length;
  return Math.max(0, cap.totalUnits - blocked);
}
