import type {
  BookingAudience,
  BookingParticipant,
  BookingRecord,
  SpaResource,
  SpaService,
  StaffMember,
} from '@/src/types';

export interface GroupBookingConfig {
  maxParticipants: number;
  allowMixedServices: boolean;
  defaultDurationMinutes: number;
  slotStepMinutes: number;
  openHour: number;
  closeHour: number;
}

export const DEFAULT_GROUP_BOOKING_CONFIG: GroupBookingConfig = {
  maxParticipants: 6,
  allowMixedServices: true,
  defaultDurationMinutes: 60,
  slotStepMinutes: 60,
  openHour: 8,
  closeHour: 21,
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
  startTime: string;
  endTime: string;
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
  'Awaiting Deposit',
  'Confirmed',
  'Checked In',
  'In Service',
]);

export function parseTimeToMinutes(hhmm: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return -1;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatMinutesToTime24(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function timeRangesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const a0 = parseTimeToMinutes(startA);
  const a1 = parseTimeToMinutes(endA);
  const b0 = parseTimeToMinutes(startB);
  const b1 = parseTimeToMinutes(endB);
  if (a0 < 0 || a1 < 0 || b0 < 0 || b1 < 0) return false;
  return a0 < b1 && b0 < a1;
}

export function createIdempotencyKey(prefix = 'grp'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

/**
 * Computes effective maximum participants supported by active staff & configured resource limits.
 * Never fabricates confirmed physical room counts when resources are pending configuration.
 */
export function computeEffectiveMaxParticipants(
  resources: SpaResource[],
  staff: StaffMember[],
  config: GroupBookingConfig = DEFAULT_GROUP_BOOKING_CONFIG
): CapacitySummary {
  const activeOperators = staff.filter(
    (s) => s.role === 'Service Operator' && s.status === 'Active'
  );
  const configuredActiveResources = resources.filter(
    (r) => r.status === 'Active' && typeof r.capacity === 'number' && r.capacity > 0
  );

  if (configuredActiveResources.length === 0) {
    // Facility quantities are still pending real setup in Admin — bound by configured policy & active operators
    const bound = Math.max(
      1,
      Math.min(config.maxParticipants, Math.max(activeOperators.length, 2))
    );
    return { effectiveMaxParticipants: bound, capacityEstimated: true };
  }

  const totalResourceCap = configuredActiveResources.reduce(
    (sum, r) => sum + (r.capacity ?? 0),
    0
  );
  const bound = Math.max(
    1,
    Math.min(config.maxParticipants, totalResourceCap, Math.max(activeOperators.length, 1))
  );
  return { effectiveMaxParticipants: bound, capacityEstimated: false };
}

/**
 * Computes strict ETB pricing & deposit totals from service definitions.
 * Never invents group discounts or placeholder prices when prices are null/unconfirmed.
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
    const price = typeof svc?.priceAmount === 'number' && svc.priceAmount >= 0 ? svc.priceAmount : null;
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

function getOccupiedByDate(
  existingBookings: BookingRecord[],
  date: string
): Array<{
  staffId: string;
  resourceKey: string;
  startTime: string;
  endTime: string;
}> {
  const occupied: Array<{
    staffId: string;
    resourceKey: string;
    startTime: string;
    endTime: string;
  }> = [];

  for (const bk of existingBookings) {
    if (bk.date !== date) continue;
    if (!ACTIVE_OCCUPYING_STATUSES.has(bk.bookingStatus)) continue;

    if (bk.participants && bk.participants.length > 0) {
      for (const p of bk.participants) {
        if (p.participantStatus === 'CANCELLED' || p.participantStatus === 'NO_SHOW') continue;
        occupied.push({
          staffId: p.assignedOperatorId ?? bk.assignedStaffId,
          resourceKey: p.assignedResourceIds[0] ?? bk.resourceName,
          startTime: bk.startTime,
          endTime: bk.endTime,
        });
      }
    } else {
      occupied.push({
        staffId: bk.assignedStaffId,
        resourceKey: bk.resourceName,
        startTime: bk.startTime,
        endTime: bk.endTime,
      });
    }
  }
  return occupied;
}

function resolveResourceCapacity(
  service: SpaService,
  resources: SpaResource[]
): { ids: string[]; capacity: number; estimated: boolean } {
  const matching = resources.filter(
    (r) =>
      r.status !== 'Inactive' &&
      (r.category === service.category ||
        service.requiredResourceType.toLowerCase().includes(r.category.toLowerCase()))
  );
  const confirmed = matching.filter(
    (r) => r.status === 'Active' && typeof r.capacity === 'number' && r.capacity > 0
  );
  if (confirmed.length > 0) {
    const ids: string[] = [];
    for (const r of confirmed) {
      const cap = Math.max(1, r.capacity ?? 1);
      for (let i = 1; i <= cap; i++) ids.push(`${r.id}#${i}`);
    }
    return { ids, capacity: ids.length, estimated: false };
  }
  // When resource counts are not yet entered in Admin, derive honest virtual slots for preview only
  const baseKey = matching[0]?.id ?? `res-${service.category.toLowerCase().replace(/\s+/g, '-')}`;
  return {
    ids: [`${baseKey}#1`, `${baseKey}#2`, `${baseKey}#3`, `${baseKey}#4`],
    capacity: 4,
    estimated: true,
  };
}

/**
 * Checks whether ALL participants in a single or multi-person booking can be
 * atomically allocated non-overlapping operators and resources at `date` & `startTime`.
 * No partial confirmation is ever returned.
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
}): GroupAvailabilityResult {
  const config = params.config ?? DEFAULT_GROUP_BOOKING_CONFIG;
  const serviceMap = new Map(params.services.map((s) => [s.id, s]));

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

  const capacity = computeEffectiveMaxParticipants(params.resources, params.staff, config);
  if (params.participants.length > capacity.effectiveMaxParticipants) {
    return {
      available: false,
      reason: `This booking exceeds the current group limit of ${capacity.effectiveMaxParticipants} guests.`,
      allocations: [],
      suggestedSlots: [],
      capacityEstimated: capacity.capacityEstimated,
    };
  }

  const tryAllocateAt = (
    slotStart: string
  ): { ok: boolean; reason?: string; allocations: SlotAllocation[]; estimated: boolean } => {
    const startMin = parseTimeToMinutes(slotStart);
    if (startMin < 0) return { ok: false, reason: 'Invalid slot.', allocations: [], estimated: false };

    const occupied = getOccupiedByDate(params.existingBookings, params.date);
    let anyEstimated = capacity.capacityEstimated;

    interface PreparedParticipant {
      originalIndex: number;
      participant: ParticipantDraft;
      svc: SpaService;
      slotEnd: string;
      candidateOperators: StaffMember[];
      candidateResourceIds: string[];
    }

    const prepared: PreparedParticipant[] = [];
    for (let i = 0; i < params.participants.length; i++) {
      const participant = params.participants[i];
      const svc = serviceMap.get(participant.serviceId);
      if (!svc || !svc.active) {
        return {
          ok: false,
          reason: 'One or more selected services are unavailable.',
          allocations: [],
          estimated: anyEstimated,
        };
      }
      const duration = svc.durationMinutes ?? config.defaultDurationMinutes;
      const slotEnd = formatMinutesToTime24(startMin + duration);
      if (parseTimeToMinutes(slotEnd) > config.closeHour * 60 + 60) {
        return {
          ok: false,
          reason: `Selected duration runs past closing time (${String(config.closeHour).padStart(2, '0')}:00).`,
          allocations: [],
          estimated: anyEstimated,
        };
      }

      const candidateOperators = params.staff.filter(
        (m) =>
          m.role === 'Service Operator' &&
          m.status === 'Active' &&
          (m.serviceCategories.includes(svc.category) || svc.assignedOperatorIds.includes(m.id)) &&
          !occupied.some(
            (occ) => occ.staffId === m.id && timeRangesOverlap(slotStart, slotEnd, occ.startTime, occ.endTime)
          )
      );

      if (candidateOperators.length === 0) {
        return {
          ok: false,
          reason: `Not enough available operators for ${svc.name} at ${slotStart}.`,
          allocations: [],
          estimated: anyEstimated,
        };
      }

      const resPool = resolveResourceCapacity(svc, params.resources);
      if (resPool.estimated) anyEstimated = true;
      const candidateResourceIds = resPool.ids.filter(
        (rid) =>
          !occupied.some(
            (occ) =>
              occ.resourceKey === rid && timeRangesOverlap(slotStart, slotEnd, occ.startTime, occ.endTime)
          )
      );

      if (candidateResourceIds.length === 0) {
        return {
          ok: false,
          reason: `Insufficient room or station capacity for ${svc.name} at ${slotStart}.`,
          allocations: [],
          estimated: anyEstimated,
        };
      }

      prepared.push({
        originalIndex: i,
        participant,
        svc,
        slotEnd,
        candidateOperators,
        candidateResourceIds,
      });
    }

    // Order most-constrained guests first (fewest eligible operators, then fewest free resources)
    const ordered = [...prepared].sort(
      (a, b) =>
        a.candidateOperators.length - b.candidateOperators.length ||
        a.candidateResourceIds.length - b.candidateResourceIds.length
    );

    const usedStaff = new Set<string>();
    const usedResources = new Set<string>();
    const solved: Array<SlotAllocation | null> = new Array(params.participants.length).fill(null);
    let failureReason = `Not enough available operators or rooms at ${slotStart}.`;

    const backtrack = (idx: number): boolean => {
      if (idx === ordered.length) return true;
      const item = ordered[idx];

      const freeRes = item.candidateResourceIds.find((rid) => !usedResources.has(rid));
      if (!freeRes) {
        failureReason = `Insufficient room or station capacity for ${item.svc.name} at ${slotStart}.`;
        return false;
      }

      const freeOps = item.candidateOperators.filter((op) => !usedStaff.has(op.id));
      if (freeOps.length === 0) {
        failureReason = `Not enough available operators for ${item.svc.name} at ${slotStart}.`;
        return false;
      }

      usedResources.add(freeRes);
      for (const op of freeOps) {
        usedStaff.add(op.id);
        solved[item.originalIndex] = {
          participantId: item.participant.participantId,
          serviceId: item.svc.id,
          assignedOperatorId: op.id,
          assignedOperatorName: op.name,
          assignedResourceIds: [freeRes],
          startTime: slotStart,
          endTime: item.slotEnd,
        };
        if (backtrack(idx + 1)) return true;
        usedStaff.delete(op.id);
        solved[item.originalIndex] = null;
      }
      usedResources.delete(freeRes);
      return false;
    };

    if (!backtrack(0)) {
      return { ok: false, reason: failureReason, allocations: [], estimated: anyEstimated };
    }

    return {
      ok: true,
      allocations: solved.filter((a): a is SlotAllocation => a !== null),
      estimated: anyEstimated,
    };
  };

  const primary = tryAllocateAt(params.startTime);
  if (primary.ok) {
    return {
      available: true,
      allocations: primary.allocations,
      suggestedSlots: [],
      capacityEstimated: primary.estimated,
    };
  }

  // Gather honest nearby alternative 24h slots that fit the entire group atomically
  const suggestedSlots: string[] = [];
  for (let hour = config.openHour; hour <= config.closeHour; hour++) {
    const candidate = `${String(hour).padStart(2, '0')}:00`;
    if (candidate === params.startTime) continue;
    if (tryAllocateAt(candidate).ok) {
      suggestedSlots.push(candidate);
      if (suggestedSlots.length >= 4) break;
    }
  }

  return {
    available: false,
    reason: primary.reason,
    allocations: [],
    suggestedSlots,
    capacityEstimated: primary.estimated,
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
}): { allSlots: string[]; unavailableSlots: string[]; capacityEstimated: boolean } {
  const config = params.config ?? DEFAULT_GROUP_BOOKING_CONFIG;
  const allSlots: string[] = [];
  const unavailableSlots: string[] = [];
  let capacityEstimated = false;

  for (let hour = config.openHour; hour <= config.closeHour; hour++) {
    const slot = `${String(hour).padStart(2, '0')}:00`;
    allSlots.push(slot);
    const check = checkGroupSlotAvailability({
      ...params,
      startTime: slot,
      config,
    });
    if (check.capacityEstimated) capacityEstimated = true;
    if (!check.available) unavailableSlots.push(slot);
  }

  return { allSlots, unavailableSlots, capacityEstimated };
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
    errors.fullName = 'Organizer full name is required.';
  }
  if (params.requireEmail !== false && (!params.organizerEmail.trim() || !params.organizerEmail.includes('@'))) {
    errors.email = 'A valid email address is required.';
  }
  if (!params.organizerPhone.trim() || params.organizerPhone.trim().length < 7) {
    errors.phone = 'A valid phone number is required.';
  }
  if (params.participants.length < 1) {
    errors.participants = 'At least one participant is required.';
  } else if (params.participants.length > params.maxParticipants) {
    errors.participants = `Maximum ${params.maxParticipants} guests per booking.`;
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
      errors[`participant_${idx}_phone`] = `Enter a valid phone number for Guest ${idx + 1} or leave blank.`;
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
      assignedOperatorId: alloc?.assignedOperatorId ?? null,
      assignedOperatorName: alloc?.assignedOperatorName ?? null,
      assignedResourceIds: alloc?.assignedResourceIds ?? [],
      participantStatus: 'PENDING',
    };
  });
}

/**
 * Privacy filter for Service Operators: returns only the participant records assigned
 * to the operator, avoiding exposure of private organizer payment/account details.
 */
export function filterParticipantsForOperator(
  booking: BookingRecord,
  operatorId: string | null
): BookingParticipant[] {
  const list = booking.participants ?? [];
  if (list.length === 0) return [];
  if (!operatorId) return list;
  return list.filter((p) => !p.assignedOperatorId || p.assignedOperatorId === operatorId);
}
