import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  History,
  Mail,
  Phone,
  Play,
  Sparkles,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type {
  BookingRecord,
  BookingStatus,
  SpaResource,
  SpaService,
  StaffMember,
} from '@/src/types';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useAuth } from '@/src/hooks/useAuth';
import { BookingStatusBadge, PaymentStatusBadge } from '@/src/components/common/StatusBadge';
import {
  getBookingDurationMinutes,
  getBookingParticipantCount,
  getCategoryPalette,
  type BookingConflict,
} from '@/src/services/bookings/calendarEngine';
import { allocateGroupCapacity } from '@/src/services/bookings/capacityEngine';
import {
  addMinutesWithDateWrap,
  formatBookingIntervalLabel,
  isOvernightInterval,
  pad2,
  resolveEffectiveEndDate,
} from '@/src/utils/timeFormat';
import {
  deriveBookingFinancials,
  isPaymentPendingRequest,
} from '@/src/services/finance/ledgerEngine';
import { formatEtbFromMinor } from '@/src/utils/money';
import { CustomerCommunicationPanel } from '@/src/components/reception/CustomerCommunicationPanel';
import { RescheduleModal } from '@/src/components/reception/RescheduleModal';

interface AppointmentDetailSheetProps {
  booking: BookingRecord | null;
  onClose: () => void;
  allBookings?: BookingRecord[];
  conflicts?: BookingConflict[];
  services?: SpaService[];
  staff?: StaffMember[];
  resources?: SpaResource[];
  isDark?: boolean;
  dataSource?: 'live' | 'preview';
}

export const AppointmentDetailSheet: React.FC<AppointmentDetailSheetProps> = ({
  booking,
  onClose,
  allBookings,
  conflicts = [],
  services: servicesProp,
  isDark = false,
  dataSource = 'preview',
}) => {
  const { t } = useTranslation();
  const {
    services: ctxServices,
    serviceCapacities,
    businessProfile,
    bookings: ctxBookings,
    paymentProofs,
    refunds,
    financialLedger,
    updateBookingStatus,
    updateBookingPaymentStatus,
    updateBookingNotes,
    rescheduleBooking,
    confirmPendingBooking,
    checkInBooking,
    pushToast,
  } = useAura();
  const { identity, effectiveRole } = useAuth();

  const services = servicesProp ?? ctxServices;
  const effectiveBookings = allBookings ?? ctxBookings;

  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showCashPanel, setShowCashPanel] = useState(false);
  const [cashMode, setCashMode] = useState<'Paid' | 'Partially Paid'>('Paid');
  const [notesDraft, setNotesDraft] = useState('');
  const [editingNotes, setEditingNotes] = useState(false);
  const [confirmChannel, setConfirmChannel] = useState('CBE Bank Transfer');

  useEffect(() => {
    if (!booking) return;
    setShowRescheduleModal(false);
    setShowCancelConfirm(false);
    setShowCashPanel(false);
    setNotesDraft(booking.notes ?? '');
    setEditingNotes(false);
  }, [booking?.id]);

  if (!booking) return null;

  const actorName = identity?.displayName || 'Reception Lead';
  const actorRole = effectiveRole || 'Receptionist';
  const serviceObj = services.find((s) => s.id === booking.serviceId);
  const palette = getCategoryPalette(booking.serviceId, services, isDark);
  const participantCount = getBookingParticipantCount(booking);
  const durationMin = getBookingDurationMinutes(booking);
  const isLiveLocked = dataSource === 'live';
  const isPendingRequest = isPaymentPendingRequest(booking);
  const financials = deriveBookingFinancials(booking, financialLedger, paymentProofs, refunds);
  const bookingLedgerHistory = financialLedger.filter((e) => e.bookingId === booking.id);
  const effEndDate = resolveEffectiveEndDate(
    booking.date,
    booking.startTime,
    booking.endTime,
    booking.endDate
  );
  const crossesMidnight =
    isOvernightInterval(booking.date, booking.startTime, booking.endTime, booking.endDate) ||
    effEndDate > booking.date;
  const intervalLabel = formatBookingIntervalLabel(
    booking.date,
    booking.startTime,
    booking.endTime,
    booking.endDate
  );

  const canAct = (next: BookingStatus) => {
    if (isLiveLocked) {
      pushToast(
        t('calWorkspace.liveActionGuardTitle', 'Server action required'),
        t(
          'calWorkspace.liveActionGuardBody',
          'Live Firestore status updates must run via verified backend endpoints.'
        ),
        'warning'
      );
      return;
    }
    updateBookingStatus(booking.id, next, actorName, actorRole);
    if (next === 'Cancelled' || next === 'No-show') {
      setShowCancelConfirm(false);
    }
  };

  const handleRecordCash = () => {
    if (isLiveLocked) {
      pushToast(
        t('calWorkspace.liveActionGuardTitle', 'Server action required'),
        t('calWorkspace.liveCashNote', 'Live payment recording requires verified backend accounting.'),
        'warning'
      );
      return;
    }
    if (cashMode === 'Paid') {
      updateBookingPaymentStatus(booking.id, 'Paid', booking.priceLabel, 'ETB 0', actorName, actorRole);
    } else {
      updateBookingPaymentStatus(
        booking.id,
        'Partially Paid',
        booking.depositLabel,
        booking.remainingLabel,
        actorName,
        actorRole
      );
    }
    setShowCashPanel(false);
  };

  const handleSaveNotes = () => {
    if (isLiveLocked) return;
    updateBookingNotes(booking.id, notesDraft, actorName, actorRole);
    setEditingNotes(false);
  };

  const shellClass = isDark
    ? 'border-white/12 bg-[#111a14] text-[#F1F5F1]'
    : 'border-[#E8E5DA] bg-[#FCFBF7] text-[#292E29]';

  const cardClass = isDark
    ? 'rounded-2xl border border-white/10 bg-[#18241c] p-4'
    : 'rounded-2xl border border-[#E8E5DA] bg-white p-4';

  const mutedText = isDark ? 'text-[#9EB2A3]' : 'text-[#777B73]';
  const headingText = isDark ? 'text-[#F1F5F1]' : 'text-[#203D2A]';
  const hasPhone = booking.customerPhone && booking.customerPhone !== '—';
  const hasEmail = booking.customerEmail && booking.customerEmail !== '—';
  const roomDisplay = booking.capacityUnitLabel || booking.resourceName || 'Assigned room/station';

  const isTerminal =
    booking.bookingStatus === 'Completed' ||
    booking.bookingStatus === 'Cancelled' ||
    booking.bookingStatus === 'No-show' ||
    booking.bookingStatus === 'Expired';

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/45 backdrop-blur-[2px]">
        <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

        <aside
          role="dialog"
          aria-modal="true"
          aria-label={booking.customerName}
          className={`relative w-full sm:max-w-lg max-h-[90vh] sm:max-h-full overflow-y-auto rounded-t-3xl sm:rounded-none border-t sm:border-t-0 sm:border-s shadow-2xl flex flex-col text-start ${shellClass}`}
        >
          <div className={`h-1.5 w-full shrink-0 ${palette.accentClass}`} />
          <div className="sm:hidden mx-auto mt-2.5 h-1 w-10 rounded-full bg-[#C8C2B4]/60 shrink-0" />

          {/* Header */}
          <div
            className={`flex items-start justify-between gap-3 px-5 pt-4 pb-4 border-b ${
              isDark ? 'border-white/10' : 'border-[#E8E5DA]'
            }`}
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`font-mono text-[11px] font-semibold ltr-isolate ${mutedText}`}>
                  {booking.reference}
                </span>
                <span
                  className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] ltr-isolate ${
                    isDark
                      ? 'border-white/12 bg-white/6 text-[#C4D3C7]'
                      : 'border-[#E8E5DA] bg-[#F5F1E7] text-[#5C615B]'
                  }`}
                >
                  {booking.source === 'WALK_IN' ? 'Walk-in' : booking.source === 'PHONE' ? 'Phone' : 'Online'}
                </span>
                {(serviceObj?.isVip || booking.vipTierApplied || booking.priorityBooking) && (
                  <span className="inline-flex items-center gap-0.5 rounded-md border border-[#C99B3B]/60 bg-[#FEF3D9] px-1.5 py-0.5 text-[10px] font-semibold text-[#7A530B]">
                    <Sparkles className="h-2.5 w-2.5" />
                    {booking.vipTierLabel
                      ? `${booking.vipTierLabel}${booking.vipDiscountPercent ? ` · ${booking.vipDiscountPercent}% off` : ''}`
                      : 'VIP'}
                    {booking.priorityBooking ? ' · Priority' : ''}
                  </span>
                )}
                {crossesMidnight && (
                  <span className="inline-flex items-center rounded-md border border-[#3E6B66]/40 bg-[#E5F0EE] px-1.5 py-0.5 text-[10px] font-semibold text-[#21423F]">
                    Overnight +1d
                  </span>
                )}
                {participantCount > 1 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#65A84F]/18 px-1.5 py-0.5 text-[10px] font-semibold text-[#315B36]">
                    <Users className="h-3 w-3" /> {participantCount}
                  </span>
                )}
              </div>
              <h2 className={`font-serif text-2xl leading-tight ${headingText}`}>
                {booking.customerName}
              </h2>
              <p className={`text-xs font-medium ${mutedText}`}>
                {t(`services.items.${booking.serviceId}.name`, booking.serviceName)}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close', 'Close')}
              className={`shrink-0 rounded-xl p-2 transition-colors cursor-pointer ${
                isDark ? 'text-[#9EB2A3] hover:bg-white/10' : 'text-[#777B73] hover:bg-[#E8E5DA]/70'
              }`}
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 space-y-4 p-5">
            {dataSource === 'live' && (
              <div className="flex items-center gap-2 rounded-xl border border-[#65A84F]/40 bg-[#65A84F]/12 px-3 py-2 text-[11px] text-[#203D2A]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#315B36]" />
                <span>{t('calWorkspace.liveReadOnlyNotice', 'Live Firebase record (Africa/Addis_Ababa · 24H).')}</span>
              </div>
            )}

            {/* Status badges */}
            <div className="flex flex-wrap items-center gap-2">
              <BookingStatusBadge status={booking.bookingStatus} />
              <PaymentStatusBadge status={booking.paymentStatus} />
              {booking.manualPaymentStatus && booking.manualPaymentStatus !== 'Not requested' && (
                <span className="inline-flex items-center rounded-md border border-[#D5AA55]/50 bg-[#FEF3D9] px-2 py-0.5 text-[11px] font-medium text-[#7A530B]">
                  {booking.manualPaymentStatus}
                </span>
              )}
            </div>

            {/* Conflict Warnings */}
            {conflicts.length > 0 && (
              <div className="rounded-2xl border border-[#C6655A]/45 bg-[#C6655A]/10 p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#8C2F26]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {t('calWorkspace.conflictHeading', 'Capacity alerts')}
                </div>
                {conflicts.map((c, idx) => (
                  <p key={`${c.type}-${idx}`} className="text-xs text-[#7D2A2A]">
                    {c.message}
                  </p>
                ))}
              </div>
            )}

            {/* Timing & Room/Station Assignment Summary (NO operator field) */}
            <div className={cardClass}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <p className={`text-[10px] uppercase tracking-wider ${mutedText}`}>
                    {t('calWorkspace.timeRange', 'Schedule (24H)')}
                  </p>
                  <p className={`mt-0.5 font-mono font-semibold tabular-nums ltr-isolate ${headingText}`}>
                    {intervalLabel} ({durationMin}m)
                  </p>
                </div>
                <div>
                  <p className={`text-[10px] uppercase tracking-wider ${mutedText}`}>
                    {t('calWorkspace.assignedResource', 'Room / station')}
                  </p>
                  <p className={`mt-0.5 font-medium ${headingText}`}>{roomDisplay}</p>
                </div>
              </div>

              {!isTerminal && !isPendingRequest && !isLiveLocked && (
                <div
                  className={`mt-3 pt-3 border-t space-y-2 ${
                    isDark ? 'border-white/10' : 'border-[#E8E5DA]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className={`text-[10px] font-semibold uppercase tracking-wider ${mutedText}`}>
                      Extend / Adjust Hours
                    </p>
                    <span className={`font-mono text-[10px] tabular-nums ${mutedText}`}>
                      Now: {Math.floor(durationMin / 60)}h {pad2(durationMin % 60)}m
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: '−30m', delta: -30 },
                      { label: '+30m', delta: 30 },
                      { label: '+1h', delta: 60 },
                      { label: '+2h', delta: 120 },
                      { label: '+3h', delta: 180 },
                    ].map((opt) => {
                      const nextDur = durationMin + opt.delta;
                      const disabled = nextDur < 30 || nextDur > 12 * 60;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            const items =
                              booking.participants && booking.participants.length > 0
                                ? booking.participants.map((p) => ({
                                    participantId: p.participantId,
                                    serviceId: p.serviceId,
                                    durationMinutes: nextDur,
                                  }))
                                : [
                                    {
                                      participantId: 'p-1',
                                      serviceId: booking.serviceId,
                                      durationMinutes: nextDur,
                                    },
                                  ];
                            const alloc = allocateGroupCapacity({
                              date: booking.date,
                              startTime: booking.startTime,
                              items,
                              bookings: effectiveBookings,
                              capacities: serviceCapacities,
                              services,
                              openingHours: businessProfile.openingHours,
                              excludeBookingId: booking.id,
                            });
                            if (!alloc.success) {
                              pushToast(
                                'Cannot extend hours',
                                alloc.error || 'Not enough free capacity for this extended time window.',
                                'warning'
                              );
                              return;
                            }
                            const wrapped = addMinutesWithDateWrap(
                              booking.date,
                              booking.startTime,
                              nextDur
                            );
                            const hrs = Math.floor(nextDur / 60);
                            const mins = nextDur % 60;
                            const durLabel = mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
                            rescheduleBooking(
                              booking.id,
                              booking.date,
                              booking.startTime,
                              wrapped.endTime,
                              actorName,
                              actorRole,
                              {
                                nextEndDate: wrapped.endDate,
                                nextUnitIds:
                                  booking.assignedUnitIds ?? alloc.assignments.map((a) => a.unitId),
                                nextUnitLabel:
                                  booking.capacityUnitLabel ||
                                  alloc.assignments.map((a) => a.unitLabel).join(', '),
                                reason: `Session duration adjusted (${opt.label}) to ${durLabel}`,
                              }
                            );
                          }}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold tabular-nums transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            opt.delta > 0
                              ? isDark
                                ? 'border-[#65A84F]/45 bg-[#65A84F]/15 text-[#A7DF94] hover:bg-[#65A84F]/25'
                                : 'border-[#65A84F]/40 bg-[#F1F8EE] text-[#234F29] hover:bg-[#E1F1DB]'
                              : isDark
                              ? 'border-white/15 bg-white/5 text-[#C4D3C7] hover:bg-white/10'
                              : 'border-[#DDD8CC] bg-white text-[#4C5149] hover:bg-[#F5F1E7]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {(hasPhone || hasEmail) && (
                <div
                  className={`mt-3 pt-3 border-t flex flex-wrap gap-2 ${
                    isDark ? 'border-white/10' : 'border-[#E8E5DA]'
                  }`}
                >
                  {hasPhone && (
                    <a
                      href={`tel:${booking.customerPhone.replace(/\s+/g, '')}`}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-mono ltr-isolate transition-colors ${
                        isDark
                          ? 'border-white/12 bg-white/5 text-[#E8EFE9] hover:bg-white/10'
                          : 'border-[#E8E5DA] bg-[#F5F1E7] text-[#203D2A] hover:bg-[#EAE5D8]'
                      }`}
                    >
                      <Phone className="h-3.5 w-3.5 text-[#65A84F]" />
                      {booking.customerPhone}
                    </a>
                  )}
                  {hasEmail && (
                    <a
                      href={`mailto:${booking.customerEmail}`}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ltr-isolate transition-colors ${
                        isDark
                          ? 'border-white/12 bg-white/5 text-[#E8EFE9] hover:bg-white/10'
                          : 'border-[#E8E5DA] bg-[#F5F1E7] text-[#203D2A] hover:bg-[#EAE5D8]'
                      }`}
                    >
                      <Mail className="h-3.5 w-3.5 text-[#A8794F]" />
                      {booking.customerEmail}
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Group Participants Breakdown (NO operator display) */}
            {booking.participants && booking.participants.length > 0 && (
              <div className={`${cardClass} space-y-2.5`}>
                <div className="flex items-center justify-between">
                  <h3 className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>
                    {t('groupBooking.participantsHeading', {
                      count: booking.participants.length,
                      defaultValue: `${booking.participants.length} guests`,
                    })}
                  </h3>
                </div>
                <div className="space-y-2">
                  {booking.participants.map((p, idx) => (
                    <div
                      key={p.participantId}
                      className={`rounded-xl border p-2.5 text-xs flex items-start justify-between gap-2 ${
                        isDark
                          ? 'border-white/8 bg-[#121c15]'
                          : 'border-[#E8E5DA] bg-[#FAF8F2]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className={`font-semibold truncate ${headingText}`}>
                          {idx + 1}. {p.fullName}
                        </p>
                        <p className={mutedText}>{p.serviceNameSnapshot}</p>
                        {p.assignedResourceIds.length > 0 && (
                          <p className={`text-[11px] mt-0.5 font-mono ${mutedText}`}>
                            {p.assignedResourceIds.join(', ')}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                            isDark ? 'bg-white/10 text-[#C4D3C7]' : 'bg-[#E8E5DA]/75 text-[#4E534C]'
                          }`}
                        >
                          {p.participantStatus}
                        </span>
                        {!isLiveLocked && !isPendingRequest && p.participantStatus !== 'CHECKED_IN' && p.participantStatus !== 'COMPLETED' && (
                          <button
                            type="button"
                            onClick={() =>
                              checkInBooking({
                                bookingId: booking.id,
                                participantId: p.participantId,
                                actor: actorName,
                                role: actorRole,
                              })
                            }
                            className="text-[10px] font-semibold text-[#315B36] hover:underline cursor-pointer"
                          >
                            Check in
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Reschedule History */}
            {booking.rescheduleHistory && booking.rescheduleHistory.length > 0 && (
              <div className={`${cardClass} space-y-2`}>
                <div className="flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-[#A8794F]" />
                  <h3 className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>
                    {t('calWorkspace.rescheduleHistory', 'Reschedule history')} ({booking.rescheduleHistory.length})
                  </h3>
                </div>
                <div className="space-y-1.5">
                  {booking.rescheduleHistory
                    .slice()
                    .reverse()
                    .map((entry) => (
                      <div
                        key={entry.id}
                        className={`rounded-lg border px-2.5 py-2 text-[11px] space-y-0.5 ${
                          isDark ? 'border-white/8 bg-[#121c15]' : 'border-[#E8E5DA] bg-[#FAF8F2]'
                        }`}
                      >
                        <p className="font-mono ltr-isolate">
                          {entry.fromDate} {entry.fromStartTime}–{entry.fromEndTime}
                          {' → '}
                          <strong>
                            {entry.toDate} {entry.toStartTime}–{entry.toEndTime}
                          </strong>
                        </p>
                        <p className={mutedText}>
                          {entry.actor} · {entry.at}
                          {entry.reason ? ` · "${entry.reason}"` : ''}
                        </p>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Payment Summary (derived from immutable financialLedger integer santim) */}
            <div className={`${cardClass} space-y-3`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>
                  {t('calWorkspace.paymentSummary', 'Financial summary')}
                </h3>
                <Link
                  to={`/reception/payments?bookingId=${booking.id}`}
                  onClick={onClose}
                  className="text-[11px] font-semibold text-[#315B36] hover:underline"
                >
                  Record payment →
                </Link>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <p className={`text-[10px] ${mutedText}`}>{t('calWorkspace.totalLabel', 'Total')}</p>
                  <p className={`font-mono font-semibold tabular-nums ltr-isolate ${headingText}`}>
                    {financials.totalAmountMinor !== null
                      ? formatEtbFromMinor(financials.totalAmountMinor)
                      : booking.priceLabel}
                  </p>
                </div>
                <div>
                  <p className={`text-[10px] ${mutedText}`}>Verified paid</p>
                  <p className="font-mono font-semibold tabular-nums ltr-isolate text-[#315B36]">
                    {formatEtbFromMinor(financials.verifiedPaidMinor)}
                  </p>
                </div>
                <div>
                  <p className={`text-[10px] ${mutedText}`}>Outstanding</p>
                  <p className="font-mono font-semibold tabular-nums ltr-isolate text-[#A8794F]">
                    {financials.outstandingMinor !== null
                      ? formatEtbFromMinor(financials.outstandingMinor)
                      : 'TBD'}
                  </p>
                </div>
              </div>
              {bookingLedgerHistory.length > 0 && (
                <div className="pt-2 border-t border-[#EFECE3] space-y-1.5">
                  <p className={`text-[10px] uppercase tracking-wider ${mutedText}`}>
                    Verified payment history ({bookingLedgerHistory.length})
                  </p>
                  {bookingLedgerHistory.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between text-[11px] rounded-lg bg-[#FAF8F2] px-2.5 py-1.5"
                    >
                      <span className="truncate">
                        {entry.type} · {entry.paymentChannel}
                      </span>
                      <span className="font-mono font-semibold text-[#203D2A] tabular-nums shrink-0 ms-2">
                        {formatEtbFromMinor(entry.amountMinor)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Manual Customer Communication */}
            <CustomerCommunicationPanel
              booking={booking}
              actorName={actorName}
              actorRole={actorRole}
              isDark={isDark}
            />

            {/* Simple One-Click Bank SMS Confirmation */}
            {!isTerminal && isPendingRequest && !isLiveLocked && (
              <div
                className={`rounded-2xl border p-4 space-y-3 ${
                  isDark
                    ? 'border-[#65A84F]/45 bg-[#1b2b20]'
                    : 'border-[#65A84F]/45 bg-[#F2F8EF]'
                }`}
              >
                <div className="space-y-1">
                  <h3 className={`text-xs font-semibold uppercase tracking-wider ${headingText}`}>
                    Verify Bank SMS & Confirm
                  </h3>
                  <p className={`text-xs leading-relaxed ${mutedText}`}>
                    Once you receive the transfer SMS from your bank or Telebirr, click below to confirm the booking and automatically record the payment.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={confirmChannel}
                    onChange={(e) => setConfirmChannel(e.target.value)}
                    aria-label="Bank channel"
                    className={`rounded-xl border px-3 py-2 text-xs flex-1 ${
                      isDark
                        ? 'border-white/15 bg-[#121c15] text-[#F1F5F1]'
                        : 'border-[#D8D4C7] bg-white text-[#203D2A]'
                    }`}
                  >
                    <option value="CBE Bank Transfer">CBE Bank Transfer</option>
                    <option value="Telebirr Transfer">Telebirr Transfer</option>
                    <option value="Awash Bank Transfer">Awash Bank Transfer</option>
                    <option value="Cash at Reception">Cash at Reception</option>
                    <option value="Other Bank Transfer">Other Bank Transfer</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const res = confirmPendingBooking({
                        bookingId: booking.id,
                        actor: actorName,
                        role: actorRole,
                        paymentChannel: confirmChannel,
                      });
                      if (!res.ok) {
                        pushToast(
                          'Cannot confirm yet',
                          res.error || 'No free room/station for this time slot.',
                          'warning'
                        );
                      }
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#315B36] hover:bg-[#203D2A] px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer shrink-0"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Confirm Booking
                  </button>
                </div>
              </div>
            )}

            {/* Notes */}
            <div className={`${cardClass} space-y-2`}>
              <div className="flex items-center justify-between">
                <h3 className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>
                  {t('forms.notes', 'Notes')}
                </h3>
                {!isLiveLocked && !editingNotes && (
                  <button
                    type="button"
                    onClick={() => setEditingNotes(true)}
                    className="text-[11px] font-medium text-[#65A84F] hover:underline cursor-pointer"
                  >
                    {t('common.edit', 'Edit')}
                  </button>
                )}
              </div>
              {editingNotes ? (
                <div className="space-y-2">
                  <textarea
                    rows={2}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    className={`w-full rounded-xl border px-3 py-2 text-xs ${
                      isDark
                        ? 'border-white/14 bg-[#121c15] text-[#F1F5F1]'
                        : 'border-[#E8E5DA] bg-white text-[#292E29]'
                    }`}
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingNotes(false)}
                      className={`rounded-lg px-2.5 py-1 text-xs ${mutedText} cursor-pointer`}
                    >
                      {t('common.cancel', 'Cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveNotes}
                      className="rounded-lg bg-[#315B36] px-3 py-1 text-xs font-medium text-white cursor-pointer"
                    >
                      {t('common.save', 'Save')}
                    </button>
                  </div>
                </div>
              ) : (
                <p className={`text-xs ${booking.notes ? '' : mutedText}`}>
                  {booking.notes || t('calWorkspace.noNotes', 'No receptionist notes yet.')}
                </p>
              )}
            </div>

            {/* Cash Payment Panel */}
            {showCashPanel && (
              <div className={`${cardClass} space-y-3 border-[#D5AA55]/50`}>
                <div className="flex items-center justify-between">
                  <h3 className={`text-xs font-semibold ${headingText}`}>
                    {t('calWorkspace.recordCashTitle', 'Record cash payment')}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowCashPanel(false)}
                    className={`text-xs ${mutedText} cursor-pointer`}
                  >
                    {t('common.close', 'Close')}
                  </button>
                </div>
                <div className="flex gap-2">
                  {(['Paid', 'Partially Paid'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setCashMode(mode)}
                      className={`flex-1 rounded-xl border py-2 text-xs font-medium cursor-pointer ${
                        cashMode === mode
                          ? 'border-[#315B36] bg-[#315B36] text-white'
                          : isDark
                          ? 'border-white/12 text-[#C4D3C7]'
                          : 'border-[#E8E5DA] bg-[#FAF8F2] text-[#292E29]'
                      }`}
                    >
                      {t(`statuses.${mode}`, mode)}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleRecordCash}
                  className="w-full rounded-xl bg-[#C9A66B] py-2 text-xs font-semibold text-[#203D2A] hover:bg-[#D5AA55] transition-colors cursor-pointer"
                >
                  {t('calWorkspace.saveCashRecord', 'Save cash payment record')}
                </button>
              </div>
            )}

            {/* Cancel confirmation */}
            {showCancelConfirm && (
              <div className="rounded-2xl border border-[#C6655A]/50 bg-[#F5E8E8] p-4 space-y-3">
                <p className="text-xs font-semibold text-[#7D2A2A]">
                  {t(
                    'calWorkspace.confirmCancelPrompt',
                    'Confirm cancelling this appointment? This releases the room/station capacity and logs an audit entry.'
                  )}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => canAct('Cancelled')}
                    className="flex-1 rounded-xl bg-[#8C2F26] py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    {t('calWorkspace.confirmCancelBtn', 'Yes, cancel booking')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCancelConfirm(false)}
                    className="rounded-xl border border-[#D8D4C7] bg-white px-4 py-2 text-xs font-medium text-[#292E29] cursor-pointer"
                  >
                    {t('common.back', 'Keep')}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Action Footer */}
          <div
            className={`shrink-0 border-t p-4 space-y-2.5 ${
              isDark ? 'border-white/10 bg-[#0d1510]' : 'border-[#E8E5DA] bg-[#F5F1E7]/70'
            }`}
          >
            {!isTerminal && (
              <div className="grid grid-cols-2 gap-2">
                {isPendingRequest ? (
                  <button
                    type="button"
                    onClick={() => {
                      const res = confirmPendingBooking({
                        bookingId: booking.id,
                        actor: actorName,
                        role: actorRole,
                        paymentChannel: confirmChannel,
                      });
                      if (!res.ok) {
                        pushToast('Cannot confirm yet', res.error || 'No free room/station for this time slot.', 'warning');
                      }
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#315B36] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#203D2A] transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirm Booking
                  </button>
                ) : (
                  (booking.bookingStatus === 'Confirmed' ||
                    booking.bookingStatus === 'Awaiting Deposit' ||
                    booking.bookingStatus === 'Draft') && (
                    <button
                      type="button"
                      onClick={() =>
                        checkInBooking({
                          bookingId: booking.id,
                          actor: actorName,
                          role: actorRole,
                        })
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#315B36] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#203D2A] transition-colors cursor-pointer"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      {t('receptionist.checkIn', 'Check in group')}
                    </button>
                  )
                )}
                {booking.bookingStatus === 'Checked In' && (
                  <button
                    type="button"
                    onClick={() => canAct('In Service')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#315B36] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#203D2A] transition-colors cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {t('calWorkspace.startService', 'Start service')}
                  </button>
                )}
                {(booking.bookingStatus === 'In Service' ||
                  booking.bookingStatus === 'Checked In') && (
                  <button
                    type="button"
                    onClick={() => canAct('Completed')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#65A84F] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#4f8d3c] transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {t('calWorkspace.markCompleted', 'Complete')}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (isLiveLocked) {
                      pushToast(
                        t('calWorkspace.liveActionGuardTitle', 'Server action required'),
                        t('calWorkspace.liveRescheduleNote', 'Live rescheduling requires a backend endpoint.'),
                        'warning'
                      );
                      return;
                    }
                    setShowRescheduleModal(true);
                    setShowCashPanel(false);
                    setShowCancelConfirm(false);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    isDark
                      ? 'border-white/14 bg-white/6 text-[#E8EFE9] hover:bg-white/12'
                      : 'border-[#D8D4C7] bg-white text-[#203D2A] hover:bg-[#FAF8F2]'
                  }`}
                >
                  <CalendarClock className="h-3.5 w-3.5 text-[#A8794F]" />
                  {t('calWorkspace.reschedule', 'Reschedule')}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowCashPanel((v) => !v);
                    setShowCancelConfirm(false);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    isDark
                      ? 'border-[#D5AA55]/40 bg-[#D5AA55]/12 text-[#F3D89A] hover:bg-[#D5AA55]/20'
                      : 'border-[#D5AA55]/50 bg-[#F8F0DD] text-[#6B4F19] hover:bg-[#F2E4C4]'
                  }`}
                >
                  <Banknote className="h-3.5 w-3.5" />
                  {t('calWorkspace.recordCash', 'Record cash')}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {!isTerminal ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCancelConfirm(true);
                      setShowCashPanel(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#8C2F26] hover:bg-[#C6655A]/12 cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    {t('common.cancel', 'Cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => canAct('No-show')}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                      isDark ? 'text-[#A6B3A8] hover:bg-white/8' : 'text-[#605950] hover:bg-[#E8E5DA]/70'
                    }`}
                  >
                    {t('statuses.No-show', 'No-show')}
                  </button>
                </div>
              ) : (
                <span />
              )}

              <Link
                to="/reception/bookings"
                onClick={onClose}
                className={`inline-flex items-center gap-1 text-xs font-medium hover:underline ${
                  isDark ? 'text-[#7DC266]' : 'text-[#315B36]'
                }`}
              >
                {t('calWorkspace.openBookingsList', 'All bookings')}
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </aside>
      </div>

      {/* Dedicated 24/7 Reschedule Modal */}
      <RescheduleModal
        booking={booking}
        open={showRescheduleModal}
        onClose={() => setShowRescheduleModal(false)}
        actor={actorName}
        role={actorRole}
      />
    </>
  );
};
