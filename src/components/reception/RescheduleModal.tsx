import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAura } from '@/src/app/providers/AuraProvider';
import {
  allocateGroupCapacity,
  computeServiceAvailabilityAt,
  findAvailableSlotsForDate,
  suggestAlternativeSlots,
} from '@/src/services/bookings/capacityEngine';
import {
  buildTelegramContactUrl,
  buildWhatsAppClickToChatUrl,
  normalizeLocale,
  renderMessageTemplate,
} from '@/src/services/business/businessConfig';
import { WhatsAppIcon } from '@/src/components/common/BrandIcons';
import {
  addDaysToIsoDate,
  formatBookingIntervalLabel,
  getTodayIso,
} from '@/src/utils/timeFormat';
import type { BookingRecord } from '@/src/types';
import { useTranslation } from 'react-i18next';

export interface RescheduleModalProps {
  booking: BookingRecord | null;
  open: boolean;
  onClose: () => void;
  actor?: string;
  role?: string;
  onRescheduled?: (updated: {
    date: string;
    startTime: string;
    endTime: string;
    endDate?: string;
    unitLabel?: string;
  }) => void;
}

export const RescheduleModal: React.FC<RescheduleModalProps> = ({
  booking,
  open,
  onClose,
  actor = 'Reception Lead',
  role = 'Receptionist',
  onRescheduled,
}) => {
  const {
    services,
    serviceCapacities,
    bookings,
    businessProfile,
    messageTemplates,
    rescheduleBooking,
    recordCommunicationLog,
    pushToast,
  } = useAura();
  const { i18n } = useTranslation();

  const [step, setStep] = useState<'select' | 'confirm' | 'done'>('select');
  const [targetDate, setTargetDate] = useState<string>(booking?.date || getTodayIso());
  const [selectedTime, setSelectedTime] = useState<string>(booking?.startTime || '12:00');
  const [slotStep, setSlotStep] = useState<30 | 60>(30);
  const [reason, setReason] = useState<string>('');
  const [validationError, setValidationError] = useState<string>('');
  const [completedInfo, setCompletedInfo] = useState<{
    date: string;
    startTime: string;
    endTime: string;
    endDate?: string;
    unitLabel?: string;
  } | null>(null);

  React.useEffect(() => {
    if (open && booking) {
      setStep('select');
      setTargetDate(booking.date);
      setSelectedTime(booking.startTime);
      setReason('');
      setValidationError('');
      setCompletedInfo(null);
    }
  }, [open, booking?.id]);

  const requestedUnits = useMemo(() => {
    if (!booking) return 1;
    if (booking.isGroupBooking && booking.participants && booking.participants.length > 0) {
      return booking.participants.filter(
        (p) => p.participantStatus !== 'CANCELLED' && p.participantStatus !== 'NO_SHOW'
      ).length || 1;
    }
    return Math.max(1, booking.participantCount ?? 1);
  }, [booking]);

  const durationMinutes = useMemo(() => {
    if (!booking) return 60;
    const svc = services.find((s) => s.id === booking.serviceId);
    if (svc?.durationMinutes && svc.durationMinutes > 0) return svc.durationMinutes;
    // Derive from existing booking times
    const [sh, sm] = booking.startTime.split(':').map(Number);
    const [eh, em] = booking.endTime.split(':').map(Number);
    let diff = eh * 60 + em - (sh * 60 + sm);
    if (diff <= 0) diff += 1440;
    return Math.max(15, diff || 60);
  }, [booking, services]);

  const daySlots = useMemo(() => {
    if (!booking) return [];
    return findAvailableSlotsForDate({
      serviceId: booking.serviceId,
      date: targetDate,
      requestedUnits,
      durationMinutes,
      stepMinutes: slotStep,
      bookings,
      capacities: serviceCapacities,
      services,
      openingHours: businessProfile.openingHours,
      excludeBookingId: booking.id,
    });
  }, [
    booking,
    targetDate,
    requestedUnits,
    durationMinutes,
    slotStep,
    bookings,
    serviceCapacities,
    services,
    businessProfile.openingHours,
  ]);

  const suggestions = useMemo(() => {
    if (!booking) return null;
    return suggestAlternativeSlots({
      serviceId: booking.serviceId,
      targetDate,
      preferredTime: selectedTime,
      requestedUnits,
      durationMinutes,
      stepMinutes: 30,
      bookings,
      capacities: serviceCapacities,
      services,
      openingHours: businessProfile.openingHours,
      excludeBookingId: booking.id,
    });
  }, [
    booking,
    targetDate,
    selectedTime,
    requestedUnits,
    durationMinutes,
    bookings,
    serviceCapacities,
    services,
    businessProfile.openingHours,
  ]);

  const selectedAvailability = useMemo(() => {
    if (!booking) return null;
    return computeServiceAvailabilityAt({
      serviceId: booking.serviceId,
      date: targetDate,
      startTime: selectedTime,
      durationMinutes,
      bookings,
      capacities: serviceCapacities,
      services,
      excludeBookingId: booking.id,
    });
  }, [booking, targetDate, selectedTime, durationMinutes, bookings, serviceCapacities, services]);

  if (!open || !booking) return null;

  const currentInterval = formatBookingIntervalLabel(
    booking.date,
    booking.startTime,
    booking.endTime,
    booking.endDate
  );

  const allocationPreview = () => {
    const reqItems =
      booking.isGroupBooking && booking.participants && booking.participants.length > 0
        ? booking.participants
            .filter((p) => p.participantStatus !== 'CANCELLED' && p.participantStatus !== 'NO_SHOW')
            .map((p) => ({
              participantId: p.participantId,
              serviceId: p.serviceId,
              durationMinutes,
            }))
        : [
            {
              participantId: 'primary',
              serviceId: booking.serviceId,
              durationMinutes,
            },
          ];
    return allocateGroupCapacity({
      date: targetDate,
      startTime: selectedTime,
      items: reqItems,
      bookings,
      capacities: serviceCapacities,
      services,
      openingHours: businessProfile.openingHours,
      excludeBookingId: booking.id,
    });
  };

  const handleProceedToConfirm = () => {
    setValidationError('');
    const result = allocationPreview();
    if (!result.success) {
      setValidationError(result.error || 'Selected time slot is no longer available.');
      return;
    }
    setStep('confirm');
  };

  const handleConfirmReschedule = () => {
    setValidationError('');
    // Atomic re-validation against latest bookings excluding self
    const result = allocationPreview();
    if (!result.success) {
      setValidationError(result.error || 'Conflict detected while saving. Please select another slot.');
      setStep('select');
      return;
    }

    const first = result.assignments[0];
    const unitLabel = result.assignments.map((a) => a.unitLabel).join(', ');
    const unitIds = result.assignments.map((a) => a.unitId);

    rescheduleBooking(
      booking.id,
      targetDate,
      selectedTime,
      first.endTime,
      actor,
      role,
      {
        nextEndDate: first.endDate,
        nextUnitIds: unitIds,
        nextUnitLabel: unitLabel,
        reason,
      }
    );

    const donePayload = {
      date: targetDate,
      startTime: selectedTime,
      endTime: first.endTime,
      endDate: first.endDate > targetDate ? first.endDate : undefined,
      unitLabel,
    };
    setCompletedInfo(donePayload);
    setStep('done');
    onRescheduled?.(donePayload);
  };

  const activeLocale = normalizeLocale(i18n.language);
  const updatedMessage = completedInfo
    ? renderMessageTemplate(messageTemplates[activeLocale].reschedule_updated, {
        customerName: booking.customerName,
        reference: booking.reference,
        serviceName: booking.serviceName,
        guests: requestedUnits,
        date: completedInfo.date,
        startTime: completedInfo.startTime,
        endTime: completedInfo.endTime + (completedInfo.endDate ? ` (+1d ${completedInfo.endDate})` : ''),
        totalAmount: booking.priceLabel,
        depositAmount: booking.depositLabel,
        remainingBalance: booking.remainingLabel,
        paymentInstructions: '',
        location: businessProfile.locationLabel,
        mapsUrl: businessProfile.googleMapsUrl,
      })
    : '';

  const waUrl = buildWhatsAppClickToChatUrl(booking.customerPhone, updatedMessage);
  const tgUrl = buildTelegramContactUrl(undefined);

  const handleCopyUpdatedMessage = async () => {
    try {
      await navigator.clipboard.writeText(updatedMessage);
      recordCommunicationLog({
        bookingId: booking.id,
        channel: 'copy',
        templateKey: 'reschedule_updated',
        messagePreview: updatedMessage.slice(0, 140),
        recordedBy: actor,
        recordedByRole: role,
        deliveryNote: 'Copied updated reschedule message manually — send via WhatsApp/Telegram.',
      });
      pushToast('Message copied', 'Paste into WhatsApp or Telegram to notify the guest.', 'success');
    } catch {
      pushToast('Copy failed', 'Select and copy the message text manually.', 'warning');
    }
  };

  const today = getTodayIso();
  const tomorrow = addDaysToIsoDate(today, 1);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reschedule-modal-title"
    >
      <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#FCFBF7] border border-[#DDD7C7] shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 sm:px-6 py-4 bg-[#FCFBF7]/95 backdrop-blur border-b border-[#EAE6DA]">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#E9F3E5] text-[#234F29] flex items-center justify-center">
              <CalendarClock className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 id="reschedule-modal-title" className="text-base font-semibold text-[#203D2A]">
                Reschedule Booking
              </h2>
              <p className="text-xs text-[#777B73] tabular-nums ltr-isolate">
                {booking.reference} · {booking.customerName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reschedule modal"
            className="p-2 rounded-xl text-[#777B73] hover:text-[#203D2A] hover:bg-[#EFECE3] cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Current booking summary */}
          <div className="rounded-2xl bg-[#F4F1E8] border border-[#E5E0D3] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <p className="text-[#777B73] uppercase tracking-wider text-[10px] font-semibold">Current Date & Time</p>
              <p className="mt-1 font-semibold text-[#203D2A] tabular-nums ltr-isolate">
                {booking.date} · {currentInterval}
              </p>
            </div>
            <div>
              <p className="text-[#777B73] uppercase tracking-wider text-[10px] font-semibold">Service & Guests</p>
              <p className="mt-1 font-semibold text-[#203D2A]">
                {booking.serviceName} · {requestedUnits} {requestedUnits === 1 ? 'guest' : 'guests'}
              </p>
            </div>
            <div>
              <p className="text-[#777B73] uppercase tracking-wider text-[10px] font-semibold">Current Room / Station</p>
              <p className="mt-1 font-semibold text-[#203D2A]">
                {booking.capacityUnitLabel || booking.resourceName || 'Unassigned'}
              </p>
            </div>
          </div>

          {validationError && (
            <div className="rounded-xl bg-[#FDF2F2] border border-[#D16969]/50 px-4 py-3 flex items-start gap-2.5 text-xs text-[#8B2323]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}

          {step === 'select' && (
            <>
              {/* Date selection */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#203D2A] uppercase tracking-wider">
                    1. Select New Date
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTargetDate(today)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                        targetDate === today ? 'bg-[#203D2A] text-white' : 'bg-[#F0EDE4] text-[#4C5149]'
                      }`}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => setTargetDate(tomorrow)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                        targetDate === tomorrow ? 'bg-[#203D2A] text-white' : 'bg-[#F0EDE4] text-[#4C5149]'
                      }`}
                    >
                      Tomorrow
                    </button>
                    <input
                      type="date"
                      value={targetDate}
                      onChange={(e) => setTargetDate(e.target.value)}
                      className="h-8 rounded-lg border border-[#D8D3C6] bg-white px-2.5 text-xs font-medium text-[#203D2A] tabular-nums ltr-isolate"
                    />
                  </div>
                </div>
              </div>

              {/* Smart alternative suggestions */}
              {suggestions && (suggestions.nextAvailable || suggestions.earlierSameDay.length > 0 || suggestions.laterSameDay.length > 0 || suggestions.otherDates.length > 0) && (
                <div className="rounded-2xl bg-white border border-[#E5E0D3] p-3.5 space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B4F19]">
                    Quick Available Suggestions
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestions.nextAvailable && (
                      <button
                        type="button"
                        onClick={() => {
                          setTargetDate(suggestions.nextAvailable!.date);
                          setSelectedTime(suggestions.nextAvailable!.startTime);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#E9F3E5] text-[#234F29] border border-[#65A84F]/40 text-xs font-medium hover:bg-[#DCEBD6] cursor-pointer tabular-nums ltr-isolate"
                      >
                        Next: {suggestions.nextAvailable.date === targetDate ? '' : `${suggestions.nextAvailable.date} `}
                        {suggestions.nextAvailable.startTime} ({suggestions.nextAvailable.availableUnits} free)
                      </button>
                    )}
                    {suggestions.earlierSameDay.slice(0, 2).map((s) => (
                      <button
                        key={`early-${s.startTime}`}
                        type="button"
                        onClick={() => setSelectedTime(s.startTime)}
                        className="px-2.5 py-1 rounded-lg bg-[#F5F2EA] text-[#203D2A] text-xs font-medium hover:bg-[#E9E4D8] cursor-pointer tabular-nums ltr-isolate"
                      >
                        Earlier: {s.startTime}
                      </button>
                    ))}
                    {suggestions.laterSameDay.slice(0, 2).map((s) => (
                      <button
                        key={`late-${s.startTime}`}
                        type="button"
                        onClick={() => setSelectedTime(s.startTime)}
                        className="px-2.5 py-1 rounded-lg bg-[#F5F2EA] text-[#203D2A] text-xs font-medium hover:bg-[#E9E4D8] cursor-pointer tabular-nums ltr-isolate"
                      >
                        Later: {s.startTime}
                      </button>
                    ))}
                    {suggestions.otherDates.slice(0, 2).map((s) => (
                      <button
                        key={`other-${s.date}-${s.startTime}`}
                        type="button"
                        onClick={() => {
                          setTargetDate(s.date);
                          setSelectedTime(s.startTime);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#FBF3DA] text-[#6B4F19] border border-[#D5AA55]/45 text-xs font-medium hover:bg-[#F5E8C3] cursor-pointer tabular-nums ltr-isolate"
                      >
                        {s.date}: {s.startTime}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Full 24-hour slot grid */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#203D2A] uppercase tracking-wider">
                    2. Choose New 24-Hour Time ({targetDate})
                  </label>
                  <div className="flex items-center gap-1 rounded-lg bg-[#EFECE3] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSlotStep(30)}
                      className={`px-2 py-0.5 rounded-md font-medium cursor-pointer ${
                        slotStep === 30 ? 'bg-white text-[#203D2A] shadow-sm' : 'text-[#6A6E66]'
                      }`}
                    >
                      30m
                    </button>
                    <button
                      type="button"
                      onClick={() => setSlotStep(60)}
                      className={`px-2 py-0.5 rounded-md font-medium cursor-pointer ${
                        slotStep === 60 ? 'bg-white text-[#203D2A] shadow-sm' : 'text-[#6A6E66]'
                      }`}
                    >
                      60m
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-1.5 max-h-60 overflow-y-auto p-1 rounded-2xl bg-white border border-[#E5E0D3]">
                  {daySlots.map((slot) => {
                    const isSelected = selectedTime === slot.startTime;
                    const disabled = !slot.canFitRequestedGuests;
                    return (
                      <button
                        key={slot.startTime}
                        type="button"
                        disabled={disabled}
                        onClick={() => setSelectedTime(slot.startTime)}
                        className={`rounded-xl px-2 py-2 text-center border transition-all tabular-nums ltr-isolate ${
                          isSelected
                            ? 'bg-[#203D2A] border-[#203D2A] text-white font-semibold cursor-pointer'
                            : disabled
                              ? 'bg-[#F5F4F0] border-[#E8E5DC] text-[#A4A7A0] cursor-not-allowed'
                              : slot.status === 'limited'
                                ? 'bg-[#FEF7E6] border-[#D5AA55]/50 text-[#6B4F19] hover:border-[#C99B3B] cursor-pointer'
                                : 'bg-[#F1F8EE] border-[#65A84F]/35 text-[#234F29] hover:border-[#4E9638] cursor-pointer'
                        }`}
                      >
                        <div className="text-xs font-semibold leading-none">{slot.startTime}</div>
                        <div className="text-[10px] opacity-85 mt-1 leading-none">
                          {slot.availableUnits}/{slot.totalUnits} free
                          {slot.crossesMidnight ? ' · +1d' : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected interval live capacity readout */}
              {selectedAvailability && (
                <div className="rounded-2xl bg-white border border-[#E5E0D3] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#203D2A] tabular-nums ltr-isolate">
                      Selected: {targetDate} · {selectedAvailability.startTime}–{selectedAvailability.endTime}
                      {selectedAvailability.crossesMidnight ? ` (+1d ${selectedAvailability.endDate})` : ''}
                    </p>
                    <p className="text-xs text-[#777B73] mt-0.5 tabular-nums ltr-isolate">
                      {selectedAvailability.availableUnits} / {selectedAvailability.activeUnits} room/station unit(s) available
                      {' '}· Free unit(s): {selectedAvailability.unitStatuses.filter((u) => u.state === 'free').map((u) => u.unitLabel).slice(0, 3).join(', ') || 'None'}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full border ${
                      selectedAvailability.availableUnits >= requestedUnits
                        ? 'bg-[#E9F3E5] text-[#234F29] border-[#65A84F]/40'
                        : 'bg-[#FDF2F2] text-[#8B2323] border-[#D16969]/45'
                    }`}
                  >
                    {selectedAvailability.availableUnits >= requestedUnits ? 'Fits booking' : 'Insufficient capacity'}
                  </span>
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-[#5B6058]">
                  Reschedule reason (optional — logged in audit trail)
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g., Guest requested later evening session"
                  className="mt-1.5 w-full h-10 rounded-xl border border-[#DDD8CC] bg-white px-3 text-sm text-[#203D2A] focus:outline-none focus:ring-2 focus:ring-[#65A84F]/40"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#EAE6DA]">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 px-4 rounded-xl border border-[#D8D3C6] bg-white text-sm font-medium text-[#4C5149] hover:bg-[#F5F2EA] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleProceedToConfirm}
                  className="h-10 px-5 rounded-xl bg-[#203D2A] text-white text-sm font-medium hover:bg-[#2a4f37] inline-flex items-center gap-2 cursor-pointer"
                >
                  Review Change
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </>
          )}

          {step === 'confirm' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#E9F3E5]/60 border border-[#65A84F]/40 p-5 space-y-3">
                <p className="text-sm font-semibold text-[#203D2A] flex items-center gap-2">
                  <ShieldCheck className="h-4.5 w-4.5 text-[#315B36]" />
                  Confirm Appointment Reschedule
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-xl bg-white/80 p-3 border border-[#E2DDD0]">
                    <p className="text-[#777B73] uppercase text-[10px] font-semibold">Previous</p>
                    <p className="mt-1 font-semibold text-[#203D2A] tabular-nums ltr-isolate">
                      {booking.date} · {currentInterval}
                    </p>
                    <p className="text-[#777B73] mt-0.5">{booking.capacityUnitLabel || booking.resourceName}</p>
                  </div>
                  <div className="rounded-xl bg-white p-3 border border-[#65A84F]/50">
                    <p className="text-[#315B36] uppercase text-[10px] font-semibold">New Schedule</p>
                    <p className="mt-1 font-semibold text-[#203D2A] tabular-nums ltr-isolate">
                      {targetDate} · {selectedAvailability?.startTime}–{selectedAvailability?.endTime}
                      {selectedAvailability?.crossesMidnight ? ` (+1d ${selectedAvailability.endDate})` : ''}
                    </p>
                    <p className="text-[#315B36] mt-0.5">
                      {selectedAvailability?.unitStatuses
                        .filter((u) => u.state === 'free')
                        .slice(0, requestedUnits)
                        .map((u) => u.unitLabel)
                        .join(', ')}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-[#315B36] leading-relaxed">
                  Booking reference <strong className="tabular-nums ltr-isolate">{booking.reference}</strong>, payment status (<strong>{booking.manualPaymentStatus || booking.paymentStatus}</strong>), uploaded payment proofs, and balances are strictly preserved. This change is recorded in the audit log.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('select')}
                  className="h-10 px-4 rounded-xl border border-[#D8D3C6] bg-white text-sm font-medium text-[#4C5149] hover:bg-[#F5F2EA] cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReschedule}
                  className="h-10 px-5 rounded-xl bg-[#315B36] text-white text-sm font-medium hover:bg-[#234F29] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Check className="h-4 w-4" />
                  Confirm Reschedule
                </button>
              </div>
            </div>
          )}

          {step === 'done' && completedInfo && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#E9F3E5] border border-[#65A84F]/45 p-5 flex items-start gap-3">
                <CheckCircle2 className="h-6 w-6 text-[#315B36] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[#203D2A]">
                    Rescheduled Successfully
                  </p>
                  <p className="text-xs text-[#315B36] mt-1 tabular-nums ltr-isolate">
                    {booking.reference} moved to {completedInfo.date} · {completedInfo.startTime}–{completedInfo.endTime}
                    {completedInfo.endDate ? ` (+1d ${completedInfo.endDate})` : ''} ({completedInfo.unitLabel}).
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-[#E5E0D3] p-4 space-y-3">
                <p className="text-xs font-semibold text-[#203D2A]">
                  Notify Guest Manually (WhatsApp / Telegram / Copy)
                </p>
                <p className="text-[11px] text-[#777B73]">
                  Bab's Dreams uses manual messaging — review the updated message below and send it yourself via WhatsApp or Telegram.
                </p>
                <textarea
                  readOnly
                  rows={7}
                  value={updatedMessage}
                  className="w-full rounded-xl border border-[#E5E0D3] bg-[#FAF9F4] p-3 text-xs text-[#203D2A] leading-relaxed tabular-nums"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCopyUpdatedMessage}
                    className="h-9 px-3.5 rounded-xl bg-[#203D2A] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Message
                  </button>
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        recordCommunicationLog({
                          bookingId: booking.id,
                          channel: 'whatsapp',
                          templateKey: 'reschedule_updated',
                          messagePreview: updatedMessage.slice(0, 140),
                          recordedBy: actor,
                          recordedByRole: role,
                          deliveryNote: 'Opened WhatsApp click-to-chat manually.',
                        })
                      }
                      className="h-9 px-3.5 rounded-xl bg-[#25D366]/15 text-[#146C35] border border-[#25D366]/40 text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <WhatsAppIcon className="h-3.5 w-3.5" />
                      Open WhatsApp
                    </a>
                  )}
                  {tgUrl && (
                    <a
                      href={tgUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-3.5 rounded-xl bg-[#0088CC]/10 text-[#005B8A] border border-[#0088CC]/30 text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Open Telegram
                    </a>
                  )}
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 px-5 rounded-xl bg-[#203D2A] text-white text-sm font-medium cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
