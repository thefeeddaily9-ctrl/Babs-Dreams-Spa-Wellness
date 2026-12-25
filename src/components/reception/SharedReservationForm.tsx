import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';
import {
  allocateGroupCapacity,
  computeServiceAvailabilityAt,
  getEffectiveDurationMinutes,
  getMaxCapacityForService,
  suggestAlternativeSlots,
} from '@/src/services/bookings/capacityEngine';
import {
  buildWhatsAppClickToChatUrl,
  formatActivePaymentInstructions,
  normalizeLocale,
  normalizePhoneForMatch,
  renderMessageTemplate,
} from '@/src/services/business/businessConfig';
import {
  applyVipDiscountToMinor,
  getVipBadgeClasses,
  resolveCustomerVipTier,
} from '@/src/services/business/vipMembership';
import { WhatsAppIcon } from '@/src/components/common/BrandIcons';
import { TimePicker24h } from '@/src/components/forms/TimePicker24h';
import { FormField, inputClassName } from '@/src/components/common/UiPrimitives';
import { AuraButton } from '@/src/components/common/GlassMotion';
import { formatDateTime24, getTodayIso } from '@/src/utils/timeFormat';
import { formatEtbFromMinor, parseEtbInputToMinor, toMinorUnits } from '@/src/utils/money';
import type {
  BookingRecord,
  BookingSource,
  CommunicationChannel,
  CustomerRecord,
} from '@/src/types';
import { useTranslation } from 'react-i18next';

export interface SharedReservationFormProps {
  source: BookingSource; // 'PHONE' | 'WALK_IN'
  heading: string;
  subtitle: string;
  defaultCustomerId?: string;
  onSuccess?: (created: BookingRecord) => void;
}

interface GuestRow {
  participantId: string;
  fullName: string;
  phone: string;
  serviceId: string;
}

export const SharedReservationForm: React.FC<SharedReservationFormProps> = ({
  source,
  heading,
  subtitle,
  defaultCustomerId,
  onSuccess,
}) => {
  const {
    services,
    serviceCapacities,
    bookings,
    customers,
    businessProfile,
    paymentMethods,
    messageTemplates,
    vipTiers,
    addBooking,
    addCustomer,
    recordCommunicationLog,
    recordDirectPayment,
    checkInBooking,
    pushToast,
  } = useAura();
  const { i18n, t } = useTranslation();
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const WIZARD_STEPS: Array<{ id: 1 | 2 | 3 | 4 | 5; label: string }> = [
    { id: 1, label: t('bookingWizard.step1', 'Customer') },
    { id: 2, label: t('bookingWizard.step2', 'Services') },
    { id: 3, label: t('bookingWizard.step3', 'Schedule') },
    { id: 4, label: t('bookingWizard.step4', 'Payment') },
    { id: 5, label: t('bookingWizard.step5', 'Review') },
  ];

  const initialCustomer = defaultCustomerId
    ? customers.find((c) => c.id === defaultCustomerId)
    : undefined;

  const activeServices = useMemo(() => services.filter((s) => s.active), [services]);
  const defaultServiceId = activeServices[0]?.id ?? 'single-body-massage';

  const [customerLookup, setCustomerLookup] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    initialCustomer?.id ?? null
  );
  const [fullName, setFullName] = useState(initialCustomer?.fullName ?? '');
  const [phone, setPhone] = useState(initialCustomer?.phone ?? '');
  const [altPhone, setAltPhone] = useState('');
  const [email, setEmail] = useState(initialCustomer?.email ?? '');
  const [preferredChannel, setPreferredChannel] = useState<CommunicationChannel>(
    initialCustomer?.preferredChannel ?? 'whatsapp'
  );

  // Walk-in immediate payment recording (uses the exact same immutable financial ledger)
  const [recordWalkInPaymentNow, setRecordWalkInPaymentNow] = useState(source === 'WALK_IN');
  const [walkInPayChannel, setWalkInPayChannel] = useState('Cash at Reception');
  const [walkInAmountInput, setWalkInAmountInput] = useState('');
  const [walkInExternalRef, setWalkInExternalRef] = useState('');
  const [walkInCheckInNow, setWalkInCheckInNow] = useState(source === 'WALK_IN');

  const [serviceId, setServiceId] = useState(defaultServiceId);
  const [date, setDate] = useState(getTodayIso());
  const [startTime, setStartTime] = useState(() => {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = now.getMinutes() < 30 ? '00' : '30';
    return `${h}:${m}`;
  });
  const [guestCount, setGuestCount] = useState(1);
  const [mixedMode, setMixedMode] = useState(false);
  const [guestRows, setGuestRows] = useState<GuestRow[]>([]);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [createdBooking, setCreatedBooking] = useState<BookingRecord | null>(null);

  const selectedService = services.find((s) => s.id === serviceId);
  const durationMinutes = getEffectiveDurationMinutes(selectedService);

  const maxServiceUnits = useMemo(
    () => getMaxCapacityForService(serviceCapacities, serviceId),
    [serviceCapacities, serviceId]
  );

  const liveAvailability = useMemo(
    () =>
      computeServiceAvailabilityAt({
        serviceId,
        date,
        startTime,
        durationMinutes,
        bookings,
        capacities: serviceCapacities,
        services,
      }),
    [serviceId, date, startTime, durationMinutes, bookings, serviceCapacities, services]
  );

  const suggestions = useMemo(() => {
    if (liveAvailability.availableUnits >= guestCount) return null;
    return suggestAlternativeSlots({
      serviceId,
      targetDate: date,
      preferredTime: startTime,
      requestedUnits: guestCount,
      durationMinutes,
      stepMinutes: 30,
      bookings,
      capacities: serviceCapacities,
      services,
      openingHours: businessProfile.openingHours,
    });
  }, [
    liveAvailability.availableUnits,
    guestCount,
    serviceId,
    date,
    startTime,
    durationMinutes,
    bookings,
    serviceCapacities,
    services,
    businessProfile.openingHours,
  ]);

  const matchingCustomers = useMemo(() => {
    const q = customerLookup.trim().toLowerCase();
    const qNorm = normalizePhoneForMatch(customerLookup);
    if (!q) return [];
    return customers
      .filter(
        (c) =>
          c.fullName.toLowerCase().includes(q) ||
          (qNorm && (c.phoneNormalized || normalizePhoneForMatch(c.phone)).includes(qNorm)) ||
          c.phone.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [customerLookup, customers]);

  const applyExistingCustomer = (c: CustomerRecord) => {
    setSelectedCustomerId(c.id);
    setFullName(c.fullName);
    setPhone(c.phone);
    setEmail(c.email === '—' ? '' : c.email);
    setPreferredChannel(c.preferredChannel ?? 'whatsapp');
    setCustomerLookup('');
  };

  const handleToggleMixedMode = (enable: boolean) => {
    setMixedMode(enable);
    if (enable && guestRows.length === 0) {
      const count = Math.max(2, guestCount);
      setGuestRows(
        Array.from({ length: count }, (_, idx) => ({
          participantId: `g-${Date.now()}-${idx}`,
          fullName: idx === 0 ? fullName || 'Guest 1' : `Guest ${idx + 1}`,
          phone: idx === 0 ? phone : '',
          serviceId,
        }))
      );
      setGuestCount(count);
    }
  };

  const effectiveParticipantItems = useMemo(() => {
    if (mixedMode && guestRows.length > 0) {
      return guestRows.map((row) => ({
        participantId: row.participantId,
        serviceId: row.serviceId,
        durationMinutes: getEffectiveDurationMinutes(services.find((s) => s.id === row.serviceId)),
      }));
    }
    return Array.from({ length: Math.max(1, guestCount) }, (_, idx) => ({
      participantId: `p-${idx + 1}`,
      serviceId,
      durationMinutes,
    }));
  }, [mixedMode, guestRows, guestCount, serviceId, durationMinutes, services]);

  const matchedVipCustomer = useMemo(() => {
    if (selectedCustomerId) {
      return customers.find((c) => c.id === selectedCustomerId) ?? null;
    }
    const norm = normalizePhoneForMatch(phone);
    if (norm.length >= 7) {
      return (
        customers.find(
          (c) => (c.phoneNormalized || normalizePhoneForMatch(c.phone)) === norm
        ) ?? null
      );
    }
    return null;
  }, [customers, selectedCustomerId, phone]);

  const resolvedVip = useMemo(
    () => resolveCustomerVipTier(matchedVipCustomer, vipTiers),
    [matchedVipCustomer, vipTiers]
  );

  const estimatedTotal = useMemo(() => {
    let allPriced = true;
    let sum = 0;
    for (const item of effectiveParticipantItems) {
      const svc = services.find((s) => s.id === item.serviceId);
      if (typeof svc?.priceAmount === 'number' && svc.priceAmount >= 0) {
        sum += svc.priceAmount;
      } else {
        allPriced = false;
      }
    }
    return allPriced ? sum : null;
  }, [effectiveParticipantItems, services]);

  const vipPricing = useMemo(() => {
    if (estimatedTotal === null) return null;
    const subtotalMinor = toMinorUnits(estimatedTotal);
    const { discountMinor, finalMinor } = applyVipDiscountToMinor(
      subtotalMinor,
      resolvedVip.hasDiscount ? resolvedVip.tier.discountPercent : 0
    );
    return {
      subtotalMinor,
      discountMinor,
      finalMinor,
      finalEtb: finalMinor / 100,
    };
  }, [estimatedTotal, resolvedVip]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!isOnline) {
      pushToast(
        t('offline.saveBlockedTitle', 'Offline — cannot save yet'),
        t('offline.saveBlockedDesc', 'Your draft is kept on this screen. Reconnect before saving the booking or recording payment.'),
        'warning'
      );
      return;
    }

    const nextErrors: Record<string, string> = {};
    if (!fullName.trim()) nextErrors.fullName = 'Customer full name is required.';
    if (!phone.trim() || phone.trim().length < 7) {
      nextErrors.phone = 'Valid phone number is required.';
    }
    if (email.trim() && !email.includes('@')) {
      nextErrors.email = 'Enter a valid email or leave blank.';
    }

    const allocation = allocateGroupCapacity({
      date,
      startTime,
      items: effectiveParticipantItems,
      bookings,
      capacities: serviceCapacities,
      services,
      openingHours: businessProfile.openingHours,
    });

    if (!allocation.success) {
      nextErrors.capacity = allocation.error || 'Selected capacity is unavailable.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      if (nextErrors.fullName || nextErrors.phone || nextErrors.email) setWizardStep(1);
      else if (nextErrors.capacity) setWizardStep(3);
      return;
    }

    setIsSubmitting(true);

    // Resolve or create customer record cleanly (no duplicate phone guard violation)
    let resolvedCustomerId = selectedCustomerId || '';
    if (!resolvedCustomerId) {
      const res = addCustomer({
        fullName: fullName.trim(),
        firstName: fullName.trim().split(' ')[0],
        phone: phone.trim(),
        phoneVerified: false,
        email: email.trim() || '—',
        preferredChannel,
        communicationConsent: true,
        status: 'New',
      });
      resolvedCustomerId = res.ok && res.customer ? res.customer.id : res.duplicate?.id || `cus-${Date.now()}`;
    }

    const totalGuests = effectiveParticipantItems.length;
    const isGroup = totalGuests > 1;
    const unitLabel = allocation.assignments.map((a) => a.unitLabel).join(', ');
    const unitIds = allocation.assignments.map((a) => a.unitId);
    const firstAssign = allocation.assignments[0];

    const distinctServiceNames = Array.from(
      new Set(
        effectiveParticipantItems.map(
          (item) => services.find((s) => s.id === item.serviceId)?.name ?? item.serviceId
        )
      )
    );

    const estimatedMinor = vipPricing ? vipPricing.finalMinor : null;
    const vipDiscountMinor =
      vipPricing && vipPricing.discountMinor > 0 ? vipPricing.discountMinor : undefined;
    const finalTotalEtb = vipPricing ? vipPricing.finalEtb : estimatedTotal;
    const walkInPaidMinor =
      source === 'WALK_IN' && recordWalkInPaymentNow
        ? parseEtbInputToMinor(walkInAmountInput)
        : null;

    if (source === 'WALK_IN' && recordWalkInPaymentNow && (walkInPaidMinor === null || walkInPaidMinor <= 0)) {
      setErrors({ walkInAmount: 'Enter the exact positive ETB amount received before confirming.' });
      setWizardStep(4);
      setIsSubmitting(false);
      return;
    }

    const holdExpiresAt =
      source === 'PHONE' && businessProfile.holdEnabled && (businessProfile.holdMinutes ?? 0) > 0
        ? formatDateTime24(new Date(Date.now() + (businessProfile.holdMinutes ?? 30) * 60000))
        : undefined;

    const created = addBooking({
      serviceId: effectiveParticipantItems[0].serviceId,
      serviceName: distinctServiceNames.join(', '),
      customerId: resolvedCustomerId,
      customerName: fullName.trim(),
      customerFirstName: fullName.trim().split(' ')[0],
      customerPhone: phone.trim(),
      alternativePhone: altPhone.trim() || undefined,
      customerEmail: email.trim() || '—',
      date,
      endDate: firstAssign.endDate > date ? firstAssign.endDate : undefined,
      startTime,
      endTime: firstAssign.endTime,
      assignedStaffId: '',
      assignedStaffName: '',
      resourceName: unitLabel,
      capacityUnitLabel: unitLabel,
      assignedUnitIds: unitIds,
      source,
      // Payment-first rule: unpaid telephone requests stay PAYMENT_PENDING and NEVER appear as confirmed calendar reservations
      bookingStatus: 'Awaiting Deposit',
      requestStatus: 'PAYMENT_PENDING',
      financialPaymentState: 'NOT_PAID',
      paymentStatus: 'Pending',
      manualPaymentStatus: 'Not requested',
      preferredChannel,
      totalAmountMinor: estimatedMinor,
      verifiedPaidMinor: 0,
      holdExpiresAt,
      vipTierApplied: resolvedVip.isVip ? resolvedVip.tier.id : undefined,
      vipTierLabel: resolvedVip.isVip ? resolvedVip.tier.name : undefined,
      vipDiscountPercent: resolvedVip.hasDiscount ? resolvedVip.tier.discountPercent : undefined,
      vipDiscountAmountMinor: vipDiscountMinor,
      priorityBooking: resolvedVip.tier.priorityBooking || undefined,
      priceLabel:
        estimatedMinor !== null ? formatEtbFromMinor(estimatedMinor) : 'TBD',
      depositLabel: 'TBD',
      paidLabel: 'Awaiting payment',
      remainingLabel:
        estimatedMinor !== null ? formatEtbFromMinor(estimatedMinor) : 'TBD',
      isGroupBooking: isGroup,
      bookingAudience: isGroup ? 'ME_AND_ANOTHER' : 'JUST_ME',
      participantCount: totalGuests,
      participants: isGroup
        ? effectiveParticipantItems.map((item, idx) => {
            const svc = services.find((s) => s.id === item.serviceId);
            const row = mixedMode ? guestRows[idx] : undefined;
            const alloc = allocation.assignments[idx];
            return {
              participantId: item.participantId,
              fullName: row?.fullName?.trim() || (idx === 0 ? fullName.trim() : `Guest ${idx + 1}`),
              phone: row?.phone?.trim() || undefined,
              serviceId: item.serviceId,
              serviceNameSnapshot: svc?.name ?? item.serviceId,
              priceETB: svc?.priceAmount ?? null,
              depositRequiredETB: null,
              durationMinutes: svc?.durationMinutes ?? null,
              assignedOperatorId: null,
              assignedOperatorName: null,
              assignedResourceIds: alloc ? [alloc.unitId] : [],
              capacityUnitId: alloc?.unitId,
              participantStatus: 'PENDING',
            };
          })
        : undefined,
      totalPriceETB: finalTotalEtb,
      remainingBalanceETB: finalTotalEtb,
      notes: notes.trim() || undefined,
    });

    if (source === 'WALK_IN' && recordWalkInPaymentNow && walkInPaidMinor !== null && walkInPaidMinor > 0) {
      const payRes = recordDirectPayment({
        bookingId: created.id,
        amountMinor: walkInPaidMinor,
        paymentChannel: walkInPayChannel,
        externalReference: walkInExternalRef.trim() || undefined,
        communicationChannel: 'in_person',
        description: `Walk-in ${walkInPayChannel} payment (${created.reference})`,
        recordedBy: 'Reception Lead',
        recordedByRole: 'Receptionist',
        confirmBookingIfPossible: true,
      });
      if (payRes.ok && walkInCheckInNow && !payRes.capacityConflict) {
        checkInBooking({
          bookingId: created.id,
          actor: 'Reception Lead',
          role: 'Receptionist',
        });
      }
    }

    setCreatedBooking(created);
    setIsSubmitting(false);
    onSuccess?.(created);
    pushToast(
      source === 'WALK_IN'
        ? recordWalkInPaymentNow
          ? 'Walk-in paid & registered'
          : 'Walk-in saved as PAYMENT_PENDING'
        : 'Telephone request saved (PAYMENT_PENDING)',
      `${created.reference} · ${created.date} ${created.startTime} (${unitLabel})`,
      'success'
    );
  };

  if (createdBooking) {
    const activeLocale = normalizeLocale(i18n.language);
    const tplKey =
      source === 'PHONE' ? 'payment_instructions' : 'booking_confirmed';
    const shareText = renderMessageTemplate(messageTemplates[activeLocale][tplKey], {
      customerName: createdBooking.customerName,
      reference: createdBooking.reference,
      serviceName: createdBooking.serviceName,
      guests: createdBooking.participantCount ?? 1,
      date: createdBooking.date,
      startTime: createdBooking.startTime,
      endTime:
        createdBooking.endTime +
        (createdBooking.endDate ? ` (+1d ${createdBooking.endDate})` : ''),
      totalAmount: createdBooking.priceLabel,
      depositAmount: createdBooking.depositLabel,
      remainingBalance: createdBooking.remainingLabel,
      paymentInstructions: formatActivePaymentInstructions(paymentMethods),
      location: businessProfile.locationLabel,
      mapsUrl: businessProfile.googleMapsUrl,
    });
    const waUrl = buildWhatsAppClickToChatUrl(createdBooking.customerPhone, shareText);

    return (
      <div className="space-y-6 max-w-3xl text-start">
        <div className="glass-light rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 rounded-2xl bg-[#E9F3E5] text-[#234F29] flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-serif text-3xl text-[#203D2A]">
                {source === 'WALK_IN' ? 'Walk-in Registered' : 'Booking Created'}
              </h1>
              <p className="text-sm text-[#777B73] mt-1 tabular-nums ltr-isolate">
                Reference <strong>{createdBooking.reference}</strong> · {createdBooking.date} ·{' '}
                {createdBooking.startTime}–{createdBooking.endTime}
                {createdBooking.endDate ? ` (+1d ${createdBooking.endDate})` : ''}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-[#F5F2EA] rounded-2xl p-4">
            <div>
              <p className="text-[#777B73]">Guest</p>
              <p className="font-semibold text-[#203D2A] mt-0.5">{createdBooking.customerName}</p>
            </div>
            <div>
              <p className="text-[#777B73]">Service & Count</p>
              <p className="font-semibold text-[#203D2A] mt-0.5">
                {createdBooking.serviceName} ({createdBooking.participantCount ?? 1})
              </p>
            </div>
            <div>
              <p className="text-[#777B73]">Assigned Unit(s)</p>
              <p className="font-semibold text-[#203D2A] mt-0.5">
                {createdBooking.capacityUnitLabel || createdBooking.resourceName}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-[#203D2A]">
              Share Details Manually via WhatsApp / Telegram
            </p>
            <textarea
              readOnly
              rows={7}
              value={shareText}
              className="w-full rounded-xl border border-[#DDD8CC] bg-[#FAF9F4] p-3 text-xs text-[#203D2A] leading-relaxed"
            />
            <div className="flex flex-wrap gap-2">
              <AuraButton
                variant="primary"
                size="sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(shareText);
                    recordCommunicationLog({
                      bookingId: createdBooking.id,
                      channel: 'copy',
                      templateKey: 'booking_details',
                      messagePreview: shareText.slice(0, 140),
                      recordedBy: 'Reception Lead',
                      recordedByRole: 'Receptionist',
                      deliveryNote: 'Copied booking details manually.',
                    });
                    pushToast('Details copied', 'Paste into WhatsApp or Telegram.', 'success');
                  } catch {
                    pushToast('Copy failed', 'Select and copy the message text manually.', 'warning');
                  }
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Details
              </AuraButton>
              {waUrl && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366]/15 text-[#146C35] border border-[#25D366]/40 px-3.5 py-2 text-xs font-medium"
                >
                  <WhatsAppIcon className="h-3.5 w-3.5" />
                  Open WhatsApp
                </a>
              )}
              <AuraButton variant="secondary" size="sm" onClick={() => navigate('/reception/calendar')}>
                Open Calendar
              </AuraButton>
              <AuraButton
                variant="ghost"
                size="sm"
                onClick={() => {
                  setCreatedBooking(null);
                  setFullName('');
                  setPhone('');
                  setAltPhone('');
                  setEmail('');
                  setNotes('');
                  setWalkInAmountInput('');
                  setWalkInExternalRef('');
                  setSelectedCustomerId(null);
                  setGuestCount(1);
                  setMixedMode(false);
                  setGuestRows([]);
                }}
              >
                Create Another
              </AuraButton>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const showStep = (step: 1 | 2 | 3 | 4 | 5) => wizardStep === step;

  return (
    <div className="space-y-5 max-w-4xl text-start">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#203D2A]">{heading}</h1>
        <p className="text-sm text-[#777B73] mt-1">{subtitle}</p>
      </div>

      {!isOnline && (
        <div
          role="alert"
          className="rounded-2xl border border-[#D5AA55]/70 bg-[#203D2A] text-[#F5F1E7] px-4 py-3 text-xs flex items-start gap-2.5"
        >
          <WifiOff className="h-4 w-4 text-[#D5AA55] shrink-0 mt-0.5" />
          <span>
            {t(
              'offline.bookingGuard',
              'You are currently offline. You can prepare this booking draft safely, but saving and payment confirmation are paused until your connection returns.'
            )}
          </span>
        </div>
      )}

      {/* 5-Step Mobile & Tablet Stepper (Desktop shows full form simultaneously) */}
      <div className="lg:hidden overflow-x-auto no-scrollbar -mx-1 px-1">
        <div className="inline-flex min-w-full gap-1.5" role="tablist" aria-label="Booking steps">
          {WIZARD_STEPS.map((s) => {
            const active = wizardStep === s.id;
            const completed = wizardStep > s.id;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setWizardStep(s.id)}
                className={`flex-1 min-w-[66px] min-h-[44px] rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-[#203D2A] bg-[#203D2A] text-[#F5F1E7]'
                    : completed
                    ? 'border-[#65A84F]/50 bg-[#E9F3E5] text-[#234F29]'
                    : 'border-[#E5E0D3] bg-white/85 text-[#5C615B]'
                }`}
              >
                <span className="tabular-nums me-1">{s.id}.</span>
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="glass-light rounded-3xl p-4 sm:p-7 space-y-6" noValidate>
        {/* STEP 1 — Customer Lookup & Details */}
        <div className={showStep(1) ? 'block space-y-5' : 'hidden lg:block space-y-5'}>
        {/* Existing customer lookup */}
        <div className="space-y-2 pb-4 border-b border-[#E8E5DA]">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-[#203D2A] uppercase tracking-wider">
              Existing Customer Lookup
            </label>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#315B36]">
              Source: {source === 'WALK_IN' ? 'Walk-in' : 'Phone Booking'}
            </span>
          </div>
          <div className="relative">
            <Search className="h-4 w-4 text-[#777B73] absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={customerLookup}
              onChange={(e) => setCustomerLookup(e.target.value)}
              placeholder="Search existing guest by name or phone..."
              className={`${inputClassName} ps-9`}
            />
          </div>
          {matchingCustomers.length > 0 && (
            <div className="rounded-xl border border-[#DDD8CC] bg-white divide-y divide-[#EFECE3]">
              {matchingCustomers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => applyExistingCustomer(c)}
                  className="w-full px-3.5 py-2.5 text-start hover:bg-[#F5F2EA] flex items-center justify-between gap-2 cursor-pointer text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#203D2A]">{c.fullName}</p>
                    <p className="text-[#777B73] tabular-nums ltr-isolate">{c.phone}</p>
                  </div>
                  <span className="text-[#315B36] font-medium">Use guest</span>
                </button>
              ))}
            </div>
          )}
          {selectedCustomerId && (
            <div className="inline-flex items-center gap-2 rounded-lg bg-[#E9F3E5] text-[#234F29] px-3 py-1.5 text-xs font-medium">
              <UserCheck className="h-3.5 w-3.5" />
              Linked to existing customer
              <button
                type="button"
                onClick={() => setSelectedCustomerId(null)}
                className="underline ms-1 cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {/* Customer Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Full Name" required error={errors.fullName}>
            <input
              type="text"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (selectedCustomerId) setSelectedCustomerId(null);
              }}
              placeholder="Customer full name"
              className={inputClassName}
            />
          </FormField>
          <FormField label="Phone Number" required error={errors.phone}>
            <input
              type="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+251 ..."
              className={`${inputClassName} tabular-nums`}
            />
          </FormField>
          <FormField label="Alternative Phone (Optional)">
            <input
              type="tel"
              dir="ltr"
              value={altPhone}
              onChange={(e) => setAltPhone(e.target.value)}
              placeholder="+251 ..."
              className={`${inputClassName} tabular-nums`}
            />
          </FormField>
          <FormField label="Email Address (Optional)" error={errors.email}>
            <input
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="optional@example.com"
              className={inputClassName}
            />
          </FormField>
          <FormField label="Preferred Contact Channel">
            <select
              value={preferredChannel}
              onChange={(e) => setPreferredChannel(e.target.value as CommunicationChannel)}
              className={inputClassName}
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="telegram">Telegram</option>
              <option value="telephone">Telephone</option>
            </select>
          </FormField>
        </div>
        </div>

        {/* STEP 2 & 3 — Services, Participants & 24/7 Schedule */}
        <div className={showStep(2) || showStep(3) ? 'space-y-4 pt-3 lg:border-t lg:border-[#E8E5DA]' : 'hidden lg:block space-y-4 pt-3 border-t border-[#E8E5DA]'}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#203D2A]">Service, 24/7 Schedule & Capacity</h2>
            <label className="inline-flex items-center gap-2 text-xs text-[#4C5149] cursor-pointer">
              <input
                type="checkbox"
                checked={mixedMode}
                onChange={(e) => handleToggleMixedMode(e.target.checked)}
                className="rounded border-[#C8C2B4] text-[#315B36]"
              />
              Group with different services
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {!mixedMode && (
              <FormField label="Service (11 available)" required>
                <select
                  value={serviceId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setServiceId(nextId);
                    const cap = getMaxCapacityForService(serviceCapacities, nextId);
                    if (cap > 0 && guestCount > cap) setGuestCount(cap);
                  }}
                  className={inputClassName}
                >
                  {activeServices.map((s) => {
                    const cap = getMaxCapacityForService(serviceCapacities, s.id);
                    return (
                      <option key={s.id} value={s.id}>
                        {s.name} ({cap} {cap === 1 ? 'unit' : 'units'})
                      </option>
                    );
                  })}
                </select>
              </FormField>
            )}
            <FormField label="Date" required>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={`${inputClassName} tabular-nums ltr-isolate`}
              />
            </FormField>
            <FormField label="Start Time (24-hour, 24/7)">
              <TimePicker24h value={startTime} onChange={setStartTime} />
            </FormField>
            {!mixedMode && (
              <FormField
                label="Guests"
                hint={`Service capacity: ${maxServiceUnits} ${maxServiceUnits === 1 ? 'unit' : 'units'} total`}
              >
                <select
                  value={guestCount}
                  onChange={(e) => setGuestCount(Number(e.target.value))}
                  className={`${inputClassName} tabular-nums`}
                >
                  {Array.from({ length: Math.max(1, maxServiceUnits) }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'guest' : 'guests'}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
          </div>

          {mixedMode && (
            <div className="rounded-2xl bg-[#FAF9F4] border border-[#E5E0D3] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#203D2A]">
                  Group Participants ({guestRows.length})
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setGuestRows((prev) => [
                      ...prev,
                      {
                        participantId: `g-${Date.now()}-${prev.length}`,
                        fullName: `Guest ${prev.length + 1}`,
                        phone: '',
                        serviceId,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-[#203D2A] text-white px-2.5 py-1 text-xs font-medium cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Guest
                </button>
              </div>
              <div className="space-y-2">
                {guestRows.map((row, idx) => (
                  <div
                    key={row.participantId}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-xl border border-[#E5E0D3]"
                  >
                    <input
                      type="text"
                      value={row.fullName}
                      onChange={(e) =>
                        setGuestRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, fullName: e.target.value } : r))
                        )
                      }
                      placeholder={`Guest ${idx + 1} name`}
                      className="sm:col-span-4 h-9 rounded-lg border border-[#DDD8CC] px-2.5 text-xs"
                    />
                    <select
                      value={row.serviceId}
                      onChange={(e) =>
                        setGuestRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, serviceId: e.target.value } : r))
                        )
                      }
                      className="sm:col-span-5 h-9 rounded-lg border border-[#DDD8CC] px-2.5 text-xs"
                    >
                      {activeServices.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      value={row.phone}
                      onChange={(e) =>
                        setGuestRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, phone: e.target.value } : r))
                        )
                      }
                      placeholder="Phone (opt.)"
                      className="sm:col-span-2 h-9 rounded-lg border border-[#DDD8CC] px-2.5 text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={guestRows.length <= 1}
                      onClick={() => setGuestRows((prev) => prev.filter((_, i) => i !== idx))}
                      className="sm:col-span-1 h-9 rounded-lg flex items-center justify-center text-[#8B2323] hover:bg-[#FDF2F2] disabled:opacity-30 cursor-pointer"
                      aria-label="Remove guest"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live Capacity Readout */}
          {!mixedMode && (
            <div
              className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                liveAvailability.availableUnits >= guestCount
                  ? liveAvailability.status === 'limited'
                    ? 'bg-[#FEF7E6] border-[#D5AA55]/55'
                    : 'bg-[#F1F8EE] border-[#65A84F]/40'
                  : 'bg-[#FDF2F2] border-[#D16969]/45'
              }`}
            >
              <div>
                <p className="text-sm font-semibold text-[#203D2A] flex items-center gap-2 flex-wrap">
                  <span>{liveAvailability.displayName}</span>
                  {selectedService?.isVip && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[#FBF3DA] text-[#7A530B] border border-[#C99B3B]/45">
                      <Sparkles className="h-2.5 w-2.5" /> VIP Pool
                    </span>
                  )}
                </p>
                <p className="text-xs text-[#4C5149] mt-0.5 tabular-nums ltr-isolate">
                  {date} · {liveAvailability.startTime}–{liveAvailability.endTime}
                  {liveAvailability.crossesMidnight ? ` (+1d ${liveAvailability.endDate})` : ''} ·{' '}
                  <strong>
                    {liveAvailability.availableUnits} / {liveAvailability.activeUnits} available
                  </strong>
                  {liveAvailability.reservedUnits > 0
                    ? ` (${liveAvailability.reservedUnits} booked)`
                    : ''}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold border ${
                  liveAvailability.availableUnits >= guestCount
                    ? liveAvailability.status === 'limited'
                      ? 'bg-white/80 text-[#7A530B] border-[#D5AA55]/60'
                      : 'bg-white/80 text-[#234F29] border-[#65A84F]/45'
                    : 'bg-white/80 text-[#8B2323] border-[#D16969]/55'
                }`}
              >
                {liveAvailability.availableUnits >= guestCount
                  ? `${liveAvailability.status === 'limited' ? 'Limited' : 'Available'}`
                  : 'Insufficient capacity'}
              </span>
            </div>
          )}

          {suggestions && (suggestions.nextAvailable || suggestions.laterSameDay.length > 0) && (
            <div className="rounded-xl bg-[#FAF9F4] border border-[#E5E0D3] p-3 space-y-2">
              <p className="text-[11px] font-semibold text-[#6B4F19]">Suggested available times:</p>
              <div className="flex flex-wrap gap-1.5">
                {suggestions.nextAvailable && (
                  <button
                    type="button"
                    onClick={() => {
                      setDate(suggestions.nextAvailable!.date);
                      setStartTime(suggestions.nextAvailable!.startTime);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#E9F3E5] text-[#234F29] text-xs font-medium cursor-pointer tabular-nums ltr-isolate"
                  >
                    {suggestions.nextAvailable.date} {suggestions.nextAvailable.startTime} (
                    {suggestions.nextAvailable.availableUnits} free)
                  </button>
                )}
                {suggestions.laterSameDay.slice(0, 3).map((s) => (
                  <button
                    key={s.startTime}
                    type="button"
                    onClick={() => setStartTime(s.startTime)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#DDD8CC] text-[#203D2A] text-xs font-medium cursor-pointer tabular-nums ltr-isolate"
                  >
                    {s.startTime}
                  </button>
                ))}
              </div>
            </div>
          )}

          {errors.capacity && (
            <div className="rounded-xl bg-[#FDF2F2] border border-[#D16969]/50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#8B2323]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errors.capacity}</span>
            </div>
          )}
        </div>

        {/* STEP 4 — Notes & Payment Details */}
        <div className={showStep(4) ? 'block space-y-4' : 'hidden lg:block space-y-4'}>
        <FormField label="Notes / Special Requests">
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional guest preferences or arrival notes"
            className={inputClassName}
          />
        </FormField>

        {/* Payment-first workflow / Walk-in immediate payment */}
        {source === 'PHONE' ? (
          <div className="rounded-2xl bg-[#FEF7E6] border border-[#D5AA55]/55 p-4 text-xs text-[#6B4F19] space-y-1">
            <p className="font-semibold flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Payment-First Booking Request (Not Confirmed Yet)
            </p>
            <p>
              Telephone bookings are saved as <strong>Waiting for Bank SMS</strong>. Once the guest transfers and you verify the bank SMS, click <strong>Confirm Booking</strong> once in Payments.
            </p>
            {businessProfile.holdEnabled ? (
              <p className="font-medium">
                Temporary capacity hold is active: this slot will be held for{' '}
                <span className="font-mono tabular-nums">{businessProfile.holdMinutes ?? 30}</span>{' '}
                minutes pending payment proof.
              </p>
            ) : (
              <p>
                Temporary hold policy is currently disabled — capacity is rechecked when verifying payment before confirmation.
              </p>
            )}
          </div>
        ) : (
          <div className="rounded-2xl bg-[#FAF9F4] border border-[#E5E0D3] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#203D2A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={recordWalkInPaymentNow}
                  onChange={(e) => setRecordWalkInPaymentNow(e.target.checked)}
                  className="accent-[#315B36]"
                />
                Record Walk-in Payment Now (posts to immutable Financial Ledger)
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#4C5149] cursor-pointer">
                <input
                  type="checkbox"
                  checked={walkInCheckInNow}
                  onChange={(e) => setWalkInCheckInNow(e.target.checked)}
                  disabled={!recordWalkInPaymentNow}
                  className="accent-[#315B36]"
                />
                Check in immediately after payment
              </label>
            </div>
            {recordWalkInPaymentNow && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <FormField label="Payment Channel">
                  <select
                    value={walkInPayChannel}
                    onChange={(e) => setWalkInPayChannel(e.target.value)}
                    className={inputClassName}
                  >
                    <option value="Cash at Reception">Cash at Reception</option>
                    <option value="CBE Bank Transfer">CBE Bank Transfer</option>
                    <option value="Awash Bank Transfer">Awash Bank Transfer</option>
                    <option value="Telebirr Transfer">Telebirr Transfer</option>
                    <option value="Other Bank Transfer">Other Bank Transfer</option>
                  </select>
                </FormField>
                <FormField label="Amount Received (ETB)" error={errors.walkInAmount}>
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    value={walkInAmountInput}
                    onChange={(e) => setWalkInAmountInput(e.target.value)}
                    placeholder="e.g. 2500.00"
                    className={`${inputClassName} font-mono tabular-nums`}
                  />
                </FormField>
                <FormField label="Bank / Receipt Ref (Optional)">
                  <input
                    type="text"
                    dir="ltr"
                    value={walkInExternalRef}
                    onChange={(e) => setWalkInExternalRef(e.target.value)}
                    placeholder="Receipt or TxRef"
                    className={`${inputClassName} font-mono`}
                  />
                </FormField>
              </div>
            )}
          </div>
        )}

        </div>

        {/* STEP 5 — Review & Submit */}
        <div className={showStep(5) ? 'block space-y-3' : 'hidden lg:block space-y-3'}>
        {/* Booking summary & payment policy */}
        <div className="rounded-2xl bg-[#F5F2EA] border border-[#E5E0D3] p-4 space-y-2 text-xs lg:hidden">
          <p className="font-semibold text-[#203D2A]">Review Summary</p>
          <p className="text-[#4C5149]">
            <strong>{fullName || 'Customer not entered'}</strong> ·{' '}
            <span className="tabular-nums ltr-isolate">{phone || 'No phone'}</span>
          </p>
          <p className="text-[#4C5149] tabular-nums ltr-isolate">
            {date} · {startTime} · {effectiveParticipantItems.length}{' '}
            {effectiveParticipantItems.length === 1 ? 'guest' : 'guests'}
          </p>
        </div>

        <div className="rounded-2xl bg-[#F5F2EA] border border-[#E5E0D3] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-[#203D2A]">
                Estimated Total:{' '}
                <span className="tabular-nums ltr-isolate">
                  {vipPricing
                    ? formatEtbFromMinor(vipPricing.finalMinor)
                    : 'Price to be confirmed (TBD)'}
                </span>
              </p>
              {resolvedVip.isVip && (
                <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${getVipBadgeClasses(resolvedVip.tier.id)}`}>
                  {resolvedVip.tier.name}
                  {resolvedVip.hasDiscount ? ` · ${resolvedVip.tier.discountPercent}% off` : ''}
                  {resolvedVip.tier.priorityBooking ? ' · Priority' : ''}
                </span>
              )}
            </div>
            {vipPricing && vipPricing.discountMinor > 0 && (
              <p className="text-[11px] text-[#315B36] font-medium tabular-nums ltr-isolate">
                VIP discount applied: -{formatEtbFromMinor(vipPricing.discountMinor)} (was {formatEtbFromMinor(vipPricing.subtotalMinor)})
              </p>
            )}
            <p className="text-[#777B73]">
              {source === 'WALK_IN'
                ? recordWalkInPaymentNow
                  ? 'Verified walk-in payment records to the ledger and confirms the slot.'
                  : 'Walk-in will wait for bank SMS / cash confirmation.'
                : 'Saves as waiting until you verify the bank SMS and click Confirm Booking.'}
            </p>
          </div>
          <AuraButton
            type="submit"
            variant="primary"
            size="md"
            disabled={isSubmitting || !isOnline}
            className="min-h-[44px] w-full sm:w-auto"
          >
            {!isOnline
              ? t('offline.reconnectToSave', 'Reconnect to Save')
              : source === 'WALK_IN'
              ? recordWalkInPaymentNow
                ? walkInCheckInNow
                  ? 'Register, Pay & Check In'
                  : 'Register & Confirm Walk-in'
                : 'Save Walk-in Request'
              : 'Save Pending Booking Request'}
          </AuraButton>
        </div>
        </div>

        {/* Mobile Stepper Navigation Controls */}
        <div className="lg:hidden flex items-center justify-between gap-3 pt-3 border-t border-[#E8E5DA]">
          <AuraButton
            type="button"
            variant="secondary"
            size="sm"
            disabled={wizardStep === 1}
            onClick={() => setWizardStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4 | 5) : prev))}
            className="min-h-[44px]"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            {t('common.back', 'Back')}
          </AuraButton>
          <span className="text-[11px] font-medium text-[#777B73] tabular-nums">
            {wizardStep} / 5
          </span>
          {wizardStep < 5 ? (
            <AuraButton
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setWizardStep((prev) => (prev < 5 ? ((prev + 1) as 1 | 2 | 3 | 4 | 5) : prev))}
              className="min-h-[44px]"
            >
              {t('common.next', 'Next')}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </AuraButton>
          ) : (
            <span className="text-[11px] font-semibold text-[#315B36]">
              {t('bookingWizard.readyToSave', 'Ready')}
            </span>
          )}
        </div>
      </form>
    </div>
  );
};
