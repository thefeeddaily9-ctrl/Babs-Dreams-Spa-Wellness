import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Search,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useAuth } from '@/src/hooks/useAuth';
import { searchCheckInByPhone, deriveBookingFinancials } from '@/src/services/finance/ledgerEngine';
import { getTodayIso } from '@/src/utils/timeFormat';
import { formatEtbFromMinor } from '@/src/utils/money';
import { AuraButton } from '@/src/components/common/GlassMotion';
import { BookingStatusBadge } from '@/src/components/common/StatusBadge';
import { PageHeader, inputClassName } from '@/src/components/common/UiPrimitives';
import type { BookingRecord } from '@/src/types';

export const ReceptionCheckInPage: React.FC = () => {
  const { bookings, customers, financialLedger, paymentProofs, refunds, checkInBooking } = useAura();
  const { identity, effectiveRole } = useAuth();
  const navigate = useNavigate();

  const [phoneQuery, setPhoneQuery] = useState('');
  const today = getTodayIso();
  const actorName = identity?.displayName || 'Reception Lead';
  const actorRole = effectiveRole || 'Receptionist';

  const result = useMemo(
    () =>
      searchCheckInByPhone({
        query: phoneQuery,
        todayIso: today,
        bookings,
        customers,
      }),
    [phoneQuery, today, bookings, customers]
  );

  const hasQuery = result.normalizedQuery.length >= 4;
  const totalConfirmed = result.todayConfirmed.length + result.upcomingConfirmed.length;

  const renderBookingCard = (bk: BookingRecord, allowCheckIn: boolean) => {
    const fin = deriveBookingFinancials(bk, financialLedger, paymentProofs, refunds);
    const participants = bk.participants ?? [];
    const isGroup = participants.length > 1 || (bk.participantCount ?? 1) > 1;
    const allCheckedIn = bk.bookingStatus === 'Checked In' || bk.bookingStatus === 'In Service' || bk.bookingStatus === 'Completed';

    return (
      <div
        key={bk.id}
        className="glass-light rounded-2xl p-4 sm:p-5 border border-[#E8E5DA] space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[#315B36] ltr-isolate">
                {bk.reference}
              </span>
              <BookingStatusBadge status={bk.bookingStatus} />
              {isGroup && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#F2ECDF] px-2 py-0.5 text-[11px] font-medium text-[#6B5434]">
                  <Users className="h-3 w-3" />
                  {bk.participantCount ?? participants.length} guests
                </span>
              )}
            </div>
            <h3 className="mt-1 font-serif text-xl text-[#203D2A]">{bk.customerName}</h3>
            <p className="text-xs text-[#777B73] tabular-nums ltr-isolate">
              {bk.customerPhone} · {bk.date} · {bk.startTime}–{bk.endTime} · {bk.serviceName}
            </p>
            <p className="text-[11px] text-[#5C615B] mt-0.5">
              Unit: <strong>{bk.capacityUnitLabel || bk.resourceName || 'TBD'}</strong>
              {' · '}Payment:{' '}
              <strong className={fin.verifiedPaidMinor > 0 ? 'text-[#234F29]' : 'text-[#8C5B12]'}>
                {fin.financialPaymentState.replace(/_/g, ' ')}
              </strong>
              {fin.outstandingMinor !== null && fin.outstandingMinor > 0
                ? ` · Due ${formatEtbFromMinor(fin.outstandingMinor)}`
                : ''}
            </p>
          </div>

          {allowCheckIn && (
            <div className="flex flex-wrap items-center gap-2">
              {allCheckedIn ? (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#E9F3E5] text-[#234F29] px-3 py-2 text-xs font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  Checked in {bk.checkedInAt ? bk.checkedInAt.slice(11) : ''}
                </span>
              ) : (
                <AuraButton
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    checkInBooking({
                      bookingId: bk.id,
                      actor: actorName,
                      role: actorRole,
                    })
                  }
                >
                  <UserCheck className="h-4 w-4" />
                  {isGroup ? 'Check In Whole Group' : 'Check In Guest'}
                </AuraButton>
              )}
            </div>
          )}
        </div>

        {/* Individual participant check-in controls for groups */}
        {participants.length > 0 && (
          <div className="rounded-xl border border-[#E8E5DA] bg-[#FAF9F4] divide-y divide-[#E8E5DA]">
            {participants.map((p) => {
              const pChecked = p.participantStatus === 'CHECKED_IN' || p.participantStatus === 'IN_SERVICE' || p.participantStatus === 'COMPLETED';
              return (
                <div
                  key={p.participantId}
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#203D2A]">
                      {p.fullName}
                      {p.phone ? <span className="font-normal text-[#777B73] ms-1.5 ltr-isolate">{p.phone}</span> : null}
                    </p>
                    <p className="text-[11px] text-[#777B73]">{p.serviceNameSnapshot}</p>
                  </div>
                  {allowCheckIn &&
                    (pChecked ? (
                      <span className="inline-flex items-center gap-1 text-[#234F29] font-semibold">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Arrived {p.checkedInAt ? p.checkedInAt.slice(11) : ''}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          checkInBooking({
                            bookingId: bk.id,
                            participantId: p.participantId,
                            actor: actorName,
                            role: actorRole,
                          })
                        }
                        className="rounded-lg border border-[#315B36]/30 bg-white px-2.5 py-1 text-[11px] font-medium text-[#203D2A] hover:bg-[#E9F3E5] cursor-pointer"
                      >
                        Check in guest
                      </button>
                    ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 text-start max-w-4xl">
      <PageHeader
        title="Arrival Check-In"
        subtitle="Enter or paste the customer's phone number to find confirmed appointments, group participants, or pending requests."
      />

      {/* Big touch-friendly phone search bar */}
      <div className="glass-light rounded-2xl p-5 sm:p-6 space-y-3">
        <label className="block text-xs font-semibold text-[#203D2A]">
          Customer Phone Number
        </label>
        <div className="relative">
          <Search className="h-5 w-5 text-[#777B73] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="tel"
            dir="ltr"
            autoFocus
            value={phoneQuery}
            onChange={(e) => setPhoneQuery(e.target.value)}
            placeholder="0911 234 567 or +251 911 234 567"
            className={`${inputClassName} ps-11 py-3.5 text-base font-medium tabular-nums ltr-isolate`}
          />
        </div>
        <p className="text-[11px] text-[#777B73]">
          Ethiopian phone formatting (`09...`, `2519...`, `+2519...`) matches automatically across organizer, alternative, and participant phone numbers.
        </p>
      </div>

      {hasQuery && totalConfirmed === 0 && (
        <div className="glass-light rounded-2xl p-6 border border-[#E5C98B] bg-[#FFFDF7] space-y-4">
          <div className="flex items-start gap-3">
            <Clock className="h-5 w-5 text-[#9A6E14] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-serif text-xl text-[#203D2A]">
                No confirmed appointment found for this phone number.
              </h2>
              <p className="text-xs text-[#777B73] mt-1">
                {result.pendingRequests.length > 0
                  ? `Found ${result.pendingRequests.length} payment-pending request(s) below — verify payment before checking in.`
                  : 'You can search another phone number, review payment-pending requests, or register a walk-in guest.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <AuraButton variant="primary" size="sm" onClick={() => navigate('/reception/walk-ins')}>
              <UserPlus className="h-3.5 w-3.5" />
              Create Walk-in Booking
            </AuraButton>
            <Link to="/reception/payments">
              <AuraButton variant="secondary" size="sm">
                <CreditCard className="h-3.5 w-3.5" />
                View Payment-Pending Requests
              </AuraButton>
            </Link>
            <AuraButton variant="ghost" size="sm" onClick={() => setPhoneQuery('')}>
              Search Another Number
            </AuraButton>
          </div>
        </div>
      )}

      {hasQuery && result.todayConfirmed.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#315B36]">
            Today&apos;s Confirmed Appointments ({result.todayConfirmed.length})
          </h2>
          {result.todayConfirmed.map((bk) => renderBookingCard(bk, true))}
        </div>
      )}

      {hasQuery && result.pendingRequests.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9A6E14]">
            Payment-Pending Requests — Not Confirmed ({result.pendingRequests.length})
          </h2>
          {result.pendingRequests.map((bk) => (
            <div key={bk.id} className="space-y-2">
              {renderBookingCard(bk, false)}
              <div className="flex justify-end">
                <Link to="/reception/payments">
                  <AuraButton variant="secondary" size="sm">
                    <CreditCard className="h-3.5 w-3.5" />
                    Record / Verify Payment
                  </AuraButton>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {hasQuery && result.upcomingConfirmed.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#777B73]">
            Upcoming Confirmed Bookings ({result.upcomingConfirmed.length})
          </h2>
          {result.upcomingConfirmed.map((bk) => renderBookingCard(bk, true))}
        </div>
      )}

      {hasQuery && result.pastBookings.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#777B73]">
            Previous Visits ({result.pastBookings.length})
          </h2>
          {result.pastBookings.slice(0, 5).map((bk) => renderBookingCard(bk, false))}
        </div>
      )}
    </div>
  );
};
