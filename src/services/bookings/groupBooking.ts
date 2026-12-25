/**
 * Bab's Dreams — Phase 1.07 Capacity-Based Group & Single Booking Helper.
 *
 * Operator assignments are removed from the scheduling model.
 * Delegates all availability and overnight-safe unit allocation to capacityEngine.ts.
 */

import type {
  BookingAudience,
  BookingParticipant,
  BookingRecord,
  OpeningHoursItem,
  ServiceCapacity,
  SpaResource,
  SpaService,
  StaffMember,
} from '@/src/types';
import {
  allocateGroupCapacity,
  computeServiceAvailabilityAt,
  INITIAL_SERVICE_CAPACITIES,
} from '@/src/services/bookings/capacityEngine';
import { formatMinutes24, toMinutes24 } from '@/src/utils/timeFormat';

export interface GroupBookingConfig {
  maxParticipants: number;
  allowMixedServices: boolean;
  defaultDurationMinutes: number;
  slotStepMinutes: number;
  openHour: number;
  closeHour: number;
}

export const DEFAULT_GROUP_BOOKING_CONFIG: GroupBookingConfig = {
  maxParticipants: 20,
  allowMixedServices: true,
  defaultDurationMinutes: 60,
  slotStepMinutes: 30,
  openHour: 0,
  closeHour: 24,
};

export interface ParticipantDraft {
  participantId: string;
  fullName: string;
  phone?: string;
  serviceId: string;
}

export interface PricingSummary {
  allPricesConfirmed: boolean;
  allDepositsConfirmed: boolean;
  totalPriceETB: number | null;
  totalDepositRequiredETB: number | null;
  remainingBalanceETB: number | null;
  perParticipant: Array<{
    participantId: string;
    serviceId: string;
    priceETB: number | null;
    depositRequiredETB: number | null;
  }>;
}

export interface SlotAllocation {
  participantId: string;
  serviceId: string;
  assignedOperatorId: string;
  assignedOperatorName: string;
  assignedResourceIds: string[];
  unitLabel?: string;
  startTime: string;
  endTime: string;
  endDate?: string;
}

export interface GroupAvailabilityResult {
  available: boolean;
  reason?: string;
  allocations: SlotAllocation[];
  suggestedSlots: string[];
  capacityEstimated: boolean;
}

export interface CapacitySummary {
  effectiveMaxParticipants: number;
  capacityEstimated: boolean;
}

export const ACTIVE_OCCUPYING_STATUSES = new Set([
  'Draft',
  'Awaiting Deposit',
  'Confirmed',
  'Checked In',
  'In Service',
  'Completed',
]);

export function parseTimeToMinutes(hhmm: string): number {
  const trimmed = String(hhmm ?? '').trim();
  if (trimmed === '24:00') return 1440;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(trimmed);
  if (!match) return -1;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatMinutesToTime24(totalMinutes: number): string {
  return formatMinutes24(totalMinutes);
}

export function timeRangesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const a0 = toMinutes24(startA);
  let a1 = toMinutes24(endA);
  const b0 = toMinutes24(startB);
  let b1 = toMinutes24(endB);
  if (a1 <= a0) a1 += 1440;
  if (b1 <= b0) b1 += 1440;
  return a0 < b1 && b0 < a1;
}

export function createIdempotencyKey(prefix = 'bab'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

/**
 * Computes max participants from configured service capacities (never hardcoded Max 4 or operator count).
 */
export function computeEffectiveMaxParticipants(
  resources: SpaResource[],
  _staff: StaffMember[],
  config: GroupBookingConfig = DEFAULT_GROUP_BOOKING_CONFIG,
  capacities?: ServiceCapacity[],
  serviceId?: string
): CapacitySummary {
  const caps = capacities && capacities.length > 0 ? capacities : INITIAL_SERVICE_CAPACITIES;
  if (serviceId) {
    const cap = caps.find((c) => c.serviceId === serviceId || c.id === serviceId);
    if (!cap || !cap.active) return { effectiveMaxParticipants: 0, capacityEstimated: false };
    const blocked = (cap.blockedUnitIndices ?? []).filter(
      (i) => i >= 0 && i < cap.totalUnits
    ).length;
    return {
      effectiveMaxParticipants: Math.max(0, cap.totalUnits - blocked),
      capacityEstimated: false,
    };
  }

  const totalUnits = caps
    .filter((c) => c.active)
    .reduce((sum, c) => {
      const blocked = (c.blockedUnitIndices ?? []).filter(
        (i) => i >= 0 && i < c.totalUnits
      ).length;
      return sum + Math.max(0, c.totalUnits - blocked);
    }, 0);

  if (totalUnits > 0) {
    return {
      effectiveMaxParticipants: Math.max(1, Math.min(config.maxParticipants, totalUnits)),
      capacityEstimated: false,
    };
  }

  const configuredActiveResources = resources.filter(
    (r) => r.status === 'Active' && typeof r.capacity === 'number' && r.capacity > 0
  );
  const resSum = configuredActiveResources.reduce((sum, r) => sum + (r.capacity ?? 0), 0);
  return {
    effectiveMaxParticipants: Math.max(1, resSum || config.maxParticipants),
    capacityEstimated: configuredActiveResources.length === 0,
  };
}

/**
 * Computes strict ETB pricing & deposit totals from service definitions.
 * Never invents prices when prices are null/unconfirmed.
 */
export function computeBookingPricingSummary(
  participants: Array<{ participantId: string; serviceId: string }>,
  services: SpaService[]
): PricingSummary {
  const serviceMap = new Map(services.map((s) => [s.id, s]));
  let allPricesConfirmed = participants.length > 0;
  let allDepositsConfirmed = participants.length > 0;
  let totalPrice = 0;
  let totalDeposit = 0;

  const perParticipant = participants.map((p) => {
    const svc = serviceMap.get(p.serviceId);
    const price =
      typeof svc?.priceAmount === 'number' && svc.priceAmount >= 0 ? svc.priceAmount : null;
    if (price === null) allPricesConfirmed = false;
    else totalPrice += price;

    let deposit: number | null = null;
    if (price !== null && svc) {
      if (typeof svc.minimumDeposit === 'number' && svc.minimumDeposit >= 0) {
        deposit = Math.min(price, svc.minimumDeposit);
      } else if (typeof svc.depositPercentage === 'number' && svc.depositPercentage >= 0) {
        deposit = Math.round(price * (svc.depositPercentage / 100) * 100) / 100;
      }
    }
    if (deposit === null) allDepositsConfirmed = false;
    else totalDeposit += deposit;

    return {
      participantId: p.participantId,
      serviceId: p.serviceId,
      priceETB: price,
      depositRequiredETB: deposit,
    };
  });

  const roundedTotal = allPricesConfirmed ? Math.round(totalPrice * 100) / 100 : null;
  const roundedDeposit = allDepositsConfirmed ? Math.round(totalDeposit * 100) / 100 : null;
  const remaining =
    roundedTotal !== null && roundedDeposit !== null
      ? Math.max(0, Math.round((roundedTotal - roundedDeposit) * 100) / 100)
      : roundedTotal;

  return {
    allPricesConfirmed,
    allDepositsConfirmed,
    totalPriceETB: roundedTotal,
    totalDepositRequiredETB: roundedDeposit,
    remainingBalanceETB: remaining,
    perParticipant,
  };
}

/**
 * Checks whether ALL participants can be atomically allocated non-overlapping room/station units
 * purely from service capacity (24/7, overnight-safe, zero operator dependency).
 */
export function checkGroupSlotAvailability(params: {
  date: string;
  startTime: string;
  participants: ParticipantDraft[];
  services: SpaService[];
  resources: SpaResource[];
  staff: StaffMember[];
  existingBookings: BookingRecord[];
  config?: GroupBookingConfig;
  capacities?: ServiceCapacity[];
  openingHours?: OpeningHoursItem[];
  excludeBookingId?: string;
}): GroupAvailabilityResult {
  const config = params.config ?? DEFAULT_GROUP_BOOKING_CONFIG;
  const capacities =
    params.capacities && params.capacities.length > 0
      ? params.capacities
      : INITIAL_SERVICE_CAPACITIES;

  if (!params.date || parseTimeToMinutes(params.startTime) < 0) {
    return {
      available: false,
      reason: 'Select a valid date and 24-hour time slot.',
      allocations: [],
      suggestedSlots: [],
      capacityEstimated: false,
    };
  }

  if (params.participants.length === 0) {
    return {
      available: false,
      reason: 'At least one participant is required.',
      allocations: [],
      suggestedSlots: [],
      capacityEstimated: false,
    };
  }

  const reqItems = params.participants.map((p) => {
    const svc = params.services.find((s) => s.id === p.serviceId);
    return {
      participantId: p.participantId,
      serviceId: p.serviceId,
      durationMinutes: svc?.durationMinutes ?? config.defaultDurationMinutes,
    };
  });

  const primary = allocateGroupCapacity({
    date: params.date,
    startTime: params.startTime,
    items: reqItems,
    bookings: params.existingBookings,
    capacities,
    services: params.services,
    openingHours: params.openingHours,
    excludeBookingId: params.excludeBookingId,
  });

  if (primary.success) {
    return {
      available: true,
      allocations: primary.assignments.map((a) => ({
        participantId: a.participantId,
        serviceId: a.serviceId,
        assignedOperatorId: '',
        assignedOperatorName: '',
        assignedResourceIds: [a.unitId],
        unitLabel: a.unitLabel,
        startTime: params.startTime,
        endTime: a.endTime,
        endDate: a.endDate,
      })),
      suggestedSlots: [],
      capacityEstimated: false,
    };
  }

  // Gather nearby available 24-hour slots across full 00:00–23:00 day
  const suggestedSlots: string[] = [];
  for (let hour = 0; hour < 24; hour++) {
    const candidate = `${String(hour).padStart(2, '0')}:00`;
    if (candidate === params.startTime) continue;
    const trial = allocateGroupCapacity({
      date: params.date,
      startTime: candidate,
      items: reqItems,
      bookings: params.existingBookings,
      capacities,
      services: params.services,
      openingHours: params.openingHours,
      excludeBookingId: params.excludeBookingId,
    });
    if (trial.success) {
      suggestedSlots.push(candidate);
      if (suggestedSlots.length >= 6) break;
    }
  }

  return {
    available: false,
    reason: primary.error,
    allocations: [],
    suggestedSlots,
    capacityEstimated: false,
  };
}

export function buildSlotAvailabilityMap(params: {
  date: string;
  participants: ParticipantDraft[];
  services: SpaService[];
  resources: SpaResource[];
  staff: StaffMember[];
  existingBookings: BookingRecord[];
  config?: GroupBookingConfig;
  capacities?: ServiceCapacity[];
  openingHours?: OpeningHoursItem[];
  excludeBookingId?: string;
}): { allSlots: string[]; unavailableSlots: string[]; capacityEstimated: boolean } {
  const allSlots: string[] = [];
  const unavailableSlots: string[] = [];

  for (let hour = 0; hour < 24; hour++) {
    const slot = `${String(hour).padStart(2, '0')}:00`;
    allSlots.push(slot);
    const check = checkGroupSlotAvailability({
      ...params,
      startTime: slot,
    });
    if (!check.available) unavailableSlots.push(slot);
  }

  return { allSlots, unavailableSlots, capacityEstimated: false };
}

export function validateGroupBookingInput(params: {
  audience: BookingAudience;
  organizerName: string;
  organizerEmail: string;
  organizerPhone: string;
  participants: ParticipantDraft[];
  maxParticipants: number;
  requireEmail?: boolean;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!params.organizerName.trim()) {
    errors.fullName = 'Customer full name is required.';
  }
  if (
    params.requireEmail !== false &&
    params.organizerEmail.trim() &&
    !params.organizerEmail.includes('@')
  ) {
    errors.email = 'Enter a valid email address or leave blank.';
  }
  if (!params.organizerPhone.trim() || params.organizerPhone.trim().length < 7) {
    errors.phone = 'A valid phone number is required.';
  }
  if (params.participants.length < 1) {
    errors.participants = 'At least one guest is required.';
  } else if (params.maxParticipants > 0 && params.participants.length > params.maxParticipants) {
    errors.participants = `Maximum ${params.maxParticipants} available units for the selected service.`;
  }
  if (params.audience === 'ME_AND_ANOTHER' && params.participants.length < 2) {
    errors.participants = 'Add at least two participants for this booking type.';
  }

  params.participants.forEach((p, idx) => {
    if (!p.fullName.trim()) {
      errors[`participant_${idx}_name`] = `Guest ${idx + 1} name is required.`;
    }
    if (!p.serviceId) {
      errors[`participant_${idx}_service`] = `Select a service for Guest ${idx + 1}.`;
    }
    if (p.phone && p.phone.trim().length > 0 && p.phone.trim().length < 7) {
      errors[`participant_${idx}_phone`] =
        `Enter a valid phone number for Guest ${idx + 1} or leave blank.`;
    }
  });

  return errors;
}

export function buildGroupParticipants(params: {
  drafts: ParticipantDraft[];
  allocations: SlotAllocation[];
  services: SpaService[];
}): BookingParticipant[] {
  const serviceMap = new Map(params.services.map((s) => [s.id, s]));
  const allocMap = new Map(params.allocations.map((a) => [a.participantId, a]));
  const pricing = computeBookingPricingSummary(params.drafts, params.services);
  const priceMap = new Map(pricing.perParticipant.map((p) => [p.participantId, p]));

  return params.drafts.map((draft) => {
    const svc = serviceMap.get(draft.serviceId);
    const alloc = allocMap.get(draft.participantId);
    const price = priceMap.get(draft.participantId);
    return {
      participantId: draft.participantId,
      fullName: draft.fullName.trim(),
      phone: draft.phone?.trim() || undefined,
      serviceId: draft.serviceId,
      serviceNameSnapshot: svc?.name ?? draft.serviceId,
      priceETB: price?.priceETB ?? null,
      depositRequiredETB: price?.depositRequiredETB ?? null,
      durationMinutes: svc?.durationMinutes ?? null,
      assignedOperatorId: null,
      assignedOperatorName: null,
      assignedResourceIds: alloc?.assignedResourceIds ?? [],
      participantStatus: 'PENDING',
    };
  });
}

export function getQuickServiceCapacityCount(
  serviceId: string,
  date: string,
  startTime: string,
  bookings: BookingRecord[],
  capacities: ServiceCapacity[],
  services: SpaService[],
  excludeBookingId?: string
) {
  return computeServiceAvailabilityAt({
    serviceId,
    date,
    startTime,
    bookings,
    capacities,
    services,
    excludeBookingId,
  });
}

/**
 * Legacy export retained empty for compatibility (Service Operator portal removed in Phase 1.07).
 */
export function filterParticipantsForOperator(
  booking: BookingRecord,
  _operatorId: string | null
): BookingParticipant[] {
  return booking.participants ?? [];
}
