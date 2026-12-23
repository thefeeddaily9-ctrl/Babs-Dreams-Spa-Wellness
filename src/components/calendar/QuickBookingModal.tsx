import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Search, UserPlus, Users, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { TimePicker24h } from '@/src/components/forms/TimePicker24h';
import {
  buildGroupParticipants,
  checkGroupSlotAvailability,
  computeBookingPricingSummary,
  computeEffectiveMaxParticipants,
  createIdempotencyKey,
  DEFAULT_GROUP_BOOKING_CONFIG,
  type ParticipantDraft,
} from '@/src/services/bookings/groupBooking';
import { formatEtbPrice } from '@/src/services/shop/shopValidation';
import { addMinutesToTime24 } from '@/src/utils/timeFormat';
import type { BookingAudience, BookingRecord, BookingSource, CustomerRecord } from '@/src/types';
import type { PrefillSlot } from './calendarTypes';

interface QuickBookingModalProps {
  open: boolean;
  onClose: () => void;
  prefill: PrefillSlot | null;
  allBookings: BookingRecord[];
  onCreated: (booking: BookingRecord) => void;
  isDark: boolean;
}

export const QuickBookingModal: React.FC<QuickBookingModalProps> = ({
  open,
  onClose,
  prefill,
  allBookings,
  onCreated,
  isDark,
}) => {
  const { t } = useTranslation();
  const { services, staff, resources, customers, addBooking, pushToast } = useAura();

  const [source, setSource] = useState<BookingSource>('PHONE');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [serviceId, setServiceId] = useState(services[0]?.id ?? '');
  const [date, setDate] = useState('2026-12-23');
  const [startTime, setStartTime] = useState('14:00');
  const [guestCount, setGuestCount] = useState(1);
  const [participants, setParticipants] = useState<ParticipantDraft[]>([
    { participantId: 'p-1', fullName: '', phone: '', serviceId: services[0]?.id ?? '' },
  ]);
  const [notes, setNotes] = useState('');
  const [phoneLookup, setPhoneLookup] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [suggestedSlots, setSuggestedSlots] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setSource(prefill?.source ?? 'PHONE');
    setDate(prefill?.date ?? '2026-12-23');
    setStartTime(prefill?.startTime ?? '14:00');
    setName('');
    setPhone('');
    setEmail('');
    setPhoneLookup('');
    setNotes('');
    setGuestCount(1);
    setStatusError(null);
    setSuggestedSlots([]);
    const defaultSvc = services[0]?.id ?? '';
    setServiceId(defaultSvc);
    setParticipants([{ participantId: 'p-1', fullName: '', phone: '', serviceId: defaultSvc }]);
  }, [open, prefill, services]);

  const capacity = useMemo(
    () => computeEffectiveMaxParticipants(resources, staff, DEFAULT_GROUP_BOOKING_CONFIG),
    [resources, staff]
  );

  const matchingCustomers = useMemo(() => {
    const q = phoneLookup.trim().toLowerCase();
    if (q.length < 2) return [];
    return customers
      .filter(
        (c) =>
          c.phone.toLowerCase().includes(q) ||
          c.fullName.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q)
      )
      .slice(0, 4);
  }, [customers, phoneLookup]);

  const pricing = useMemo(
    () => computeBookingPricingSummary(participants, services),
    [participants, services]
  );

  if (!open) return null;

  const applyCustomer = (c: CustomerRecord) => {
    setName(c.fullName.replace(/\s*\(Sample\)|\s*\(Demo\)/gi, '').trim());
    setPhone(c.phone);
    setEmail(c.email);
    setPhoneLookup('');
    setParticipants((prev) =>
      prev.map((p, i) => (i === 0 ? { ...p, fullName: c.fullName, phone: c.phone } : p))
    );
  };

  const syncGuestCount = (next: number) => {
    setGuestCount(next);
    setParticipants((prev) => {
      const out: ParticipantDraft[] = [];
      for (let i = 0; i < next; i++) {
        const curr = prev[i];
        out.push({
          participantId: `p-${i + 1}`,
          fullName: i === 0 ? (curr?.fullName || name) : curr?.fullName ?? '',
          phone: i === 0 ? (curr?.phone || phone) : curr?.phone ?? '',
          serviceId: curr?.serviceId || serviceId,
        });
      }
      return out;
    });
  };

  const selectedService = services.find((s) => s.id === serviceId);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !selectedService) {
      setStatusError(t('validation.requiredName', 'Guest name and phone number are required.'));
      return;
    }

    const drafts = participants.map((p, idx) => ({
      ...p,
      fullName: p.fullName.trim() || (idx === 0 ? name.trim() : `Guest ${idx + 1}`),
      phone: idx === 0 ? p.phone || phone.trim() : p.phone,
      serviceId: p.serviceId || serviceId,
    }));

    const check = checkGroupSlotAvailability({
      date,
      startTime,
      participants: drafts,
      services,
      resources,
      staff,
      existingBookings: allBookings,
      config: DEFAULT_GROUP_BOOKING_CONFIG,
    });

    if (!check.available) {
      setStatusError(check.reason ?? t('groupBooking.slotUnavailable', 'Selected slot is unavailable.'));
      setSuggestedSlots(check.suggestedSlots);
      return;
    }

    const built = buildGroupParticipants({ drafts, allocations: check.allocations, services });
    const longestDuration = built.reduce((m, p) => Math.max(m, p.durationMinutes ?? 60), 60);
    const firstAlloc = check.allocations[0];
    const isGroup = built.length > 1;
    const audience: BookingAudience = isGroup ? 'ME_AND_ANOTHER' : 'JUST_ME';

    // Respect optional staff/resource prefill from clicking a specific lane
    const prefilledStaff = prefill?.staffId
      ? staff.find((s) => s.id === prefill.staffId)
      : undefined;
    const prefilledResource = prefill?.resourceId
      ? resources.find((r) => r.id === prefill.resourceId)
      : undefined;

    const created = addBooking({
      serviceId: selectedService.id,
      serviceName: isGroup ? `${selectedService.name} (+${built.length - 1})` : selectedService.name,
      customerId: `cus-new-${Date.now()}`,
      customerName: `${name.trim()} (Demo)`,
      customerFirstName: name.trim().split(' ')[0],
      customerPhone: phone.trim(),
      customerEmail: email.trim() || 'pending@example.local',
      date,
      startTime,
      endTime: addMinutesToTime24(startTime, longestDuration),
      assignedStaffId: prefilledStaff?.id ?? firstAlloc?.assignedOperatorId ?? 'stf-01',
      assignedStaffName: isGroup
        ? `${check.allocations.length} assigned`
        : prefilledStaff?.name ?? firstAlloc?.assignedOperatorName ?? 'Unassigned',
      resourceName: isGroup
        ? `${check.allocations.length} spaces held`
        : prefilledResource?.name ?? firstAlloc?.assignedResourceIds[0] ?? selectedService.requiredResourceType,
      source,
      bookingStatus: source === 'WALK_IN' ? 'Confirmed' : 'Awaiting Deposit',
      paymentStatus: 'Pending',
      priceLabel:
        pricing.totalPriceETB !== null
          ? formatEtbPrice(pricing.totalPriceETB)
          : selectedService.priceLabel,
      depositLabel:
        pricing.totalDepositRequiredETB !== null
          ? formatEtbPrice(pricing.totalDepositRequiredETB)
          : t('common.depositTbd', 'Deposit TBD'),
      paidLabel: t('statuses.Pending', 'Pending'),
      remainingLabel:
        pricing.remainingBalanceETB !== null
          ? formatEtbPrice(pricing.remainingBalanceETB)
          : t('common.depositTbd', 'Deposit TBD'),
      notes: notes.trim() || undefined,
      isGroupBooking: isGroup,
      bookingAudience: audience,
      participantCount: built.length,
      participants: built,
      totalPriceETB: pricing.totalPriceETB,
      totalDepositRequiredETB: pricing.totalDepositRequiredETB,
      remainingBalanceETB: pricing.remainingBalanceETB,
      idempotencyKey: createIdempotencyKey('cal'),
    });

    pushToast(
      t('notifications.bookingDemoCreated', 'Demo booking created'),
      `${created.reference} · ${created.date} ${created.startTime} (${built.length} guest(s))`,
      'success'
    );
    onCreated(created);
    onClose();
  };

  const panelClass = isDark
    ? 'border-white/12 bg-[#121c15] text-[#F1F5F1]'
    : 'border-[#E8E5DA] bg-[#FCFBF7] text-[#292E29]';
  const inputClass = isDark
    ? 'w-full rounded-xl border border-white/14 bg-[#19261d] px-3 py-2 text-xs text-[#F1F5F1] focus:border-[#65A84F] focus:outline-none focus:ring-2 focus:ring-[#65A84F]/25'
    : 'w-full rounded-xl border border-[#E8E5DA] bg-white px-3 py-2 text-xs text-[#292E29] focus:border-[#65A84F] focus:outline-none focus:ring-2 focus:ring-[#65A84F]/20';
  const labelClass = isDark
    ? 'text-[11px] font-medium text-[#A4B8A8]'
    : 'text-[11px] font-medium text-[#5C615B]';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <form
        onSubmit={handleCreate}
        className={`relative w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border shadow-2xl text-start ${panelClass}`}
      >
        {/* Header */}
        <div
          className={`sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 border-b backdrop-blur-md ${
            isDark
              ? 'border-white/10 bg-[#121c15]/95'
              : 'border-[#E8E5DA] bg-[#FCFBF7]/95'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#315B36] text-white">
              <UserPlus className="h-4 w-4" />
            </span>
            <div>
              <h2 className={`font-serif text-xl leading-tight ${isDark ? 'text-white' : 'text-[#203D2A]'}`}>
                {source === 'WALK_IN'
                  ? t('receptionist.walkInTitle', 'Walk-in Guest Registration')
                  : t('calWorkspace.quickBookingTitle', 'New Appointment')}
              </h2>
              <p className={`text-[11px] font-mono ltr-isolate ${isDark ? 'text-[#9EB2A3]' : 'text-[#777B73]'}`}>
                {date} · {startTime} (Africa/Addis_Ababa · 24H)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close', 'Close')}
            className={`rounded-xl p-2 cursor-pointer ${
              isDark ? 'text-[#9EB2A3] hover:bg-white/10' : 'text-[#777B73] hover:bg-[#E8E5DA]/70'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Source Toggle */}
          <div className="grid grid-cols-2 gap-2">
            {(['PHONE', 'WALK_IN'] as const).map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setSource(src)}
                className={`rounded-xl border py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  source === src
                    ? 'border-[#315B36] bg-[#315B36] text-white'
                    : isDark
                    ? 'border-white/12 bg-white/4 text-[#C4D3C7]'
                    : 'border-[#E8E5DA] bg-white text-[#5C615B]'
                }`}
              >
                {src === 'PHONE'
                  ? t('calWorkspace.sourcePhone', 'Phone booking')
                  : t('calWorkspace.sourceWalkIn', 'Walk-in guest')}
              </button>
            ))}
          </div>

          {/* Existing customer lookup */}
          <div className="space-y-1.5">
            <label className={labelClass}>
              {t('calWorkspace.lookupCustomer', 'Find existing customer (name or phone)')}
            </label>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#777B73] absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={phoneLookup}
                onChange={(e) => setPhoneLookup(e.target.value)}
                placeholder="+251 9..."
                className={`${inputClass} ps-9`}
              />
            </div>
            {matchingCustomers.length > 0 && (
              <div
                className={`rounded-xl border divide-y overflow-hidden ${
                  isDark
                    ? 'border-white/12 bg-[#19261d] divide-white/8'
                    : 'border-[#E8E5DA] bg-white divide-[#E8E5DA]'
                }`}
              >
                {matchingCustomers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => applyCustomer(c)}
                    className={`w-full px-3 py-2 flex items-center justify-between text-xs text-start cursor-pointer ${
                      isDark ? 'hover:bg-white/6' : 'hover:bg-[#F5F1E7]'
                    }`}
                  >
                    <span className="font-medium">{c.fullName}</span>
                    <span className="font-mono text-[11px] text-[#777B73] ltr-isolate">{c.phone}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Primary guest details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className={labelClass}>{t('forms.fullName', 'Full name')} *</span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="space-y-1">
              <span className={labelClass}>{t('forms.phone', 'Phone')} *</span>
              <input
                required
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+251 ..."
                className={inputClass}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className={labelClass}>{t('forms.email', 'Email')}</span>
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="space-y-1">
              <span className={labelClass}>{t('forms.service', 'Service')} *</span>
              <select
                value={serviceId}
                onChange={(e) => {
                  const nextSvc = e.target.value;
                  setServiceId(nextSvc);
                  setParticipants((prev) =>
                    prev.map((p, idx) =>
                      idx === 0 || p.serviceId === serviceId ? { ...p, serviceId: nextSvc } : p
                    )
                  );
                }}
                className={inputClass}
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {t(`services.items.${s.id}.name`, s.name)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Date, 24H Start Time, Guests */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className={labelClass}>{t('forms.date', 'Date')} *</span>
              <input
                type="date"
                dir="ltr"
                required
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setStatusError(null);
                }}
                className={`${inputClass} font-mono`}
              />
            </label>
            <TimePicker24h
              id="quick-bk-time"
              label={t('forms.startTime', 'Start time')}
              value={startTime}
              onChange={(v) => {
                setStartTime(v);
                setStatusError(null);
              }}
            />
            <label className="space-y-1">
              <span className={labelClass}>
                {t('groupBooking.guestsLabel', 'Guests')} (max {capacity.effectiveMaxParticipants})
              </span>
              <select
                value={guestCount}
                onChange={(e) => syncGuestCount(Number(e.target.value))}
                className={inputClass}
              >
                {Array.from({ length: capacity.effectiveMaxParticipants }, (_, i) => i + 1).map(
                  (n) => (
                    <option key={n} value={n}>
                      {n} {t('groupBooking.guestsUnit', 'guests')}
                    </option>
                  )
                )}
              </select>
            </label>
          </div>

          {/* Group Participants */}
          {guestCount > 1 && (
            <div
              className={`rounded-2xl border p-3.5 space-y-2.5 ${
                isDark
                  ? 'border-white/10 bg-[#17231a]'
                  : 'border-[#E8E5DA] bg-[#F5F1E7]/65'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#65A84F]">
                <Users className="h-3.5 w-3.5" />
                {t('groupBooking.participantsHeading', {
                  count: guestCount,
                  defaultValue: `${guestCount} guests`,
                })}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {participants.map((p, idx) => (
                  <div
                    key={p.participantId}
                    className={`rounded-xl border p-2.5 space-y-1.5 ${
                      isDark ? 'border-white/10 bg-[#121c15]' : 'border-[#E8E5DA] bg-white'
                    }`}
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A8794F]">
                      {t('groupBooking.guestNumberLabel', {
                        num: idx + 1,
                        defaultValue: `Guest ${idx + 1}`,
                      })}
                    </p>
                    <input
                      placeholder={t('forms.fullName', 'Full name')}
                      value={p.fullName}
                      onChange={(e) =>
                        setParticipants((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, fullName: e.target.value } : item
                          )
                        )
                      }
                      className={inputClass}
                    />
                    <select
                      value={p.serviceId}
                      onChange={(e) =>
                        setParticipants((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, serviceId: e.target.value } : item
                          )
                        )
                      }
                      className={inputClass}
                    >
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {t(`services.items.${s.id}.name`, s.name)}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Notes */}
          <label className="block space-y-1">
            <span className={labelClass}>{t('forms.notes', 'Notes')}</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputClass}
            />
          </label>

          {/* Error & Suggested Slots */}
          {statusError && (
            <div className="rounded-xl border border-[#C6655A]/45 bg-[#C6655A]/12 p-3 text-xs text-[#8C2F26] space-y-2">
              <p>{statusError}</p>
              {suggestedSlots.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  <span className="text-[11px] font-medium">
                    {t('calWorkspace.trySlot', 'Try:')}
                  </span>
                  {suggestedSlots.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => {
                        setStartTime(slot);
                        setStatusError(null);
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

          {/* Live ETB pricing summary */}
          <div
            className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between text-xs ${
              isDark
                ? 'border-white/10 bg-[#17231a]'
                : 'border-[#E8E5DA] bg-[#F5F1E7]/75'
            }`}
          >
            <span className={isDark ? 'text-[#9EB2A3]' : 'text-[#5C615B]'}>
              {t('calWorkspace.estimatedTotal', 'Estimated total')}
            </span>
            <span className="font-mono font-semibold ltr-isolate">
              {pricing.totalPriceETB !== null
                ? formatEtbPrice(pricing.totalPriceETB)
                : selectedService?.priceLabel ?? t('common.depositTbd', 'TBD')}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className={`rounded-xl px-4 py-2.5 text-xs font-medium cursor-pointer ${
                isDark ? 'text-[#9EB2A3] hover:bg-white/8' : 'text-[#5C615B] hover:bg-[#E8E5DA]/60'
              }`}
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#315B36] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#203D2A] transition-colors cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t('receptionist.createBooking', 'Create booking')}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
