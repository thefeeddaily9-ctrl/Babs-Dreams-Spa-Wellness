import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Plus, Search, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { AuraButton } from '@/src/components/common/GlassMotion';
import { BookingStatusBadge, PaymentStatusBadge } from '@/src/components/common/StatusBadge';
import {
  FormField,
  Modal,
  PageHeader,
  SampleDataNotice,
  SummaryCard,
  inputClassName,
} from '@/src/components/common/UiPrimitives';
import { ReceptionCalendarWorkspace } from '@/src/components/calendar/ReceptionCalendarWorkspace';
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
import { addMinutesToTime24, formatEditorialDate, formatTimeRange24 } from '@/src/utils/timeFormat';
import type { BookingAudience, BookingSource, CustomerRecord } from '@/src/types';

export const ReceptionOverview: React.FC = () => {
  const { bookings, updateBookingStatus } = useAura();
  const { t } = useTranslation();
  const today = '2026-12-22';
  const todayList = bookings.filter((b) => b.date === today);

  const count = (status: string) => todayList.filter((b) => b.bookingStatus === status).length;

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title={t('receptionist.overviewTitle')}
        subtitle={t('receptionist.overviewSub')}
        action={
          <>
            <Link to="/reception/walk-ins">
              <AuraButton variant="secondary" size="sm">
                <UserPlus className="h-3.5 w-3.5" /> {t('navigation.walkIns')}
              </AuraButton>
            </Link>
            <Link to="/reception/bookings/new">
              <AuraButton variant="primary" size="sm">
                <Plus className="h-3.5 w-3.5" /> {t('navigation.newBooking')}
              </AuraButton>
            </Link>
          </>
        }
      />

      <SampleDataNotice />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        <SummaryCard label={t('receptionist.todayTotal')} value={todayList.length} />
        <SummaryCard label={t('statuses.Confirmed')} value={count('Confirmed')} />
        <SummaryCard label={t('statuses.Awaiting Deposit')} value={count('Awaiting Deposit')} />
        <SummaryCard label={t('statuses.Checked In')} value={count('Checked In')} />
        <SummaryCard label={t('statuses.In Service')} value={count('In Service')} />
        <SummaryCard label={t('statuses.Completed')} value={count('Completed')} />
        <SummaryCard label={t('statuses.Cancelled')} value={count('Cancelled')} />
      </div>

      <div className="glass-light rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-serif text-2xl text-[#203D2A]">{t('receptionist.timelineTitle')}</h2>
          <span className="text-xs font-mono text-[#777B73] ltr-isolate">{formatEditorialDate(today)} · 24H</span>
        </div>

        <div className="divide-y divide-[#E8E5DA]">
          {todayList
            .slice()
            .sort((a, b) => a.startTime.localeCompare(b.startTime))
            .map((bk) => (
              <div key={bk.id} className="py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="flex items-start gap-4 min-w-0">
                  <div className="w-24 shrink-0 font-mono text-sm font-medium text-[#315B36] tabular-nums ltr-isolate">
                    {formatTimeRange24(bk.startTime, bk.endTime)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#292E29] truncate">
                      {t(`services.items.${bk.serviceId}.name`, bk.serviceName)} — {bk.customerName}
                      {bk.participantCount && bk.participantCount > 1 && (
                        <span className="ms-2 inline-flex items-center rounded-md bg-[#65A84F]/15 px-1.5 py-0.5 text-[10px] font-mono text-[#203D2A]">
                          {bk.participantCount} guests
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-[#777B73]">
                      {bk.assignedStaffName} · {bk.resourceName} · {bk.source}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <BookingStatusBadge status={bk.bookingStatus} />
                  <PaymentStatusBadge status={bk.paymentStatus} />
                  {(bk.bookingStatus === 'Confirmed' || bk.bookingStatus === 'Awaiting Deposit') && (
                    <AuraButton variant="secondary" size="sm" onClick={() => updateBookingStatus(bk.id, 'Checked In', 'Sample Reception Lead', 'Receptionist')}>
                      {t('receptionist.checkIn')}
                    </AuraButton>
                  )}
                </div>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};

export const ReceptionCalendarPage: React.FC = () => {
  return <ReceptionCalendarWorkspace />;
};

export const ReceptionBookingsPage: React.FC = () => {
  const { bookings, updateBookingStatus } = useAura();
  const { t } = useTranslation();
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    if (!query.trim()) return bookings;
    const q = query.toLowerCase();
    return bookings.filter(
      (b) => b.reference.toLowerCase().includes(q) || b.customerName.toLowerCase().includes(q) || b.serviceName.toLowerCase().includes(q)
    );
  }, [bookings, query]);

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title={t('navigation.bookings')}
        action={
          <Link to="/reception/bookings/new">
            <AuraButton variant="primary" size="sm"><Plus className="h-3.5 w-3.5" /> {t('navigation.newBooking')}</AuraButton>
          </Link>
        }
      />

      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-[#777B73] absolute start-3.5 top-1/2 -translate-y-1/2" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('common.search')} className={`${inputClassName} ps-10`} />
      </div>

      <div className="glass-light rounded-2xl overflow-x-auto aura-scrollbar">
        <table className="w-full text-start text-sm min-w-[780px]">
          <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
            <tr>
              <th className="px-4 py-3 text-start">{t('payments.reference')}</th>
              <th className="px-4 py-3 text-start">{t('forms.fullName')}</th>
              <th className="px-4 py-3 text-start">{t('forms.service')}</th>
              <th className="px-4 py-3 text-start">{t('payments.timestamp')}</th>
              <th className="px-4 py-3 text-start">Source</th>
              <th className="px-4 py-3 text-start">{t('payments.booking')}</th>
              <th className="px-4 py-3 text-start">{t('payments.status')}</th>
              <th className="px-4 py-3 text-end">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E5DA]">
            {rows.map((bk) => (
              <tr key={bk.id} className="hover:bg-white/60">
                <td className="px-4 py-3 font-mono text-xs ltr-isolate">{bk.reference}</td>
                <td className="px-4 py-3 font-medium">
                  <span>{bk.customerName}</span>
                  {bk.participantCount && bk.participantCount > 1 && (
                    <span className="ms-1.5 inline-flex items-center rounded-md bg-[#65A84F]/15 px-1.5 py-0.5 text-[10px] font-mono text-[#203D2A]">
                      {bk.participantCount}×
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">{t(`services.items.${bk.serviceId}.name`, bk.serviceName)}</td>
                <td className="px-4 py-3 font-mono text-xs tabular-nums whitespace-nowrap ltr-isolate">{bk.date} · {bk.startTime}</td>
                <td className="px-4 py-3 font-mono text-xs text-[#777B73] ltr-isolate">{bk.source}</td>
                <td className="px-4 py-3"><BookingStatusBadge status={bk.bookingStatus} /></td>
                <td className="px-4 py-3"><PaymentStatusBadge status={bk.paymentStatus} /></td>
                <td className="px-4 py-3 text-end">
                  {bk.bookingStatus !== 'Completed' && bk.bookingStatus !== 'Cancelled' && (
                    <AuraButton variant="ghost" size="sm" onClick={() => updateBookingStatus(bk.id, 'Checked In', 'Sample Reception Lead', 'Receptionist')}>
                      {t('receptionist.checkIn')}
                    </AuraButton>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const QuickReservationForm: React.FC<{ source: BookingSource; title: string }> = ({ source, title }) => {
  const { services, staff, resources, bookings, addBooking, pushToast } = useAura();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [serviceId, setServiceId] = useState(services[0]?.id ?? '');
  const [date, setDate] = useState('2026-12-22');
  const [time, setTime] = useState('16:00');
  const [guestCount, setGuestCount] = useState(1);
  const [audience, setAudience] = useState<BookingAudience>('JUST_ME');
  const [participants, setParticipants] = useState<ParticipantDraft[]>([
    { participantId: 'p-1', fullName: '', phone: '', serviceId: services[0]?.id ?? '' },
  ]);
  const [notes, setNotes] = useState('');
  const [availabilityMessage, setAvailabilityMessage] = useState<string | null>(null);

  const capacity = useMemo(
    () => computeEffectiveMaxParticipants(resources, staff, DEFAULT_GROUP_BOOKING_CONFIG),
    [resources, staff]
  );

  const syncParticipants = (nextCount: number, primaryServiceId = serviceId, orgName = name) => {
    setGuestCount(nextCount);
    setAudience(nextCount === 1 ? 'JUST_ME' : 'ME_AND_ANOTHER');
    setParticipants((prev) => {
      const out: ParticipantDraft[] = [];
      for (let i = 0; i < nextCount; i++) {
        const curr = prev[i];
        out.push({
          participantId: `p-${i + 1}`,
          fullName: i === 0 ? (curr?.fullName?.trim() ? curr.fullName : orgName) : curr?.fullName ?? '',
          phone: curr?.phone ?? '',
          serviceId: curr?.serviceId || primaryServiceId,
        });
      }
      return out;
    });
  };

  const selectedService = services.find((s) => s.id === serviceId);
  const pricing = useMemo(
    () => computeBookingPricingSummary(participants, services),
    [participants, services]
  );

  const runAvailabilityCheck = () => {
    const normalizedDrafts = participants.map((p, idx) => ({
      ...p,
      fullName: p.fullName.trim() || (idx === 0 ? name.trim() || 'Guest 1' : `Guest ${idx + 1}`),
    }));
    const res = checkGroupSlotAvailability({
      date,
      startTime: time,
      participants: normalizedDrafts,
      services,
      resources,
      staff,
      existingBookings: bookings,
      config: DEFAULT_GROUP_BOOKING_CONFIG,
    });
    if (res.available) {
      const msg = `${date} ${time} available for ${guestCount} guest(s)${res.capacityEstimated ? ' (preview capacity)' : ''}.`;
      setAvailabilityMessage(msg);
      pushToast(t('receptionist.checkAvailability'), msg, 'success');
    } else {
      const alt = res.suggestedSlots.length > 0 ? ` Suggested: ${res.suggestedSlots.join(', ')}` : '';
      const msg = `${res.reason ?? 'Unavailable.'}${alt}`;
      setAvailabilityMessage(msg);
      pushToast(t('groupBooking.slotUnavailable'), msg, 'warning');
    }
    return res;
  };

  const handleSubmit = (mode: 'create' | 'pending' | 'request') => {
    if (!name.trim() || !phone.trim() || !selectedService) {
      pushToast(t('validation.requiredName'), t('validation.requiredPhone'), 'warning');
      return;
    }
    const drafts = participants.map((p, idx) => ({
      ...p,
      fullName: p.fullName.trim() || (idx === 0 ? name.trim() : `Guest ${idx + 1}`),
      serviceId: p.serviceId || serviceId,
    }));
    const check = checkGroupSlotAvailability({
      date,
      startTime: time,
      participants: drafts,
      services,
      resources,
      staff,
      existingBookings: bookings,
      config: DEFAULT_GROUP_BOOKING_CONFIG,
    });
    if (!check.available) {
      const alt = check.suggestedSlots.length > 0 ? ` Suggested: ${check.suggestedSlots.join(', ')}` : '';
      setAvailabilityMessage(`${check.reason ?? 'Slot unavailable.'}${alt}`);
      pushToast(t('groupBooking.slotUnavailable'), `${check.reason ?? ''}${alt}`, 'warning');
      return;
    }

    const built = buildGroupParticipants({ drafts, allocations: check.allocations, services });
    const longestDuration = built.reduce((m, p) => Math.max(m, p.durationMinutes ?? 60), 60);
    const firstAlloc = check.allocations[0];
    const isGroup = built.length > 1;

    const created = addBooking({
      serviceId: selectedService.id,
      serviceName: isGroup ? `${selectedService.name} (+${built.length - 1})` : selectedService.name,
      customerId: `cus-new-${Date.now()}`,
      customerName: `${name.trim()} (Demo)`,
      customerFirstName: name.trim().split(' ')[0],
      customerPhone: phone.trim(),
      customerEmail: email.trim() || 'pending@example.local',
      date,
      startTime: time,
      endTime: addMinutesToTime24(time, longestDuration),
      assignedStaffId: firstAlloc?.assignedOperatorId ?? 'stf-01',
      assignedStaffName:
        isGroup ? `${check.allocations.length} assigned` : firstAlloc?.assignedOperatorName ?? 'To be assigned',
      resourceName:
        isGroup ? `${check.allocations.length} spaces held` : firstAlloc?.assignedResourceIds[0] ?? selectedService.requiredResourceType,
      source,
      bookingStatus: mode === 'pending' ? 'Draft' : 'Awaiting Deposit',
      paymentStatus: mode === 'request' ? 'Initiated' : 'Pending',
      priceLabel: pricing.totalPriceETB !== null ? formatEtbPrice(pricing.totalPriceETB) : selectedService.priceLabel,
      depositLabel: pricing.totalDepositRequiredETB !== null ? formatEtbPrice(pricing.totalDepositRequiredETB) : t('common.depositTbd'),
      paidLabel: t('statuses.Pending'),
      remainingLabel: pricing.remainingBalanceETB !== null ? formatEtbPrice(pricing.remainingBalanceETB) : t('common.depositTbd'),
      notes: notes.trim() || undefined,
      isGroupBooking: isGroup,
      bookingAudience: audience,
      participantCount: built.length,
      participants: built,
      totalPriceETB: pricing.totalPriceETB,
      totalDepositRequiredETB: pricing.totalDepositRequiredETB,
      remainingBalanceETB: pricing.remainingBalanceETB,
      idempotencyKey: createIdempotencyKey('rec'),
    });
    pushToast(t('notifications.bookingDemoCreated'), `${created.reference} (${built.length} guest(s))`, 'success');
    navigate('/reception/bookings');
  };

  return (
    <div className="space-y-6 max-w-3xl text-start">
      <PageHeader title={title} subtitle={t('booking.sub')} />
      <SampleDataNotice />
      <div className="glass-light rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between text-xs pb-3 border-b border-[#E8E5DA]">
          <span className="text-[#777B73]">Source</span>
          <span className="font-mono font-semibold text-[#315B36] ltr-isolate">{source}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label={t('forms.fullName')} required>
            <input value={name} onChange={(e) => setName(e.target.value)} className={inputClassName} />
          </FormField>
          <FormField label={t('forms.phone')} required>
            <input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+251 ..." className={inputClassName} />
          </FormField>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label={t('forms.email')}>
            <input type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClassName} />
          </FormField>
          <FormField label={t('forms.service')} required>
            <select
              value={serviceId}
              onChange={(e) => {
                setServiceId(e.target.value);
                setParticipants((prev) =>
                  prev.map((p) => (p.serviceId === serviceId || !p.serviceId ? { ...p, serviceId: e.target.value } : p))
                );
              }}
              className={inputClassName}
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>{t(`services.items.${s.id}.name`, s.name)}</option>
              ))}
            </select>
          </FormField>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FormField label={t('forms.date')} required>
            <input type="date" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} className={inputClassName} />
          </FormField>
          <TimePicker24h id="rec-time-24" label={t('forms.startTime')} value={time} onChange={setTime} />
          <FormField label={t('groupBooking.guestsLabel')} hint={`Max ${capacity.effectiveMaxParticipants}`}>
            <select
              value={guestCount}
              onChange={(e) => syncParticipants(Number(e.target.value))}
              className={inputClassName}
            >
              {Array.from({ length: capacity.effectiveMaxParticipants }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>{n} {t('groupBooking.guestsUnit')}</option>
              ))}
            </select>
          </FormField>
        </div>

        {guestCount > 1 && (
          <div className="rounded-xl border border-[#E8E5DA] bg-white/70 p-4 space-y-3">
            <p className="text-xs font-semibold text-[#315B36]">
              {t('groupBooking.participantsHeading', { count: guestCount })}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {participants.map((p, idx) => (
                <div key={p.participantId} className="rounded-xl border border-[#E8E5DA] bg-white p-3 space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A8794F]">
                    {t('groupBooking.guestNumberLabel', { num: idx + 1 })}
                  </p>
                  <input
                    placeholder={t('forms.fullName')}
                    value={p.fullName}
                    onChange={(e) =>
                      setParticipants((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, fullName: e.target.value } : item))
                      )
                    }
                    className={inputClassName}
                  />
                  <select
                    value={p.serviceId}
                    onChange={(e) =>
                      setParticipants((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, serviceId: e.target.value } : item))
                      )
                    }
                    className={inputClassName}
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>{t(`services.items.${s.id}.name`, s.name)}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        {availabilityMessage && (
          <div className="rounded-xl border border-[#D5AA55]/45 bg-[#D5AA55]/12 px-3.5 py-2.5 text-xs text-[#6B4F19]">
            {availabilityMessage}
          </div>
        )}

        <FormField label={t('forms.notes')}>
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClassName} />
        </FormField>
        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <AuraButton variant="secondary" size="sm" onClick={runAvailabilityCheck}>
            {t('receptionist.checkAvailability')}
          </AuraButton>
          <AuraButton variant="primary" size="sm" onClick={() => handleSubmit('create')}>{t('receptionist.createBooking')}</AuraButton>
          <AuraButton variant="secondary" size="sm" onClick={() => handleSubmit('request')}>{t('receptionist.sendPaymentRequest')}</AuraButton>
          <AuraButton variant="ghost" size="sm" onClick={() => handleSubmit('pending')}>{t('receptionist.savePending')}</AuraButton>
        </div>
      </div>
    </div>
  );
};

export const ReceptionNewBookingPage: React.FC = () => {
  const { t } = useTranslation();
  return <QuickReservationForm source="PHONE" title={t('receptionist.newPhoneBooking')} />;
};

export const ReceptionWalkInsPage: React.FC = () => {
  const { t } = useTranslation();
  return <QuickReservationForm source="WALK_IN" title={t('receptionist.walkInTitle')} />;
};

export const ReceptionCustomersPage: React.FC = () => {
  const { customers, bookings } = useAura();
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<CustomerRecord | null>(null);
  const list = customers.filter(
    (c) => c.fullName.toLowerCase().includes(query.toLowerCase()) || c.email.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-6 text-start">
      <PageHeader title={t('navigation.customers')} />
      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-[#777B73] absolute start-3.5 top-1/2 -translate-y-1/2" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('common.search')} className={`${inputClassName} ps-10`} />
      </div>
      <div className="glass-light rounded-2xl overflow-x-auto aura-scrollbar">
        <table className="w-full text-start text-sm min-w-[680px]">
          <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
            <tr>
              <th className="px-4 py-3 text-start">{t('forms.fullName')}</th>
              <th className="px-4 py-3 text-start">{t('forms.phone')}</th>
              <th className="px-4 py-3 text-start">{t('forms.email')}</th>
              <th className="px-4 py-3 text-start">{t('navigation.bookings')}</th>
              <th className="px-4 py-3 text-end">{t('common.viewDetails')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E5DA]">
            {list.map((c) => (
              <tr key={c.id} className="hover:bg-white/60">
                <td className="px-4 py-3 font-medium">{c.fullName}</td>
                <td className="px-4 py-3 font-mono text-xs tabular-nums ltr-isolate">{c.phone}</td>
                <td className="px-4 py-3 text-xs text-[#777B73] ltr-isolate">{c.email}</td>
                <td className="px-4 py-3 font-mono tabular-nums">{c.totalBookings}</td>
                <td className="px-4 py-3 text-end">
                  <AuraButton variant="ghost" size="sm" onClick={() => setSelected(c)}>{t('common.open')}</AuraButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.fullName ?? ''}>
        {selected && (
          <div className="space-y-3">
            {bookings.filter((b) => b.customerId === selected.id).map((b) => (
              <div key={b.id} className="rounded-xl bg-white/85 border border-[#E8E5DA] p-3 flex items-center justify-between text-xs">
                <div>
                  <p className="font-medium">{t(`services.items.${b.serviceId}.name`, b.serviceName)}</p>
                  <p className="font-mono text-[#777B73] ltr-isolate">{b.date} · {b.startTime}</p>
                </div>
                <BookingStatusBadge status={b.bookingStatus} />
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
};

export const ReceptionPaymentsPage: React.FC = () => {
  const { payments, pushToast } = useAura();
  const { t } = useTranslation();
  return (
    <div className="space-y-6 text-start">
      <PageHeader title={t('navigation.payments')} subtitle={t('receptionist.policyTitle')} />
      <SampleDataNotice text={t('receptionist.policyTitle')} />
      <div className="glass-light rounded-2xl overflow-x-auto aura-scrollbar">
        <table className="w-full text-start text-sm min-w-[780px]">
          <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
            <tr>
              <th className="px-4 py-3 text-start">{t('payments.reference')}</th>
              <th className="px-4 py-3 text-start">{t('forms.fullName')}</th>
              <th className="px-4 py-3 text-start">{t('payments.method')}</th>
              <th className="px-4 py-3 text-start">{t('payments.status')}</th>
              <th className="px-4 py-3 text-start">{t('payments.timestamp')}</th>
              <th className="px-4 py-3 text-end">Policy</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E5DA]">
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-mono text-xs ltr-isolate">{p.reference}</td>
                <td className="px-4 py-3">{p.customerName}</td>
                <td className="px-4 py-3 text-xs">{p.method}</td>
                <td className="px-4 py-3"><PaymentStatusBadge status={p.status} /></td>
                <td className="px-4 py-3 font-mono text-xs tabular-nums ltr-isolate">{p.timestamp}</td>
                <td className="px-4 py-3 text-end">
                  {p.channelType === 'Cash Record' ? (
                    <AuraButton variant="secondary" size="sm" onClick={() => pushToast(t('payments.cashLog'), t('common.sampleNotice'), 'neutral')}>
                      {t('payments.cashLog')}
                    </AuraButton>
                  ) : (
                    <button type="button" onClick={() => pushToast(t('payments.readOnly'), t('receptionist.policyTitle'), 'warning')} className="inline-flex items-center gap-1 text-[11px] text-[#777B73] hover:text-[#203D2A] cursor-pointer">
                      <Lock className="h-3 w-3" /> {t('payments.readOnly')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
