import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpDown,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  DoorOpen,
  HelpCircle,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useAuth } from '@/src/hooks/useAuth';
import { AuraButton } from '@/src/components/common/GlassMotion';
import {
  PAYMENTS_TOUR_STEPS,
  ProductTour,
  hasSeenTour,
  markTourSeen,
} from '@/src/components/common/ProductTour';
import { BookingStatusBadge, PaymentStatusBadge } from '@/src/components/common/StatusBadge';
import {
  FormField,
  Modal,
  PageHeader,
  SummaryCard,
  inputClassName,
} from '@/src/components/common/UiPrimitives';
import { ReceptionCalendarWorkspace } from '@/src/components/calendar/ReceptionCalendarWorkspace';
import { AppointmentDetailSheet } from '@/src/components/calendar/AppointmentDetailSheet';
import { AvailableCapacityPanel } from '@/src/components/reception/AvailableCapacityPanel';
import { RescheduleModal } from '@/src/components/reception/RescheduleModal';
import { SharedReservationForm } from '@/src/components/reception/SharedReservationForm';
import { doesBookingTouchDate, getWeekStartMonday } from '@/src/services/bookings/calendarEngine';
import { normalizePhoneForMatch } from '@/src/services/business/businessConfig';
import {
  getVipBadgeClasses,
  resolveCustomerVipTier,
} from '@/src/services/business/vipMembership';
import {
  addDaysToIsoDate,
  formatBookingIntervalLabel,
  formatEditorialDate,
  getNowAddisTime24,
  getTodayIso,
  pad2,
} from '@/src/utils/timeFormat';
import {
  computeFinancialSummary,
  deriveBookingFinancials,
  isConfirmedBookingRecord,
  isPaymentPendingRequest,
} from '@/src/services/finance/ledgerEngine';
import { formatEtbFromMinor, parseEtbInputToMinor } from '@/src/utils/money';
import type {
  BookingRecord,
  BookingSource,
  BookingStatus,
  CommunicationChannel,
  CustomerRecord,
  ManualPaymentStatus,
  PaymentStatus,
} from '@/src/types';

// ---------------------------------------------------------------------------
// Helpers for Date Presets & Sorting
// ---------------------------------------------------------------------------

type DatePreset =
  | 'today'
  | 'yesterday'
  | 'tomorrow'
  | 'this_week'
  | 'last_week'
  | 'next_week'
  | 'this_month'
  | 'last_month'
  | 'custom'
  | 'all';

type SortOption =
  | 'date_asc'
  | 'date_desc'
  | 'created_desc'
  | 'created_asc'
  | 'customer_asc'
  | 'customer_desc'
  | 'time_asc'
  | 'time_desc'
  | 'updated_desc';

function resolvePresetRange(preset: DatePreset, today: string): { from: string; to: string } | null {
  if (preset === 'all') return null;
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'yesterday') {
    const d = addDaysToIsoDate(today, -1);
    return { from: d, to: d };
  }
  if (preset === 'tomorrow') {
    const d = addDaysToIsoDate(today, 1);
    return { from: d, to: d };
  }
  if (preset === 'this_week') {
    const start = getWeekStartMonday(today);
    return { from: start, to: addDaysToIsoDate(start, 6) };
  }
  if (preset === 'last_week') {
    const start = addDaysToIsoDate(getWeekStartMonday(today), -7);
    return { from: start, to: addDaysToIsoDate(start, 6) };
  }
  if (preset === 'next_week') {
    const start = addDaysToIsoDate(getWeekStartMonday(today), 7);
    return { from: start, to: addDaysToIsoDate(start, 6) };
  }
  if (preset === 'this_month') {
    const [y, m] = today.split('-').map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { from: `${y}-${pad2(m)}-01`, to: `${y}-${pad2(m)}-${pad2(lastDay)}` };
  }
  if (preset === 'last_month') {
    const [y, m] = today.split('-').map(Number);
    const prevDate = new Date(Date.UTC(y, m - 2, 1));
    const py = prevDate.getUTCFullYear();
    const pm = prevDate.getUTCMonth() + 1;
    const lastDay = new Date(Date.UTC(py, pm, 0)).getUTCDate();
    return { from: `${py}-${pad2(pm)}-01`, to: `${py}-${pad2(pm)}-${pad2(lastDay)}` };
  }
  return null;
}

function getRoundedCurrentTime24(): string {
  const nowStr = getNowAddisTime24();
  const [hh, mm] = nowStr.split(':').map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return '12:00';
  return `${pad2(hh)}:${mm < 30 ? '00' : '30'}`;
}

function getSourceLabel(source: BookingSource): string {
  if (source === 'WALK_IN') return 'Walk-in';
  if (source === 'PHONE') return 'Phone';
  return 'Online';
}

const ALL_BOOKING_STATUSES: BookingStatus[] = [
  'Draft',
  'Awaiting Deposit',
  'Confirmed',
  'Checked In',
  'In Service',
  'Completed',
  'Cancelled',
  'No-show',
  'Expired',
];

const ALL_PAYMENT_STATUSES: PaymentStatus[] = [
  'Not Started',
  'Initiated',
  'Pending',
  'Partially Paid',
  'Paid',
  'Failed',
  'Refunded',
  'Partially Refunded',
];

const ALL_MANUAL_PAYMENT_STATUSES: ManualPaymentStatus[] = [
  'Not requested',
  'Instructions sent',
  'Awaiting proof',
  'Proof received',
  'Under review',
  'Verified',
  'Rejected',
  'Partially paid',
  'Fully paid',
  'Refund pending',
  'Refunded',
];

const PAGE_SIZE = 20;

// ---------------------------------------------------------------------------
// 1. Reception Overview (Date-Selectable, Clickable KPIs, Live Room Snapshot)
// ---------------------------------------------------------------------------

export const ReceptionOverview: React.FC = () => {
  const { bookings, paymentProofs, financialLedger, services, updateBookingStatus, confirmPendingBooking, pushToast } = useAura();
  const { identity, effectiveRole } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const today = getTodayIso();
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [snapshotTime, setSnapshotTime] = useState<string>(getRoundedCurrentTime24);
  const [detailBookingId, setDetailBookingId] = useState<string | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<BookingRecord | null>(null);

  const actorName = identity?.displayName || 'Reception Lead';
  const actorRole = effectiveRole || 'Receptionist';

  const dateBookings = useMemo(
    () =>
      bookings
        .filter((b) => doesBookingTouchDate(b, selectedDate))
        .slice()
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [bookings, selectedDate]
  );

  const awaitingBankCount = useMemo(
    () =>
      bookings.filter(
        (b) =>
          b.bookingStatus !== 'Cancelled' &&
          b.bookingStatus !== 'Completed' &&
          (isPaymentPendingRequest(b) || b.bookingStatus === 'Awaiting Deposit' || b.bookingStatus === 'Draft')
      ).length,
    [bookings]
  );

  const dateVerifiedReceiptsMinor = useMemo(() => {
    const summary = computeFinancialSummary({
      ledgerEntries: financialLedger,
      bookings,
      proofs: paymentProofs,
      refunds: [],
      start: selectedDate,
      end: selectedDate,
    });
    return summary.verifiedPaymentsMinor;
  }, [financialLedger, bookings, paymentProofs, selectedDate]);

  const countStatus = (status: BookingStatus) =>
    dateBookings.filter((b) => b.bookingStatus === status).length;

  const confirmedCount = dateBookings.filter((b) => isConfirmedBookingRecord(b)).length;
  const pendingRequestsCount = dateBookings.filter((b) => isPaymentPendingRequest(b)).length;
  const walkInsCount = dateBookings.filter((b) => b.source === 'WALK_IN').length;

  const attentionBookings = useMemo(
    () =>
      dateBookings.filter(
        (b) =>
          isPaymentPendingRequest(b) ||
          b.bookingStatus === 'Awaiting Deposit' ||
          b.manualPaymentStatus === 'Proof received' ||
          b.manualPaymentStatus === 'Under review' ||
          b.manualPaymentStatus === 'Awaiting proof' ||
          b.manualPaymentStatus === 'Instructions sent' ||
          b.manualPaymentStatus === 'Partially paid'
      ),
    [dateBookings]
  );

  const selectedBooking = detailBookingId
    ? bookings.find((b) => b.id === detailBookingId) ?? null
    : null;

  const goToBookings = (params: Record<string, string>) => {
    const qs = new URLSearchParams(params).toString();
    navigate(`/reception/bookings${qs ? `?${qs}` : ''}`);
  };

  const kpiCards = [
    {
      label: selectedDate === today ? t('receptionist.todayTotal', 'Confirmed today') : 'Confirmed',
      value: confirmedCount,
      onClick: () =>
        goToBookings({ date: 'custom', from: selectedDate, to: selectedDate, tab: 'confirmed' }),
    },
    {
      label: 'Payment pending',
      value: pendingRequestsCount,
      onClick: () =>
        goToBookings({ date: 'custom', from: selectedDate, to: selectedDate, tab: 'pending' }),
    },
    {
      label: 'Awaiting SMS',
      value: awaitingBankCount,
      onClick: () => navigate('/reception/payments'),
    },
    {
      label: 'Verified receipts',
      value: formatEtbFromMinor(dateVerifiedReceiptsMinor),
      onClick: () => navigate('/reception/payments'),
    },
    {
      label: t('statuses.Completed', 'Completed'),
      value: countStatus('Completed'),
      onClick: () =>
        goToBookings({ date: 'custom', from: selectedDate, to: selectedDate, status: 'Completed' }),
    },
    {
      label: t('statuses.Cancelled', 'Cancelled'),
      value: countStatus('Cancelled'),
      onClick: () =>
        goToBookings({ date: 'custom', from: selectedDate, to: selectedDate, status: 'Cancelled' }),
    },
    {
      label: t('navigation.walkIns', 'Walk-ins'),
      value: walkInsCount,
      onClick: () =>
        goToBookings({ date: 'custom', from: selectedDate, to: selectedDate, source: 'WALK_IN' }),
    },
    {
      label: 'Total records',
      value: dateBookings.length,
      onClick: () =>
        goToBookings({ date: 'custom', from: selectedDate, to: selectedDate, tab: 'all' }),
    },
  ];

  const yesterday = addDaysToIsoDate(today, -1);
  const tomorrow = addDaysToIsoDate(today, 1);

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title={t('receptionist.overviewTitle', 'Reception Overview')}
        subtitle="24/7 operations · Africa/Addis_Ababa · Click any KPI or appointment to act quickly."
        action={
          <>
            <Link to="/reception/walk-ins">
              <AuraButton variant="secondary" size="sm">
                <UserPlus className="h-3.5 w-3.5" /> {t('navigation.walkIns', 'Walk-in')}
              </AuraButton>
            </Link>
            <Link to="/reception/bookings/new">
              <AuraButton variant="primary" size="sm">
                <Plus className="h-3.5 w-3.5" /> {t('navigation.newBooking', 'New booking')}
              </AuraButton>
            </Link>
          </>
        }
      />

      {/* Sortable Date Switcher */}
      <div className="glass-light rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: yesterday, label: 'Yesterday' },
            { id: today, label: 'Today' },
            { id: tomorrow, label: 'Tomorrow' },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => setSelectedDate(preset.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                selectedDate === preset.id
                  ? 'border-[#315B36] bg-[#315B36] text-white'
                  : 'border-[#E8E5DA] bg-white text-[#5C615B] hover:bg-[#F5F1E7]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDaysToIsoDate(d, -1))}
            aria-label="Previous day"
            className="rounded-lg border border-[#E8E5DA] bg-white p-1.5 hover:bg-[#F5F1E7] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input
            type="date"
            dir="ltr"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="rounded-lg border border-[#E8E5DA] bg-white px-2.5 py-1.5 font-mono text-xs text-[#203D2A]"
          />
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDaysToIsoDate(d, 1))}
            aria-label="Next day"
            className="rounded-lg border border-[#E8E5DA] bg-white p-1.5 hover:bg-[#F5F1E7] cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 8 Clickable KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {kpiCards.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.onClick}
            className="text-start transition-transform hover:-translate-y-0.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#65A84F] rounded-2xl"
          >
            <SummaryCard label={kpi.label} value={kpi.value} />
          </button>
        ))}
      </div>

      {/* Schedule + Attention Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 glass-light rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-2xl text-[#203D2A]">
                {t('receptionist.timelineTitle', 'Schedule for')} {formatEditorialDate(selectedDate)}
              </h2>
              <p className="text-xs text-[#777B73]">
                {dateBookings.length} booking{dateBookings.length === 1 ? '' : 's'} · sorted chronologically (24H)
              </p>
            </div>
            <Link
              to="/reception/calendar"
              className="text-xs font-semibold text-[#315B36] hover:underline"
            >
              Open Calendar →
            </Link>
          </div>

          {dateBookings.length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-[#E8E5DA] rounded-2xl">
              <Clock className="h-6 w-6 mx-auto text-[#8C9088]" />
              <p className="text-sm font-medium text-[#203D2A]">No appointments on {selectedDate}</p>
              <Link to="/reception/bookings/new">
                <AuraButton variant="secondary" size="sm">
                  <Plus className="h-3.5 w-3.5" /> Create booking
                </AuraButton>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-[#E8E5DA]">
              {dateBookings.map((bk) => {
                const svc = services.find((s) => s.id === bk.serviceId);
                const unitLabel = bk.capacityUnitLabel || bk.resourceName;
                return (
                  <div
                    key={bk.id}
                    onClick={() => setDetailBookingId(bk.id)}
                    className="py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3 cursor-pointer hover:bg-white/60 -mx-2 px-2 rounded-xl transition-colors"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-28 shrink-0 font-mono text-xs font-semibold text-[#315B36] tabular-nums ltr-isolate">
                        {formatBookingIntervalLabel(bk.date, bk.startTime, bk.endTime, bk.endDate).replace(`${selectedDate} `, '')}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#292E29] truncate flex flex-wrap items-center gap-1.5">
                          <span>{bk.customerName}</span>
                          {svc?.isVip && (
                            <span className="inline-flex items-center gap-0.5 rounded-md border border-[#C99B3B]/55 bg-[#FEF3D9] px-1.5 py-0.5 text-[10px] font-semibold text-[#7A530B]">
                              <Sparkles className="h-2.5 w-2.5" /> VIP
                            </span>
                          )}
                          {(bk.participantCount ?? 1) > 1 && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-[#65A84F]/15 px-1.5 py-0.5 text-[10px] font-mono text-[#203D2A]">
                              <Users className="h-2.5 w-2.5" /> {bk.participantCount}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[#777B73] truncate">
                          {t(`services.items.${bk.serviceId}.name`, bk.serviceName)}
                          {unitLabel ? ` · ${unitLabel}` : ''} · {getSourceLabel(bk.source)} ·{' '}
                          <span className="font-mono ltr-isolate">{bk.reference}</span>
                        </p>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-2 flex-wrap shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <BookingStatusBadge status={bk.bookingStatus} />
                      <PaymentStatusBadge status={bk.paymentStatus} />
                      {bk.bookingStatus !== 'Completed' && bk.bookingStatus !== 'Cancelled' && (
                        <>
                          <button
                            type="button"
                            onClick={() => setRescheduleTarget(bk)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E8E5DA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#203D2A] hover:bg-[#F5F1E7] cursor-pointer"
                          >
                            <CalendarClock className="h-3 w-3 text-[#A8794F]" /> Reschedule
                          </button>
                          {(bk.bookingStatus === 'Confirmed' || bk.bookingStatus === 'Awaiting Deposit') && (
                            <AuraButton
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                updateBookingStatus(bk.id, 'Checked In', actorName, actorRole)
                              }
                            >
                              {t('receptionist.checkIn', 'Check in')}
                            </AuraButton>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Pending Bank Confirmations (One-Click Confirm) */}
        <div className="glass-light rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#315B36]" />
              <h2 className="font-serif text-xl text-[#203D2A]">Confirm Bookings</h2>
            </div>
            <Link to="/reception/payments" className="text-[11px] font-semibold text-[#315B36] hover:underline">
              View all →
            </Link>
          </div>

          {awaitingBankCount > 0 ? (
            <p className="text-xs text-[#5C615B] leading-relaxed">
              Check your bank SMS on your phone, then click <strong>Confirm Booking</strong> once. The room is assigned and payment is recorded automatically.
            </p>
          ) : (
            <div className="rounded-xl border border-[#65A84F]/30 bg-[#F2F8EF] p-3 text-xs text-[#234F29]">
              All bookings are confirmed — nothing waiting for bank SMS right now.
            </div>
          )}

          {attentionBookings.length > 0 && (
            <div className="space-y-2.5">
              {attentionBookings.slice(0, 6).map((bk) => {
                const isPending = isPaymentPendingRequest(bk) || bk.bookingStatus === 'Awaiting Deposit' || bk.bookingStatus === 'Draft';
                return (
                  <div
                    key={bk.id}
                    className="rounded-xl border border-[#E8E5DA] bg-white/90 p-3 space-y-2"
                  >
                    <button
                      type="button"
                      onClick={() => setDetailBookingId(bk.id)}
                      className="w-full text-start cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#203D2A] truncate">{bk.customerName}</span>
                        <span className="font-mono text-[#315B36] shrink-0">{bk.startTime}</span>
                      </div>
                      <p className="text-[11px] text-[#777B73] mt-0.5 truncate">
                        {t(`services.items.${bk.serviceId}.name`, bk.serviceName)}
                        {bk.totalAmountMinor ? ` · ${formatEtbFromMinor(bk.totalAmountMinor)}` : ''}
                      </p>
                    </button>
                    {isPending && (
                      <AuraButton
                        variant="primary"
                        size="sm"
                        className="w-full"
                        onClick={() => {
                          const res = confirmPendingBooking({
                            bookingId: bk.id,
                            actor: actorName,
                            role: actorRole,
                          });
                          if (!res.ok) {
                            pushToast('Cannot confirm yet', res.error || 'No free room for this time.', 'warning');
                          }
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Booking
                      </AuraButton>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Compact Live Room & Station Availability */}
      <div className="glass-light rounded-2xl p-5 sm:p-6">
        <AvailableCapacityPanel
          date={selectedDate}
          time={snapshotTime}
          onDateChange={setSelectedDate}
          onTimeChange={setSnapshotTime}
          compact
          onSelectBooking={(bk) => setDetailBookingId(bk.id)}
          onOpenFullPage={() => navigate('/reception/availability')}
        />
      </div>

      <AppointmentDetailSheet
        booking={selectedBooking}
        onClose={() => setDetailBookingId(null)}
        allBookings={bookings}
        services={services}
      />

      <RescheduleModal
        booking={rescheduleTarget}
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        actor={actorName}
        role={actorRole}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// 2. Reception Calendar Page
// ---------------------------------------------------------------------------

export const ReceptionCalendarPage: React.FC = () => {
  return <ReceptionCalendarWorkspace />;
};

// ---------------------------------------------------------------------------
// 3. All Bookings (Fast Search, 10 Date Presets, 9 Sorts, Multi-Facet Filters)
// ---------------------------------------------------------------------------

export const ReceptionBookingsPage: React.FC = () => {
  const { bookings, services, checkInBooking, confirmPendingBooking, pushToast } = useAura();
  const { identity, effectiveRole } = useAuth();
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  const today = getTodayIso();
  const actorName = identity?.displayName || 'Reception Lead';
  const actorRole = effectiveRole || 'Receptionist';

  const initialTab = (searchParams.get('tab') as 'confirmed' | 'pending' | 'all' | null) ?? 'all';
  const [bookingTab, setBookingTab] = useState<'confirmed' | 'pending' | 'all'>(initialTab);
  const initialPreset = (searchParams.get('date') as DatePreset | null) ?? 'all';
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [datePreset, setDatePreset] = useState<DatePreset>(initialPreset);
  const [customFrom, setCustomFrom] = useState(searchParams.get('from') ?? today);
  const [customTo, setCustomTo] = useState(searchParams.get('to') ?? today);
  const [sortBy, setSortBy] = useState<SortOption>('date_asc');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>(
    (searchParams.get('status') as BookingStatus | null) ?? 'all'
  );
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');
  const [manualPaymentFilter, setManualPaymentFilter] = useState<'all' | ManualPaymentStatus>('all');
  const [serviceFilter, setServiceFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | BookingSource>(
    (searchParams.get('source') as BookingSource | null) ?? 'all'
  );
  const [groupFilter, setGroupFilter] = useState<'all' | 'individual' | 'group'>(
    searchParams.get('group') === 'yes' ? 'group' : 'all'
  );
  const [page, setPage] = useState(1);

  const [detailBookingId, setDetailBookingId] = useState<string | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<BookingRecord | null>(null);

  const tabCounts = useMemo(
    () => ({
      confirmed: bookings.filter((b) => isConfirmedBookingRecord(b)).length,
      pending: bookings.filter((b) => isPaymentPendingRequest(b)).length,
      all: bookings.length,
    }),
    [bookings]
  );

  const clearAllFilters = () => {
    setQuery('');
    setDatePreset('all');
    setStatusFilter('all');
    setPaymentFilter('all');
    setManualPaymentFilter('all');
    setServiceFilter('all');
    setSourceFilter('all');
    setGroupFilter('all');
    setSortBy('date_asc');
    setBookingTab('all');
    setPage(1);
    setSearchParams({});
  };

  const filteredAndSorted = useMemo(() => {
    const qRaw = query.trim().toLowerCase();
    const qDigits = normalizePhoneForMatch(qRaw);
    const range =
      datePreset === 'custom'
        ? { from: customFrom, to: customTo }
        : resolvePresetRange(datePreset, today);

    const matched = bookings.filter((bk) => {
      if (bookingTab === 'confirmed' && !isConfirmedBookingRecord(bk)) return false;
      if (bookingTab === 'pending' && !isPaymentPendingRequest(bk)) return false;

      if (range) {
        const start = range.from <= range.to ? range.from : range.to;
        const end = range.from <= range.to ? range.to : range.from;
        const endDate = bk.endDate || bk.date;
        if (endDate < start || bk.date > end) return false;
      }

      if (statusFilter !== 'all' && bk.bookingStatus !== statusFilter) return false;
      if (paymentFilter !== 'all' && bk.paymentStatus !== paymentFilter) return false;
      if (
        manualPaymentFilter !== 'all' &&
        (bk.manualPaymentStatus ?? 'Not requested') !== manualPaymentFilter
      ) {
        return false;
      }
      if (serviceFilter !== 'all') {
        const matchPrimary = bk.serviceId === serviceFilter;
        const matchParticipant =
          bk.participants?.some((p) => p.serviceId === serviceFilter) ?? false;
        if (!matchPrimary && !matchParticipant) return false;
      }
      if (sourceFilter !== 'all' && bk.source !== sourceFilter) return false;
      if (groupFilter === 'group' && !(bk.isGroupBooking || (bk.participantCount ?? 1) > 1)) {
        return false;
      }
      if (groupFilter === 'individual' && (bk.isGroupBooking || (bk.participantCount ?? 1) > 1)) {
        return false;
      }

      if (qRaw) {
        const phoneNorm = normalizePhoneForMatch(bk.customerPhone);
        const participantMatch =
          bk.participants?.some((p) => {
            const pNorm = normalizePhoneForMatch(p.phone ?? '');
            return (
              p.fullName.toLowerCase().includes(qRaw) ||
              (qDigits.length >= 3 && pNorm.includes(qDigits))
            );
          }) ?? false;
        const textHit =
          bk.reference.toLowerCase().includes(qRaw) ||
          bk.customerName.toLowerCase().includes(qRaw) ||
          bk.customerPhone.toLowerCase().includes(qRaw) ||
          bk.serviceName.toLowerCase().includes(qRaw) ||
          (bk.alternativePhone && normalizePhoneForMatch(bk.alternativePhone).includes(qDigits) && qDigits.length >= 3) ||
          (bk.capacityUnitLabel?.toLowerCase().includes(qRaw) ?? false) ||
          (qDigits.length >= 3 && phoneNorm.includes(qDigits)) ||
          participantMatch;
        if (!textHit) return false;
      }

      return true;
    });

    const sorted = matched.slice().sort((a, b) => {
      switch (sortBy) {
        case 'date_asc':
          return a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime);
        case 'date_desc':
          return b.date.localeCompare(a.date) || b.startTime.localeCompare(a.startTime);
        case 'created_desc':
          return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
        case 'created_asc':
          return (a.createdAt ?? '').localeCompare(b.createdAt ?? '');
        case 'customer_asc':
          return a.customerName.localeCompare(b.customerName);
        case 'customer_desc':
          return b.customerName.localeCompare(a.customerName);
        case 'time_asc':
          return a.startTime.localeCompare(b.startTime) || a.date.localeCompare(b.date);
        case 'time_desc':
          return b.startTime.localeCompare(a.startTime) || b.date.localeCompare(a.date);
        case 'updated_desc':
          return (b.updatedAt ?? b.createdAt ?? '').localeCompare(a.updatedAt ?? a.createdAt ?? '');
        default:
          return 0;
      }
    });

    return sorted;
  }, [
    bookings,
    bookingTab,
    query,
    datePreset,
    customFrom,
    customTo,
    today,
    statusFilter,
    paymentFilter,
    manualPaymentFilter,
    serviceFilter,
    sourceFilter,
    groupFilter,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredAndSorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const selectedBooking = detailBookingId
    ? bookings.find((b) => b.id === detailBookingId) ?? null
    : null;

  const hasActiveFilters =
    Boolean(query.trim()) ||
    datePreset !== 'all' ||
    statusFilter !== 'all' ||
    paymentFilter !== 'all' ||
    manualPaymentFilter !== 'all' ||
    serviceFilter !== 'all' ||
    sourceFilter !== 'all' ||
    groupFilter !== 'all';

  return (
    <div className="space-y-5 text-start">
      <PageHeader
        title={t('navigation.allBookings', 'All Bookings')}
        subtitle="Find any customer by name, phone, reference, or guest. Filter by date and reschedule in seconds."
        action={
          <Link to="/reception/bookings/new">
            <AuraButton variant="primary" size="sm">
              <Plus className="h-3.5 w-3.5" /> {t('navigation.newBooking', 'New booking')}
            </AuraButton>
          </Link>
        }
      />

      {/* Confirmed / Payment Pending / All Tabs */}
      <div className="inline-flex flex-wrap rounded-xl border border-[#E8E5DA] bg-white/80 p-1 gap-1">
        {(
          [
            { id: 'confirmed', label: `Confirmed & Active (${tabCounts.confirmed})` },
            { id: 'pending', label: `Payment Pending (${tabCounts.pending})` },
            { id: 'all', label: `All Records (${tabCounts.all})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setBookingTab(item.id);
              setPage(1);
            }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              bookingTab === item.id
                ? item.id === 'pending'
                  ? 'bg-[#A8794F] text-white'
                  : 'bg-[#315B36] text-white'
                : 'text-[#5C615B] hover:bg-[#F5F1E7]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Search + Sort Bar */}
      <div className="glass-light rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[#777B73] absolute start-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search customer name, phone (+251...), BAB-... ref, or group guest"
              className={`${inputClassName} ps-10`}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ArrowUpDown className="h-4 w-4 text-[#777B73] shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort bookings"
              className={`${inputClassName} w-full md:w-52`}
            >
              <option value="date_asc">Appointment date ↑</option>
              <option value="date_desc">Appointment date ↓</option>
              <option value="created_desc">Newest created</option>
              <option value="created_asc">Oldest created</option>
              <option value="customer_asc">Customer A–Z</option>
              <option value="customer_desc">Customer Z–A</option>
              <option value="time_asc">Earliest time</option>
              <option value="time_desc">Latest time</option>
              <option value="updated_desc">Recently updated</option>
            </select>
          </div>
        </div>

        {/* 10 Date Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'tomorrow', label: 'Tomorrow' },
              { id: 'this_week', label: 'This week' },
              { id: 'last_week', label: 'Last week' },
              { id: 'next_week', label: 'Next week' },
              { id: 'this_month', label: 'This month' },
              { id: 'last_month', label: 'Last month' },
              { id: 'custom', label: 'Custom range' },
            ] as Array<{ id: DatePreset; label: string }>
          ).map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setDatePreset(preset.id);
                setPage(1);
              }}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                datePreset === preset.id
                  ? 'border-[#315B36] bg-[#315B36] text-white'
                  : 'border-[#E8E5DA] bg-white text-[#5C615B] hover:bg-[#F5F1E7]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {datePreset === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
            <label className="space-y-1 text-[11px] font-medium text-[#5C615B]">
              <span>From</span>
              <input
                type="date"
                dir="ltr"
                value={customFrom}
                onChange={(e) => {
                  setCustomFrom(e.target.value);
                  setPage(1);
                }}
                className={`${inputClassName} font-mono`}
              />
            </label>
            <label className="space-y-1 text-[11px] font-medium text-[#5C615B]">
              <span>To</span>
              <input
                type="date"
                dir="ltr"
                value={customTo}
                onChange={(e) => {
                  setCustomTo(e.target.value);
                  setPage(1);
                }}
                className={`${inputClassName} font-mono`}
              />
            </label>
          </div>
        )}

        {/* Multi-Facet Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | BookingStatus);
              setPage(1);
            }}
            className={inputClassName}
          >
            <option value="all">All booking statuses</option>
            {ALL_BOOKING_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => {
              setPaymentFilter(e.target.value as 'all' | PaymentStatus);
              setPage(1);
            }}
            className={inputClassName}
          >
            <option value="all">All payment statuses</option>
            {ALL_PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={manualPaymentFilter}
            onChange={(e) => {
              setManualPaymentFilter(e.target.value as 'all' | ManualPaymentStatus);
              setPage(1);
            }}
            className={inputClassName}
          >
            <option value="all">All proof statuses</option>
            {ALL_MANUAL_PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={serviceFilter}
            onChange={(e) => {
              setServiceFilter(e.target.value);
              setPage(1);
            }}
            className={inputClassName}
          >
            <option value="all">All 11 services</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {t(`services.items.${s.id}.name`, s.name)}
              </option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value as 'all' | BookingSource);
              setPage(1);
            }}
            className={inputClassName}
          >
            <option value="all">All sources</option>
            <option value="PHONE">Phone</option>
            <option value="WALK_IN">Walk-in</option>
            <option value="ONLINE">Online</option>
          </select>

          <select
            value={groupFilter}
            onChange={(e) => {
              setGroupFilter(e.target.value as 'all' | 'individual' | 'group');
              setPage(1);
            }}
            className={inputClassName}
          >
            <option value="all">Individual & Group</option>
            <option value="individual">Individual only</option>
            <option value="group">Group only</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#777B73]">
          <span className="font-mono tabular-nums">
            Showing {pageRows.length} of {filteredAndSorted.length} matching booking
            {filteredAndSorted.length === 1 ? '' : 's'}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1 font-semibold text-[#74551B] hover:underline cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" /> Clear all filters
            </button>
          )}
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block glass-light rounded-2xl overflow-x-auto">
        <table className="w-full text-start text-sm min-w-[860px]">
          <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
            <tr>
              <th className="px-4 py-3 text-start">Reference</th>
              <th className="px-4 py-3 text-start">Customer</th>
              <th className="px-4 py-3 text-start">Service & Room</th>
              <th className="px-4 py-3 text-start">Schedule (24H)</th>
              <th className="px-4 py-3 text-start">Source</th>
              <th className="px-4 py-3 text-start">Booking</th>
              <th className="px-4 py-3 text-start">Payment</th>
              <th className="px-4 py-3 text-end">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E5DA]">
            {pageRows.map((bk) => {
              const svc = services.find((s) => s.id === bk.serviceId);
              const unitLabel = bk.capacityUnitLabel || bk.resourceName;
              const isTerminal =
                bk.bookingStatus === 'Completed' || bk.bookingStatus === 'Cancelled';
              return (
                <tr key={bk.id} className="hover:bg-white/70">
                  <td className="px-4 py-3 font-mono text-xs ltr-isolate whitespace-nowrap">
                    {bk.reference}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#203D2A] flex items-center gap-1.5">
                      <span>{bk.customerName}</span>
                      {(bk.participantCount ?? 1) > 1 && (
                        <span className="inline-flex items-center rounded-md bg-[#65A84F]/15 px-1.5 py-0.5 text-[10px] font-mono text-[#203D2A]">
                          {bk.participantCount}×
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-[11px] text-[#777B73] ltr-isolate">
                      {bk.customerPhone}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium">
                        {t(`services.items.${bk.serviceId}.name`, bk.serviceName)}
                      </span>
                      {svc?.isVip && (
                        <span className="rounded bg-[#FEF3D9] border border-[#C99B3B]/50 px-1 py-0.5 text-[9px] font-semibold text-[#7A530B]">
                          VIP
                        </span>
                      )}
                    </div>
                    {unitLabel && <p className="text-[11px] text-[#777B73]">{unitLabel}</p>}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums whitespace-nowrap ltr-isolate">
                    {formatBookingIntervalLabel(bk.date, bk.startTime, bk.endTime, bk.endDate)}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#5C615B] whitespace-nowrap">
                    {getSourceLabel(bk.source)}
                  </td>
                  <td className="px-4 py-3">
                    <BookingStatusBadge status={bk.bookingStatus} />
                  </td>
                  <td className="px-4 py-3">
                    <PaymentStatusBadge status={bk.paymentStatus} />
                  </td>
                  <td className="px-4 py-3 text-end whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <AuraButton variant="ghost" size="sm" onClick={() => setDetailBookingId(bk.id)}>
                        Open
                      </AuraButton>
                      {!isTerminal && (
                        <>
                          <button
                            type="button"
                            onClick={() => setRescheduleTarget(bk)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E8E5DA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#203D2A] hover:bg-[#F5F1E7] cursor-pointer"
                          >
                            <CalendarClock className="h-3 w-3 text-[#A8794F]" /> Move
                          </button>
                          {isPaymentPendingRequest(bk) ? (
                            <AuraButton
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                const res = confirmPendingBooking({
                                  bookingId: bk.id,
                                  actor: actorName,
                                  role: actorRole,
                                });
                                if (!res.ok) {
                                  pushToast('Cannot confirm yet', res.error || 'No free room for this time.', 'warning');
                                }
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Confirm
                            </AuraButton>
                          ) : (
                            bk.bookingStatus === 'Confirmed' && (
                              <AuraButton
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  checkInBooking({
                                    bookingId: bk.id,
                                    actor: actorName,
                                    role: actorRole,
                                  })
                                }
                              >
                                Check In
                              </AuraButton>
                            )
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {pageRows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-xs text-[#777B73]">
                  No bookings match your current search and filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List */}
      <div className="md:hidden space-y-2.5">
        {pageRows.map((bk) => {
          const isTerminal = bk.bookingStatus === 'Completed' || bk.bookingStatus === 'Cancelled';
          return (
            <div key={bk.id} className="glass-light rounded-2xl p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] text-[#777B73] ltr-isolate">{bk.reference}</p>
                  <p className="font-semibold text-[#203D2A] truncate">{bk.customerName}</p>
                  <p className="text-xs text-[#5C615B]">
                    {t(`services.items.${bk.serviceId}.name`, bk.serviceName)}
                  </p>
                </div>
                <BookingStatusBadge status={bk.bookingStatus} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-[#315B36] ltr-isolate">
                  {formatBookingIntervalLabel(bk.date, bk.startTime, bk.endTime, bk.endDate)}
                </span>
                <span className="text-[#777B73]">{getSourceLabel(bk.source)}</span>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {!isTerminal && isPaymentPendingRequest(bk) && (
                  <AuraButton
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      const res = confirmPendingBooking({
                        bookingId: bk.id,
                        actor: actorName,
                        role: actorRole,
                      });
                      if (!res.ok) {
                        pushToast('Cannot confirm yet', res.error || 'No free room for this time.', 'warning');
                      }
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Confirm
                  </AuraButton>
                )}
                <AuraButton variant="secondary" size="sm" onClick={() => setDetailBookingId(bk.id)}>
                  Open
                </AuraButton>
                {!isTerminal && (
                  <AuraButton variant="ghost" size="sm" onClick={() => setRescheduleTarget(bk)}>
                    <CalendarClock className="h-3.5 w-3.5" /> Move
                  </AuraButton>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-[#5C615B]">
          <span>
            Page <strong className="font-mono">{safePage}</strong> of{' '}
            <strong className="font-mono">{totalPages}</strong>
          </span>
          <div className="flex items-center gap-2">
            <AuraButton
              variant="secondary"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </AuraButton>
            <AuraButton
              variant="secondary"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </AuraButton>
          </div>
        </div>
      )}

      <AppointmentDetailSheet
        booking={selectedBooking}
        onClose={() => setDetailBookingId(null)}
        allBookings={bookings}
        services={services}
      />

      <RescheduleModal
        booking={rescheduleTarget}
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        actor={actorName}
        role={actorRole}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// 4 & 5. New Phone Booking & Walk-In Registration (Shared Capacity-Aware Form)
// ---------------------------------------------------------------------------

export const ReceptionNewBookingPage: React.FC = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  return (
    <SharedReservationForm
      source="PHONE"
      heading={t('receptionist.newPhoneBooking', 'New Phone Booking')}
      subtitle="Create a 24/7 reservation using real service capacity and share payment instructions manually."
      defaultCustomerId={searchParams.get('customerId') ?? undefined}
    />
  );
};

export const ReceptionWalkInsPage: React.FC = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  return (
    <SharedReservationForm
      source="WALK_IN"
      heading={t('receptionist.walkInTitle', 'Walk-in Guest Registration')}
      subtitle="Register an arriving guest instantly with live room and station availability checks."
      defaultCustomerId={searchParams.get('customerId') ?? undefined}
    />
  );
};

// ---------------------------------------------------------------------------
// 6. Dedicated Available Rooms & Stations Page (Read-Only Live Capacity)
// ---------------------------------------------------------------------------

export const ReceptionAvailabilityPage: React.FC = () => {
  const { bookings, services } = useAura();
  const [date, setDate] = useState<string>(getTodayIso);
  const [time, setTime] = useState<string>(getRoundedCurrentTime24);
  const [detailBookingId, setDetailBookingId] = useState<string | null>(null);

  const selectedBooking = detailBookingId
    ? bookings.find((b) => b.id === detailBookingId) ?? null
    : null;

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title="Available Rooms & Stations"
        subtitle="Live 24/7 unit availability across all 11 Bab's Dreams services. VIP rooms are tracked strictly separately."
        action={
          <Link to="/reception/bookings/new">
            <AuraButton variant="primary" size="sm">
              <Plus className="h-3.5 w-3.5" /> New booking
            </AuraButton>
          </Link>
        }
      />

      <div className="glass-light rounded-2xl p-5 sm:p-6">
        <AvailableCapacityPanel
          date={date}
          time={time}
          onDateChange={setDate}
          onTimeChange={setTime}
          onSelectBooking={(bk) => setDetailBookingId(bk.id)}
          title="Room & Station Capacity Snapshot"
        />
      </div>

      <div className="rounded-xl border border-[#E8E5DA] bg-[#FAF8F2] px-4 py-3 text-xs text-[#5C615B] flex items-center gap-2">
        <DoorOpen className="h-4 w-4 text-[#315B36] shrink-0" />
        <span>
          Capacity quantities and unit labels are managed by Super Admin under Business Settings.
        </span>
      </div>

      <AppointmentDetailSheet
        booking={selectedBooking}
        onClose={() => setDetailBookingId(null)}
        allBookings={bookings}
        services={services}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// 7. Customers Directory (Search, Edit Customer, History, Reschedule Shortcut)
// ---------------------------------------------------------------------------

export const ReceptionCustomersPage: React.FC = () => {
  const { customers, bookings, services, vipTiers, addCustomer, updateCustomerProfile, pushToast } = useAura();
  const { identity, effectiveRole } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const actorName = identity?.displayName || 'Reception Lead';
  const actorRole = effectiveRole || 'Receptionist';

  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editChannel, setEditChannel] = useState<CommunicationChannel>('whatsapp');
  const [editTelegram, setEditTelegram] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newChannel, setNewChannel] = useState<CommunicationChannel>('whatsapp');
  const [newTelegram, setNewTelegram] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [dupError, setDupError] = useState<string | null>(null);

  const [detailBookingId, setDetailBookingId] = useState<string | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<BookingRecord | null>(null);

  const selected: CustomerRecord | null = selectedId
    ? customers.find((c) => c.id === selectedId) ?? null
    : null;

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    const qDigits = normalizePhoneForMatch(q);
    return customers.filter((c) => {
      const phoneNorm = c.phoneNormalized || normalizePhoneForMatch(c.phone);
      const hasBookingRef = bookings.some(
        (b) => b.customerId === c.id && b.reference.toLowerCase().includes(q)
      );
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (qDigits.length >= 3 && phoneNorm.includes(qDigits)) ||
        hasBookingRef
      );
    });
  }, [customers, bookings, query]);

  const openCustomer = (c: CustomerRecord) => {
    setSelectedId(c.id);
    setEditing(false);
    setEditName(c.fullName);
    setEditPhone(c.phone);
    setEditEmail(c.email === 'pending@example.local' ? '' : c.email);
    setEditChannel(c.preferredChannel ?? 'whatsapp');
    setEditTelegram(c.telegramHandle ?? '');
    setEditNotes(c.notes ?? '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !editName.trim() || !editPhone.trim()) return;
    updateCustomerProfile(selected.id, {
      fullName: editName.trim(),
      firstName: editName.trim().split(' ')[0] || editName.trim(),
      phone: editPhone.trim(),
      phoneNormalized: normalizePhoneForMatch(editPhone.trim()),
      email: editEmail.trim() || 'pending@example.local',
      preferredChannel: editChannel,
      telegramHandle: editTelegram.trim() || undefined,
      notes: editNotes.trim() || undefined,
    });
    pushToast('Customer updated', editName.trim(), 'success');
    setEditing(false);
  };

  const handleAddCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) {
      setDupError(t('validation.requiredName', 'Full name and phone number are required.'));
      return;
    }
    const res = addCustomer({
      fullName: newName.trim(),
      firstName: newName.trim().split(' ')[0] || newName.trim(),
      phone: newPhone.trim(),
      phoneVerified: false,
      email: newEmail.trim() || 'pending@example.local',
      preferredChannel: newChannel,
      telegramHandle: newTelegram.trim() || undefined,
      communicationConsent: true,
      status: 'New',
      notes: newNotes.trim() || undefined,
    });
    if (!res.ok) {
      setDupError(
        `A customer already exists with this phone number: ${res.duplicate?.fullName ?? ''} (${res.duplicate?.phone ?? ''}).`
      );
      return;
    }
    pushToast(t('babs.customerAdded', 'Customer added'), res.customer?.fullName, 'success');
    setNewName('');
    setNewPhone('');
    setNewEmail('');
    setNewTelegram('');
    setNewNotes('');
    setDupError(null);
    setShowAdd(false);
  };

  const selectedBooking = detailBookingId
    ? bookings.find((b) => b.id === detailBookingId) ?? null
    : null;

  const customerHistory = selected
    ? bookings
        .filter((b) => b.customerId === selected.id)
        .slice()
        .sort((a, b) => b.date.localeCompare(a.date) || b.startTime.localeCompare(a.startTime))
    : [];

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title={t('navigation.customers', 'Customers')}
        subtitle={t(
          'babs.customersSub',
          'Search by phone number, full name, or booking reference. Click any customer to edit or reschedule bookings.'
        )}
        action={
          <AuraButton variant="primary" size="sm" onClick={() => setShowAdd(true)}>
            <UserPlus className="h-3.5 w-3.5" /> {t('babs.addCustomer', 'Add Customer')}
          </AuraButton>
        }
      />
      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-[#777B73] absolute start-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('babs.searchCustomerPlaceholder', 'Search name, phone, or BAB-... ref')}
          className={`${inputClassName} ps-10`}
        />
      </div>
      <div className="glass-light rounded-2xl overflow-x-auto">
        <table className="w-full text-start text-sm min-w-[760px]">
          <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
            <tr>
              <th className="px-4 py-3 text-start">{t('forms.fullName', 'Full name')}</th>
              <th className="px-4 py-3 text-start">{t('forms.phone', 'Phone')}</th>
              <th className="px-4 py-3 text-start">{t('babs.comm.channel', 'Channel')}</th>
              <th className="px-4 py-3 text-start">{t('forms.email', 'Email')}</th>
              <th className="px-4 py-3 text-start">Bookings</th>
              <th className="px-4 py-3 text-end">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E5DA]">
            {list.map((c) => {
              const bCount = bookings.filter((b) => b.customerId === c.id).length || c.totalBookings;
              const vip = resolveCustomerVipTier({ ...c, totalBookings: bCount }, vipTiers);
              return (
                <tr key={c.id} className="hover:bg-white/60">
                  <td className="px-4 py-3 font-medium">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{c.fullName}</span>
                      {vip.isVip && (
                        <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${getVipBadgeClasses(vip.tier.id)}`}>
                          {vip.tier.name} · {vip.tier.discountPercent}%
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums ltr-isolate">{c.phone}</td>
                  <td className="px-4 py-3 text-xs text-[#315B36] font-medium capitalize">
                    {c.preferredChannel ?? 'Phone'}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#777B73] ltr-isolate">
                    {c.email === 'pending@example.local' ? '—' : c.email}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums">{bCount}</td>
                  <td className="px-4 py-3 text-end">
                    <AuraButton variant="ghost" size="sm" onClick={() => openCustomer(c)}>
                      Open
                    </AuraButton>
                  </td>
                </tr>
              );
            })}
            {list.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#777B73]">
                  {t('common.noResults', 'No matching customers found.')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Customer Detail + Edit + Booking History Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => {
          setSelectedId(null);
          setEditing(false);
        }}
        title={selected?.fullName ?? ''}
      >
        {selected && (
          <div className="space-y-4">
            {editing ? (
              <form onSubmit={handleSaveEdit} className="space-y-3">
                <FormField label="Full name" required>
                  <input value={editName} onChange={(e) => setEditName(e.target.value)} className={inputClassName} />
                </FormField>
                <FormField label="Phone" required>
                  <input dir="ltr" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} className={inputClassName} />
                </FormField>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormField label="Preferred channel">
                    <select
                      value={editChannel}
                      onChange={(e) => setEditChannel(e.target.value as CommunicationChannel)}
                      className={inputClassName}
                    >
                      <option value="whatsapp">WhatsApp</option>
                      <option value="telegram">Telegram</option>
                      <option value="telephone">Phone</option>
                    </select>
                  </FormField>
                  <FormField label="Telegram @handle">
                    <input dir="ltr" value={editTelegram} onChange={(e) => setEditTelegram(e.target.value)} className={inputClassName} />
                  </FormField>
                </div>
                <FormField label="Email">
                  <input type="email" dir="ltr" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} className={inputClassName} />
                </FormField>
                <FormField label="Notes">
                  <textarea rows={2} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} className={inputClassName} />
                </FormField>
                <div className="flex justify-end gap-2">
                  <AuraButton variant="ghost" size="sm" type="button" onClick={() => setEditing(false)}>
                    Cancel
                  </AuraButton>
                  <AuraButton variant="primary" size="sm" type="submit">
                    Save changes
                  </AuraButton>
                </div>
              </form>
            ) : (
              <>
                <div className="rounded-xl bg-[#FAF8F2] border border-[#E8E5DA] p-3.5 text-xs space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p>
                        <strong className="text-[#203D2A]">Phone:</strong>{' '}
                        <span className="font-mono ltr-isolate">{selected.phone}</span>
                      </p>
                      <p>
                        <strong className="text-[#203D2A]">Preferred channel:</strong>{' '}
                        <span className="capitalize">{selected.preferredChannel ?? 'Phone'}</span>
                      </p>
                      {selected.telegramHandle && (
                        <p>
                          <strong className="text-[#203D2A]">Telegram:</strong>{' '}
                          <span className="font-mono ltr-isolate">{selected.telegramHandle}</span>
                        </p>
                      )}
                      {selected.notes && <p className="text-[#777B73]">{selected.notes}</p>}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1.5 shrink-0">
                      <AuraButton variant="ghost" size="sm" onClick={() => setEditing(true)}>
                        <Pencil className="h-3 w-3" /> Edit
                      </AuraButton>
                      <AuraButton
                        variant="primary"
                        size="sm"
                        onClick={() => navigate(`/reception/bookings/new?customerId=${selected.id}`)}
                      >
                        <Plus className="h-3 w-3" /> New booking
                      </AuraButton>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#777B73]">
                    Booking history ({customerHistory.length})
                  </h3>
                  {customerHistory.length === 0 ? (
                    <p className="text-xs text-[#777B73]">No bookings recorded for this customer yet.</p>
                  ) : (
                    customerHistory.map((b) => {
                      const canReschedule =
                        b.bookingStatus !== 'Completed' && b.bookingStatus !== 'Cancelled';
                      return (
                        <div
                          key={b.id}
                          className="rounded-xl bg-white/90 border border-[#E8E5DA] p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => setDetailBookingId(b.id)}
                            className="text-start min-w-0 cursor-pointer"
                          >
                            <p className="font-semibold text-[#203D2A] truncate">
                              {t(`services.items.${b.serviceId}.name`, b.serviceName)}
                            </p>
                            <p className="font-mono text-[#777B73] ltr-isolate">
                              {b.reference} ·{' '}
                              {formatBookingIntervalLabel(b.date, b.startTime, b.endTime, b.endDate)}
                            </p>
                          </button>
                          <div className="flex items-center gap-2 shrink-0">
                            <BookingStatusBadge status={b.bookingStatus} />
                            {canReschedule && (
                              <button
                                type="button"
                                onClick={() => setRescheduleTarget(b)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#E8E5DA] bg-[#FAF8F2] px-2 py-1 text-[11px] font-semibold text-[#203D2A] hover:bg-[#F5F1E7] cursor-pointer"
                              >
                                <CalendarClock className="h-3 w-3 text-[#A8794F]" /> Move
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </Modal>

      {/* Add Customer Modal */}
      <Modal
        open={showAdd}
        onClose={() => {
          setShowAdd(false);
          setDupError(null);
        }}
        title={t('babs.addCustomer', 'Add Customer')}
      >
        <form onSubmit={handleAddCustomer} className="space-y-4">
          <FormField label="Full name" required>
            <input value={newName} onChange={(e) => setNewName(e.target.value)} className={inputClassName} />
          </FormField>
          <FormField label="Phone" required hint="Matched automatically to prevent duplicates.">
            <input
              dir="ltr"
              value={newPhone}
              onChange={(e) => {
                setNewPhone(e.target.value);
                setDupError(null);
              }}
              placeholder="+251 ..."
              className={inputClassName}
            />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Preferred Channel">
              <select
                value={newChannel}
                onChange={(e) => setNewChannel(e.target.value as CommunicationChannel)}
                className={inputClassName}
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="telegram">Telegram</option>
                <option value="telephone">Phone</option>
              </select>
            </FormField>
            <FormField label="Telegram @handle">
              <input
                dir="ltr"
                value={newTelegram}
                onChange={(e) => setNewTelegram(e.target.value)}
                placeholder="@username"
                className={inputClassName}
              />
            </FormField>
          </div>
          <FormField label="Email">
            <input type="email" dir="ltr" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className={inputClassName} />
          </FormField>
          <FormField label="Notes">
            <textarea rows={2} value={newNotes} onChange={(e) => setNewNotes(e.target.value)} className={inputClassName} />
          </FormField>
          {dupError && (
            <div className="rounded-xl bg-[#991B1B]/10 border border-[#991B1B]/25 px-3 py-2 text-xs text-[#7F1D1D]">
              {dupError}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <AuraButton variant="ghost" size="sm" type="button" onClick={() => setShowAdd(false)}>
              Cancel
            </AuraButton>
            <AuraButton variant="primary" size="sm" type="submit">
              Save
            </AuraButton>
          </div>
        </form>
      </Modal>

      <AppointmentDetailSheet
        booking={selectedBooking}
        onClose={() => setDetailBookingId(null)}
        allBookings={bookings}
        services={services}
      />

      <RescheduleModal
        booking={rescheduleTarget}
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        actor={actorName}
        role={actorRole}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// 8. Minimalist Bank SMS Confirmation & Verified Receipts
// ---------------------------------------------------------------------------

export const ReceptionPaymentsPage: React.FC = () => {
  const {
    bookings,
    paymentProofs,
    financialLedger,
    confirmPendingBooking,
    recordDirectPayment,
    pushToast,
  } = useAura();
  const { identity, effectiveRole } = useAuth();
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const [payTourOpen, setPayTourOpen] = useState(false);

  useEffect(() => {
    const key = 'babs_tour_done_payments_v1';
    if (hasSeenTour(key)) return;
    const timer = window.setTimeout(() => setPayTourOpen(true), 650);
    return () => window.clearTimeout(timer);
  }, []);

  const initialBookingId = searchParams.get('bookingId') ?? '';
  const [tab, setTab] = useState<'confirm' | 'ledger'>('confirm');
  const [searchQuery, setSearchQuery] = useState('');
  const [channelById, setChannelById] = useState<Record<string, string>>({});
  const [showCustomModal, setShowCustomModal] = useState(Boolean(initialBookingId));

  // Optional modal for partial deposits / walk-in cash / custom ETB amount
  const [payBookingId, setPayBookingId] = useState(initialBookingId);
  const [payChannel, setPayChannel] = useState('CBE Bank Transfer');
  const [payAmountInput, setPayAmountInput] = useState('');
  const [payExternalRef, setPayExternalRef] = useState('');
  const [payDescription, setPayDescription] = useState('');
  const [payConfirmSlot, setPayConfirmSlot] = useState(true);
  const [payError, setPayError] = useState<string | null>(null);

  const actorName = identity?.displayName || 'Reception Lead';
  const actorRole = effectiveRole || 'Receptionist';

  const pendingBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = normalizePhoneForMatch(q);
    return bookings
      .filter((b) => {
        if (b.bookingStatus === 'Cancelled' || b.bookingStatus === 'Completed') return false;
        const awaiting =
          isPaymentPendingRequest(b) ||
          b.bookingStatus === 'Awaiting Deposit' ||
          b.bookingStatus === 'Draft';
        if (!awaiting) return false;
        if (!q) return true;
        const phoneNorm = normalizePhoneForMatch(b.customerPhone);
        return (
          b.customerName.toLowerCase().includes(q) ||
          b.reference.toLowerCase().includes(q) ||
          b.serviceName.toLowerCase().includes(q) ||
          (qDigits.length >= 3 && phoneNorm.includes(qDigits))
        );
      })
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  }, [bookings, searchQuery]);

  const totalPendingCount = useMemo(
    () =>
      bookings.filter(
        (b) =>
          b.bookingStatus !== 'Cancelled' &&
          b.bookingStatus !== 'Completed' &&
          (isPaymentPendingRequest(b) ||
            b.bookingStatus === 'Awaiting Deposit' ||
            b.bookingStatus === 'Draft')
      ).length,
    [bookings]
  );

  const payableBookings = useMemo(
    () =>
      bookings
        .filter((b) => b.bookingStatus !== 'Cancelled')
        .slice()
        .sort((a, b) =>
          isPaymentPendingRequest(a) ? -1 : isPaymentPendingRequest(b) ? 1 : b.date.localeCompare(a.date)
        ),
    [bookings]
  );

  const selectedPayBooking = payBookingId
    ? bookings.find((b) => b.id === payBookingId) ?? null
    : null;

  const selectedPayFinancials = useMemo(() => {
    if (!selectedPayBooking) return null;
    return deriveBookingFinancials(selectedPayBooking, financialLedger, paymentProofs, []);
  }, [selectedPayBooking, financialLedger, paymentProofs]);

  const handleOneClickConfirm = (bk: BookingRecord) => {
    const channel = channelById[bk.id] || 'CBE Bank Transfer';
    const res = confirmPendingBooking({
      bookingId: bk.id,
      actor: actorName,
      role: actorRole,
      paymentChannel: channel,
      recordPaymentInLedger: true,
    });
    if (!res.ok) {
      pushToast(
        'Cannot confirm yet',
        res.error || 'No free room/station for this slot. Reschedule first.',
        'warning'
      );
    }
  };

  const handleDirectPaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPayError(null);
    if (!payBookingId) {
      setPayError('Select a booking first.');
      return;
    }
    const parsedMinor = parseEtbInputToMinor(payAmountInput);
    if (parsedMinor === null || parsedMinor <= 0) {
      setPayError('Enter a valid ETB amount greater than 0.');
      return;
    }
    const res = recordDirectPayment({
      bookingId: payBookingId,
      amountMinor: parsedMinor,
      paymentChannel: payChannel,
      externalReference: payExternalRef.trim() || undefined,
      communicationChannel: 'telephone',
      description: payDescription.trim() || undefined,
      recordedBy: actorName,
      recordedByRole: actorRole,
      confirmBookingIfPossible: payConfirmSlot,
    });
    if (!res.ok) {
      setPayError(res.error || 'Could not record payment.');
      return;
    }
    setPayAmountInput('');
    setPayExternalRef('');
    setPayDescription('');
    setShowCustomModal(false);
    setTab('ledger');
  };

  return (
    <div className="space-y-5 text-start">
      <PageHeader
        title="Confirm Bookings & Payments"
        subtitle="Check the SMS from your bank or Telebirr, then click Confirm Booking once. Rooms and receipts update automatically."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <AuraButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setPayTourOpen(true)}
            >
              <HelpCircle className="h-3.5 w-3.5 text-[#A8794F]" />
              Guide
            </AuraButton>
            <AuraButton
              type="button"
              data-tour="payments-tab-record"
              variant="ghost"
              size="sm"
              onClick={() => {
                setPayError(null);
                setShowCustomModal(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Partial / Cash
            </AuraButton>
          </div>
        }
      />

      {/* Minimalist 3-step visual flow */}
      <div
        data-tour="payments-workflow"
        className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
      >
        {[
          { step: '1', title: 'Guest calls & books', desc: 'Save the booking under their phone number.' },
          { step: '2', title: 'Check bank SMS', desc: 'Confirm the transfer arrived on your phone.' },
          { step: '3', title: 'Click Confirm Booking', desc: 'Room is assigned & receipt saved automatically.' },
        ].map((item) => (
          <div
            key={item.step}
            className="glass-light rounded-2xl p-3.5 border border-[#E8E5DA] flex items-center gap-3"
          >
            <span className="inline-flex h-7 w-7 rounded-xl bg-[#203D2A] text-[#F7E39B] font-mono text-xs font-bold items-center justify-center shrink-0">
              {item.step}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#203D2A]">{item.title}</p>
              <p className="text-[11px] text-[#6A6E66] leading-snug">{item.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* 2 Clean Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-[#E8E5DA] bg-white/80 p-1 gap-1 self-start">
          <button
            type="button"
            data-tour="payments-tab-proofs"
            onClick={() => setTab('confirm')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'confirm' ? 'bg-[#315B36] text-white' : 'text-[#5C615B] hover:bg-[#F5F1E7]'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Waiting for Bank SMS ({totalPendingCount})
          </button>
          <button
            type="button"
            data-tour="payments-tab-ledger"
            onClick={() => setTab('ledger')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'ledger' ? 'bg-[#315B36] text-white' : 'text-[#5C615B] hover:bg-[#F5F1E7]'
            }`}
          >
            Confirmed Receipts ({financialLedger.length})
          </button>
        </div>

        {tab === 'confirm' && totalPendingCount > 0 && (
          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-[#777B73] absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name or phone..."
              className={`${inputClassName} ps-9 py-1.5 text-xs`}
            />
          </div>
        )}
      </div>

      {/* Tab 1: Minimalist One-Click Bank Confirmation List */}
      {tab === 'confirm' && (
        <div className="space-y-2.5">
          {pendingBookings.length === 0 ? (
            <div className="glass-light rounded-2xl p-10 text-center space-y-2">
              <CheckCircle2 className="h-8 w-8 mx-auto text-[#65A84F]" />
              <p className="font-serif text-xl text-[#203D2A]">
                {searchQuery ? 'No matching pending bookings' : 'All caught up'}
              </p>
              <p className="text-xs text-[#777B73]">
                {searchQuery
                  ? 'Try searching a different phone number or name.'
                  : 'Every booking has been confirmed. New phone bookings will appear here automatically.'}
              </p>
            </div>
          ) : (
            pendingBookings.map((bk) => {
              const financials = deriveBookingFinancials(bk, financialLedger, paymentProofs, []);
              const amountMinor = financials.outstandingMinor ?? financials.totalAmountMinor;
              const selectedChannel = channelById[bk.id] || 'CBE Bank Transfer';
              return (
                <div
                  key={bk.id}
                  className="glass-light rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border border-[#E8E5DA]"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm sm:text-base text-[#203D2A]">
                        {bk.customerName}
                      </span>
                      <span className="font-mono text-[11px] text-[#777B73] ltr-isolate">
                        {bk.reference}
                      </span>
                    </div>
                    <p className="text-xs text-[#5C615B]">
                      {t(`services.items.${bk.serviceId}.name`, bk.serviceName)}
                      {(bk.participantCount ?? 1) > 1 ? ` · ${bk.participantCount} guests` : ''}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="font-mono text-[#315B36] tabular-nums ltr-isolate">
                        {formatBookingIntervalLabel(bk.date, bk.startTime, bk.endTime, bk.endDate)}
                      </span>
                      {bk.customerPhone && bk.customerPhone !== '—' && (
                        <span className="font-mono text-[#777B73] ltr-isolate">
                          {bk.customerPhone}
                        </span>
                      )}
                      {amountMinor !== null && amountMinor > 0 ? (
                        <span className="font-mono font-bold text-[#203D2A] tabular-nums">
                          {formatEtbFromMinor(amountMinor)}
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#A8794F] font-medium">Price TBD</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                    <select
                      value={selectedChannel}
                      onChange={(e) =>
                        setChannelById((prev) => ({ ...prev, [bk.id]: e.target.value }))
                      }
                      aria-label="Payment bank"
                      className={`${inputClassName} text-xs py-2 sm:w-44`}
                    >
                      <option value="CBE Bank Transfer">CBE Transfer</option>
                      <option value="Telebirr Transfer">Telebirr</option>
                      <option value="Awash Bank Transfer">Awash Transfer</option>
                      <option value="Cash at Reception">Cash</option>
                      <option value="Other Bank Transfer">Other Bank</option>
                    </select>
                    <AuraButton
                      variant="primary"
                      size="md"
                      className="min-h-[44px] whitespace-nowrap"
                      onClick={() => handleOneClickConfirm(bk)}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Confirm Booking
                    </AuraButton>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab 2: Confirmed Receipts (Immutable Ledger) */}
      {tab === 'ledger' && (
        <div className="space-y-4">
          <div className="hidden md:block glass-light rounded-2xl overflow-x-auto">
            <table className="w-full text-start text-sm min-w-[740px]">
              <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
                <tr>
                  <th className="px-4 py-3 text-start">Receipt</th>
                  <th className="px-4 py-3 text-start">Booking / Customer</th>
                  <th className="px-4 py-3 text-start">Method</th>
                  <th className="px-4 py-3 text-end">Amount (ETB)</th>
                  <th className="px-4 py-3 text-start">Confirmed By</th>
                  <th className="px-4 py-3 text-end">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E5DA]">
                {financialLedger.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-3 font-mono text-xs ltr-isolate">{entry.transactionReference || entry.id.slice(-8)}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-mono font-medium">{entry.bookingReference || '—'}</span>{' '}
                      {entry.customerName || ''}
                    </td>
                    <td className="px-4 py-3 text-xs">{entry.paymentChannel}</td>
                    <td className="px-4 py-3 text-end font-mono text-xs font-semibold tabular-nums text-[#203D2A]">
                      {formatEtbFromMinor(entry.amountMinor)}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#777B73]">
                      {entry.recordedBy} · {entry.createdAt.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="px-4 py-3 text-end">
                      <button
                        type="button"
                        onClick={() =>
                          pushToast(
                            'Protected receipt',
                            'Confirmed receipts cannot be deleted. Ask Super Admin for a reversal if needed.',
                            'warning'
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-[#777B73] hover:text-[#203D2A] cursor-pointer"
                      >
                        <Lock className="h-3 w-3" /> Locked
                      </button>
                    </td>
                  </tr>
                ))}
                {financialLedger.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-xs text-[#777B73]">
                      No confirmed receipts yet. They appear automatically when you click Confirm Booking.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="space-y-2.5 md:hidden">
            {financialLedger.length === 0 ? (
              <div className="glass-light rounded-2xl px-4 py-10 text-center text-xs text-[#777B73]">
                No confirmed receipts yet. They appear automatically when you click Confirm Booking.
              </div>
            ) : (
              financialLedger.map((entry) => (
                <div key={entry.id} className="glass-light rounded-2xl p-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-semibold text-[#203D2A] ltr-isolate">
                        {entry.bookingReference || entry.id.slice(-8)}
                      </p>
                      <p className="text-xs text-[#5C615B] truncate">{entry.customerName || '—'}</p>
                    </div>
                    <span className="font-mono text-sm font-bold tabular-nums text-[#203D2A] shrink-0">
                      {formatEtbFromMinor(entry.amountMinor)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-[#E8E5DA] flex items-center justify-between gap-2 text-[11px] text-[#777B73]">
                    <span className="truncate">{entry.paymentChannel} · {entry.recordedBy}</span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      <Lock className="h-3 w-3" /> Locked
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Optional Modal for Partial Deposit / Walk-in Cash */}
      <Modal
        open={showCustomModal}
        onClose={() => setShowCustomModal(false)}
        title="Record Partial Deposit or Cash"
      >
        <form onSubmit={handleDirectPaymentSubmit} className="space-y-4">
          <p className="text-xs text-[#777B73]">
            Use this only when recording a partial deposit or custom walk-in cash amount. For normal full bank transfers, just click Confirm Booking.
          </p>
          <FormField label="Booking" required>
            <select
              value={payBookingId}
              onChange={(e) => setPayBookingId(e.target.value)}
              className={inputClassName}
            >
              <option value="">Choose a booking...</option>
              {payableBookings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.reference} · {b.customerName} ({b.date} {b.startTime})
                </option>
              ))}
            </select>
          </FormField>

          {selectedPayBooking && selectedPayFinancials && (
            <div className="rounded-xl bg-[#FAF9F4] border border-[#E5E0D3] p-3 grid grid-cols-3 gap-2 text-xs">
              <div>
                <p className="text-[#777B73]">Total</p>
                <p className="font-mono font-semibold text-[#203D2A]">
                  {selectedPayFinancials.totalAmountMinor !== null
                    ? formatEtbFromMinor(selectedPayFinancials.totalAmountMinor)
                    : 'TBD'}
                </p>
              </div>
              <div>
                <p className="text-[#777B73]">Paid</p>
                <p className="font-mono font-semibold text-[#315B36]">
                  {formatEtbFromMinor(selectedPayFinancials.verifiedPaidMinor)}
                </p>
              </div>
              <div>
                <p className="text-[#777B73]">Left</p>
                <p className="font-mono font-semibold text-[#A8794F]">
                  {selectedPayFinancials.outstandingMinor !== null
                    ? formatEtbFromMinor(selectedPayFinancials.outstandingMinor)
                    : 'TBD'}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Method" required>
              <select
                value={payChannel}
                onChange={(e) => setPayChannel(e.target.value)}
                className={inputClassName}
              >
                <option value="CBE Bank Transfer">CBE Bank Transfer</option>
                <option value="Telebirr Transfer">Telebirr Transfer</option>
                <option value="Awash Bank Transfer">Awash Bank Transfer</option>
                <option value="Cash at Reception">Cash at Reception</option>
                <option value="Other Bank Transfer">Other Bank Transfer</option>
              </select>
            </FormField>
            <FormField label="Amount (ETB)" required>
              <input
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={payAmountInput}
                onChange={(e) => setPayAmountInput(e.target.value)}
                placeholder="e.g. 1500"
                className={`${inputClassName} font-mono tabular-nums`}
              />
            </FormField>
          </div>

          <FormField label="Bank SMS Ref (optional)">
            <input
              type="text"
              dir="ltr"
              value={payExternalRef}
              onChange={(e) => setPayExternalRef(e.target.value)}
              placeholder="FT24..."
              className={`${inputClassName} font-mono`}
            />
          </FormField>

          <FormField label="Note (optional)">
            <input
              value={payDescription}
              onChange={(e) => setPayDescription(e.target.value)}
              placeholder="e.g. Deposit paid in cash"
              className={inputClassName}
            />
          </FormField>

          <label className="flex items-center gap-2 text-xs text-[#292E29] cursor-pointer">
            <input
              type="checkbox"
              checked={payConfirmSlot}
              onChange={(e) => setPayConfirmSlot(e.target.checked)}
              className="accent-[#315B36]"
            />
            Confirm booking automatically if a room is free
          </label>

          {payError && (
            <div className="rounded-xl bg-[#FDF2F2] border border-[#D16969]/50 px-3 py-2 text-xs text-[#8B2323]">
              {payError}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <AuraButton variant="ghost" size="sm" type="button" onClick={() => setShowCustomModal(false)}>
              Cancel
            </AuraButton>
            <AuraButton type="submit" variant="primary" size="sm">
              Save Payment
            </AuraButton>
          </div>
        </form>
      </Modal>

      <ProductTour
        open={payTourOpen}
        steps={PAYMENTS_TOUR_STEPS}
        tourTitle="Payments Guide"
        onClose={() => {
          markTourSeen('babs_tour_done_payments_v1');
          setPayTourOpen(false);
        }}
      />
    </div>
  );
};
