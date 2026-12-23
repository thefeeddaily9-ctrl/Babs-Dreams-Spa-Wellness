import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getFirebaseConfigStatus } from '@/src/services/firebase/config';
import {
  fetchActiveServices,
  fetchWebsiteContentMain,
} from '@/src/services/firestore/catalogRepository';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_BOOKINGS,
  INITIAL_CMS_STATE,
  INITIAL_CUSTOMERS,
  INITIAL_PAYMENTS,
  INITIAL_REFUNDS,
  INITIAL_RESOURCES,
  INITIAL_SERVICES,
  INITIAL_STAFF,
} from '@/src/services/sampleData';
import type {
  AuditCategory,
  AuditLogEntry,
  BookingRecord,
  BookingStatus,
  CustomerRecord,
  PaymentRecord,
  PaymentStatus,
  RefundRecord,
  SpaResource,
  SpaService,
  StaffMember,
  ToastItem,
  WebsiteCmsState,
} from '@/src/types';
import { formatDateTime24 } from '@/src/utils/timeFormat';
import { getHapticsEnabled, setHapticsEnabled, triggerHaptic } from '@/src/utils/haptics';

const CMS_STORAGE_KEY = 'aura_cms_preview_v1';

function loadInitialCms(): WebsiteCmsState {
  if (typeof window === 'undefined') return INITIAL_CMS_STATE;
  try {
    const raw = window.localStorage.getItem(CMS_STORAGE_KEY);
    if (!raw) return INITIAL_CMS_STATE;
    const parsed = JSON.parse(raw) as Partial<WebsiteCmsState>;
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
  } catch {
    return INITIAL_CMS_STATE;
  }
}

interface AuraContextValue {
  services: SpaService[];
  bookings: BookingRecord[];
  customers: CustomerRecord[];
  payments: PaymentRecord[];
  refunds: RefundRecord[];
  staff: StaffMember[];
  resources: SpaResource[];
  auditLogs: AuditLogEntry[];
  cms: WebsiteCmsState;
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
    role?: string
  ) => void;
  updateBookingPaymentStatus: (
    bookingId: string,
    paymentStatus: PaymentStatus,
    paidLabel: string,
    remainingLabel: string,
    actor?: string,
    role?: string
  ) => void;
  updateBookingNotes: (bookingId: string, notes: string, actor?: string, role?: string) => void;
  addResource: (resource: Omit<SpaResource, 'id' | 'isPlaceholder'>) => void;
  toggleResourceStatus: (resourceId: string) => void;
  updateService: (service: SpaService) => void;
  updateStaffMember: (member: StaffMember) => void;
  updateCms: (next: WebsiteCmsState) => void;
  updateCustomerProfile: (customerId: string, patch: Partial<CustomerRecord>) => void;
  updateRefundStatus: (refundId: string, status: RefundRecord['status']) => void;
}

const AuraContext = createContext<AuraContextValue | null>(null);

export const AuraProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [services, setServices] = useState<SpaService[]>(INITIAL_SERVICES);
  const [bookings, setBookings] = useState<BookingRecord[]>(INITIAL_BOOKINGS);
  const [customers, setCustomers] = useState<CustomerRecord[]>(INITIAL_CUSTOMERS);
  const [payments] = useState<PaymentRecord[]>(INITIAL_PAYMENTS);
  const [refunds, setRefunds] = useState<RefundRecord[]>(INITIAL_REFUNDS);
  const [staff, setStaff] = useState<StaffMember[]>(INITIAL_STAFF);
  const [resources, setResources] = useState<SpaResource[]>(INITIAL_RESOURCES);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(INITIAL_AUDIT_LOGS);
  const [cms, setCms] = useState<WebsiteCmsState>(loadInitialCms);
  const [liveServicesLoaded, setLiveServicesLoaded] = useState(false);
  const [liveCmsLoaded, setLiveCmsLoaded] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [hapticsOn, setHapticsOn] = useState<boolean>(getHapticsEnabled());

  // Attempt read-only hydration of public Firestore catalog & CMS when configured.
  // Never fakes success or mixes preview fixtures into non-empty live collections.
  useEffect(() => {
    if (!getFirebaseConfigStatus().configured) return;
    let active = true;
    void fetchActiveServices(40)
      .then((live) => {
        if (active && live.length > 0) {
          setServices(live);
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
      const seq = 107 + bookings.length;
      const newRecord: BookingRecord = {
        ...input,
        id: `bk-${Date.now()}`,
        reference: `AURA-DEMO-${seq}`,
        createdAt: formatDateTime24(new Date()),
        isSampleData: true,
      };
      setBookings((prev) => [newRecord, ...prev]);
      recordAuditEvent({
        user: input.source === 'ONLINE' ? input.customerName : 'Sample Reception Lead',
        role: input.source === 'ONLINE' ? 'Customer' : 'Receptionist',
        category: 'Booking',
        action: `Created ${input.source} booking`,
        target: newRecord.reference,
        details: `${input.serviceName} scheduled for ${input.date} at ${input.startTime}–${input.endTime}.`,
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

  const rescheduleBooking = useCallback(
    (
      bookingId: string,
      nextDate: string,
      nextStartTime: string,
      nextEndTime: string,
      actor = 'Demo User',
      role = 'Staff (Demo)'
    ) => {
      const existing = bookings.find((b) => b.id === bookingId);
      setBookings((prev) =>
        prev.map((bk) =>
          bk.id === bookingId
            ? { ...bk, date: nextDate, startTime: nextStartTime, endTime: nextEndTime }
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
        details: `Moved from ${existing?.date ?? '?'} ${existing?.startTime ?? '?'} to ${nextDate} ${nextStartTime}–${nextEndTime} (Africa/Addis_Ababa).`,
        result: 'Completed (Demo)',
      });
      pushToast(
        `Rescheduled: ${nextDate} ${nextStartTime}`,
        `Demo reference ${target} updated (no live backend write).`,
        'success'
      );
    },
    [bookings, recordAuditEvent, pushToast]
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
      setBookings((prev) =>
        prev.map((bk) =>
          bk.id === bookingId ? { ...bk, paymentStatus, paidLabel, remainingLabel } : bk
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
        `Demo reference ${target} (cash record only — no live payment processed).`,
        'success'
      );
    },
    [bookings, recordAuditEvent, pushToast]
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
      pushToast('Resource added (Demo)', `${created.name} added to Phase 1 preview list.`, 'success');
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
        details: `Active: ${updated.active ? 'Yes' : 'No'} · Online Booking: ${updated.onlineBookingEnabled ? 'Yes' : 'No'}`,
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
      try {
        window.localStorage.setItem(CMS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors if very large images are uploaded
      }
      recordAuditEvent({
        user: 'Sample Administrator',
        role: 'Super Admin',
        category: 'CMS',
        action: 'Updated Website CMS, links & gallery',
        target: 'Public Website',
        details: `Photos: ${next.centerPhotos.length} · Maps URL set: ${next.googleMapsUrl ? 'Yes' : 'No'}`,
        result: 'Completed (Demo)',
      });
      pushToast('Website preview updated', 'Changes are live and saved in this browser preview.', 'success');
    },
    [recordAuditEvent, pushToast]
  );

  const updateCustomerProfile = useCallback(
    (customerId: string, patch: Partial<CustomerRecord>) => {
      setCustomers((prev) =>
        prev.map((c) => (c.id === customerId ? { ...c, ...patch } : c))
      );
      recordAuditEvent({
        user: patch.fullName ?? 'Customer (Preview)',
        role: 'Customer',
        category: 'Customer',
        action: 'Updated customer contact details',
        target: customerId,
        result: 'Completed (Demo)',
      });
      pushToast('Profile saved (Demo)', 'Stored locally for this preview session.', 'success');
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
        auditLogs,
        cms,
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
        updateBookingPaymentStatus,
        updateBookingNotes,
        addResource,
        toggleResourceStatus,
        updateService,
        updateStaffMember,
        updateCms,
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
