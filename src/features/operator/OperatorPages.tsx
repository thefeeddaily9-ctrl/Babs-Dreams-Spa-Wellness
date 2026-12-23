import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Clock, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { AuraButton } from '@/src/components/common/GlassMotion';
import { LanguageSwitcher } from '@/src/components/common/LanguageSwitcher';
import { BookingStatusBadge } from '@/src/components/common/StatusBadge';
import {
  ConfirmDialog,
  EmptyState,
  PageHeader,
  SampleDataNotice,
  SummaryCard,
} from '@/src/components/common/UiPrimitives';
import { ScheduleCalendar } from '@/src/components/calendar/ScheduleCalendar';
import { filterParticipantsForOperator } from '@/src/services/bookings/groupBooking';
import { formatEditorialDate, formatTimeRange24 } from '@/src/utils/timeFormat';

export const OperatorMyDayPage: React.FC = () => {
  const { bookings } = useAura();
  const { t } = useTranslation();
  const mine = bookings.filter((b) => b.bookingStatus !== 'Cancelled');
  const nextUp = mine.find((b) => ['Checked In', 'Confirmed', 'Awaiting Deposit'].includes(b.bookingStatus));
  const completedCount = mine.filter((b) => b.bookingStatus === 'Completed').length;

  return (
    <div className="space-y-6 text-start">
      <PageHeader title={t('operator.myDayTitle')} subtitle={t('operator.myDaySub')} />
      <SampleDataNotice text={t('operator.privacyNote')} />

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <SummaryCard label={t('operator.assignedToday')} value={mine.length} />
        <SummaryCard label={t('operator.nextSlot')} value={nextUp ? nextUp.startTime : '—'} />
        <SummaryCard label={t('statuses.Completed')} value={completedCount} />
      </div>

      {nextUp && (
        <div className="glass-forest rounded-2xl p-6 text-[#F5F1E7] space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#D5AA55]">{t('operator.nextAppointment')}</p>
              <h2 className="mt-1 font-serif text-3xl">{t(`services.items.${nextUp.serviceId}.name`, nextUp.serviceName)}</h2>
              <p className="mt-1 text-sm text-[#F5F1E7]/85">{nextUp.customerFirstName}</p>
            </div>
            <span className="font-mono text-2xl font-medium tabular-nums text-[#D5AA55] ltr-isolate">
              {nextUp.startTime}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#F5F1E7]/80">
            <span className="inline-flex items-center gap-1.5 ltr-isolate"><Clock className="h-3.5 w-3.5" /> {formatTimeRange24(nextUp.startTime, nextUp.endTime)}</span>
            <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> {nextUp.resourceName}</span>
          </div>
          <Link to={`/staff/appointments/${nextUp.id}`} className="inline-block">
            <AuraButton variant="glass" size="md">{t('operator.openControls')}</AuraButton>
          </Link>
        </div>
      )}

      <div className="space-y-3">
        <h3 className="font-serif text-2xl text-[#203D2A]">{t('operator.todaysServices')}</h3>
        <div className="space-y-3">
          {mine.map((bk) => (
            <Link key={bk.id} to={`/staff/appointments/${bk.id}`} className="glass-light rounded-2xl p-5 flex items-center justify-between gap-4 active:scale-[0.99] transition-transform">
              <div className="min-w-0">
                <p className="font-mono text-sm font-semibold text-[#315B36] tabular-nums ltr-isolate text-start">
                  {formatTimeRange24(bk.startTime, bk.endTime)}
                </p>
                <p className="text-base font-medium text-[#292E29] mt-0.5 truncate">
                  {t(`services.items.${bk.serviceId}.name`, bk.serviceName)}
                </p>
                <p className="text-xs text-[#777B73]">{bk.customerFirstName} · {bk.resourceName}</p>
              </div>
              <BookingStatusBadge status={bk.bookingStatus} />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
};

export const OperatorAppointmentsPage: React.FC = () => {
  const { bookings } = useAura();
  const { t } = useTranslation();
  return (
    <div className="space-y-5 text-start">
      <PageHeader title={t('navigation.myAppointments')} subtitle={t('operator.privacyNote')} />
      <div className="space-y-3">
        {bookings.map((bk) => (
          <Link key={bk.id} to={`/staff/appointments/${bk.id}`} className="glass-light rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="font-mono text-xs text-[#777B73] tabular-nums ltr-isolate text-start">
                {formatEditorialDate(bk.date)} · {formatTimeRange24(bk.startTime, bk.endTime)}
              </p>
              <p className="font-serif text-2xl text-[#203D2A] mt-0.5">{t(`services.items.${bk.serviceId}.name`, bk.serviceName)}</p>
              <p className="text-xs text-[#777B73]">{bk.customerFirstName} · {bk.resourceName}</p>
            </div>
            <BookingStatusBadge status={bk.bookingStatus} />
          </Link>
        ))}
      </div>
    </div>
  );
};

export const OperatorAppointmentDetailPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const { bookings, updateBookingStatus } = useAura();
  const { t } = useTranslation();
  const [confirmAction, setConfirmAction] = useState<'In Service' | 'Completed' | null>(null);

  const bk = bookings.find((b) => b.id === bookingId);
  if (!bk) return <EmptyState title={t('calendar.noEntries')} description={t('operator.myDaySub')} />;

  const assignedParticipants = filterParticipantsForOperator(bk, null);

  return (
    <div className="space-y-6 max-w-2xl text-start">
      <PageHeader
        title={t(`services.items.${bk.serviceId}.name`, bk.serviceName)}
        breadcrumb={`${t('navigation.myAppointments')} / ${bk.startTime}`}
        subtitle={`${formatEditorialDate(bk.date)} · ${formatTimeRange24(bk.startTime, bk.endTime)} (24H)`}
      />

      <div className="glass-light rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-[#777B73]">{t('payments.status')}</span>
          <BookingStatusBadge status={bk.bookingStatus} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#E8E5DA] text-sm">
          <div><p className="text-xs text-[#777B73]">{t('forms.fullName')}</p><p className="font-medium mt-0.5">{bk.customerFirstName}</p></div>
          <div><p className="text-xs text-[#777B73]">{t('services.assignedSpace')}</p><p className="font-medium mt-0.5">{bk.resourceName}</p></div>
        </div>
        {assignedParticipants.length > 0 && (
          <div className="pt-4 border-t border-[#E8E5DA] space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#315B36]">
              {t('groupBooking.participantsHeading', { count: assignedParticipants.length })}
            </p>
            <div className="space-y-2">
              {assignedParticipants.map((p) => (
                <div key={p.participantId} className="rounded-xl bg-white/75 border border-[#E8E5DA] px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[#203D2A] truncate">{p.fullName.split(' ')[0]}</p>
                    <p className="text-[#777B73] truncate">{p.serviceNameSnapshot}</p>
                  </div>
                  <span className="font-mono text-[11px] text-[#315B36] shrink-0">
                    {p.assignedResourceIds[0] ?? bk.resourceName}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
          <AuraButton variant="primary" size="lg" className="w-full min-h-[48px]" disabled={bk.bookingStatus === 'In Service' || bk.bookingStatus === 'Completed'} onClick={() => setConfirmAction('In Service')}>
            {t('operator.startService')}
          </AuraButton>
          <AuraButton variant="secondary" size="lg" className="w-full min-h-[48px]" disabled={bk.bookingStatus === 'Completed'} onClick={() => setConfirmAction('Completed')}>
            {t('operator.completeService')}
          </AuraButton>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={confirmAction === 'In Service' ? t('operator.startService') : t('operator.completeService')}
        description={t('common.sampleNotice')}
        confirmLabel={confirmAction === 'In Service' ? t('operator.startService') : t('operator.completeService')}
        onConfirm={() => {
          if (confirmAction) updateBookingStatus(bk.id, confirmAction, 'Sample Operator A', 'Service Operator');
        }}
      />
    </div>
  );
};

export const OperatorSchedulePage: React.FC = () => {
  const { bookings } = useAura();
  const { t } = useTranslation();
  return (
    <div className="space-y-5 text-start">
      <PageHeader title={t('navigation.mySchedule')} subtitle={t('operator.myDaySub')} />
      <ScheduleCalendar bookings={bookings} compact />
    </div>
  );
};

export const OperatorProfilePage: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div className="space-y-6 max-w-xl text-start">
      <PageHeader title={t('navigation.profile')} subtitle={t('operator.privacyNote')} />
      <div className="glass-light rounded-2xl p-6 space-y-5 text-sm">
        <div className="pb-4 border-b border-[#E8E5DA] space-y-2">
          <p className="text-xs font-medium text-[#292E29]">{t('settings.languageLabel')}</p>
          <LanguageSwitcher variant="segmented" />
        </div>
        <div className="flex justify-between"><span className="text-[#777B73]">{t('forms.fullName')}</span><span className="font-medium">Sample Operator A</span></div>
        <div className="flex justify-between"><span className="text-[#777B73]">Role</span><span>{t('navigation.serviceOperator')}</span></div>
        <div className="flex justify-between"><span className="text-[#777B73]">Shift (24H)</span><span className="font-mono tabular-nums ltr-isolate">09:00–17:00</span></div>
      </div>
    </div>
  );
};
