import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, DoorOpen, Lock, Sparkles } from 'lucide-react';
import { useAura } from '@/src/app/providers/AuraProvider';
import {
  computeAllServicesAvailabilityAt,
  type CapacityHealthStatus,
  type ServiceAvailabilitySnapshot,
} from '@/src/services/bookings/capacityEngine';
import { formatTime24, generateTimeSlots24 } from '@/src/utils/timeFormat';
import type { BookingRecord } from '@/src/types';

export interface AvailableCapacityPanelProps {
  date: string;
  time: string;
  onDateChange?: (nextDate: string) => void;
  onTimeChange?: (nextTime: string) => void;
  compact?: boolean;
  showControls?: boolean;
  onSelectBooking?: (booking: BookingRecord) => void;
  onOpenFullPage?: () => void;
  title?: string;
}

const STATUS_STYLE: Record<
  CapacityHealthStatus,
  { badge: string; dot: string; cardBorder: string; label: string }
> = {
  available: {
    badge: 'bg-[#E9F3E5] text-[#234F29] border-[#65A84F]/40',
    dot: 'bg-[#4E9638]',
    cardBorder: 'border-[#E8E5DA] hover:border-[#65A84F]/50',
    label: 'Available',
  },
  limited: {
    badge: 'bg-[#FEF3D9] text-[#7A530B] border-[#D5AA55]/55',
    dot: 'bg-[#C99B3B]',
    cardBorder: 'border-[#D5AA55]/45 hover:border-[#C99B3B]',
    label: 'Limited',
  },
  full: {
    badge: 'bg-[#FCEAEA] text-[#8B2323] border-[#D16969]/45',
    dot: 'bg-[#B93838]',
    cardBorder: 'border-[#D16969]/45 hover:border-[#B93838]/60',
    label: 'Full',
  },
  inactive: {
    badge: 'bg-[#F0EFEA] text-[#6A6E66] border-[#C8C5BA]',
    dot: 'bg-[#8F938B]',
    cardBorder: 'border-[#DEDCD3] opacity-75',
    label: 'Inactive',
  },
};

export const AvailableCapacityPanel: React.FC<AvailableCapacityPanelProps> = ({
  date,
  time,
  onDateChange,
  onTimeChange,
  compact = false,
  showControls = true,
  onSelectBooking,
  onOpenFullPage,
  title = 'Available Rooms & Stations',
}) => {
  const { services, serviceCapacities, bookings } = useAura();
  const [expandedServiceId, setExpandedServiceId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  const timeSlots = useMemo(() => generateTimeSlots24(0, 23, 30), []);

  const snapshots = useMemo(
    () =>
      computeAllServicesAvailabilityAt({
        date,
        startTime: time,
        services,
        capacities: serviceCapacities,
        bookings,
      }),
    [date, time, services, serviceCapacities, bookings]
  );

  const visibleSnapshots = useMemo(() => {
    if (categoryFilter === 'All') return snapshots;
    if (categoryFilter === 'VIP') {
      return snapshots.filter((s) => services.find((svc) => svc.id === s.serviceId)?.isVip);
    }
    return snapshots.filter(
      (s) => services.find((svc) => svc.id === s.serviceId)?.category === categoryFilter
    );
  }, [snapshots, categoryFilter, services]);

  const totals = useMemo(() => {
    return snapshots.reduce(
      (acc, s) => {
        if (s.status !== 'inactive') {
          acc.total += s.activeUnits;
          acc.reserved += s.reservedUnits;
          acc.available += s.availableUnits;
        }
        return acc;
      },
      { total: 0, reserved: 0, available: 0 }
    );
  }, [snapshots]);

  const handleUnitBookingClick = (bookingId?: string) => {
    if (!bookingId || !onSelectBooking) return;
    const found = bookings.find((b) => b.id === bookingId);
    if (found) onSelectBooking(found);
  };

  const renderCard = (snap: ServiceAvailabilitySnapshot) => {
    const svc = services.find((s) => s.id === snap.serviceId);
    const style = STATUS_STYLE[snap.status];
    const expanded = expandedServiceId === snap.serviceId;
    const utilizationPct =
      snap.activeUnits > 0 ? Math.min(100, Math.round((snap.reservedUnits / snap.activeUnits) * 100)) : 0;

    return (
      <div
        key={snap.serviceId}
        className={`rounded-2xl bg-white/85 border transition-all ${style.cardBorder} overflow-hidden`}
      >
        <button
          type="button"
          onClick={() => setExpandedServiceId(expanded ? null : snap.serviceId)}
          className="w-full text-start p-3.5 sm:p-4 cursor-pointer flex flex-col gap-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-sm font-semibold text-[#203D2A] leading-snug">
                  {snap.displayName}
                </p>
                {svc?.isVip && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-[#FBF3DA] text-[#7A530B] border border-[#C99B3B]/45">
                    <Sparkles className="h-2.5 w-2.5" />
                    VIP
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#777B73] mt-0.5">
                {svc?.category ?? 'Service'}
                {snap.blockedUnits > 0 ? ` · ${snap.blockedUnits} blocked` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${style.badge}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                {style.label}
              </span>
              {expanded ? (
                <ChevronUp className="h-4 w-4 text-[#777B73]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#777B73]" />
              )}
            </div>
          </div>

          <div className="flex items-end justify-between gap-3">
            <div>
              <span className="text-xl font-semibold text-[#203D2A] tabular-nums ltr-isolate">
                {snap.availableUnits}
              </span>
              <span className="text-xs text-[#777B73] tabular-nums ltr-isolate">
                {' '}/ {snap.activeUnits} available
              </span>
            </div>
            <span className="text-[11px] text-[#777B73] tabular-nums ltr-isolate">
              {snap.reservedUnits} booked
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-[#EFECE3] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                snap.status === 'full'
                  ? 'bg-[#B93838]'
                  : snap.status === 'limited'
                    ? 'bg-[#C99B3B]'
                    : snap.status === 'inactive'
                      ? 'bg-[#8F938B]'
                      : 'bg-[#4E9638]'
              }`}
              style={{ width: `${snap.status === 'inactive' ? 0 : utilizationPct}%` }}
            />
          </div>
        </button>

        {expanded && (
          <div className="border-t border-[#ECE9DF] bg-[#FAF9F4]/80 px-3.5 py-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[#777B73]">
              <span>Unit breakdown ({snap.startTime}–{snap.endTime}{snap.crossesMidnight ? ' +1d' : ''})</span>
              <span className="tabular-nums ltr-isolate">{snap.totalUnits} total</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {snap.unitStatuses.map((u) => (
                <div
                  key={u.unitId}
                  onClick={() => u.bookingId && handleUnitBookingClick(u.bookingId)}
                  className={`rounded-xl px-2.5 py-2 border text-xs flex items-center justify-between gap-2 ${
                    u.state === 'free'
                      ? 'bg-[#F1F8EE] border-[#65A84F]/30 text-[#234F29]'
                      : u.state === 'blocked'
                        ? 'bg-[#F1F0EC] border-[#C8C5BA] text-[#6A6E66]'
                        : `bg-[#FDF2F2] border-[#D16969]/35 text-[#7F1D1D] ${
                            onSelectBooking && u.bookingId ? 'cursor-pointer hover:bg-[#FAE6E6]' : ''
                          }`
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-medium truncate">{u.unitLabel}</p>
                    {u.state === 'occupied' && (
                      <p className="text-[10px] opacity-85 truncate tabular-nums ltr-isolate">
                        {u.bookingReference} · {u.timeRange}
                      </p>
                    )}
                    {u.state === 'blocked' && (
                      <p className="text-[10px] opacity-80 inline-flex items-center gap-1">
                        <Lock className="h-2.5 w-2.5" /> Maintenance / Hold
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-[10px] font-semibold uppercase">
                    {u.state === 'free' ? 'Free' : u.state === 'blocked' ? 'Blocked' : 'Occupied'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="glass-light rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#E9F3E5] text-[#234F29] flex items-center justify-center shrink-0">
            <DoorOpen className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#203D2A] leading-tight">{title}</h2>
            <p className="text-xs text-[#777B73] tabular-nums ltr-isolate mt-0.5">
              {date} · {time} (24H) · {totals.available} / {totals.total} units free · {totals.reserved} reserved
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showControls && onDateChange && (
            <input
              type="date"
              value={date}
              onChange={(e) => onDateChange(e.target.value)}
              className="h-9 rounded-xl border border-[#DDD8CC] bg-white/90 px-3 text-xs font-medium text-[#203D2A] tabular-nums ltr-isolate focus:outline-none focus:ring-2 focus:ring-[#65A84F]/40"
            />
          )}
          {showControls && onTimeChange && (
            <div className="relative flex items-center">
              <Clock className="h-3.5 w-3.5 text-[#777B73] absolute start-2.5 pointer-events-none" />
              <select
                value={time}
                onChange={(e) => onTimeChange(e.target.value)}
                aria-label="Select 24-hour time"
                className="h-9 rounded-xl border border-[#DDD8CC] bg-white/90 ps-8 pe-3 text-xs font-medium text-[#203D2A] tabular-nums ltr-isolate focus:outline-none focus:ring-2 focus:ring-[#65A84F]/40"
              >
                {timeSlots.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>
          )}
          {showControls && onTimeChange && (
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const snappedM = now.getMinutes() < 30 ? 0 : 30;
                onTimeChange(formatTime24(now.getHours(), snappedM));
              }}
              className="h-9 rounded-xl border border-[#DDD8CC] bg-white/90 px-2.5 text-xs font-medium text-[#203D2A] hover:bg-white cursor-pointer"
            >
              Now
            </button>
          )}
          {onOpenFullPage && (
            <button
              type="button"
              onClick={onOpenFullPage}
              className="h-9 rounded-xl bg-[#203D2A] text-white px-3 text-xs font-medium hover:bg-[#2a4f37] cursor-pointer"
            >
              View All Units
            </button>
          )}
        </div>
      </div>

      {!compact && (
        <div className="flex flex-wrap items-center gap-1.5">
          {['All', 'Massage', 'Bath & Thermal', 'Hands & Feet', 'Grooming', 'VIP'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#203D2A] text-white'
                  : 'bg-[#F3F1EA] text-[#5B6058] hover:bg-[#E7E3D7]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      <div
        className={`grid gap-2.5 ${
          compact
            ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
            : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
        }`}
      >
        {visibleSnapshots.map(renderCard)}
      </div>

      {!compact && (
        <p className="text-[11px] text-[#777B73]">
          Read-only availability view for reception. Click any service to inspect individual rooms/stations. Capacity quantities are configured by Super Admin only.
        </p>
      )}
    </div>
  );
};
