import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Mail,
  Phone,
  Play,
  ShieldAlert,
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
import { TimePicker24h } from '@/src/components/forms/TimePicker24h';
import {
  getBookingDurationMinutes,
  getBookingParticipantCount,
  getCategoryPalette,
  type BookingConflict,
} from '@/src/services/bookings/calendarEngine';
import {
  checkGroupSlotAvailability,
  DEFAULT_GROUP_BOOKING_CONFIG,
  type ParticipantDraft,
} from '@/src/services/bookings/groupBooking';
import { addMinutesToTime24, formatTimeRange24 } from '@/src/utils/timeFormat';

interface AppointmentDetailSheetProps {
  booking: BookingRecord | null;
  onClose: () => void;
  allBookings: BookingRecord[];
  conflicts: BookingConflict[];
  services: SpaService[];
  staff: StaffMember[];
  resources: SpaResource[];
  isDark: boolean;
  dataSource: 'live' | 'preview';
}

export const AppointmentDetailSheet: React.FC<AppointmentDetailSheetProps> = ({
  booking,
  onClose,
  allBookings,
  conflicts,
  services,
  staff,
  resources,
  isDark,
  dataSource,
}) => {
  const { t } = useTranslation();
  const {
    updateBookingStatus,
    rescheduleBooking,
    updateBookingPaymentStatus,
    updateBookingNotes,
    pushToast,
  } = useAura();
  const { identity, effectiveRole } = useAuth();

  const [showReschedule, setShowReschedule] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [suggestedSlots, setSuggestedSlots] = useState<string[]>([]);

  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showCashPanel, setShowCashPanel] = useState(false);
  const [cashMode, setCashMode] = useState<'Paid' | 'Partially Paid'>('Paid');
  const [notesDraft, setNotesDraft] = useState('');
  const [editingNotes, setEditingNotes] = useState(false);

  useEffect(() => {
    if (!booking) return;
    setRescheduleDate(booking.date);
    setRescheduleTime(booking.startTime);
    setRescheduleError(null);
    setSuggestedSlots([]);
    setShowReschedule(false);
    setShowCancelConfirm(false);
    setShowCashPanel(false);
    setNotesDraft(booking.notes ?? '');
    setEditingNotes(false);
  }, [booking]);

  if (!booking) return null;

  const actorName = identity?.displayName || 'Sample Reception Lead';
  const actorRole = effectiveRole || 'Receptionist';
  const palette = getCategoryPalette(booking.serviceId, services, isDark);
  const participantCount = getBookingParticipantCount(booking);
  const durationMin = getBookingDurationMinutes(booking);
  const isLiveLocked = dataSource === 'live';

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

  const handleValidateAndReschedule = () => {
    if (isLiveLocked) {
      pushToast(
        t('calWorkspace.liveActionGuardTitle', 'Server action required'),
        t(
          'calWorkspace.liveRescheduleNote',
          'Drag-and-drop and live rescheduling require a backend callable. Open Bookings for record review.'
        ),
        'warning'
      );
      return;
    }

    const drafts: ParticipantDraft[] =
      booking.participants && booking.participants.length > 0
        ? booking.participants.map((p) => ({
            participantId: p.participantId,
            fullName: p.fullName,
            phone: p.phone,
            serviceId: p.serviceId,
          }))
        : [
            {
              participantId: 'p-1',
              fullName: booking.customerName,
              phone: booking.customerPhone,
              serviceId: booking.serviceId,
            },
          ];

    // Exclude the appointment itself so rescheduling adjacent times never self-conflicts
    const otherBookings = allBookings.filter((b) => b.id !== booking.id);
    const check = checkGroupSlotAvailability({
      date: rescheduleDate,
      startTime: rescheduleTime,
      participants: drafts,
      services,
      resources,
      staff,
      existingBookings: otherBookings,
      config: DEFAULT_GROUP_BOOKING_CONFIG,
    });

    if (!check.available) {
      setRescheduleError(
        check.reason ?? t('groupBooking.slotUnavailable', 'Selected slot is unavailable.')
      );
      setSuggestedSlots(check.suggestedSlots);
      return;
    }

    const nextEnd = addMinutesToTime24(rescheduleTime, durationMin);
    rescheduleBooking(booking.id, rescheduleDate, rescheduleTime, nextEnd, actorName, actorRole);
    setRescheduleError(null);
    setSuggestedSlots([]);
    setShowReschedule(false);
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

  const isTerminal =
    booking.bookingStatus === 'Completed' ||
    booking.bookingStatus === 'Cancelled' ||
    booking.bookingStatus === 'No-show' ||
    booking.bookingStatus === 'Expired';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/45 backdrop-blur-[2px]">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={booking.customerName}
        className={`relative w-full sm:max-w-lg max-h-[90vh] sm:max-h-full overflow-y-auto rounded-t-3xl sm:rounded-none border-t sm:border-t-0 sm:border-s shadow-2xl flex flex-col text-start ${shellClass}`}
      >
        {/* Accent Top Bar */}
        <div className={`h-1.5 w-full shrink-0 ${palette.accentClass}`} />

        {/* Mobile handle */}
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
                {booking.source}
              </span>
              {participantCount > 1 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#65A84F]/18 px-1.5 py-0.5 text-[10px] font-semibold text-[#65A84F]">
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
          {/* Demo / Live honesty pill */}
          {dataSource === 'preview' ? (
            <div className="flex items-center gap-2 rounded-xl border border-[#D5AA55]/40 bg-[#D5AA55]/12 px-3 py-2 text-[11px] text-[#74551B]">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>
                {t(
                  'calWorkspace.previewActionNotice',
                  'Demo Preview mode — edits update session state only and log demo audit entries.'
                )}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-[#65A84F]/40 bg-[#65A84F]/12 px-3 py-2 text-[11px] text-[#203D2A]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#315B36]" />
              <span>{t('calWorkspace.liveReadOnlyNotice', 'Live Firebase record (Africa/Addis_Ababa · 24H).')}</span>
            </div>
          )}

          {/* Status badges */}
          <div className="flex flex-wrap items-center gap-2">
            <BookingStatusBadge status={booking.bookingStatus} />
            <PaymentStatusBadge status={booking.paymentStatus} />
          </div>

          {/* Conflict Warnings */}
          {conflicts.length > 0 && (
            <div className="rounded-2xl border border-[#C6655A]/45 bg-[#C6655A]/10 p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#8C2F26]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {t('calWorkspace.conflictHeading', 'Scheduling alerts')}
              </div>
              {conflicts.map((c, idx) => (
                <p key={`${c.type}-${idx}`} className="text-xs text-[#7D2A2A]">
                  {c.message}
                </p>
              ))}
            </div>
          )}

          {/* Timing & Assignment Summary */}
          <div className={cardClass}>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className={`text-[10px] uppercase tracking-wider ${mutedText}`}>
                  {t('forms.date', 'Date')}
                </p>
                <p className={`mt-0.5 font-mono font-semibold tabular-nums ltr-isolate ${headingText}`}>
                  {booking.date}
                </p>
              </div>
              <div>
                <p className={`text-[10px] uppercase tracking-wider ${mutedText}`}>
                  {t('calWorkspace.timeRange', 'Time (24H)')}
                </p>
                <p className={`mt-0.5 font-mono font-semibold tabular-nums ltr-isolate ${headingText}`}>
                  {formatTimeRange24(booking.startTime, booking.endTime)} ({durationMin}m)
                </p>
              </div>
              <div>
                <p className={`text-[10px] uppercase tracking-wider ${mutedText}`}>
                  {t('calWorkspace.assignedStaff', 'Operator')}
                </p>
                <p className={`mt-0.5 font-medium ${headingText}`}>{booking.assignedStaffName}</p>
              </div>
              <div>
                <p className={`text-[10px] uppercase tracking-wider ${mutedText}`}>
                  {t('calWorkspace.assignedResource', 'Room / resource')}
                </p>
                <p className={`mt-0.5 font-medium ${headingText}`}>{booking.resourceName}</p>
              </div>
            </div>

            {/* Contact links */}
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

          {/* Group Participants Breakdown */}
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
                      <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                        {p.assignedOperatorName ?? t('calWorkspace.unassigned', 'Unassigned')}
                        {p.assignedResourceIds.length > 0
                          ? ` · ${p.assignedResourceIds.join(', ')}`
                          : ''}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                        isDark ? 'bg-white/10 text-[#C4D3C7]' : 'bg-[#E8E5DA]/75 text-[#4E534C]'
                      }`}
                    >
                      {p.participantStatus}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Payment Summary */}
          <div className={`${cardClass} space-y-2.5`}>
            <h3 className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>
              {t('calWorkspace.paymentSummary', 'Payment summary')}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div>
                <p className={`text-[10px] ${mutedText}`}>{t('calWorkspace.totalLabel', 'Total')}</p>
                <p className={`font-mono font-semibold tabular-nums ltr-isolate ${headingText}`}>
                  {booking.priceLabel}
                </p>
              </div>
              <div>
                <p className={`text-[10px] ${mutedText}`}>{t('calWorkspace.depositLabel', 'Deposit')}</p>
                <p className={`font-mono font-semibold tabular-nums ltr-isolate ${headingText}`}>
                  {booking.depositLabel}
                </p>
              </div>
              <div>
                <p className={`text-[10px] ${mutedText}`}>{t('calWorkspace.paidLabel', 'Paid')}</p>
                <p className={`font-mono font-semibold tabular-nums ltr-isolate ${headingText}`}>
                  {booking.paidLabel}
                </p>
              </div>
              <div>
                <p className={`text-[10px] ${mutedText}`}>{t('calWorkspace.remainingLabel', 'Remaining')}</p>
                <p className={`font-mono font-semibold tabular-nums ltr-isolate ${headingText}`}>
                  {booking.remainingLabel}
                </p>
              </div>
            </div>
          </div>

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

          {/* Inline Reschedule Panel */}
          {showReschedule && (
            <div className={`${cardClass} space-y-3 border-[#65A84F]/45`}>
              <div className="flex items-center justify-between">
                <h3 className={`text-xs font-semibold ${headingText}`}>
                  {t('calWorkspace.rescheduleTitle', 'Reschedule appointment (validated)')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowReschedule(false)}
                  className={`text-xs ${mutedText} cursor-pointer`}
                >
                  {t('common.close', 'Close')}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 text-start">
                  <span className={`text-[11px] font-medium ${mutedText}`}>
                    {t('forms.date', 'Date')}
                  </span>
                  <input
                    type="date"
                    dir="ltr"
                    value={rescheduleDate}
                    onChange={(e) => {
                      setRescheduleDate(e.target.value);
                      setRescheduleError(null);
                    }}
                    className={`w-full rounded-xl border px-3 py-2 text-xs font-mono ${
                      isDark
                        ? 'border-white/14 bg-[#121c15] text-[#F1F5F1]'
                        : 'border-[#E8E5DA] bg-white text-[#292E29]'
                    }`}
                  />
                </label>
                <TimePicker24h
                  id="reschedule-time-24"
                  label={t('forms.startTime', 'Start time')}
                  value={rescheduleTime}
                  onChange={(v) => {
                    setRescheduleTime(v);
                    setRescheduleError(null);
                  }}
                />
              </div>
              {rescheduleError && (
                <div className="rounded-xl border border-[#C6655A]/45 bg-[#C6655A]/12 p-2.5 text-xs text-[#8C2F26] space-y-2">
                  <p>{rescheduleError}</p>
                  {suggestedSlots.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {suggestedSlots.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => {
                            setRescheduleTime(slot);
                            setRescheduleError(null);
                          }}
                          className="rounded-md border border-[#315B36]/40 bg-white px-2 py-0.5 font-mono text-[11px] text-[#203D2A] cursor-pointer ltr-isolate"
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={handleValidateAndReschedule}
                className="w-full rounded-xl bg-[#315B36] py-2.5 text-xs font-semibold text-white hover:bg-[#203D2A] transition-colors cursor-pointer"
              >
                {t('calWorkspace.confirmReschedule', 'Check slot & reschedule')}
              </button>
            </div>
          )}

          {/* Cash Payment Panel */}
          {showCashPanel && (
            <div className={`${cardClass} space-y-3 border-[#D5AA55]/50`}>
              <div className="flex items-center justify-between">
                <h3 className={`text-xs font-semibold ${headingText}`}>
                  {t('calWorkspace.recordCashTitle', 'Record cash payment (Demo)')}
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
                  'Confirm cancelling this appointment? This updates the status and logs an audit entry.'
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
              {(booking.bookingStatus === 'Confirmed' ||
                booking.bookingStatus === 'Awaiting Deposit' ||
                booking.bookingStatus === 'Draft') && (
                <button
                  type="button"
                  onClick={() => canAct('Checked In')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#315B36] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#203D2A] transition-colors cursor-pointer"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  {t('receptionist.checkIn', 'Check in')}
                </button>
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
                  setShowReschedule((v) => !v);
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
                  setShowReschedule(false);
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
                    setShowReschedule(false);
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
              {t('calWorkspace.openBookingsList', 'Full bookings list')}
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </aside>
    </div>
  );
};
