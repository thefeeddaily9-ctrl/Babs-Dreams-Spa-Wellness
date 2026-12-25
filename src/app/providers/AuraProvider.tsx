import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getFirebaseConfigStatus } from '@/src/services/firebase/config';
import {
  fetchActiveServices,
  fetchWebsiteContentMain,
} from '@/src/services/firestore/catalogRepository';
import {
  DEFAULT_BUSINESS_PROFILE,
  DEFAULT_MESSAGE_TEMPLATES,
  DEFAULT_PAYMENT_METHODS,
  findDuplicateTransactionRef,
  isRealConfiguredEmail,
  isRealConfiguredPhone,
  isRealConfiguredTelegram,
  normalizePhoneForMatch,
} from '@/src/services/business/businessConfig';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_BOOKINGS,
  INITIAL_CMS_STATE,
  INITIAL_CUSTOMERS,
  INITIAL_PAYMENT_PROOFS,
  INITIAL_PAYMENTS,
  INITIAL_REFUNDS,
  INITIAL_RESOURCES,
  INITIAL_SERVICES,
  INITIAL_STAFF,
  normalizeSpaImageUrl,
} from '@/src/services/sampleData';
import {
  INITIAL_SERVICE_CAPACITIES,
  buildUnitLabels,
} from '@/src/services/bookings/capacityEngine';
import {
  DEFAULT_VIP_TIERS,
  normalizeVipTiers,
} from '@/src/services/business/vipMembership';
import type {
  AuditCategory,
  AuditLogEntry,
  BookingRecord,
  BookingStatus,
  BusinessProfile,
  CommunicationLogEntry,
  CustomerRecord,
  FinancialLedgerEntry,
  FinancialLedgerEntryType,
  ManualPaymentStatus,
  MessageTemplateSet,
  PaymentMethodConfig,
  PaymentProofRecord,
  PaymentProofStatus,
  PaymentRecord,
  PaymentStatus,
  RefundRecord,
  RescheduleHistoryEntry,
  ServiceCapacity,
  SpaResource,
  SpaService,
  StaffMember,
  ToastItem,
  VipTierConfig,
  VipTierId,
  WebsiteCmsState,
} from '@/src/types';
import { formatDateTime24, resolveEffectiveEndDate } from '@/src/utils/timeFormat';
import { formatEtbFromMinor, fromMinorUnits, toMinorUnits } from '@/src/utils/money';
import { allocateGroupCapacity } from '@/src/services/bookings/capacityEngine';
import { getHapticsEnabled, setHapticsEnabled, triggerHaptic } from '@/src/utils/haptics';

const CMS_STORAGE_KEY = 'babs_cms_preview_v2';
const BUSINESS_PROFILE_KEY = 'babs_business_profile_v2';
const PAYMENT_METHODS_KEY = 'babs_payment_methods_v1';
const TEMPLATES_KEY = 'babs_message_templates_v1';
const PROOFS_KEY = 'babs_payment_proofs_v1';
const CAPACITIES_KEY = 'babs_service_capacities_v1';
const LEDGER_KEY = 'babs_financial_ledger_v1';
const VIP_TIERS_KEY = 'babs_vip_tiers_v1';
const CUSTOMERS_KEY = 'babs_customers_v1';

function loadJsonStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJsonStorage(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function loadInitialCms(): WebsiteCmsState {
  const parsed = loadJsonStorage<Partial<WebsiteCmsState>>(CMS_STORAGE_KEY, {});
  return {
    ...INITIAL_CMS_STATE,
    ...parsed,
    socialLinks: {
      ...INITIAL_CMS_STATE.socialLinks,
      ...(parsed.socialLinks ?? {}),
    },
    centerPhotos: Array.isArray(parsed.centerPhotos) ? parsed.centerPhotos : [],
    openingHours:
      Array.isArray(parsed.openingHours) && parsed.openingHours.length === 7
        ? parsed.openingHours
        : INITIAL_CMS_STATE.openingHours,
  };
}

function loadInitialBusinessProfile(): BusinessProfile {
  const parsed = loadJsonStorage<Partial<BusinessProfile>>(BUSINESS_PROFILE_KEY, {});
  const merged: BusinessProfile = {
    ...DEFAULT_BUSINESS_PROFILE,
    ...parsed,
    openingHours:
      Array.isArray(parsed.openingHours) && parsed.openingHours.length === 7
        ? parsed.openingHours
        : DEFAULT_BUSINESS_PROFILE.openingHours,
  };
  if (!isRealConfiguredPhone(merged.phoneNumber) || merged.phoneNumber === '+251911223344') {
    merged.phoneNumber = DEFAULT_BUSINESS_PROFILE.phoneNumber;
  }
  if (!isRealConfiguredPhone(merged.whatsappNumber)) {
    merged.whatsappNumber = DEFAULT_BUSINESS_PROFILE.whatsappNumber;
  }
  if (!isRealConfiguredEmail(merged.email)) {
    merged.email = DEFAULT_BUSINESS_PROFILE.email;
  }
  merged.phoneNumberConfigured = isRealConfiguredPhone(merged.phoneNumber);
  merged.whatsappConfigured = isRealConfiguredPhone(merged.whatsappNumber);
  merged.telegramConfigured = isRealConfiguredTelegram(merged.telegramHandle);
  merged.emailConfigured = isRealConfiguredEmail(merged.email);
  return merged;
}

interface AuraContextValue {
  services: SpaService[];
  bookings: BookingRecord[];
  customers: CustomerRecord[];
  payments: PaymentRecord[];
  refunds: RefundRecord[];
  staff: StaffMember[];
  resources: SpaResource[];
  serviceCapacities: ServiceCapacity[];
  auditLogs: AuditLogEntry[];
  cms: WebsiteCmsState;
  businessProfile: BusinessProfile;
  paymentMethods: PaymentMethodConfig[];
  paymentProofs: PaymentProofRecord[];
  financialLedger: FinancialLedgerEntry[];
  messageTemplates: MessageTemplateSet;
  vipTiers: VipTierConfig[];
  liveServicesLoaded: boolean;
  liveCmsLoaded: boolean;
  toasts: ToastItem[];
  hapticsOn: boolean;
  toggleHaptics: () => void;
  pushToast: (title: string, description?: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
  recordAuditEvent: (entry: {
    user: string;
    role: string;
    category: AuditCategory;
    action: string;
    target: string;
    details?: string;
    result?: AuditLogEntry['result'];
  }) => void;
  addBooking: (booking: Omit<BookingRecord, 'id' | 'reference' | 'createdAt' | 'isSampleData'>) => BookingRecord;
  updateBookingStatus: (bookingId: string, status: BookingStatus, actor?: string, role?: string) => void;
  rescheduleBooking: (
    bookingId: string,
    nextDate: string,
    nextStartTime: string,
    nextEndTime: string,
    actor?: string,
    role?: string,
    options?: {
      nextEndDate?: string;
      nextUnitIds?: string[];
      nextUnitLabel?: string;
      reason?: string;
    }
  ) => void;
  updateServiceCapacity: (capacity: ServiceCapacity, actor?: string, role?: string) => void;
  updateBookingPaymentStatus: (
    bookingId: string,
    paymentStatus: PaymentStatus,
    paidLabel: string,
    remainingLabel: string,
    actor?: string,
    role?: string
  ) => void;
  updateBookingManualPaymentStatus: (
    bookingId: string,
    manualPaymentStatus: ManualPaymentStatus,
    actor?: string,
    role?: string
  ) => void;
  updateBookingNotes: (bookingId: string, notes: string, actor?: string, role?: string) => void;
  recordCommunicationLog: (
    entry: Omit<CommunicationLogEntry, 'id' | 'recordedAt'>
  ) => void;
  addPaymentProof: (input: {
    bookingId: string;
    bookingReference: string;
    customerName: string;
    fileName: string;
    fileType: string;
    fileSizeBytes: number;
    previewDataUrl?: string;
    amountClaimedETB: number | null;
    paymentMethodId: string;
    paymentMethodName: string;
    transactionReference: string;
    receivedDate: string;
    receivedTime?: string;
    communicationChannel?: 'whatsapp' | 'telegram' | 'telephone' | 'other';
    notes?: string;
    uploadedBy: string;
    uploadedByRole: string;
  }) => { ok: boolean; proof?: PaymentProofRecord; error?: string };
  reviewPaymentProof: (input: {
    proofId: string;
    decision: Exclude<PaymentProofStatus, 'Proof received'>;
    verifiedAmountETB: number | null;
    reviewNotes: string;
    confirmBookingIfVerified?: boolean;
    reviewedBy: string;
    reviewedByRole: string;
  }) => { ok: boolean; error?: string; capacityConflict?: boolean; ledgerEntry?: FinancialLedgerEntry };
  recordDirectPayment: (input: {
    bookingId: string;
    amountMinor: number;
    paymentChannel: string;
    externalReference?: string;
    communicationChannel?: 'whatsapp' | 'telegram' | 'telephone' | 'in_person';
    description?: string;
    recordedBy: string;
    recordedByRole: string;
    confirmBookingIfPossible?: boolean;
    idempotencyKey?: string;
  }) => { ok: boolean; entry?: FinancialLedgerEntry; error?: string; capacityConflict?: boolean };
  confirmPendingBooking: (input: {
    bookingId: string;
    actor: string;
    role: string;
    paymentChannel?: string;
    recordPaymentInLedger?: boolean;
  }) => { ok: boolean; error?: string; capacityConflict?: boolean; ledgerEntry?: FinancialLedgerEntry };
  recordRefundLedgerEntry: (input: {
    bookingId?: string;
    bookingReference?: string;
    customerName: string;
    amountMinor: number;
    paymentChannel: string;
    reason: string;
    actor: string;
    role: string;
  }) => { ok: boolean; entry?: FinancialLedgerEntry; error?: string };
  recordExpenseLedgerEntry: (input: {
    amountMinor: number;
    paymentChannel: string;
    description: string;
    actor: string;
    role: string;
  }) => { ok: boolean; entry?: FinancialLedgerEntry; error?: string };
  reverseLedgerEntry: (input: {
    entryId: string;
    reason: string;
    actor: string;
    role: string;
  }) => { ok: boolean; reversal?: FinancialLedgerEntry; error?: string };
  recordLedgerAdjustment: (input: {
    amountMinor: number; // positive or negative signed santim
    bookingId?: string;
    bookingReference?: string;
    description: string;
    reason: string;
    actor: string;
    role: string;
  }) => { ok: boolean; entry?: FinancialLedgerEntry; error?: string };
  checkInBooking: (input: {
    bookingId: string;
    participantId?: string; // omit to check in whole group
    actor: string;
    role: string;
  }) => void;
  addCustomer: (
    input: Omit<CustomerRecord, 'id' | 'totalBookings' | 'lastVisit' | 'isSampleData' | 'phoneNormalized'>
  ) => { ok: boolean; customer?: CustomerRecord; duplicate?: CustomerRecord };
  addResource: (resource: Omit<SpaResource, 'id' | 'isPlaceholder'>) => void;
  toggleResourceStatus: (resourceId: string) => void;
  updateService: (service: SpaService) => void;
  updateStaffMember: (member: StaffMember) => void;
  updateCms: (next: WebsiteCmsState) => void;
  updateBusinessProfile: (next: BusinessProfile) => void;
  updatePaymentMethods: (next: PaymentMethodConfig[]) => void;
  updateMessageTemplates: (next: MessageTemplateSet) => void;
  updateVipTiers: (next: VipTierConfig[]) => void;
  assignCustomerVipTier: (
    customerId: string,
    tierOverride: VipTierId | null,
    actor?: string,
    role?: string,
    vipNotes?: string
  ) => void;
  updateCustomerProfile: (customerId: string, patch: Partial<CustomerRecord>) => void;
  updateRefundStatus: (refundId: string, status: RefundRecord['status']) => void;
}

const AuraContext = createContext<AuraContextValue | null>(null);

export const AuraProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [services, setServices] = useState<SpaService[]>(INITIAL_SERVICES);
  const [bookings, setBookings] = useState<BookingRecord[]>(INITIAL_BOOKINGS);
  const [customers, setCustomers] = useState<CustomerRecord[]>(() => {
    const stored = loadJsonStorage<CustomerRecord[]>(CUSTOMERS_KEY, []);
    return Array.isArray(stored) && stored.length > 0 ? stored : INITIAL_CUSTOMERS;
  });
  const [vipTiers, setVipTiers] = useState<VipTierConfig[]>(() =>
    normalizeVipTiers(loadJsonStorage<VipTierConfig[]>(VIP_TIERS_KEY, DEFAULT_VIP_TIERS))
  );
  const [payments] = useState<PaymentRecord[]>(INITIAL_PAYMENTS);
  const [refunds, setRefunds] = useState<RefundRecord[]>(INITIAL_REFUNDS);
  const [staff, setStaff] = useState<StaffMember[]>(INITIAL_STAFF);
  const [resources, setResources] = useState<SpaResource[]>(INITIAL_RESOURCES);
  const [serviceCapacities, setServiceCapacities] = useState<ServiceCapacity[]>(() => {
    const stored = loadJsonStorage<ServiceCapacity[]>(CAPACITIES_KEY, []);
    if (!Array.isArray(stored) || stored.length === 0) return INITIAL_SERVICE_CAPACITIES;
    // Merge any missing canonical 11 service capacities without losing admin edits
    const byService = new Map(stored.map((c) => [c.serviceId, c]));
    return INITIAL_SERVICE_CAPACITIES.map((def) => byService.get(def.serviceId) ?? def);
  });
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(INITIAL_AUDIT_LOGS);
  const [cms, setCms] = useState<WebsiteCmsState>(loadInitialCms);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>(loadInitialBusinessProfile);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodConfig[]>(() =>
    loadJsonStorage<PaymentMethodConfig[]>(PAYMENT_METHODS_KEY, DEFAULT_PAYMENT_METHODS)
  );
  const [paymentProofs, setPaymentProofs] = useState<PaymentProofRecord[]>(() =>
    loadJsonStorage<PaymentProofRecord[]>(PROOFS_KEY, INITIAL_PAYMENT_PROOFS)
  );
  // Start ledger empty by default so owner sees honest zero-transaction state until real verified payments exist
  const [financialLedger, setFinancialLedger] = useState<FinancialLedgerEntry[]>(() =>
    loadJsonStorage<FinancialLedgerEntry[]>(LEDGER_KEY, [])
  );
  const [messageTemplates, setMessageTemplates] = useState<MessageTemplateSet>(() =>
    loadJsonStorage<MessageTemplateSet>(TEMPLATES_KEY, DEFAULT_MESSAGE_TEMPLATES)
  );
  const [liveServicesLoaded, setLiveServicesLoaded] = useState(false);
  const [liveCmsLoaded, setLiveCmsLoaded] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [hapticsOn, setHapticsOn] = useState<boolean>(getHapticsEnabled());

  useEffect(() => {
    saveJsonStorage(CUSTOMERS_KEY, customers);
  }, [customers]);

  // Attempt read-only hydration of public Firestore catalog & CMS when configured.
  useEffect(() => {
    if (!getFirebaseConfigStatus().configured) return;
    let active = true;
    void fetchActiveServices(40)
      .then((live) => {
        if (active && live.length > 0) {
          setServices(
            live.map((svc) => ({
              ...svc,
              image: normalizeSpaImageUrl(svc.image),
            }))
          );
          setLiveServicesLoaded(true);
        }
      })
      .catch(() => {
        // Keep clearly-labeled preview services if Firestore catalog is empty or offline
      });
    void fetchWebsiteContentMain()
      .then((liveCms) => {
        if (!active || !liveCms) return;
        setCms((prev) => ({
          ...prev,
          ...liveCms,
          socialLinks: {
            ...prev.socialLinks,
            ...(liveCms.socialLinks ?? {}),
          },
          centerPhotos: Array.isArray(liveCms.centerPhotos)
            ? liveCms.centerPhotos
            : prev.centerPhotos,
          openingHours:
            Array.isArray(liveCms.openingHours) && liveCms.openingHours.length === 7
              ? liveCms.openingHours
              : prev.openingHours,
        }));
        setLiveCmsLoaded(true);
      })
      .catch(() => {
        // Keep local preview CMS if websiteContent/main has not been seeded yet
      });
    return () => {
      active = false;
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (title: string, description?: string, tone: ToastItem['tone'] = 'neutral') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, description, tone }]);
      triggerHaptic(tone === 'success' ? 'success' : tone === 'warning' ? 'warning' : tone === 'error' ? 'error' : 'light');
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3600);
    },
    []
  );

  const toggleHaptics = useCallback(() => {
    setHapticsOn((prev) => {
      const next = !prev;
      setHapticsEnabled(next);
      if (next) triggerHaptic('selection');
      return next;
    });
  }, []);

  const recordAuditEvent = useCallback<AuraContextValue['recordAuditEvent']>(
    ({ user, role, category, action, target, details, result = 'Recorded (Demo)' }) => {
      const entry: AuditLogEntry = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp: formatDateTime24(new Date()),
        user,
        role,
        category,
        action,
        target,
        details,
        result,
        isSampleData: true,
      };
      setAuditLogs((prev) => [entry, ...prev]);
    },
    []
  );

  const addBooking = useCallback<AuraContextValue['addBooking']>(
    (input) => {
      const seq = 108 + bookings.length;
      const now = formatDateTime24(new Date());
      const resolvedEndDate = resolveEffectiveEndDate(
        input.date,
        input.startTime,
        input.endTime,
        input.endDate
      );
      const newRecord: BookingRecord = {
        ...input,
        endDate: resolvedEndDate > input.date ? resolvedEndDate : undefined,
        assignedStaffId: '',
        assignedStaffName: '',
        manualPaymentStatus: input.manualPaymentStatus ?? 'Not requested',
        id: `bk-${Date.now()}`,
        reference: `BAB-DEMO-${seq}`,
        createdAt: now,
        updatedAt: now,
        isSampleData: true,
      };
      setBookings((prev) => [newRecord, ...prev]);
      recordAuditEvent({
        user: 'Sample Reception Lead',
        role: 'Receptionist',
        category: 'Booking',
        action: `Created ${input.source} booking`,
        target: newRecord.reference,
        details: `${input.serviceName} scheduled for ${input.date} ${input.startTime}–${input.endTime}${newRecord.endDate ? ` (+1d ${newRecord.endDate})` : ''} · ${input.capacityUnitLabel || input.resourceName}.`,
      });
      return newRecord;
    },
    [bookings.length, recordAuditEvent]
  );

  const updateBookingStatus = useCallback(
    (bookingId: string, status: BookingStatus, actor = 'Demo User', role = 'Staff (Demo)') => {
      setBookings((prev) =>
        prev.map((bk) => (bk.id === bookingId ? { ...bk, bookingStatus: status } : bk))
      );
      const target = bookings.find((b) => b.id === bookingId)?.reference ?? bookingId;
      recordAuditEvent({
        user: actor,
        role,
        category: 'Booking',
        action: `Changed booking status to ${status}`,
        target,
        details: `Updated by ${actor} (${role}).`,
        result: 'Completed (Demo)',
      });
      pushToast(`Status updated: ${status}`, `Demo reference ${target} (no live backend write).`, 'success');
    },
    [bookings, recordAuditEvent, pushToast]
  );

  const rescheduleBooking = useCallback<AuraContextValue['rescheduleBooking']>(
    (
      bookingId,
      nextDate,
      nextStartTime,
      nextEndTime,
      actor = 'Reception Lead',
      role = 'Receptionist',
      options
    ) => {
      const existing = bookings.find((b) => b.id === bookingId);
      const now = formatDateTime24(new Date());
      const resolvedNextEndDate = resolveEffectiveEndDate(
        nextDate,
        nextStartTime,
        nextEndTime,
        options?.nextEndDate
      );
      const finalEndDate = resolvedNextEndDate > nextDate ? resolvedNextEndDate : undefined;

      const historyEntry: RescheduleHistoryEntry | null = existing
        ? {
            id: `rsch-${Date.now()}`,
            fromDate: existing.date,
            fromEndDate: existing.endDate,
            fromStartTime: existing.startTime,
            fromEndTime: existing.endTime,
            fromUnitLabel: existing.capacityUnitLabel || existing.resourceName,
            toDate: nextDate,
            toEndDate: finalEndDate,
            toStartTime: nextStartTime,
            toEndTime: nextEndTime,
            toUnitLabel: options?.nextUnitLabel || existing.capacityUnitLabel || existing.resourceName,
            reason: options?.reason?.trim() || undefined,
            actor,
            role,
            at: now,
          }
        : null;

      setBookings((prev) =>
        prev.map((bk) =>
          bk.id === bookingId
            ? {
                ...bk,
                date: nextDate,
                endDate: finalEndDate,
                startTime: nextStartTime,
                endTime: nextEndTime,
                ...(options?.nextUnitIds ? { assignedUnitIds: options.nextUnitIds } : {}),
                ...(options?.nextUnitLabel
                  ? {
                      capacityUnitLabel: options.nextUnitLabel,
                      resourceName: options.nextUnitLabel,
                    }
                  : {}),
                rescheduleHistory: historyEntry
                  ? [historyEntry, ...(bk.rescheduleHistory ?? [])]
                  : bk.rescheduleHistory,
                updatedAt: now,
              }
            : bk
        )
      );

      const target = existing?.reference ?? bookingId;
      recordAuditEvent({
        user: actor,
        role,
        category: 'Booking',
        action: 'Rescheduled appointment',
        target,
        details: `Moved from ${existing?.date ?? '?'} ${existing?.startTime ?? '?'}–${existing?.endTime ?? '?'} to ${nextDate} ${nextStartTime}–${nextEndTime}${finalEndDate ? ` (+1d ${finalEndDate})` : ''}. Unit: ${options?.nextUnitLabel || existing?.capacityUnitLabel || 'unchanged'}. Verified payments & proofs preserved.`,
        result: 'Completed (Demo)',
      });
      pushToast(
        `Rescheduled: ${nextDate} ${nextStartTime}`,
        `Reference ${target} updated. Payment records preserved.`,
        'success'
      );
    },
    [bookings, recordAuditEvent, pushToast]
  );

  const updateServiceCapacity = useCallback<AuraContextValue['updateServiceCapacity']>(
    (updated, actor = 'Sample Administrator', role = 'Super Admin') => {
      const now = formatDateTime24(new Date());
      const safeUnits = Math.max(0, Math.floor(updated.totalUnits));
      const normalizedLabels = Array.from(
        { length: safeUnits },
        (_, i) => updated.unitLabels?.[i]?.trim() || buildUnitLabels(safeUnits, 'Unit')[i]
      );
      const nextCap: ServiceCapacity = {
        ...updated,
        totalUnits: safeUnits,
        unitLabels: normalizedLabels,
        blockedUnitIndices: (updated.blockedUnitIndices ?? []).filter(
          (i) => i >= 0 && i < safeUnits
        ),
        updatedAt: now,
        updatedBy: actor,
      };
      setServiceCapacities((prev) => {
        const next = prev.map((c) => (c.id === nextCap.id || c.serviceId === nextCap.serviceId ? nextCap : c));
        saveJsonStorage(CAPACITIES_KEY, next);
        return next;
      });
      // Keep resources view synced
      setResources((prev) =>
        prev.map((r) =>
          r.id === `res-${nextCap.serviceId}`
            ? {
                ...r,
                capacity: safeUnits,
                capacityLabel: `${safeUnits} ${safeUnits === 1 ? 'unit' : 'units'}`,
                status: nextCap.active ? 'Active' : 'Inactive',
              }
            : r
        )
      );
      recordAuditEvent({
        user: actor,
        role,
        category: 'System',
        action: 'Updated service capacity',
        target: nextCap.displayName,
        details: `Total units: ${safeUnits} · Active: ${nextCap.active ? 'Yes' : 'No'} · Blocked: ${nextCap.blockedUnitIndices?.length ?? 0}`,
        result: 'Completed (Demo)',
      });
      pushToast('Capacity saved', `${nextCap.displayName} set to ${safeUnits} unit(s).`, 'success');
    },
    [recordAuditEvent, pushToast]
  );

  const updateBookingPaymentStatus = useCallback(
    (
      bookingId: string,
      paymentStatus: PaymentStatus,
      paidLabel: string,
      remainingLabel: string,
      actor = 'Demo User',
      role = 'Staff (Demo)'
    ) => {
      const target = bookings.find((b) => b.id === bookingId)?.reference ?? bookingId;
      const mappedManual: ManualPaymentStatus =
        paymentStatus === 'Paid'
          ? 'Fully paid'
          : paymentStatus === 'Partially Paid'
          ? 'Partially paid'
          : paymentStatus === 'Refunded'
          ? 'Refunded'
          : 'Awaiting proof';
      setBookings((prev) =>
        prev.map((bk) =>
          bk.id === bookingId
            ? { ...bk, paymentStatus, manualPaymentStatus: mappedManual, paidLabel, remainingLabel }
            : bk
        )
      );
      recordAuditEvent({
        user: actor,
        role,
        category: 'Payment',
        action: `Recorded payment status: ${paymentStatus}`,
        target,
        details: `Paid: ${paidLabel} · Remaining: ${remainingLabel} (Demo record).`,
        result: 'Completed (Demo)',
      });
      pushToast(
        `Payment updated: ${paymentStatus}`,
        `Demo reference ${target} (manual record only — no live payment processed).`,
        'success'
      );
    },
    [bookings, recordAuditEvent, pushToast]
  );

  const updateBookingManualPaymentStatus = useCallback(
    (
      bookingId: string,
      manualPaymentStatus: ManualPaymentStatus,
      actor = 'Demo User',
      role = 'Staff (Demo)'
    ) => {
      const target = bookings.find((b) => b.id === bookingId)?.reference ?? bookingId;
      setBookings((prev) =>
        prev.map((bk) => (bk.id === bookingId ? { ...bk, manualPaymentStatus } : bk))
      );
      recordAuditEvent({
        user: actor,
        role,
        category: 'Payment',
        action: `Manual payment status → ${manualPaymentStatus}`,
        target,
        result: 'Recorded (Demo)',
      });
    },
    [bookings, recordAuditEvent]
  );

  const updateBookingNotes = useCallback(
    (bookingId: string, notes: string, actor = 'Demo User', role = 'Staff (Demo)') => {
      const target = bookings.find((b) => b.id === bookingId)?.reference ?? bookingId;
      setBookings((prev) =>
        prev.map((bk) => (bk.id === bookingId ? { ...bk, notes: notes.trim() || undefined } : bk))
      );
      recordAuditEvent({
        user: actor,
        role,
        category: 'Booking',
        action: 'Updated booking notes',
        target,
        details: notes.trim() || 'Notes cleared.',
        result: 'Completed (Demo)',
      });
      pushToast('Notes saved (Demo)', `Updated ${target}.`, 'neutral');
    },
    [bookings, recordAuditEvent, pushToast]
  );

  const recordCommunicationLog = useCallback<AuraContextValue['recordCommunicationLog']>(
    (entry) => {
      const now = formatDateTime24(new Date());
      const full: CommunicationLogEntry = {
        ...entry,
        id: `comm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        recordedAt: now,
      };
      const booking = bookings.find((b) => b.id === entry.bookingId);
      setBookings((prev) =>
        prev.map((bk) =>
          bk.id === entry.bookingId
            ? {
                ...bk,
                communicationLogs: [full, ...(bk.communicationLogs ?? [])],
                manualPaymentStatus:
                  entry.templateKey === 'payment_instructions' &&
                  (!bk.manualPaymentStatus || bk.manualPaymentStatus === 'Not requested')
                    ? 'Instructions sent'
                    : bk.manualPaymentStatus,
              }
            : bk
        )
      );
      if (booking) {
        setCustomers((prev) =>
          prev.map((c) => (c.id === booking.customerId ? { ...c, lastContactedAt: now } : c))
        );
      }
      recordAuditEvent({
        user: entry.recordedBy,
        role: entry.recordedByRole,
        category: 'Communication',
        action: `Manual ${entry.channel} action (${entry.templateKey})`,
        target: booking?.reference ?? entry.bookingId,
        details: entry.deliveryNote,
        result: 'Recorded (Demo)',
      });
    },
    [bookings, recordAuditEvent]
  );

  const addPaymentProof = useCallback<AuraContextValue['addPaymentProof']>(
    (input) => {
      const trimmedRef = input.transactionReference.trim();
      if (trimmedRef) {
        const dup = findDuplicateTransactionRef(paymentProofs, trimmedRef);
        if (dup) {
          return {
            ok: false,
            error: `Duplicate transaction reference detected on booking ${dup.bookingReference} (${dup.status}).`,
          };
        }
      }

      const now = formatDateTime24(new Date());
      const safeFileName = input.fileName.replace(/[^\w.\-]+/g, '_');
      const created: PaymentProofRecord = {
        id: `prf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        bookingId: input.bookingId,
        bookingReference: input.bookingReference,
        customerName: input.customerName,
        fileName: input.fileName,
        fileType: input.fileType,
        fileSizeBytes: input.fileSizeBytes,
        previewDataUrl: input.previewDataUrl,
        storagePath: `payment-proofs/${input.bookingId}/${Date.now()}-${safeFileName}`,
        amountClaimedETB: input.amountClaimedETB,
        amountClaimedMinor: input.amountClaimedETB !== null ? toMinorUnits(input.amountClaimedETB) : null,
        verifiedAmountETB: null,
        verifiedAmountMinor: null,
        paymentMethodId: input.paymentMethodId,
        paymentMethodName: input.paymentMethodName,
        transactionReference: trimmedRef,
        receivedDate: input.receivedDate,
        receivedTime: input.receivedTime,
        communicationChannel: input.communicationChannel,
        idempotencyKey: `prf-${input.bookingId}-${Date.now()}`,
        status: 'Proof received',
        notes: input.notes?.trim() || undefined,
        uploadedBy: input.uploadedBy,
        uploadedAt: now,
        isImmutableRecord: true,
        isSampleData: true,
      };

      setPaymentProofs((prev) => {
        const next = [created, ...prev];
        saveJsonStorage(PROOFS_KEY, next);
        return next;
      });

      // Uploading a screenshot NEVER confirms payment or booking automatically.
      setBookings((prev) =>
        prev.map((bk) =>
          bk.id === input.bookingId
            ? {
                ...bk,
                manualPaymentStatus: 'Proof received',
                financialPaymentState: 'PROOF_RECEIVED',
                requestStatus:
                  bk.bookingStatus === 'Awaiting Deposit' || bk.bookingStatus === 'Draft'
                    ? 'PROOF_RECEIVED'
                    : bk.requestStatus,
                paidLabel: 'Proof awaiting review',
              }
            : bk
        )
      );

      recordAuditEvent({
        user: input.uploadedBy,
        role: input.uploadedByRole,
        category: 'Payment',
        action: 'Uploaded payment proof (manual review required)',
        target: input.bookingReference,
        details: `Ref: ${trimmedRef || 'Not entered'} · Claimed: ${input.amountClaimedETB !== null ? `ETB ${input.amountClaimedETB}` : 'Unstated'} · File: ${input.fileName}.`,
        result: 'Recorded (Demo)',
      });
      pushToast(
        'Payment proof logged',
        `${input.bookingReference} marked as Proof received (awaiting manual verification).`,
        'neutral'
      );
      return { ok: true, proof: created };
    },
    [paymentProofs, recordAuditEvent, pushToast]
  );

  const appendLedgerEntry = useCallback((entry: FinancialLedgerEntry) => {
    setFinancialLedger((prev) => {
      const next = [entry, ...prev];
      saveJsonStorage(LEDGER_KEY, next);
      return next;
    });
  }, []);

  const confirmPendingBooking = useCallback<AuraContextValue['confirmPendingBooking']>(
    ({ bookingId, actor, role, paymentChannel = 'Bank Transfer / SMS', recordPaymentInLedger = true }) => {
      const bk = bookings.find((b) => b.id === bookingId);
      if (!bk) return { ok: false, error: 'Booking not found.' };

      const items =
        bk.participants && bk.participants.length > 0
          ? bk.participants.map((p) => ({ participantId: p.participantId, serviceId: p.serviceId }))
          : [{ participantId: 'p-1', serviceId: bk.serviceId }];

      const alloc = allocateGroupCapacity({
        date: bk.date,
        startTime: bk.startTime,
        items,
        bookings,
        capacities: serviceCapacities,
        services,
        openingHours: businessProfile.openingHours,
        excludeBookingId: bk.id,
      });

      if (!alloc.success) {
        return {
          ok: false,
          capacityConflict: true,
          error:
            alloc.error ||
            `Requested slot (${bk.date} ${bk.startTime}) is no longer available. Reschedule to a free slot first.`,
        };
      }

      const now = formatDateTime24(new Date());
      const unitIds = alloc.assignments.map((a) => a.unitId);
      const unitLabel = alloc.assignments.map((a) => a.unitLabel).join(', ');

      // Automatically post any unpaid configured balance to the immutable financial ledger
      const priorPaidMinor = financialLedger
        .filter((e) => e.status === 'POSTED' && e.type === 'PAYMENT_RECEIVED' && e.bookingId === bk.id)
        .reduce((s, e) => s + Math.abs(e.amountMinor), 0);
      const totalMinor =
        typeof bk.totalAmountMinor === 'number'
          ? bk.totalAmountMinor
          : bk.totalPriceETB !== null && bk.totalPriceETB !== undefined
          ? toMinorUnits(bk.totalPriceETB)
          : null;
      const balanceMinor = totalMinor !== null ? Math.max(0, totalMinor - priorPaidMinor) : 0;

      let ledgerEntry: FinancialLedgerEntry | undefined;
      let nextPaidMinor = priorPaidMinor;
      if (recordPaymentInLedger && balanceMinor > 0) {
        const txSeq = 1001 + financialLedger.length;
        ledgerEntry = {
          id: `ldg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          transactionReference: `BD-LDG-${txSeq}`,
          type: 'PAYMENT_RECEIVED',
          amountMinor: balanceMinor,
          amount: fromMinorUnits(balanceMinor),
          currency: 'ETB',
          bookingId: bk.id,
          bookingReference: bk.reference,
          serviceId: bk.serviceId,
          customerId: bk.customerId,
          customerName: bk.customerName,
          paymentChannel,
          communicationChannel: 'telephone',
          description: `Confirmed after bank SMS check for ${bk.reference}`,
          status: 'POSTED',
          recordedBy: actor,
          recordedByRole: role,
          verifiedBy: actor,
          createdAt: now,
          verifiedAt: now,
          idempotencyKey: `confirm-bank-${bk.id}`,
          isImmutableRecord: true,
          isSampleData: true,
        };
        appendLedgerEntry(ledgerEntry);
        nextPaidMinor = priorPaidMinor + balanceMinor;
      }

      const isFullyPaid = totalMinor !== null && totalMinor > 0 && nextPaidMinor >= totalMinor;
      const hasKnownPrice = totalMinor !== null && totalMinor > 0;

      setBookings((prev) =>
        prev.map((row) =>
          row.id === bookingId
            ? {
                ...row,
                bookingStatus: 'Confirmed',
                requestStatus: 'CONFIRMED',
                assignedUnitIds: unitIds,
                capacityUnitLabel: unitLabel,
                resourceName: unitLabel,
                verifiedPaidMinor: nextPaidMinor > 0 ? nextPaidMinor : row.verifiedPaidMinor,
                paymentStatus: hasKnownPrice
                  ? isFullyPaid
                    ? 'Paid'
                    : nextPaidMinor > 0
                    ? 'Partially Paid'
                    : row.paymentStatus
                  : 'Paid',
                manualPaymentStatus: hasKnownPrice
                  ? isFullyPaid
                    ? 'Fully paid'
                    : 'Verified'
                  : 'Verified',
                financialPaymentState: hasKnownPrice
                  ? isFullyPaid
                    ? 'PAID'
                    : 'PARTIALLY_PAID'
                  : row.financialPaymentState,
                paidLabel:
                  nextPaidMinor > 0
                    ? `${formatEtbFromMinor(nextPaidMinor)} (Verified)`
                    : 'Verified (Bank SMS)',
                remainingLabel: hasKnownPrice && isFullyPaid ? 'ETB 0' : row.remainingLabel,
                remainingBalanceETB: hasKnownPrice && isFullyPaid ? 0 : row.remainingBalanceETB,
                confirmedAt: now,
                updatedAt: now,
                holdExpiresAt: undefined,
              }
            : row
        )
      );
      recordAuditEvent({
        user: actor,
        role,
        category: 'Booking',
        action: 'Confirmed booking after bank SMS check',
        target: bk.reference,
        details: `Assigned ${unitLabel} for ${bk.date} ${bk.startTime}–${bk.endTime}${ledgerEntry ? ` · Auto-posted ${formatEtbFromMinor(ledgerEntry.amountMinor)} (${paymentChannel})` : ''}.`,
        result: 'Completed (Demo)',
      });
      pushToast(
        'Booking confirmed',
        ledgerEntry
          ? `${bk.reference} confirmed · ${formatEtbFromMinor(ledgerEntry.amountMinor)} recorded · ${unitLabel}`
          : `${bk.reference} confirmed · Assigned to ${unitLabel}.`,
        'success'
      );
      return { ok: true, ledgerEntry };
    },
    [bookings, financialLedger, serviceCapacities, services, businessProfile.openingHours, appendLedgerEntry, recordAuditEvent, pushToast]
  );

  const reviewPaymentProof = useCallback<AuraContextValue['reviewPaymentProof']>(
    (input) => {
      const targetProof = paymentProofs.find((p) => p.id === input.proofId);
      if (!targetProof) return { ok: false, error: 'Payment proof record not found.' };

      if (input.decision === 'Verified' && targetProof.transactionReference.trim()) {
        const dup = findDuplicateTransactionRef(
          paymentProofs,
          targetProof.transactionReference,
          targetProof.id
        );
        if (dup) {
          return {
            ok: false,
            error: `Cannot verify: transaction reference matches ${dup.bookingReference} (${dup.status}).`,
          };
        }
      }

      const now = formatDateTime24(new Date());
      const verifiedMinor =
        input.decision === 'Verified' && input.verifiedAmountETB !== null
          ? toMinorUnits(input.verifiedAmountETB)
          : null;
      const claimedMinor =
        targetProof.amountClaimedMinor ?? toMinorUnits(targetProof.amountClaimedETB);
      const isDiscrepancy =
        input.decision === 'Discrepancy' ||
        (input.decision === 'Verified' &&
          targetProof.amountClaimedETB !== null &&
          verifiedMinor !== null &&
          verifiedMinor !== claimedMinor);

      // Post EXACTLY ONE immutable ledger entry per verified proof (idempotent check)
      let createdEntry: FinancialLedgerEntry | undefined;
      if (input.decision === 'Verified' && verifiedMinor !== null && verifiedMinor > 0 && !targetProof.ledgerEntryId) {
        const bk = bookings.find((b) => b.id === targetProof.bookingId);
        const alreadyPosted = financialLedger.find(
          (e) =>
            e.idempotencyKey === `proof-verify-${targetProof.id}` ||
            (targetProof.transactionReference.trim().length >= 3 &&
              e.status === 'POSTED' &&
              e.type === 'PAYMENT_RECEIVED' &&
              e.externalReference?.trim().toLowerCase() === targetProof.transactionReference.trim().toLowerCase())
        );
        if (!alreadyPosted) {
          const txSeq = 1001 + financialLedger.length;
          createdEntry = {
            id: `ldg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            transactionReference: `BD-LDG-${txSeq}`,
            type: 'PAYMENT_RECEIVED',
            amountMinor: verifiedMinor,
            amount: fromMinorUnits(verifiedMinor),
            currency: 'ETB',
            bookingId: targetProof.bookingId,
            bookingReference: targetProof.bookingReference,
            serviceId: bk?.serviceId,
            customerId: bk?.customerId,
            customerName: targetProof.customerName,
            paymentChannel: targetProof.paymentMethodName,
            externalReference: targetProof.transactionReference || undefined,
            communicationChannel: targetProof.communicationChannel === 'other' ? undefined : targetProof.communicationChannel,
            description: `Verified proof payment (${targetProof.fileName}) for ${targetProof.bookingReference}`,
            status: 'POSTED',
            recordedBy: targetProof.uploadedBy,
            recordedByRole: input.reviewedByRole,
            verifiedBy: input.reviewedBy,
            createdAt: now,
            verifiedAt: now,
            idempotencyKey: `proof-verify-${targetProof.id}`,
            isImmutableRecord: true,
            isSampleData: true,
          };
          appendLedgerEntry(createdEntry);
        } else {
          createdEntry = alreadyPosted;
        }
      }

      setPaymentProofs((prev) => {
        const next = prev.map((p) =>
          p.id === input.proofId
            ? {
                ...p,
                status: input.decision,
                verifiedAmountETB:
                  input.decision === 'Verified' ? input.verifiedAmountETB : p.verifiedAmountETB,
                verifiedAmountMinor:
                  input.decision === 'Verified' ? verifiedMinor : p.verifiedAmountMinor,
                ledgerEntryId: createdEntry?.id ?? p.ledgerEntryId,
                isDiscrepancy,
                reviewedBy: input.reviewedBy,
                reviewedByRole: input.reviewedByRole,
                reviewedAt: now,
                reviewNotes: input.reviewNotes.trim() || undefined,
              }
            : p
        );
        saveJsonStorage(PROOFS_KEY, next);
        return next;
      });

      const booking = bookings.find((b) => b.id === targetProof.bookingId);
      const priorVerifiedMinor = booking
        ? financialLedger
            .filter((e) => e.status === 'POSTED' && e.type === 'PAYMENT_RECEIVED' && e.bookingId === booking.id && e.id !== createdEntry?.id)
            .reduce((s, e) => s + Math.abs(e.amountMinor), 0)
        : 0;
      const newTotalPaidMinor = priorVerifiedMinor + (createdEntry?.amountMinor ?? 0);

      let capacityConflict = false;
      if (
        input.decision === 'Verified' &&
        input.confirmBookingIfVerified &&
        booking &&
        (booking.bookingStatus === 'Awaiting Deposit' || booking.bookingStatus === 'Draft')
      ) {
        const items =
          booking.participants && booking.participants.length > 0
            ? booking.participants.map((p) => ({ participantId: p.participantId, serviceId: p.serviceId }))
            : [{ participantId: 'p-1', serviceId: booking.serviceId }];
        const alloc = allocateGroupCapacity({
          date: booking.date,
          startTime: booking.startTime,
          items,
          bookings,
          capacities: serviceCapacities,
          services,
          openingHours: businessProfile.openingHours,
          excludeBookingId: booking.id,
        });
        if (!alloc.success) {
          capacityConflict = true;
        }
      }

      const nextManualStatus: ManualPaymentStatus =
        input.decision === 'Verified'
          ? 'Verified'
          : input.decision === 'Under review'
          ? 'Under review'
          : input.decision === 'Rejected'
          ? 'Rejected'
          : 'Awaiting proof';

      setBookings((prev) =>
        prev.map((bk) => {
          if (bk.id !== targetProof.bookingId) return bk;
          const totalMinor =
            typeof bk.totalAmountMinor === 'number'
              ? bk.totalAmountMinor
              : bk.totalPriceETB !== null && bk.totalPriceETB !== undefined
              ? toMinorUnits(bk.totalPriceETB)
              : null;
          const isFull =
            input.decision === 'Verified' && totalMinor !== null && totalMinor > 0 && newTotalPaidMinor >= totalMinor;
          const remainingMinor = totalMinor !== null ? Math.max(0, totalMinor - newTotalPaidMinor) : null;
          const shouldConfirm =
            input.decision === 'Verified' &&
            input.confirmBookingIfVerified &&
            !capacityConflict &&
            (bk.bookingStatus === 'Awaiting Deposit' || bk.bookingStatus === 'Draft');

          return {
            ...bk,
            verifiedPaidMinor: input.decision === 'Verified' ? newTotalPaidMinor : bk.verifiedPaidMinor,
            manualPaymentStatus: isFull ? 'Fully paid' : nextManualStatus,
            financialPaymentState:
              input.decision === 'Verified'
                ? isDiscrepancy
                  ? 'DISCREPANCY'
                  : isFull
                  ? 'PAID'
                  : 'PARTIALLY_PAID'
                : input.decision === 'Discrepancy'
                ? 'DISCREPANCY'
                : input.decision === 'Rejected'
                ? 'REJECTED'
                : 'UNDER_REVIEW',
            requestStatus: shouldConfirm
              ? 'CONFIRMED'
              : input.decision === 'Verified'
              ? 'PAYMENT_VERIFIED'
              : input.decision === 'Discrepancy'
              ? 'PAYMENT_DISCREPANCY'
              : 'PAYMENT_UNDER_REVIEW',
            paymentStatus:
              input.decision === 'Verified'
                ? isFull
                  ? 'Paid'
                  : 'Partially Paid'
                : input.decision === 'Rejected'
                ? 'Failed'
                : bk.paymentStatus,
            paidLabel:
              input.decision === 'Verified'
                ? `${formatEtbFromMinor(newTotalPaidMinor)} (Verified)`
                : input.decision === 'Rejected'
                ? 'Proof rejected'
                : input.decision === 'Discrepancy'
                ? 'Payment discrepancy'
                : 'Under review',
            remainingLabel: remainingMinor !== null ? formatEtbFromMinor(remainingMinor) : bk.remainingLabel,
            remainingBalanceETB: remainingMinor !== null ? fromMinorUnits(remainingMinor) : bk.remainingBalanceETB,
            bookingStatus: shouldConfirm ? 'Confirmed' : bk.bookingStatus,
            confirmedAt: shouldConfirm ? now : bk.confirmedAt,
            updatedAt: now,
          };
        })
      );

      recordAuditEvent({
        user: input.reviewedBy,
        role: input.reviewedByRole,
        category: createdEntry ? 'Ledger' : 'Payment',
        action: `Payment proof ${input.decision}${createdEntry ? ` → Ledger ${createdEntry.transactionReference}` : ''}`,
        target: booking?.reference ?? targetProof.bookingReference,
        details: `Verified amount: ${verifiedMinor !== null ? formatEtbFromMinor(verifiedMinor) : '—'} · Discrepancy: ${isDiscrepancy ? 'Yes' : 'No'} · Note: ${input.reviewNotes || '—'}`,
        result: capacityConflict ? 'Recorded (Demo)' : 'Completed (Demo)',
      });
      pushToast(
        capacityConflict ? 'Payment verified — slot full' : `Proof ${input.decision}`,
        capacityConflict
          ? `Payment preserved in ledger (${createdEntry?.transactionReference}). Reschedule ${targetProof.bookingReference} to an open time.`
          : `${targetProof.bookingReference} updated by ${input.reviewedBy}.`,
        capacityConflict ? 'warning' : input.decision === 'Verified' ? 'success' : 'neutral'
      );
      return { ok: true, capacityConflict, ledgerEntry: createdEntry };
    },
    [paymentProofs, bookings, financialLedger, serviceCapacities, services, businessProfile.openingHours, appendLedgerEntry, recordAuditEvent, pushToast]
  );

  const recordDirectPayment = useCallback<AuraContextValue['recordDirectPayment']>(
    (input) => {
      const bk = bookings.find((b) => b.id === input.bookingId);
      if (!bk) return { ok: false, error: 'Booking not found.' };
      if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
        return { ok: false, error: 'Amount must be a positive ETB value.' };
      }

      const trimmedRef = (input.externalReference || '').trim();
      if (trimmedRef.length >= 3) {
        const dup = financialLedger.find(
          (e) =>
            e.status === 'POSTED' &&
            e.type === 'PAYMENT_RECEIVED' &&
            e.externalReference?.trim().toLowerCase() === trimmedRef.toLowerCase()
        );
        if (dup) {
          return {
            ok: false,
            error: `Duplicate transaction reference "${trimmedRef}" already posted on ${dup.transactionReference}.`,
          };
        }
      }
      if (input.idempotencyKey) {
        const existing = financialLedger.find((e) => e.idempotencyKey === input.idempotencyKey);
        if (existing) {
          return { ok: true, entry: existing };
        }
      }

      const now = formatDateTime24(new Date());
      const txSeq = 1001 + financialLedger.length;
      const entry: FinancialLedgerEntry = {
        id: `ldg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        transactionReference: `BD-LDG-${txSeq}`,
        type: 'PAYMENT_RECEIVED',
        amountMinor: input.amountMinor,
        amount: fromMinorUnits(input.amountMinor),
        currency: 'ETB',
        bookingId: bk.id,
        bookingReference: bk.reference,
        serviceId: bk.serviceId,
        customerId: bk.customerId,
        customerName: bk.customerName,
        paymentChannel: input.paymentChannel,
        externalReference: trimmedRef || undefined,
        communicationChannel: input.communicationChannel,
        description: input.description?.trim() || `${input.paymentChannel} payment for ${bk.reference}`,
        status: 'POSTED',
        recordedBy: input.recordedBy,
        recordedByRole: input.recordedByRole,
        verifiedBy: input.recordedBy,
        createdAt: now,
        verifiedAt: now,
        idempotencyKey: input.idempotencyKey || `direct-${bk.id}-${Date.now()}`,
        isImmutableRecord: true,
        isSampleData: true,
      };
      appendLedgerEntry(entry);

      const priorPaidMinor = financialLedger
        .filter((e) => e.status === 'POSTED' && e.type === 'PAYMENT_RECEIVED' && e.bookingId === bk.id)
        .reduce((s, e) => s + Math.abs(e.amountMinor), 0);
      const nextPaidMinor = priorPaidMinor + input.amountMinor;
      const totalMinor =
        typeof bk.totalAmountMinor === 'number'
          ? bk.totalAmountMinor
          : bk.totalPriceETB !== null && bk.totalPriceETB !== undefined
          ? toMinorUnits(bk.totalPriceETB)
          : null;
      const isFull = totalMinor !== null && totalMinor > 0 && nextPaidMinor >= totalMinor;
      const remainingMinor = totalMinor !== null ? Math.max(0, totalMinor - nextPaidMinor) : null;

      let capacityConflict = false;
      const wantsConfirm = Boolean(input.confirmBookingIfPossible) && (bk.bookingStatus === 'Awaiting Deposit' || bk.bookingStatus === 'Draft');
      if (wantsConfirm) {
        const items =
          bk.participants && bk.participants.length > 0
            ? bk.participants.map((p) => ({ participantId: p.participantId, serviceId: p.serviceId }))
            : [{ participantId: 'p-1', serviceId: bk.serviceId }];
        const alloc = allocateGroupCapacity({
          date: bk.date,
          startTime: bk.startTime,
          items,
          bookings,
          capacities: serviceCapacities,
          services,
          openingHours: businessProfile.openingHours,
          excludeBookingId: bk.id,
        });
        if (!alloc.success) capacityConflict = true;
      }

      const shouldConfirm = wantsConfirm && !capacityConflict;
      setBookings((prev) =>
        prev.map((row) =>
          row.id === bk.id
            ? {
                ...row,
                verifiedPaidMinor: nextPaidMinor,
                paymentStatus: isFull ? 'Paid' : 'Partially Paid',
                manualPaymentStatus: isFull ? 'Fully paid' : 'Partially paid',
                financialPaymentState: isFull ? 'PAID' : 'PARTIALLY_PAID',
                requestStatus: shouldConfirm ? 'CONFIRMED' : 'PAYMENT_VERIFIED',
                bookingStatus: shouldConfirm ? 'Confirmed' : row.bookingStatus,
                confirmedAt: shouldConfirm ? now : row.confirmedAt,
                paidLabel: `${formatEtbFromMinor(nextPaidMinor)} (Verified)`,
                remainingLabel: remainingMinor !== null ? formatEtbFromMinor(remainingMinor) : row.remainingLabel,
                remainingBalanceETB: remainingMinor !== null ? fromMinorUnits(remainingMinor) : row.remainingBalanceETB,
                updatedAt: now,
              }
            : row
        )
      );

      recordAuditEvent({
        user: input.recordedBy,
        role: input.recordedByRole,
        category: 'Ledger',
        action: `Posted ${input.paymentChannel} payment (${entry.transactionReference})`,
        target: bk.reference,
        details: `${formatEtbFromMinor(input.amountMinor)} · Total paid: ${formatEtbFromMinor(nextPaidMinor)}${trimmedRef ? ` · Ref: ${trimmedRef}` : ''}.`,
        result: 'Completed (Demo)',
      });
      pushToast(
        'Payment recorded',
        `${formatEtbFromMinor(input.amountMinor)} posted to ledger (${entry.transactionReference}).`,
        capacityConflict ? 'warning' : 'success'
      );
      return { ok: true, entry, capacityConflict };
    },
    [bookings, financialLedger, serviceCapacities, services, businessProfile.openingHours, appendLedgerEntry, recordAuditEvent, pushToast]
  );

  const recordRefundLedgerEntry = useCallback<AuraContextValue['recordRefundLedgerEntry']>(
    (input) => {
      if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
        return { ok: false, error: 'Refund amount must be a positive value.' };
      }
      if (!input.reason.trim()) return { ok: false, error: 'A refund reason is required.' };
      const now = formatDateTime24(new Date());
      const txSeq = 1001 + financialLedger.length;
      const entry: FinancialLedgerEntry = {
        id: `ldg-ref-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        transactionReference: `BD-REF-${txSeq}`,
        type: 'REFUND_ISSUED',
        amountMinor: -Math.abs(input.amountMinor),
        amount: -fromMinorUnits(Math.abs(input.amountMinor)),
        currency: 'ETB',
        bookingId: input.bookingId,
        bookingReference: input.bookingReference,
        customerName: input.customerName,
        paymentChannel: input.paymentChannel,
        description: `Refund issued: ${input.reason.trim()}`,
        reason: input.reason.trim(),
        status: 'POSTED',
        recordedBy: input.actor,
        recordedByRole: input.role,
        verifiedBy: input.actor,
        createdAt: now,
        verifiedAt: now,
        isImmutableRecord: true,
        isSampleData: true,
      };
      appendLedgerEntry(entry);
      recordAuditEvent({
        user: input.actor,
        role: input.role,
        category: 'Ledger',
        action: `Issued refund (${entry.transactionReference})`,
        target: input.bookingReference || input.customerName,
        details: `${formatEtbFromMinor(input.amountMinor)} · Reason: ${input.reason.trim()}`,
        result: 'Completed (Demo)',
      });
      pushToast('Refund posted', `${formatEtbFromMinor(input.amountMinor)} recorded as separate REFUND_ISSUED entry.`, 'success');
      return { ok: true, entry };
    },
    [financialLedger.length, appendLedgerEntry, recordAuditEvent, pushToast]
  );

  const recordExpenseLedgerEntry = useCallback<AuraContextValue['recordExpenseLedgerEntry']>(
    (input) => {
      if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
        return { ok: false, error: 'Expense amount must be a positive value.' };
      }
      if (!input.description.trim()) return { ok: false, error: 'Description is required.' };
      const now = formatDateTime24(new Date());
      const txSeq = 1001 + financialLedger.length;
      const entry: FinancialLedgerEntry = {
        id: `ldg-exp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        transactionReference: `BD-EXP-${txSeq}`,
        type: 'EXPENSE_RECORDED',
        amountMinor: -Math.abs(input.amountMinor),
        amount: -fromMinorUnits(Math.abs(input.amountMinor)),
        currency: 'ETB',
        paymentChannel: input.paymentChannel,
        description: input.description.trim(),
        status: 'POSTED',
        recordedBy: input.actor,
        recordedByRole: input.role,
        verifiedBy: input.actor,
        createdAt: now,
        verifiedAt: now,
        isImmutableRecord: true,
        isSampleData: true,
      };
      appendLedgerEntry(entry);
      recordAuditEvent({
        user: input.actor,
        role: input.role,
        category: 'Ledger',
        action: `Recorded expense (${entry.transactionReference})`,
        target: 'Operating Expenses',
        details: `${formatEtbFromMinor(input.amountMinor)} · ${input.description.trim()}`,
        result: 'Completed (Demo)',
      });
      pushToast('Expense recorded', `${formatEtbFromMinor(input.amountMinor)} posted to ledger.`, 'success');
      return { ok: true, entry };
    },
    [financialLedger.length, appendLedgerEntry, recordAuditEvent, pushToast]
  );

  const reverseLedgerEntry = useCallback<AuraContextValue['reverseLedgerEntry']>(
    ({ entryId, reason, actor, role }) => {
      const original = financialLedger.find((e) => e.id === entryId);
      if (!original) return { ok: false, error: 'Ledger entry not found.' };
      if (original.status === 'REVERSED') return { ok: false, error: 'Entry is already reversed.' };
      if (reason.trim().length < 4) return { ok: false, error: 'Please provide an audit reason (min 4 characters).' };

      const now = formatDateTime24(new Date());
      const txSeq = 1001 + financialLedger.length;
      const reversal: FinancialLedgerEntry = {
        id: `ldg-rev-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        transactionReference: `BD-REV-${txSeq}`,
        type: 'REVERSAL',
        amountMinor: -original.amountMinor,
        amount: fromMinorUnits(-original.amountMinor),
        currency: 'ETB',
        bookingId: original.bookingId,
        bookingReference: original.bookingReference,
        serviceId: original.serviceId,
        customerId: original.customerId,
        customerName: original.customerName,
        paymentChannel: original.paymentChannel,
        description: `Reversal of ${original.transactionReference}: ${reason.trim()}`,
        reason: reason.trim(),
        relatedEntryId: original.id,
        status: 'POSTED',
        recordedBy: actor,
        recordedByRole: role,
        verifiedBy: actor,
        createdAt: now,
        verifiedAt: now,
        isImmutableRecord: true,
        isSampleData: true,
      };

      setFinancialLedger((prev) => {
        const next = [
          reversal,
          ...prev.map((e) => (e.id === original.id ? { ...e, status: 'REVERSED' as const } : e)),
        ];
        saveJsonStorage(LEDGER_KEY, next);
        return next;
      });
      recordAuditEvent({
        user: actor,
        role,
        category: 'Ledger',
        action: `Reversed ${original.transactionReference} → ${reversal.transactionReference}`,
        target: original.bookingReference || original.transactionReference,
        details: `Original entry preserved in history. Reason: ${reason.trim()}`,
        result: 'Completed (Demo)',
      });
      pushToast('Entry reversed', `${original.transactionReference} reversed via ${reversal.transactionReference}.`, 'warning');
      return { ok: true, reversal };
    },
    [financialLedger, recordAuditEvent, pushToast]
  );

  const recordLedgerAdjustment = useCallback<AuraContextValue['recordLedgerAdjustment']>(
    (input) => {
      if (!Number.isInteger(input.amountMinor) || input.amountMinor === 0) {
        return { ok: false, error: 'Adjustment amount must be a non-zero integer value.' };
      }
      if (input.reason.trim().length < 4) return { ok: false, error: 'An audit reason is required.' };
      const now = formatDateTime24(new Date());
      const txSeq = 1001 + financialLedger.length;
      const entry: FinancialLedgerEntry = {
        id: `ldg-adj-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        transactionReference: `BD-ADJ-${txSeq}`,
        type: 'ADJUSTMENT' as FinancialLedgerEntryType,
        amountMinor: input.amountMinor,
        amount: fromMinorUnits(input.amountMinor),
        currency: 'ETB',
        bookingId: input.bookingId,
        bookingReference: input.bookingReference,
        description: input.description.trim() || `Adjustment: ${input.reason.trim()}`,
        reason: input.reason.trim(),
        status: 'POSTED',
        recordedBy: input.actor,
        recordedByRole: input.role,
        verifiedBy: input.actor,
        createdAt: now,
        verifiedAt: now,
        isImmutableRecord: true,
        isSampleData: true,
      };
      appendLedgerEntry(entry);
      recordAuditEvent({
        user: input.actor,
        role: input.role,
        category: 'Ledger',
        action: `Recorded adjustment (${entry.transactionReference})`,
        target: input.bookingReference || 'Ledger',
        details: `${formatEtbFromMinor(input.amountMinor)} · ${input.reason.trim()}`,
        result: 'Completed (Demo)',
      });
      pushToast('Adjustment posted', `${entry.transactionReference} added to immutable ledger.`, 'success');
      return { ok: true, entry };
    },
    [financialLedger.length, appendLedgerEntry, recordAuditEvent, pushToast]
  );

  const checkInBooking = useCallback<AuraContextValue['checkInBooking']>(
    ({ bookingId, participantId, actor, role }) => {
      const now = formatDateTime24(new Date());
      const bk = bookings.find((b) => b.id === bookingId);
      setBookings((prev) =>
        prev.map((row) => {
          if (row.id !== bookingId) return row;
          if (participantId && row.participants && row.participants.length > 0) {
            const nextParticipants = row.participants.map((p) =>
              p.participantId === participantId
                ? { ...p, participantStatus: 'CHECKED_IN' as const, checkedInAt: now, checkedInBy: actor }
                : p
            );
            const allCheckedIn = nextParticipants.every(
              (p) => p.participantStatus === 'CHECKED_IN' || p.participantStatus === 'IN_SERVICE' || p.participantStatus === 'COMPLETED'
            );
            return {
              ...row,
              participants: nextParticipants,
              bookingStatus: allCheckedIn ? 'Checked In' : row.bookingStatus,
              checkedInAt: allCheckedIn ? now : row.checkedInAt || now,
              checkedInBy: actor,
              updatedAt: now,
            };
          }
          const nextParticipants = row.participants?.map((p) => ({
            ...p,
            participantStatus: 'CHECKED_IN' as const,
            checkedInAt: p.checkedInAt || now,
            checkedInBy: p.checkedInBy || actor,
          }));
          return {
            ...row,
            participants: nextParticipants,
            bookingStatus: 'Checked In',
            checkedInAt: now,
            checkedInBy: actor,
            updatedAt: now,
          };
        })
      );
      recordAuditEvent({
        user: actor,
        role,
        category: 'Booking',
        action: participantId ? `Checked in participant (${participantId})` : 'Checked in whole group/guest',
        target: bk?.reference ?? bookingId,
        details: `Checked in at ${now} by ${actor}.`,
        result: 'Completed (Demo)',
      });
      pushToast(
        participantId ? 'Participant checked in' : 'Checked in',
        `${bk?.reference ?? bookingId} arrived at ${now.slice(11)}.`,
        'success'
      );
    },
    [bookings, recordAuditEvent, pushToast]
  );

  const addCustomer = useCallback<AuraContextValue['addCustomer']>(
    (input) => {
      const normalized = normalizePhoneForMatch(input.phone);
      const existing = normalized
        ? customers.find(
            (c) => (c.phoneNormalized || normalizePhoneForMatch(c.phone)) === normalized
          )
        : undefined;
      if (existing) {
        return { ok: false, duplicate: existing };
      }
      const created: CustomerRecord = {
        ...input,
        id: `cus-${Date.now()}`,
        phoneNormalized: normalized,
        totalBookings: 0,
        lastVisit: '—',
        isSampleData: true,
      };
      setCustomers((prev) => [created, ...prev]);
      recordAuditEvent({
        user: 'Sample Reception Lead',
        role: 'Receptionist',
        category: 'Customer',
        action: 'Created customer record (no account login)',
        target: created.fullName,
        details: `Phone: ${created.phone} · Preferred channel: ${created.preferredChannel ?? 'telephone'}`,
        result: 'Recorded (Demo)',
      });
      pushToast('Customer added (Demo)', `${created.fullName} added to directory.`, 'success');
      return { ok: true, customer: created };
    },
    [customers, recordAuditEvent, pushToast]
  );

  const addResource = useCallback(
    (resource: Omit<SpaResource, 'id' | 'isPlaceholder'>) => {
      const created: SpaResource = {
        ...resource,
        id: `res-${Date.now()}`,
        isPlaceholder: true,
      };
      setResources((prev) => [...prev, created]);
      recordAuditEvent({
        user: 'Sample Administrator',
        role: 'Super Admin',
        category: 'CMS',
        action: 'Added configurable resource',
        target: created.name,
        details: `Category: ${created.category} · Capacity: ${created.capacityLabel}`,
      });
      pushToast('Resource added (Demo)', `${created.name} added to preview list.`, 'success');
    },
    [recordAuditEvent, pushToast]
  );

  const toggleResourceStatus = useCallback(
    (resourceId: string) => {
      let targetName = resourceId;
      let nextStatus = '';
      setResources((prev) =>
        prev.map((r) => {
          if (r.id !== resourceId) return r;
          targetName = r.name;
          nextStatus = r.status === 'Active' ? 'Inactive' : 'Active';
          return { ...r, status: nextStatus as SpaResource['status'] };
        })
      );
      recordAuditEvent({
        user: 'Sample Administrator',
        role: 'Super Admin',
        category: 'System',
        action: `Toggled resource status (${nextStatus || 'Updated'})`,
        target: targetName,
        result: 'Completed (Demo)',
      });
      pushToast('Resource status toggled (Demo)', 'Saved in session preview state.', 'neutral');
    },
    [recordAuditEvent, pushToast]
  );

  const updateService = useCallback(
    (updated: SpaService) => {
      setServices((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      recordAuditEvent({
        user: 'Sample Administrator',
        role: 'Super Admin',
        category: 'CMS',
        action: 'Edited service configuration',
        target: updated.name,
        details: `Active: ${updated.active ? 'Yes' : 'No'}`,
        result: 'Completed (Demo)',
      });
      pushToast('Service updated (Demo)', `${updated.name} changes reflected in preview.`, 'success');
    },
    [recordAuditEvent, pushToast]
  );

  const updateStaffMember = useCallback(
    (updated: StaffMember) => {
      setStaff((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      recordAuditEvent({
        user: 'Sample Administrator',
        role: 'Super Admin',
        category: 'Staff',
        action: `Updated staff profile/access (${updated.status})`,
        target: updated.name,
        details: `Role: ${updated.role} · Shift: ${updated.shiftRange}`,
        result: 'Completed (Demo)',
      });
      pushToast('Staff record updated (Demo)', `${updated.name} updated in preview.`, 'success');
    },
    [recordAuditEvent, pushToast]
  );

  const updateCms = useCallback(
    (next: WebsiteCmsState) => {
      setCms(next);
      saveJsonStorage(CMS_STORAGE_KEY, next);
      recordAuditEvent({
        user: 'Sample Administrator',
        role: 'Super Admin',
        category: 'CMS',
        action: 'Updated website content & gallery',
        target: 'Public Website',
        details: `Photos: ${next.centerPhotos.length} · Maps URL set: ${next.googleMapsUrl ? 'Yes' : 'No'}`,
        result: 'Completed (Demo)',
      });
      pushToast('Website preview updated', 'Changes are live and saved in this browser preview.', 'success');
    },
    [recordAuditEvent, pushToast]
  );

  const updateBusinessProfile = useCallback(
    (next: BusinessProfile) => {
      const normalized: BusinessProfile = {
        ...next,
        phoneNumberConfigured: isRealConfiguredPhone(next.phoneNumber),
        whatsappConfigured: isRealConfiguredPhone(next.whatsappNumber),
        telegramConfigured: isRealConfiguredTelegram(next.telegramHandle),
        emailConfigured: isRealConfiguredEmail(next.email),
      };
      setBusinessProfile(normalized);
      saveJsonStorage(BUSINESS_PROFILE_KEY, normalized);
      // Mirror contact details onto CMS state so public pages stay consistent
      setCms((prev) => {
        const synced: WebsiteCmsState = {
          ...prev,
          contactPhone: normalized.phoneNumber,
          contactWhatsApp: normalized.whatsappNumber,
          contactEmail: normalized.email,
          googleMapsUrl: normalized.googleMapsUrl,
          locationLabel: normalized.locationLabel,
          openingHours: normalized.openingHours,
        };
        saveJsonStorage(CMS_STORAGE_KEY, synced);
        return synced;
      });
      recordAuditEvent({
        user: 'Sample Administrator',
        role: 'Super Admin',
        category: 'System',
        action: 'Updated business profile & contact settings',
        target: normalized.businessName,
        details: `Phone configured: ${normalized.phoneNumberConfigured ? 'Yes' : 'No'} · WhatsApp: ${normalized.whatsappConfigured ? 'Yes' : 'No'} · Telegram: ${normalized.telegramConfigured ? 'Yes' : 'No'}`,
        result: 'Completed (Demo)',
      });
      pushToast('Business profile saved', 'Updated across public pages and receptionist templates.', 'success');
    },
    [recordAuditEvent, pushToast]
  );

  const updatePaymentMethods = useCallback(
    (next: PaymentMethodConfig[]) => {
      setPaymentMethods(next);
      saveJsonStorage(PAYMENT_METHODS_KEY, next);
      recordAuditEvent({
        user: 'Sample Administrator',
        role: 'Super Admin',
        category: 'Payment',
        action: 'Updated manual payment instructions',
        target: 'Payment Instructions',
        details: `Configured methods: ${next.length} (${next.filter((m) => m.active && !m.isPlaceholder).length} active non-placeholder)`,
        result: 'Completed (Demo)',
      });
      pushToast('Payment instructions saved', 'Available immediately in receptionist message templates.', 'success');
    },
    [recordAuditEvent, pushToast]
  );

  const updateMessageTemplates = useCallback(
    (next: MessageTemplateSet) => {
      setMessageTemplates(next);
      saveJsonStorage(TEMPLATES_KEY, next);
      recordAuditEvent({
        user: 'Sample Administrator',
        role: 'Super Admin',
        category: 'Communication',
        action: 'Updated message templates (4 languages)',
        target: 'Communication Templates',
        result: 'Completed (Demo)',
      });
      pushToast('Templates saved', 'Receptionists will see updated messages right away.', 'success');
    },
    [recordAuditEvent, pushToast]
  );

  const updateVipTiers = useCallback(
    (next: VipTierConfig[]) => {
      const normalized = normalizeVipTiers(next);
      setVipTiers(normalized);
      saveJsonStorage(VIP_TIERS_KEY, normalized);
      recordAuditEvent({
        user: 'Sample Administrator',
        role: 'Super Admin',
        category: 'System',
        action: 'Updated VIP membership tiers & discounts',
        target: 'VIP Membership',
        details: normalized
          .map((t) => `${t.name}: ${t.discountPercent}% (${t.minVisits}+ visits)`)
          .join(' · '),
        result: 'Completed (Demo)',
      });
      pushToast('VIP tiers saved', 'Discounts & priority booking apply immediately.', 'success');
    },
    [recordAuditEvent, pushToast]
  );

  const assignCustomerVipTier = useCallback(
    (
      customerId: string,
      tierOverride: VipTierId | null,
      actor = 'Administrator',
      role = 'Super Admin',
      vipNotes?: string
    ) => {
      const assignedAt = tierOverride ? formatDateTime24(new Date()) : undefined;
      let targetName = customerId;
      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id !== customerId) return c;
          targetName = c.fullName;
          return {
            ...c,
            vipTierOverride: tierOverride,
            vipAssignedAt: assignedAt,
            ...(vipNotes !== undefined ? { vipNotes } : {}),
          };
        })
      );
      const tierLabel = tierOverride
        ? vipTiers.find((t) => t.id === tierOverride)?.name ?? tierOverride
        : 'Auto (by visits)';
      recordAuditEvent({
        user: actor,
        role,
        category: 'Customer',
        action: `Set VIP tier to ${tierLabel}`,
        target: targetName,
        result: 'Completed (Demo)',
      });
      pushToast('VIP tier updated', `${targetName} → ${tierLabel}`, 'success');
    },
    [vipTiers, recordAuditEvent, pushToast]
  );

  const updateCustomerProfile = useCallback(
    (customerId: string, patch: Partial<CustomerRecord>) => {
      setCustomers((prev) =>
        prev.map((c) => (c.id === customerId ? { ...c, ...patch } : c))
      );
      recordAuditEvent({
        user: patch.fullName ?? 'Reception Lead',
        role: 'Receptionist',
        category: 'Customer',
        action: 'Updated customer contact details',
        target: customerId,
        result: 'Completed (Demo)',
      });
      pushToast('Customer updated (Demo)', 'Stored locally for this preview session.', 'success');
    },
    [recordAuditEvent, pushToast]
  );

  const updateRefundStatus = useCallback(
    (refundId: string, status: RefundRecord['status']) => {
      const target = refunds.find((r) => r.id === refundId)?.reference ?? refundId;
      setRefunds((prev) => prev.map((r) => (r.id === refundId ? { ...r, status } : r)));
      recordAuditEvent({
        user: 'Sample Administrator',
        role: 'Super Admin',
        category: 'Payment',
        action: `Refund marked as ${status}`,
        target,
        result: 'Completed (Demo)',
      });
      pushToast('Refund status updated (Demo)', `Marked as ${status}.`, 'success');
    },
    [refunds, recordAuditEvent, pushToast]
  );

  return (
    <AuraContext.Provider
      value={{
        services,
        bookings,
        customers,
        payments,
        refunds,
        staff,
        resources,
        serviceCapacities,
        auditLogs,
        cms,
        businessProfile,
        paymentMethods,
        paymentProofs,
        financialLedger,
        messageTemplates,
        vipTiers,
        liveServicesLoaded,
        liveCmsLoaded,
        toasts,
        hapticsOn,
        toggleHaptics,
        pushToast,
        dismissToast,
        recordAuditEvent,
        addBooking,
        updateBookingStatus,
        rescheduleBooking,
        updateServiceCapacity,
        updateBookingPaymentStatus,
        updateBookingManualPaymentStatus,
        updateBookingNotes,
        recordCommunicationLog,
        addPaymentProof,
        reviewPaymentProof,
        recordDirectPayment,
        confirmPendingBooking,
        recordRefundLedgerEntry,
        recordExpenseLedgerEntry,
        reverseLedgerEntry,
        recordLedgerAdjustment,
        checkInBooking,
        addCustomer,
        addResource,
        toggleResourceStatus,
        updateService,
        updateStaffMember,
        updateCms,
        updateBusinessProfile,
        updatePaymentMethods,
        updateMessageTemplates,
        updateVipTiers,
        assignCustomerVipTier,
        updateCustomerProfile,
        updateRefundStatus,
      }}
    >
      {children}
    </AuraContext.Provider>
  );
};

export function useAura(): AuraContextValue {
  const ctx = useContext(AuraContext);
  if (!ctx) {
    throw new Error('useAura must be used within AuraProvider');
  }
  return ctx;
}
