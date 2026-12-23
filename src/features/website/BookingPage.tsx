import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Minus,
  Plus,
  Store,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useCustomerIdentity } from '@/src/hooks/useCustomerIdentity';
import { CustomerAvatar } from '@/src/components/customer/CustomerAvatar';
import { ChapaBadgeIcon, TelebirrBadgeIcon } from '@/src/components/common/BrandIcons';
import { AuraButton, AuraImage, RevealBlock } from '@/src/components/common/GlassMotion';
import { LanguageSwitcher } from '@/src/components/common/LanguageSwitcher';
import { FormField, SampleDataNotice, inputClassName } from '@/src/components/common/UiPrimitives';
import { TimeSlotSelector } from '@/src/components/forms/TimePicker24h';
import { BookingStatusBadge, PaymentStatusBadge } from '@/src/components/common/StatusBadge';
import {
  buildGroupParticipants,
  buildSlotAvailabilityMap,
  checkGroupSlotAvailability,
  computeBookingPricingSummary,
  computeEffectiveMaxParticipants,
  createIdempotencyKey,
  DEFAULT_GROUP_BOOKING_CONFIG,
  validateGroupBookingInput,
  type ParticipantDraft,
} from '@/src/services/bookings/groupBooking';
import { formatEtbPrice } from '@/src/services/shop/shopValidation';
import { addMinutesToTime24, formatEditorialDate, formatTimeRange24 } from '@/src/utils/timeFormat';
import { triggerHaptic } from '@/src/utils/haptics';
import type { BookingAudience, BookingRecord, PaymentMethod } from '@/src/types';

export const BookingPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { services, resources, staff, bookings, addBooking, pushToast } = useAura();
  const { profile } = useCustomerIdentity();
  const isRtl = i18n.language === 'ar';

  const activeServices = useMemo(
    () => services.filter((s) => s.active && s.onlineBookingEnabled),
    [services]
  );

  const capacity = useMemo(
    () => computeEffectiveMaxParticipants(resources, staff, DEFAULT_GROUP_BOOKING_CONFIG),
    [resources, staff]
  );

  const steps = [
    t('booking.stepService'),
    t('groupBooking.stepGuests'),
    t('booking.stepDate'),
    t('booking.stepTime'),
    t('booking.stepDetails'),
    t('booking.stepReview'),
    t('booking.stepPayment'),
  ];

  // State persists safely across language switches and step navigation
  const initialService = searchParams.get('service') || '';
  const [step, setStep] = useState<number>(initialService ? 1 : 0);
  const [serviceId, setServiceId] = useState<string>(initialService);
  const [audience, setAudience] = useState<BookingAudience>('JUST_ME');
  const [guestCount, setGuestCount] = useState<number>(1);
  const [sameServiceForAll, setSameServiceForAll] = useState<boolean>(true);
  const [participants, setParticipants] = useState<ParticipantDraft[]>([
    { participantId: 'p-1', fullName: profile?.displayName ?? '', phone: '', serviceId: initialService },
  ]);
  const [date, setDate] = useState<string>('2026-12-23');
  const [time, setTime] = useState<string>('14:00');
  const [fullName, setFullName] = useState<string>(profile?.displayName ?? '');
  const [email, setEmail] = useState<string>(profile?.email ?? '');
  const [phone, setPhone] = useState<string>(profile?.phoneNumber ?? '');
  const [requests, setRequests] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Chapa Checkout');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const idempotencyKey = useMemo(() => createIdempotencyKey('bk'), []);

  useEffect(() => {
    if (!profile) return;
    setFullName((curr) => (curr.trim() ? curr : profile.displayName));
    setEmail((curr) => (curr.trim() ? curr : profile.email));
    setPhone((curr) => (curr.trim() ? curr : profile.phoneNumber));
  }, [profile]);

  // Keep participants array cleanly synchronized with audience, count, and organizer name
  useEffect(() => {
    setParticipants((prev) => {
      const next: ParticipantDraft[] = [];
      for (let i = 0; i < guestCount; i++) {
        const existing = prev[i];
        const fallbackName =
          i === 0 && (audience === 'JUST_ME' || audience === 'ME_AND_ANOTHER')
            ? existing?.fullName?.trim()
              ? existing.fullName
              : fullName
            : existing?.fullName ?? '';
        next.push({
          participantId: `p-${i + 1}`,
          fullName: fallbackName,
          phone: existing?.phone ?? '',
          serviceId: sameServiceForAll ? serviceId : existing?.serviceId || serviceId,
        });
      }
      return next;
    });
  }, [guestCount, audience, serviceId, sameServiceForAll, fullName]);

  const handleSelectAudience = (next: BookingAudience) => {
    triggerHaptic('selection');
    setAudience(next);
    if (next === 'JUST_ME') {
      setGuestCount(1);
    } else if (next === 'ME_AND_ANOTHER') {
      setGuestCount((c) => Math.max(2, Math.min(c, capacity.effectiveMaxParticipants)));
    } else {
      setGuestCount((c) => Math.max(1, Math.min(c, capacity.effectiveMaxParticipants)));
    }
    setErrors({});
  };

  const adjustGuestCount = (delta: number) => {
    const min = audience === 'ME_AND_ANOTHER' ? 2 : 1;
    const next = Math.max(min, Math.min(capacity.effectiveMaxParticipants, guestCount + delta));
    if (next !== guestCount) {
      triggerHaptic('light');
      setGuestCount(next);
    }
  };

  const selectedService = useMemo(
    () => services.find((s) => s.id === serviceId) ?? null,
    [services, serviceId]
  );

  const slotAvailability = useMemo(
    () =>
      buildSlotAvailabilityMap({
        date,
        participants,
        services,
        resources,
        staff,
        existingBookings: bookings,
        config: DEFAULT_GROUP_BOOKING_CONFIG,
      }),
    [date, participants, services, resources, staff, bookings]
  );

  const currentSlotCheck = useMemo(
    () =>
      checkGroupSlotAvailability({
        date,
        startTime: time,
        participants,
        services,
        resources,
        staff,
        existingBookings: bookings,
        config: DEFAULT_GROUP_BOOKING_CONFIG,
      }),
    [date, time, participants, services, resources, staff, bookings]
  );

  const pricing = useMemo(
    () => computeBookingPricingSummary(participants, services),
    [participants, services]
  );

  const longestDuration = useMemo(() => {
    let max = 60;
    for (const p of participants) {
      const s = services.find((sv) => sv.id === p.serviceId);
      const d = s?.durationMinutes ?? 60;
      if (d > max) max = d;
    }
    return max;
  }, [participants, services]);

  const updateParticipant = (idx: number, patch: Partial<ParticipantDraft>) => {
    setParticipants((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const nextStep = () => {
    let nextErrors: Record<string, string> = {};
    if (step === 0 && !serviceId) {
      nextErrors.service = t('validation.requiredService');
    }
    if (step === 1) {
      if (guestCount > capacity.effectiveMaxParticipants) {
        nextErrors.participants = t('groupBooking.limitReached', { max: capacity.effectiveMaxParticipants });
      }
      if (audience === 'ME_AND_ANOTHER' && guestCount < 2) {
        nextErrors.participants = t('groupBooking.minTwoGuests');
      }
    }
    if (step === 2 && !date) {
      nextErrors.date = t('validation.requiredDate');
    }
    if (step === 3) {
      if (!time) {
        nextErrors.time = t('validation.requiredTime');
      } else if (!currentSlotCheck.available) {
        nextErrors.time = currentSlotCheck.reason ?? t('groupBooking.slotUnavailable');
      }
    }
    if (step === 4) {
      nextErrors = validateGroupBookingInput({
        audience,
        organizerName: fullName,
        organizerEmail: email,
        organizerPhone: phone,
        participants,
        maxParticipants: capacity.effectiveMaxParticipants,
      });
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      triggerHaptic('warning');
      return;
    }
    triggerHaptic('selection');
    setStep((s) => Math.min(steps.length - 1, s + 1));
  };

  const confirmDemoBooking = () => {
    if (!selectedService || submitting) return;
    // Re-check capacity atomically before creating parent booking
    const recheck = checkGroupSlotAvailability({
      date,
      startTime: time,
      participants,
      services,
      resources,
      staff,
      existingBookings: bookings,
      config: DEFAULT_GROUP_BOOKING_CONFIG,
    });
    if (!recheck.available) {
      setErrors({ time: recheck.reason ?? t('groupBooking.slotUnavailable') });
      setStep(3);
      pushToast(t('groupBooking.slotUnavailable'), recheck.reason, 'warning');
      return;
    }

    setSubmitting(true);
    const builtParticipants = buildGroupParticipants({
      drafts: participants,
      allocations: recheck.allocations,
      services,
    });
    const endTime = addMinutesToTime24(time, longestDuration);
    const firstAlloc = recheck.allocations[0];
    const isGroup = builtParticipants.length > 1;
    const priceText = pricing.totalPriceETB !== null ? formatEtbPrice(pricing.totalPriceETB) : t('common.priceTbd');
    const depositText =
      pricing.totalDepositRequiredETB !== null
        ? formatEtbPrice(pricing.totalDepositRequiredETB)
        : t('common.depositTbd');

    const created = addBooking({
      serviceId: selectedService.id,
      serviceName: isGroup
        ? `${selectedService.name} (+${builtParticipants.length - 1})`
        : selectedService.name,
      customerId: profile?.uid || 'cus-guest',
      customerName: `${fullName.trim()} (Demo)`,
      customerFirstName: fullName.trim().split(' ')[0] || 'Guest',
      customerPhone: phone.trim(),
      customerEmail: email.trim(),
      date,
      startTime: time,
      endTime,
      assignedStaffId: firstAlloc?.assignedOperatorId ?? 'stf-01',
      assignedStaffName:
        isGroup && recheck.allocations.length > 1
          ? `${recheck.allocations.length} assigned`
          : firstAlloc?.assignedOperatorName ?? 'To be assigned',
      resourceName:
        isGroup && recheck.allocations.length > 1
          ? `${recheck.allocations.length} spaces held`
          : firstAlloc?.assignedResourceIds[0] ?? selectedService.requiredResourceType,
      source: 'ONLINE',
      bookingStatus: 'Awaiting Deposit',
      paymentStatus: paymentMethod === 'Pay at Spa' ? 'Not Started' : 'Initiated',
      priceLabel: priceText,
      depositLabel: depositText,
      paidLabel: t('booking.demoNotice'),
      remainingLabel:
        pricing.remainingBalanceETB !== null
          ? formatEtbPrice(pricing.remainingBalanceETB)
          : t('common.depositTbd'),
      specialRequests: requests.trim() || undefined,
      isGroupBooking: isGroup,
      bookingAudience: audience,
      participantCount: builtParticipants.length,
      participants: builtParticipants,
      totalPriceETB: pricing.totalPriceETB,
      totalDepositRequiredETB: pricing.totalDepositRequiredETB,
      remainingBalanceETB: pricing.remainingBalanceETB,
      idempotencyKey,
    });

    triggerHaptic('success');
    pushToast(
      t('notifications.bookingDemoCreated'),
      `${created.reference} · ${builtParticipants.length} ${t('groupBooking.guestsUnit')}`,
      'success'
    );
    setSubmitting(false);
    navigate('/booking/success', { state: { booking: created, paymentMethod } });
  };

  return (
    <div className="pt-24 sm:pt-32 pb-20 mx-auto max-w-5xl px-4 sm:px-6 text-start">
      <RevealBlock className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
            {t('booking.eyebrow')}
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-5xl font-medium text-[#203D2A]">
            {t('booking.heading')}
          </h1>
          <p className="mt-2 text-sm text-[#777B73]">{t('booking.sub')}</p>
        </div>
        <LanguageSwitcher variant="segmented" />
      </RevealBlock>

      <SampleDataNotice className="mb-6 sm:mb-8" text={t('booking.demoNotice')} />

      {/* Mobile compact step bar + Desktop full step rail */}
      <div className="glass-light rounded-2xl p-3 mb-6 sm:mb-8">
        <div className="flex sm:hidden items-center justify-between gap-3 px-1">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#A8794F] tabular-nums">
              {step + 1} / {steps.length}
            </p>
            <p className="text-sm font-semibold text-[#203D2A]">{steps[step]}</p>
          </div>
          <div className="flex items-center gap-1">
            {steps.map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all ${
                  idx === step
                    ? 'w-5 bg-[#65A84F]'
                    : idx < step
                    ? 'w-2 bg-[#65A84F]/45'
                    : 'w-2 bg-[#E8E5DA]'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="hidden sm:flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar">
          {steps.map((label, idx) => {
            const done = idx < step;
            const active = idx === step;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => idx <= step && setStep(idx)}
                className={`flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap min-h-[40px] ${
                  active
                    ? 'bg-[#65A84F] text-white'
                    : done
                    ? 'text-[#315B36] hover:bg-[#65A84F]/10 cursor-pointer'
                    : 'text-[#777B73] cursor-default'
                }`}
              >
                <span
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-mono ${
                    active
                      ? 'bg-[#D5AA55] text-[#203D2A]'
                      : done
                      ? 'bg-[#65A84F]/20 text-[#203D2A]'
                      : 'bg-[#E8E5DA] text-[#777B73]'
                  }`}
                >
                  {done ? <Check className="h-3 w-3" /> : idx + 1}
                </span>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Animated Step Body */}
      <div className="glass-light-strong rounded-3xl p-5 sm:p-8 min-h-[380px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: isRtl ? -12 : 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: isRtl ? 12 : -12 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* Step 0: Service Selection */}
            {step === 0 && (
              <div className="space-y-5">
                <h2 className="font-serif text-2xl sm:text-3xl text-[#203D2A]">
                  {t('booking.step1Title')}
                </h2>
                {errors.service && (
                  <p className="text-xs text-[#991B1B] font-medium">{errors.service}</p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {activeServices.map((s) => {
                    const active = s.id === serviceId;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('selection');
                          setServiceId(s.id);
                          setErrors({});
                        }}
                        className={`text-start rounded-2xl border overflow-hidden transition-all cursor-pointer tactile-press ${
                          active
                            ? 'border-[#65A84F] ring-2 ring-[#65A84F]/25 bg-white'
                            : 'border-[#E8E5DA] bg-white/78 hover:border-[#65A84F]/50'
                        }`}
                      >
                        <AuraImage src={s.image} alt={s.name} className="aspect-[16/10] w-full" />
                        <div className="p-4">
                          <p className="text-[11px] text-[#A8794F]">{s.category}</p>
                          <p className="font-serif text-xl text-[#203D2A] mt-0.5">
                            {t(`services.items.${s.id}.name`, s.name)}
                          </p>
                          <p className="text-xs text-[#777B73] mt-1 tabular-nums ltr-isolate">
                            {s.priceAmount !== null ? formatEtbPrice(s.priceAmount) : t('common.priceTbd')}
                            {' · '}
                            {s.durationMinutes !== null ? `${s.durationMinutes} min` : t('common.durationTbd')}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 1: Who is this booking for? (Multi-Person Group Booking) */}
            {step === 1 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-serif text-2xl sm:text-3xl text-[#203D2A]">
                    {t('groupBooking.whoTitle')}
                  </h2>
                  <p className="mt-1 text-sm text-[#777B73]">{t('groupBooking.whoDesc')}</p>
                </div>

                {errors.participants && (
                  <p className="text-xs text-[#991B1B] font-medium">{errors.participants}</p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    {
                      value: 'JUST_ME' as BookingAudience,
                      title: t('groupBooking.justMe'),
                      desc: t('groupBooking.justMeDesc'),
                      icon: User,
                    },
                    {
                      value: 'ME_AND_ANOTHER' as BookingAudience,
                      title: t('groupBooking.meAndAnother'),
                      desc: t('groupBooking.meAndAnotherDesc'),
                      icon: UserPlus,
                    },
                    {
                      value: 'OTHER_PEOPLE' as BookingAudience,
                      title: t('groupBooking.otherPeople'),
                      desc: t('groupBooking.otherPeopleDesc'),
                      icon: Users,
                    },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = audience === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleSelectAudience(opt.value)}
                        className={`rounded-2xl border p-5 text-start transition-all cursor-pointer min-h-[104px] tactile-press ${
                          active
                            ? 'border-[#65A84F] bg-[#65A84F]/10 ring-2 ring-[#65A84F]/20'
                            : 'border-[#E8E5DA] bg-white/80 hover:border-[#65A84F]/45'
                        }`}
                      >
                        <Icon className="h-5 w-5 text-[#315B36]" />
                        <p className="mt-3 font-medium text-sm text-[#203D2A]">{opt.title}</p>
                        <p className="mt-1 text-xs text-[#777B73] leading-relaxed">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>

                {audience !== 'JUST_ME' && (
                  <div className="rounded-2xl bg-white/82 border border-[#E8E5DA] p-5 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#203D2A]">
                          {t('groupBooking.participantCountLabel')}
                        </p>
                        <p className="text-xs text-[#777B73]">
                          {t('groupBooking.maxAllowedNote', { max: capacity.effectiveMaxParticipants })}
                        </p>
                      </div>
                      <div className="inline-flex items-center gap-3 rounded-xl border border-[#E8E5DA] bg-white px-2 py-1 self-start sm:self-auto">
                        <button
                          type="button"
                          onClick={() => adjustGuestCount(-1)}
                          disabled={guestCount <= (audience === 'ME_AND_ANOTHER' ? 2 : 1)}
                          aria-label={t('groupBooking.decreaseGuests')}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#203D2A] hover:bg-[#65A84F]/12 disabled:opacity-40 cursor-pointer"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-8 text-center font-mono text-base font-semibold tabular-nums text-[#203D2A]">
                          {guestCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustGuestCount(1)}
                          disabled={guestCount >= capacity.effectiveMaxParticipants}
                          aria-label={t('groupBooking.increaseGuests')}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#203D2A] hover:bg-[#65A84F]/12 disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {guestCount > 1 && (
                      <label className="flex items-start gap-3 rounded-xl bg-[#F5F1E7]/75 border border-[#E8E5DA] p-3.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sameServiceForAll}
                          onChange={(e) => setSameServiceForAll(e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-[#65A84F]"
                        />
                        <div className="text-xs">
                          <p className="font-medium text-[#203D2A]">{t('groupBooking.sameServiceLabel')}</p>
                          <p className="text-[#777B73] mt-0.5">{t('groupBooking.sameServiceDesc')}</p>
                        </div>
                      </label>
                    )}

                    {capacity.capacityEstimated && (
                      <div className="rounded-xl bg-[#D5AA55]/14 border border-[#D5AA55]/40 p-3 flex items-start gap-2.5 text-xs text-[#6B4F19]">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#A8794F]" />
                        <span>{t('groupBooking.estimatedCapacityNote')}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Step 2: Date */}
            {step === 2 && (
              <div className="space-y-5 max-w-md">
                <h2 className="font-serif text-2xl sm:text-3xl text-[#203D2A]">
                  {t('booking.step2Title')}
                </h2>
                <p className="text-sm text-[#777B73]">{t('booking.step2Desc')}</p>
                <FormField label={t('forms.date')} required error={errors.date}>
                  <input
                    type="date"
                    dir="ltr"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={`${inputClassName} min-h-[44px]`}
                  />
                </FormField>
                <div className="pt-2 text-xs text-[#292E29]">
                  <span className="font-medium text-[#203D2A] ltr-isolate">
                    {formatEditorialDate(date)}
                  </span>
                  <span className="mx-2 text-[#D5AA55]">·</span>
                  <span>
                    {guestCount} {t('groupBooking.guestsUnit')}
                  </span>
                </div>
              </div>
            )}

            {/* Step 3: Available 24h Time Slot (Capacity-Aware) */}
            {step === 3 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-serif text-2xl sm:text-3xl text-[#203D2A]">
                    {t('booking.step3Title')}
                  </h2>
                  <p className="mt-1 text-sm text-[#777B73]">
                    {t('groupBooking.slotCapacityDesc', { count: guestCount })}
                  </p>
                </div>

                <TimeSlotSelector
                  value={time}
                  onChange={(val) => {
                    setTime(val);
                    setErrors({});
                  }}
                  startHour={DEFAULT_GROUP_BOOKING_CONFIG.openHour}
                  endHour={DEFAULT_GROUP_BOOKING_CONFIG.closeHour}
                  stepMinutes={DEFAULT_GROUP_BOOKING_CONFIG.slotStepMinutes}
                  unavailableSlots={slotAvailability.unavailableSlots}
                />

                {!currentSlotCheck.available && (
                  <div className="rounded-2xl bg-[#F5E8E8] border border-[#E3C6C6] p-4 space-y-3 text-xs text-[#7D2A2A]">
                    <p className="font-semibold flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>{currentSlotCheck.reason ?? t('groupBooking.slotUnavailable')}</span>
                    </p>
                    {currentSlotCheck.suggestedSlots.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[#5F452B]">{t('groupBooking.suggestedAlternatives')}</p>
                        <div className="flex flex-wrap gap-2">
                          {currentSlotCheck.suggestedSlots.map((slot) => (
                            <button
                              key={slot}
                              type="button"
                              onClick={() => {
                                triggerHaptic('selection');
                                setTime(slot);
                                setErrors({});
                              }}
                              className="rounded-xl bg-white border border-[#65A84F]/45 px-3 py-2 min-h-[40px] font-mono text-xs font-medium text-[#203D2A] hover:bg-[#65A84F]/10 cursor-pointer ltr-isolate"
                            >
                              {slot}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {currentSlotCheck.available && (
                  <p className="text-xs text-[#315B36]">
                    {t('booking.selectedWindow')}{' '}
                    <span className="font-mono font-semibold text-[#203D2A] tabular-nums ltr-isolate">
                      {formatTimeRange24(time, addMinutesToTime24(time, longestDuration))}
                    </span>
                    {' · '}
                    <span>{guestCount} {t('groupBooking.guestsUnit')}</span>
                  </p>
                )}
              </div>
            )}

            {/* Step 4: Organizer & Participant Details */}
            {step === 4 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-serif text-2xl sm:text-3xl text-[#203D2A]">
                    {t('booking.step4Title')}
                  </h2>
                  <p className="mt-1 text-xs text-[#777B73]">{t('groupBooking.organizerNote')}</p>
                </div>

                <div className="max-w-xl space-y-4">
                  <FormField label={t('forms.fullName')} required error={errors.fullName}>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className={`${inputClassName} min-h-[44px]`}
                    />
                  </FormField>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField label={t('forms.email')} required error={errors.email}>
                      <input
                        type="email"
                        dir="ltr"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={`${inputClassName} min-h-[44px]`}
                      />
                    </FormField>
                    <FormField label={t('forms.phone')} required error={errors.phone}>
                      <input
                        type="tel"
                        dir="ltr"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+251 ..."
                        className={`${inputClassName} min-h-[44px]`}
                      />
                    </FormField>
                  </div>
                </div>

                {/* Participant Cards */}
                <div className="space-y-3 pt-4 border-t border-[#E8E5DA]">
                  <h3 className="font-serif text-xl text-[#203D2A]">
                    {t('groupBooking.participantsHeading', { count: participants.length })}
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {participants.map((p, idx) => (
                      <div
                        key={p.participantId}
                        className="rounded-2xl bg-white/85 border border-[#E8E5DA] p-4 space-y-3"
                      >
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A8794F]">
                          {idx === 0 && audience !== 'OTHER_PEOPLE'
                            ? t('groupBooking.guestOrganizerLabel')
                            : t('groupBooking.guestNumberLabel', { num: idx + 1 })}
                        </p>
                        <FormField
                          label={t('forms.fullName')}
                          required
                          error={errors[`participant_${idx}_name`]}
                        >
                          <input
                            type="text"
                            value={p.fullName}
                            onChange={(e) => updateParticipant(idx, { fullName: e.target.value })}
                            className={`${inputClassName} min-h-[44px]`}
                          />
                        </FormField>
                        <FormField
                          label={t('groupBooking.optionalPhone')}
                          error={errors[`participant_${idx}_phone`]}
                        >
                          <input
                            type="tel"
                            dir="ltr"
                            value={p.phone ?? ''}
                            onChange={(e) => updateParticipant(idx, { phone: e.target.value })}
                            placeholder="+251 ..."
                            className={`${inputClassName} min-h-[44px]`}
                          />
                        </FormField>
                        {!sameServiceForAll && (
                          <FormField
                            label={t('forms.service')}
                            required
                            error={errors[`participant_${idx}_service`]}
                          >
                            <select
                              value={p.serviceId}
                              onChange={(e) => updateParticipant(idx, { serviceId: e.target.value })}
                              className={`${inputClassName} min-h-[44px]`}
                            >
                              {activeServices.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {t(`services.items.${s.id}.name`, s.name)}
                                </option>
                              ))}
                            </select>
                          </FormField>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <FormField label={t('forms.specialRequests')} className="max-w-xl">
                  <textarea
                    rows={3}
                    value={requests}
                    onChange={(e) => setRequests(e.target.value)}
                    className={inputClassName}
                  />
                </FormField>
              </div>
            )}

            {/* Step 5: Review */}
            {step === 5 && selectedService && (
              <div className="space-y-6">
                <h2 className="font-serif text-2xl sm:text-3xl text-[#203D2A]">
                  {t('booking.step5Title')}
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
                  <div className="rounded-2xl bg-white/85 border border-[#E8E5DA] p-5 space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#A8794F]">
                      {t('booking.appointmentCard')}
                    </p>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#777B73]">{t('groupBooking.bookingType')}</span>
                      <span className="font-medium text-[#203D2A]">
                        {audience === 'JUST_ME'
                          ? t('groupBooking.justMe')
                          : audience === 'ME_AND_ANOTHER'
                          ? t('groupBooking.meAndAnother')
                          : t('groupBooking.otherPeople')}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#777B73]">{t('groupBooking.guestsLabel')}</span>
                      <span className="font-mono font-semibold tabular-nums">{participants.length}</span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#777B73]">{t('forms.date')}</span>
                      <span className="ltr-isolate">{formatEditorialDate(date)}</span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#777B73]">{t('booking.stepTime')}</span>
                      <span className="font-mono text-[#203D2A] tabular-nums ltr-isolate">
                        {formatTimeRange24(time, addMinutesToTime24(time, longestDuration))}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-[#E8E5DA] flex justify-between gap-3">
                      <span className="text-[#777B73]">{t('payments.amount')}</span>
                      <span className="font-semibold text-[#203D2A] tabular-nums ltr-isolate">
                        {pricing.totalPriceETB !== null
                          ? formatEtbPrice(pricing.totalPriceETB)
                          : t('common.priceTbd')}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#777B73]">{t('payments.deposit')}</span>
                      <span className="tabular-nums ltr-isolate">
                        {pricing.totalDepositRequiredETB !== null
                          ? formatEtbPrice(pricing.totalDepositRequiredETB)
                          : t('common.depositTbd')}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#777B73]">{t('payments.remaining')}</span>
                      <span className="tabular-nums ltr-isolate">
                        {pricing.remainingBalanceETB !== null
                          ? formatEtbPrice(pricing.remainingBalanceETB)
                          : t('common.depositTbd')}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white/85 border border-[#E8E5DA] p-5 space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#A8794F]">
                      {t('booking.guestCard')}
                    </p>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#777B73]">{t('forms.fullName')}</span>
                      <span className="font-medium text-end">{fullName}</span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#777B73]">{t('forms.email')}</span>
                      <span className="truncate ltr-isolate">{email}</span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-[#777B73]">{t('forms.phone')}</span>
                      <span className="font-mono tabular-nums ltr-isolate">{phone}</span>
                    </div>

                    <div className="pt-3 border-t border-[#E8E5DA] space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#315B36]">
                        {t('groupBooking.participantsBreakdown')}
                      </p>
                      {participants.map((p, idx) => {
                        const svc = services.find((s) => s.id === p.serviceId);
                        const priceItem = pricing.perParticipant[idx];
                        return (
                          <div
                            key={p.participantId}
                            className="flex items-center justify-between gap-3 text-xs rounded-xl bg-[#F5F1E7]/60 px-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-[#203D2A] truncate">{p.fullName}</p>
                              <p className="text-[#777B73] truncate">
                                {svc ? t(`services.items.${svc.id}.name`, svc.name) : p.serviceId}
                              </p>
                            </div>
                            <span className="font-mono tabular-nums ltr-isolate shrink-0 text-[#315B36]">
                              {priceItem?.priceETB !== null && priceItem?.priceETB !== undefined
                                ? formatEtbPrice(priceItem.priceETB)
                                : t('common.priceTbd')}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Clear Booking Status Lifecycle Note */}
                <div className="rounded-2xl bg-[#D5AA55]/12 border border-[#D5AA55]/38 p-4 text-xs text-[#6B4F19] leading-relaxed">
                  {t('groupBooking.statusClarityNote')}
                </div>
              </div>
            )}

            {/* Step 6: Payment Step */}
            {step === 6 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-serif text-2xl sm:text-3xl text-[#203D2A]">
                    {t('booking.step6Title')}
                  </h2>
                  <p className="mt-1 text-sm text-[#777B73]">{t('booking.step6Desc')}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    {
                      value: 'Chapa Checkout' as PaymentMethod,
                      title: t('booking.chapaTitle'),
                      desc: t('booking.chapaDesc'),
                      icon: ChapaBadgeIcon,
                    },
                    {
                      value: 'Telebirr' as PaymentMethod,
                      title: t('booking.telebirrTitle'),
                      desc: t('booking.telebirrDesc'),
                      icon: TelebirrBadgeIcon,
                    },
                    {
                      value: 'Pay at Spa' as PaymentMethod,
                      title: t('booking.spaTitle'),
                      desc: t('booking.spaDesc'),
                      icon: Store,
                    },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = paymentMethod === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          triggerHaptic('selection');
                          setPaymentMethod(opt.value);
                        }}
                        className={`rounded-2xl border p-5 text-start transition-all cursor-pointer tactile-press min-h-[120px] ${
                          active
                            ? 'border-[#65A84F] bg-[#65A84F]/10 ring-2 ring-[#65A84F]/20'
                            : 'border-[#E8E5DA] bg-white/80 hover:border-[#65A84F]/45'
                        }`}
                      >
                        <Icon className="h-6 w-6 text-[#315B36]" />
                        <p className="mt-3 font-medium text-sm text-[#203D2A]">{opt.title}</p>
                        <p className="mt-1 text-xs text-[#777B73] leading-relaxed">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Controls */}
        <div className="mt-8 pt-6 border-t border-[#E8E5DA] flex items-center justify-between gap-3">
          <AuraButton
            variant="secondary"
            disabled={step === 0}
            className="min-h-[44px]"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            {t('common.back')}
          </AuraButton>

          {step < steps.length - 1 ? (
            <AuraButton variant="primary" className="min-h-[44px]" onClick={nextStep}>
              {t('common.continue')}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </AuraButton>
          ) : (
            <AuraButton
              variant="primary"
              className="min-h-[44px]"
              disabled={submitting}
              onClick={confirmDemoBooking}
            >
              {t('booking.submitDemo')}
              <Check className="h-4 w-4" />
            </AuraButton>
          )}
        </div>
      </div>
    </div>
  );
};

export const BookingSuccessPage: React.FC = () => {
  const location = useLocation();
  const { t } = useTranslation();
  const { profile } = useCustomerIdentity();
  const state = location.state as { booking?: BookingRecord } | null;
  const booking = state?.booking;

  return (
    <div className="pt-28 sm:pt-36 pb-20 mx-auto max-w-2xl px-4 sm:px-6">
      <RevealBlock className="glass-light-strong rounded-3xl p-6 sm:p-10 text-center space-y-6">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#65A84F]/16 text-[#315B36]">
          <Check className="h-6 w-6" />
        </div>
        <div>
          <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
            {t('booking.confirmEyebrow')}
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-medium text-[#203D2A]">
            {t('booking.confirmTitle')}
          </h1>
          <p className="mt-2 text-sm text-[#777B73]">{t('booking.confirmSub')}</p>
        </div>

        {profile && (
          <div className="rounded-2xl bg-white/80 border border-[#65A84F]/30 px-4 py-3 flex items-center gap-3 text-start">
            <CustomerAvatar name={profile.displayName} photoURL={profile.photoURL} size="md" ring />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#203D2A] truncate">{profile.displayName}</p>
              <p className="text-xs text-[#777B73] ltr-isolate truncate">{profile.email}</p>
            </div>
          </div>
        )}

        <div className="rounded-2xl bg-white/85 border border-[#E8E5DA] p-5 text-start text-sm space-y-3">
          <div className="flex justify-between gap-4">
            <span className="text-[#777B73]">{t('payments.reference')}</span>
            <span className="font-mono font-medium text-[#203D2A] ltr-isolate">
              {booking?.reference ?? 'AURA-DEMO-PREVIEW'}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#777B73]">{t('forms.service')}</span>
            <span className="font-medium text-end">{booking?.serviceName ?? '—'}</span>
          </div>
          {booking?.participants && booking.participants.length > 1 && (
            <div className="space-y-1.5 pt-2 border-t border-[#E8E5DA]">
              <p className="text-xs font-semibold text-[#315B36]">
                {t('groupBooking.participantsHeading', { count: booking.participants.length })}
              </p>
              {booking.participants.map((p) => (
                <div key={p.participantId} className="flex justify-between gap-2 text-xs text-[#292E29]">
                  <span>{p.fullName}</span>
                  <span className="text-[#777B73]">{p.serviceNameSnapshot}</span>
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-between gap-4">
            <span className="text-[#777B73]">{t('forms.date')}</span>
            <span className="ltr-isolate">
              {booking?.date ? formatEditorialDate(booking.date) : '—'}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#777B73]">{t('booking.stepTime')}</span>
            <span className="font-mono tabular-nums text-[#203D2A] ltr-isolate">
              {booking ? formatTimeRange24(booking.startTime, booking.endTime) : '14:00'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#E8E5DA]">
            <span className="text-[#777B73]">{t('payments.booking')}</span>
            <BookingStatusBadge status={booking?.bookingStatus ?? 'Awaiting Deposit'} />
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#777B73]">{t('payments.status')}</span>
            <PaymentStatusBadge status={booking?.paymentStatus ?? 'Initiated'} />
          </div>
        </div>

        <p className="text-xs text-[#777B73] leading-relaxed">{t('booking.nextSteps')}</p>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link to="/account/bookings">
            <AuraButton variant="primary" className="min-h-[44px]">
              {t('booking.viewPortal')}
            </AuraButton>
          </Link>
          <Link to="/">
            <AuraButton variant="secondary" className="min-h-[44px]">
              {t('booking.returnHome')}
            </AuraButton>
          </Link>
        </div>
      </RevealBlock>
    </div>
  );
};
