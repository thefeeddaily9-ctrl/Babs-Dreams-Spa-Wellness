import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Calendar, LogOut, Receipt, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useCustomerIdentity } from '@/src/hooks/useCustomerIdentity';
import {
  getPhoneVerificationStatusInfo,
  normalizeEthiopianPhone,
} from '@/src/services/auth/phoneVerificationService';
import { CustomerAvatar } from '@/src/components/customer/CustomerAvatar';
import { CustomerProfileHeader } from '@/src/components/customer/CustomerProfileHeader';
import { GoogleIcon } from '@/src/components/common/BrandIcons';
import { AuraButton, GlassSegmentedControl } from '@/src/components/common/GlassMotion';
import { LanguageSwitcher } from '@/src/components/common/LanguageSwitcher';
import { BookingStatusBadge, PaymentStatusBadge } from '@/src/components/common/StatusBadge';
import {
  ConfirmDialog,
  EmptyState,
  FormField,
  Modal,
  PageHeader,
  SampleDataNotice,
  SummaryCard,
  inputClassName,
} from '@/src/components/common/UiPrimitives';
import { formatEditorialDate, formatTimeRange24 } from '@/src/utils/timeFormat';
import type { PaymentRecord } from '@/src/types';

export const CustomerDashboard: React.FC = () => {
  const { bookings, customers } = useAura();
  const { isAuthenticated, profile } = useCustomerIdentity();
  const { t } = useTranslation();

  const fallbackCustomer = customers[0];
  const greetingName = profile?.firstName || fallbackCustomer?.firstName || t('customer.guestLabel');
  const displayName = profile?.displayName || fallbackCustomer?.fullName || t('customer.guestLabel');

  const upcoming = bookings.filter((b) =>
    ['Confirmed', 'Awaiting Deposit', 'Checked In', 'In Service'].includes(b.bookingStatus)
  );
  const nextAppt = upcoming[0];

  return (
    <div className="space-y-6 text-start">
      {/* Luxury Membership Hero Card with Google Avatar */}
      <div className="relative overflow-hidden glass-light-strong rounded-3xl p-6 sm:p-8">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[2px] led-glow-line" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <CustomerAvatar
              name={displayName}
              photoURL={profile?.photoURL ?? null}
              size="lg"
              ring
            />
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#A8794F]">
                {isAuthenticated ? t('auth.providerGoogle') : t('auth.previewUnauthenticated')}
              </p>
              <h1 className="mt-0.5 font-serif text-3xl sm:text-4xl font-medium text-[#203D2A] leading-tight truncate">
                {t('customer.welcomeName', { name: greetingName })}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-[#777B73]">
                {t('customer.dashboardSub')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link to="/orders">
              <AuraButton variant="secondary" size="md">
                {t('navigation.orders')}
              </AuraButton>
            </Link>
            <Link to="/book">
              <AuraButton variant="primary" size="md">
                {t('customer.bookAgain')} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </AuraButton>
            </Link>
          </div>
        </div>
      </div>

      <SampleDataNotice />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          label={t('customer.nextAppt')}
          value={nextAppt ? nextAppt.startTime : '—'}
          hint={nextAppt ? formatEditorialDate(nextAppt.date) : '—'}
        />
        <SummaryCard
          label={t('customer.upcomingStatus')}
          value={nextAppt ? t(`statuses.${nextAppt.bookingStatus}`, nextAppt.bookingStatus) : '—'}
        />
        <SummaryCard label={t('customer.outstandingBalance')} value="TBD" hint={t('common.priceTbd')} />
        <SummaryCard label={t('customer.totalSampleVisits')} value={bookings.length} />
      </div>

      {nextAppt && (
        <div className="glass-light rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-widest text-[#A8794F]">
              {t('customer.nextAppt')}
            </p>
            <h2 className="mt-1 font-serif text-3xl text-[#203D2A]">
              {t(`services.items.${nextAppt.serviceId}.name`, nextAppt.serviceName)}
            </h2>
            <p className="mt-1 text-sm text-[#777B73] font-mono tabular-nums ltr-isolate text-start">
              {formatEditorialDate(nextAppt.date)} · {formatTimeRange24(nextAppt.startTime, nextAppt.endTime)} · {nextAppt.reference}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <BookingStatusBadge status={nextAppt.bookingStatus} />
              <PaymentStatusBadge status={nextAppt.paymentStatus} />
            </div>
          </div>
          <Link to={`/account/bookings/${nextAppt.id}`}>
            <AuraButton variant="secondary" size="sm">{t('common.viewDetails')}</AuraButton>
          </Link>
        </div>
      )}

      <div className="space-y-3">
        <h3 className="font-serif text-2xl text-[#203D2A]">{t('customer.recentBookings')}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {bookings.slice(0, 4).map((bk) => (
            <Link
              key={bk.id}
              to={`/account/bookings/${bk.id}`}
              className="glass-light rounded-2xl p-5 hover:border-[#65A84F]/45 transition-colors block"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-[#777B73] ltr-isolate">{bk.reference}</p>
                  <p className="font-serif text-xl text-[#203D2A] mt-0.5">
                    {t(`services.items.${bk.serviceId}.name`, bk.serviceName)}
                  </p>
                </div>
                <span className="font-mono text-sm text-[#315B36] tabular-nums ltr-isolate">{bk.startTime}</span>
              </div>
              <p className="text-xs text-[#777B73] mt-1 ltr-isolate text-start">{formatEditorialDate(bk.date)}</p>
              <div className="mt-3 flex items-center gap-2 flex-wrap">
                <BookingStatusBadge status={bk.bookingStatus} />
                <PaymentStatusBadge status={bk.paymentStatus} />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
};

export const CustomerBookingsPage: React.FC = () => {
  const { bookings, customers, updateBookingStatus, pushToast } = useAura();
  const { profile } = useCustomerIdentity();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'upcoming' | 'completed' | 'cancelled'>('upcoming');
  const [cancelTarget, setCancelTarget] = useState<string | null>(null);

  const actorName = profile?.displayName || customers[0]?.fullName || 'Guest';
  const list = useMemo(() => {
    if (tab === 'completed') return bookings.filter((b) => b.bookingStatus === 'Completed');
    if (tab === 'cancelled') return bookings.filter((b) => ['Cancelled', 'No-show', 'Expired'].includes(b.bookingStatus));
    return bookings.filter((b) =>
      ['Draft', 'Awaiting Deposit', 'Confirmed', 'Checked In', 'In Service'].includes(b.bookingStatus)
    );
  }, [bookings, tab]);

  return (
    <div className="space-y-6 text-start">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E8E5DA]">
        <div className="flex items-center gap-3.5 min-w-0">
          <CustomerAvatar name={actorName} photoURL={profile?.photoURL ?? null} size="md" ring />
          <div className="min-w-0">
            <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#203D2A] leading-tight">
              {t('navigation.myBookings')}
            </h1>
            <p className="text-sm text-[#777B73] truncate">{t('customer.dashboardSub')}</p>
          </div>
        </div>
        <Link to="/book" className="shrink-0">
          <AuraButton variant="primary" size="sm">
            <Calendar className="h-3.5 w-3.5" />
            {t('common.bookNow')}
          </AuraButton>
        </Link>
      </div>

      <GlassSegmentedControl
        layoutId="customer-bookings-tabs"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'upcoming', label: t('customer.tabUpcoming') },
          { value: 'completed', label: t('customer.tabCompleted') },
          { value: 'cancelled', label: t('customer.tabCancelled') },
        ]}
      />

      {list.length === 0 ? (
        <EmptyState
          title={t('calendar.noEntries')}
          description={t('booking.sub')}
          actionLabel={t('common.bookAppointment')}
          onAction={() => navigate('/book')}
        />
      ) : (
        <div className="space-y-4">
          {list.map((bk) => (
            <div key={bk.id} className="glass-light rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="space-y-1.5">
                <p className="font-mono text-xs text-[#777B73] ltr-isolate text-start">
                  {bk.reference} · {formatEditorialDate(bk.date)} · {formatTimeRange24(bk.startTime, bk.endTime)}
                </p>
                <h3 className="font-serif text-2xl text-[#203D2A]">
                  {t(`services.items.${bk.serviceId}.name`, bk.serviceName)}
                </h3>
                <p className="text-xs text-[#777B73]">
                  {t('payments.paid')}: {bk.paidLabel} · {t('payments.remaining')}: {bk.remainingLabel}
                </p>
                <div className="flex items-center gap-2 pt-1 flex-wrap">
                  <BookingStatusBadge status={bk.bookingStatus} />
                  <PaymentStatusBadge status={bk.paymentStatus} />
                  {bk.participantCount && bk.participantCount > 1 && (
                    <span className="inline-flex items-center rounded-md bg-[#65A84F]/14 border border-[#65A84F]/30 px-2 py-0.5 text-[11px] font-medium text-[#203D2A]">
                      {bk.participantCount} {t('groupBooking.guestsUnit')}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <Link to={`/account/bookings/${bk.id}`}>
                  <AuraButton variant="secondary" size="sm">{t('common.viewDetails')}</AuraButton>
                </Link>
                {tab === 'upcoming' && (
                  <>
                    <AuraButton variant="ghost" size="sm" onClick={() => pushToast(t('customer.reschedule'), t('common.sampleNotice'), 'neutral')}>
                      {t('customer.reschedule')}
                    </AuraButton>
                    <AuraButton variant="ghost" size="sm" onClick={() => setCancelTarget(bk.id)}>
                      {t('customer.requestCancel')}
                    </AuraButton>
                  </>
                )}
                <Link to={`/book?service=${bk.serviceId}`}>
                  <AuraButton variant="primary" size="sm">{t('customer.bookAgain')}</AuraButton>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        tone="danger"
        title={t('customer.requestCancel')}
        description={t('common.sampleNotice')}
        confirmLabel={t('common.confirm')}
        onConfirm={() => {
          if (cancelTarget) updateBookingStatus(cancelTarget, 'Cancelled', actorName, 'Customer');
        }}
      />
    </div>
  );
};

export const CustomerBookingDetailPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const { bookings } = useAura();
  const { t } = useTranslation();
  const bk = bookings.find((b) => b.id === bookingId);

  if (!bk) {
    return <EmptyState title={t('calendar.noEntries')} description={t('booking.sub')} />;
  }

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title={t(`services.items.${bk.serviceId}.name`, bk.serviceName)}
        breadcrumb={`${t('navigation.myBookings')} / ${bk.reference}`}
        subtitle={`${formatEditorialDate(bk.date)} · ${bk.startTime} (24H)`}
      />

      <div className="glass-light rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2 flex-wrap">
          <BookingStatusBadge status={bk.bookingStatus} />
          <PaymentStatusBadge status={bk.paymentStatus} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-sm pt-4 border-t border-[#E8E5DA]">
          <div><p className="text-xs text-[#777B73]">{t('payments.reference')}</p><p className="font-mono mt-0.5 ltr-isolate">{bk.reference}</p></div>
          <div><p className="text-xs text-[#777B73]">{t('booking.stepTime')}</p><p className="font-mono mt-0.5 tabular-nums ltr-isolate">{formatTimeRange24(bk.startTime, bk.endTime)}</p></div>
          <div><p className="text-xs text-[#777B73]">{t('services.assignedSpace')}</p><p className="mt-0.5">{bk.resourceName}</p></div>
          <div><p className="text-xs text-[#777B73]">{t('payments.paid')}</p><p className="mt-0.5">{bk.paidLabel}</p></div>
          <div><p className="text-xs text-[#777B73]">{t('payments.remaining')}</p><p className="mt-0.5">{bk.remainingLabel}</p></div>
          <div><p className="text-xs text-[#777B73]">Source</p><p className="font-mono mt-0.5 ltr-isolate">{bk.source}</p></div>
        </div>

        {bk.participants && bk.participants.length > 0 && (
          <div className="pt-5 border-t border-[#E8E5DA] space-y-3">
            <h2 className="font-serif text-xl text-[#203D2A]">
              {t('groupBooking.participantsHeading', { count: bk.participants.length })}
            </h2>
            <div className="space-y-2">
              {bk.participants.map((p) => (
                <div
                  key={p.participantId}
                  className="rounded-xl bg-white/80 border border-[#E8E5DA] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-medium text-[#203D2A]">{p.fullName}</p>
                    <p className="text-[#777B73]">
                      {p.serviceNameSnapshot}
                      {p.assignedOperatorName ? ` · ${p.assignedOperatorName}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-[#315B36] tabular-nums ltr-isolate">
                      {typeof p.priceETB === 'number' ? `ETB ${p.priceETB.toLocaleString()}` : t('common.priceTbd')}
                    </span>
                    <span className="rounded-md bg-[#F5F1E7] border border-[#E8E5DA] px-2 py-0.5 text-[10px] font-medium text-[#292E29]">
                      {p.participantStatus}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-xl bg-[#D5AA55]/12 border border-[#D5AA55]/35 p-4 text-xs text-[#6B4F19] leading-relaxed">
          {t('groupBooking.statusClarityNote')}
        </div>
      </div>
    </div>
  );
};

export const CustomerPaymentsPage: React.FC = () => {
  const { payments } = useAura();
  const { t } = useTranslation();
  const [receipt, setReceipt] = useState<PaymentRecord | null>(null);

  return (
    <div className="space-y-6 text-start">
      <PageHeader title={t('customer.paymentsTitle')} subtitle={t('customer.paymentsSub')} />
      <SampleDataNotice />
      <div className="glass-light rounded-2xl overflow-x-auto aura-scrollbar">
        <table className="w-full text-start text-sm min-w-[640px]">
          <thead className="bg-[#F5F1E7] text-[11px] font-semibold text-[#777B73] uppercase tracking-wider border-b border-[#E8E5DA]">
            <tr>
              <th className="px-4 py-3 text-start">{t('payments.reference')}</th>
              <th className="px-4 py-3 text-start">{t('payments.booking')}</th>
              <th className="px-4 py-3 text-start">{t('payments.amount')}</th>
              <th className="px-4 py-3 text-start">{t('payments.status')}</th>
              <th className="px-4 py-3 text-start">{t('payments.timestamp')}</th>
              <th className="px-4 py-3 text-end">{t('payments.receipt')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E5DA]">
            {payments.map((p) => (
              <tr key={p.id} className="hover:bg-white/60">
                <td className="px-4 py-3 font-mono text-xs ltr-isolate">{p.reference}</td>
                <td className="px-4 py-3 font-mono text-xs text-[#777B73] ltr-isolate">{p.bookingReference}</td>
                <td className="px-4 py-3">{p.amountLabel}</td>
                <td className="px-4 py-3"><PaymentStatusBadge status={p.status} /></td>
                <td className="px-4 py-3 font-mono text-xs tabular-nums ltr-isolate">{p.timestamp}</td>
                <td className="px-4 py-3 text-end">
                  <AuraButton variant="ghost" size="sm" onClick={() => setReceipt(p)}>
                    <Receipt className="h-3.5 w-3.5" /> {t('customer.viewReceipt')}
                  </AuraButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={Boolean(receipt)} onClose={() => setReceipt(null)} title={t('payments.receipt')} subtitle={receipt?.reference}>
        {receipt && (
          <div className="space-y-3 text-sm">
            <SampleDataNotice />
            <div className="flex justify-between"><span className="text-[#777B73]">{t('payments.booking')}</span><span className="font-mono ltr-isolate">{receipt.bookingReference}</span></div>
            <div className="flex justify-between"><span className="text-[#777B73]">{t('payments.method')}</span><span>{receipt.method}</span></div>
            <div className="flex justify-between"><span className="text-[#777B73]">{t('payments.amount')}</span><span>{receipt.amountLabel}</span></div>
            <div className="flex justify-between"><span className="text-[#777B73]">{t('payments.timestamp')}</span><span className="font-mono tabular-nums ltr-isolate">{receipt.timestamp}</span></div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export const CustomerProfilePage: React.FC = () => {
  const { customers, updateCustomerProfile, pushToast } = useAura();
  const {
    isAuthenticated,
    isConfigured,
    profile,
    setupChecklist,
    signInWithGoogle,
    switchGoogleAccount,
    signOut,
    updateCustomerOwnedFields,
  } = useCustomerIdentity();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const phoneVerificationInfo = getPhoneVerificationStatusInfo();

  const fallback = customers[0];
  const [phone, setPhone] = useState(profile?.phoneNumber ?? fallback?.phone ?? '');
  const [phoneError, setPhoneError] = useState<string | undefined>();
  const [quietArrival, setQuietArrival] = useState(profile?.preferences.quietArrival ?? false);
  const [reminders, setReminders] = useState(profile?.preferences.appointmentReminders ?? true);
  const [comfortNote, setComfortNote] = useState(profile?.preferences.warmTowelNote ?? '');

  // Reset form fields strictly whenever the authenticated UID changes (no cross-account leakage!)
  useEffect(() => {
    setPhone(profile?.phoneNumber ?? fallback?.phone ?? '');
    setQuietArrival(profile?.preferences.quietArrival ?? false);
    setReminders(profile?.preferences.appointmentReminders ?? true);
    setComfortNote(profile?.preferences.warmTowelNote ?? '');
    setPhoneError(undefined);
  }, [profile?.uid, profile?.phoneNumber, profile?.preferences.quietArrival, profile?.preferences.appointmentReminders, profile?.preferences.warmTowelNote, fallback?.phone]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeEthiopianPhone(phone);
    if (!normalized.valid) {
      setPhoneError(normalized.error ?? t('customer.invalidPhone'));
      return;
    }
    setPhoneError(undefined);

    try {
      if (profile) {
        await updateCustomerOwnedFields({
          phoneNumber: normalized.normalizedE164 || normalized.raw,
          preferences: {
            quietArrival,
            appointmentReminders: reminders,
            warmTowelNote: comfortNote.trim(),
          },
        });
      } else if (fallback) {
        updateCustomerProfile(fallback.id, { phone: normalized.normalizedE164 || normalized.raw });
      }
      pushToast(t('customer.profileSavedTitle'), t('customer.profileSavedDesc'), 'success');
    } catch (err) {
      pushToast(
        'Could not save profile',
        err instanceof Error ? err.message : 'Please verify your connection and sign-in status.',
        'error'
      );
    }
  };

  const handleSignOut = async () => {
    await signOut();
    pushToast(t('auth.signedOutTitle'), t('auth.signedOutDesc'), 'neutral');
    navigate('/login');
  };

  return (
    <div className="space-y-6 max-w-4xl text-start">
      <CustomerProfileHeader
        profile={profile}
        previewName={fallback?.fullName ?? t('customer.guestLabel')}
        previewEmail={fallback?.email ?? '—'}
        previewPhone={profile?.phoneNumber ?? phone}
        actions={
          isAuthenticated ? (
            <div className="flex flex-wrap items-center gap-2">
              <AuraButton
                variant="ghost"
                size="sm"
                onClick={async () => {
                  await switchGoogleAccount();
                }}
              >
                <GoogleIcon className="h-3.5 w-3.5" />
                Switch Account
              </AuraButton>
              <AuraButton variant="secondary" size="sm" onClick={handleSignOut}>
                <LogOut className="h-3.5 w-3.5" />
                {t('auth.signOut')}
              </AuraButton>
            </div>
          ) : (
            <AuraButton
              variant="secondary"
              size="sm"
              onClick={async () => {
                const ok = await signInWithGoogle();
                if (!ok && !isConfigured) {
                  pushToast(t('auth.configRequiredTitle'), t('auth.configRequiredBody'), 'warning');
                }
              }}
            >
              <GoogleIcon className="h-4 w-4" />
              {t('auth.signInGoogle')}
            </AuraButton>
          )
        }
      />

      {!isAuthenticated && (
        <div className="rounded-2xl bg-[#D5AA55]/14 border border-[#D5AA55]/45 p-5 space-y-2.5 text-xs text-[#5E4514]">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="h-4 w-4 text-[#A8794F] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-[#203D2A]">{t('auth.configRequiredTitle')}</p>
              <p className="leading-relaxed">{t('auth.configRequiredBody')}</p>
            </div>
          </div>
          {!isConfigured && (
            <ul className="list-disc ps-6 pt-1 space-y-0.5 text-[11px]">
              {setupChecklist.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Google-Controlled Identity (Read-Only) */}
        <section className="lg:col-span-5 glass-light rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="font-serif text-2xl text-[#203D2A]">{t('customer.googleIdentitySection')}</h2>
            <p className="mt-1 text-xs text-[#777B73] leading-relaxed">
              {t('customer.googleReadOnlyHint')}
            </p>
          </div>

          <dl className="divide-y divide-[#E8E5DA] text-xs">
            <div className="py-3 flex justify-between gap-3">
              <dt className="text-[#777B73]">{t('customer.firstNameLabel')}</dt>
              <dd className="font-medium text-[#292E29] text-end">{profile?.firstName || fallback?.firstName || '—'}</dd>
            </div>
            <div className="py-3 flex justify-between gap-3">
              <dt className="text-[#777B73]">{t('customer.lastNameLabel')}</dt>
              <dd className="font-medium text-[#292E29] text-end">{profile?.lastName || '—'}</dd>
            </div>
            <div className="py-3 flex justify-between gap-3">
              <dt className="text-[#777B73]">{t('forms.email')}</dt>
              <dd className="text-end space-y-0.5 min-w-0">
                <p className="font-medium text-[#292E29] ltr-isolate truncate">{profile?.email || fallback?.email || '—'}</p>
                {profile && (
                  <span className={`inline-flex items-center gap-1 text-[10px] ${profile.emailVerified ? 'text-[#315B36]' : 'text-[#A8794F]'}`}>
                    <BadgeCheck className="h-3 w-3" />
                    {profile.emailVerified ? t('auth.verified') : t('auth.unverified')}
                  </span>
                )}
              </dd>
            </div>
            <div className="py-3 flex justify-between gap-3">
              <dt className="text-[#777B73]">{t('auth.providerGoogle')}</dt>
              <dd className="font-mono text-[#292E29] ltr-isolate">
                {profile ? profile.provider : t('auth.previewUnauthenticated')}
              </dd>
            </div>
            <div className="py-3 flex justify-between gap-3">
              <dt className="text-[#777B73]">{t('customer.accountCreatedLabel')}</dt>
              <dd className="font-mono text-[#292E29] tabular-nums ltr-isolate">
                {profile?.createdAt ?? '—'}
              </dd>
            </div>
            <div className="py-3 flex justify-between gap-3">
              <dt className="text-[#777B73]">{t('customer.lastLoginLabel')}</dt>
              <dd className="font-mono text-[#292E29] tabular-nums ltr-isolate">
                {profile?.lastLoginAt ?? '—'}
              </dd>
            </div>
          </dl>
        </section>

        {/* Customer-Owned Editable Fields & Preferences */}
        <form onSubmit={handleSave} className="lg:col-span-7 glass-light rounded-2xl p-6 space-y-5" noValidate>
          <h2 className="font-serif text-2xl text-[#203D2A]">{t('customer.customerFieldsSection')}</h2>

          <div className="pb-4 border-b border-[#E8E5DA] space-y-2">
            <p className="text-xs font-medium text-[#292E29]">{t('settings.languageLabel')}</p>
            <LanguageSwitcher variant="segmented" />
            <p className="text-[11px] text-[#777B73]">{t('settings.languageHint')}</p>
          </div>

          <FormField
            label={t('forms.phone')}
            error={phoneError}
            hint={
              profile?.phoneVerified
                ? t('auth.verified')
                : t('customer.phoneVerifyNote')
            }
          >
            <input
              type="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+251 ..."
              className={inputClassName}
            />
          </FormField>

          <div className="space-y-3 pt-1">
            <label className="flex items-center justify-between gap-4 rounded-xl bg-white/75 border border-[#E8E5DA] px-4 py-3 cursor-pointer">
              <span className="text-xs font-medium text-[#292E29]">{t('customer.quietArrival')}</span>
              <input
                type="checkbox"
                checked={quietArrival}
                onChange={(e) => setQuietArrival(e.target.checked)}
                className="h-4 w-4 accent-[#65A84F]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 rounded-xl bg-white/75 border border-[#E8E5DA] px-4 py-3 cursor-pointer">
              <span className="text-xs font-medium text-[#292E29]">{t('customer.appointmentReminders')}</span>
              <input
                type="checkbox"
                checked={reminders}
                onChange={(e) => setReminders(e.target.checked)}
                className="h-4 w-4 accent-[#65A84F]"
              />
            </label>
          </div>

          <FormField label={t('customer.warmTowelNote')}>
            <textarea
              rows={2}
              value={comfortNote}
              onChange={(e) => setComfortNote(e.target.value)}
              placeholder={t('customer.warmTowelPlaceholder')}
              className={inputClassName}
            />
          </FormField>

          <div className="pt-2 flex flex-wrap items-center justify-end gap-3 border-t border-[#E8E5DA]">
            <AuraButton type="submit" variant="primary" size="md">
              {t('common.save')}
            </AuraButton>
          </div>
        </form>
      </div>
    </div>
  );
};
