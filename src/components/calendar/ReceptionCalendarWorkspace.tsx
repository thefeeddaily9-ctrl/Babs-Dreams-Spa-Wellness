import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Filter,
  List,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useAuth } from '@/src/hooks/useAuth';
import { useRealtimeCalendarBookings } from '@/src/hooks/useRealtimeCalendarBookings';
import { allocateGroupCapacity } from '@/src/services/bookings/capacityEngine';
import {
  deriveBookingFinancials,
  isPaymentPendingRequest,
} from '@/src/services/finance/ledgerEngine';
import { formatEtbFromMinor } from '@/src/utils/money';
import {
  addDaysIso,
  addMonthsIso,
  computeOverlapLayoutForSegments,
  countActiveFilters,
  detectBookingConflicts,
  doesBookingTouchDate,
  filterCalendarBookings,
  getAddisTodayIso,
  getBookingDisplayCustomer,
  getBookingDistinctServiceCount,
  getBookingDurationMinutes,
  getBookingParticipantCount,
  getCategoryPalette,
  getGridHourBounds,
  getLocaleDayMonth,
  getLocaleDayShort,
  getLocaleMonthYear,
  getMonthGridDates,
  getVisibleDateRange,
  getWeekDates,
  isSameMonth,
  projectBookingsForDate,
  type BookingConflict,
} from '@/src/services/bookings/calendarEngine';
import { parseTimeToMinutes } from '@/src/services/bookings/groupBooking';
import {
  addMinutesWithDateWrap,
  formatAddisTime24,
  formatBookingIntervalLabel,
  formatTimeRange24,
  pad2,
} from '@/src/utils/timeFormat';
import { BookingStatusBadge } from '@/src/components/common/StatusBadge';
import { AvailableCapacityPanel } from '@/src/components/reception/AvailableCapacityPanel';
import { CalendarFilterPanel } from './CalendarFilterPanel';
import { AppointmentDetailSheet } from './AppointmentDetailSheet';
import { QuickBookingModal } from './QuickBookingModal';
import {
  EMPTY_CALENDAR_FILTERS,
  type CalendarFilterState,
  type CalendarOrganizeMode,
  type CalendarThemeMode,
  type CalendarViewMode,
  type PrefillSlot,
} from './calendarTypes';
import type { BookingRecord, BookingStatus, ServiceCategory } from '@/src/types';

const HOUR_HEIGHT_PX = 64;
const QUICK_CATEGORIES: Array<{ key: 'all' | ServiceCategory; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'Massage', label: 'Massage' },
  { key: 'Bath & Thermal', label: 'Bath' },
  { key: 'Hands & Feet', label: 'Hands & Feet' },
  { key: 'Grooming', label: 'Hair & Grooming' },
];

function getStatusIndicatorDot(status: BookingStatus): string {
  switch (status) {
    case 'Confirmed':
    case 'Completed':
      return 'bg-[#65A84F]';
    case 'Checked In':
    case 'In Service':
      return 'bg-[#315B36]';
    case 'Awaiting Deposit':
      return 'bg-[#D5AA55]';
    case 'Cancelled':
      return 'bg-[#C6655A]';
    case 'No-show':
    case 'Expired':
      return 'bg-[#8D897F]';
    default:
      return 'bg-[#9A9E96]';
  }
}

export const ReceptionCalendarWorkspace: React.FC = () => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language || 'en';
  const isRtl = i18n.dir() === 'rtl';

  const {
    services,
    serviceCapacities,
    resources,
    businessProfile,
    financialLedger,
    rescheduleBooking,
    pushToast,
  } = useAura();
  const { identity, effectiveRole } = useAuth();
  const actorName = identity?.displayName || 'Reception Lead';
  const actorRole = effectiveRole || 'Receptionist';

  const [todayIso, setTodayIso] = useState<string>(() => getAddisTodayIso());
  const [selectedDate, setSelectedDate] = useState<string>(() => getAddisTodayIso());
  const [availabilityTime, setAvailabilityTime] = useState<string>(() => {
    const nowStr = formatAddisTime24(new Date());
    const [hh, mm] = nowStr.split(':').map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return '12:00';
    return `${pad2(hh)}:${mm < 30 ? '00' : '30'}`;
  });
  const [view, setView] = useState<CalendarViewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'schedule' : 'week'
  );
  const [organizeBy, setOrganizeBy] = useState<CalendarOrganizeMode>('appointments');
  const [themeMode, setThemeMode] = useState<CalendarThemeMode>('light');
  const [filters, setFilters] = useState<CalendarFilterState>(EMPTY_CALENDAR_FILTERS);
  const [showPendingRequests, setShowPendingRequests] = useState(false);
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [prefillSlot, setPrefillSlot] = useState<PrefillSlot | null>(null);
  const [dragBookingId, setDragBookingId] = useState<string | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);
  const [pendingDrop, setPendingDrop] = useState<{
    booking: BookingRecord;
    nextDate: string;
    nextStartTime: string;
    nextEndTime: string;
    nextEndDate: string;
    unitIds: string[];
    unitLabel: string;
  } | null>(null);
  const [dropReason, setDropReason] = useState('');
  const [resizingState, setResizingState] = useState<{
    bookingId: string;
    startY: number;
    baseDurationMin: number;
    previewDurationMin: number;
  } | null>(null);
  const justResizedRef = useRef(false);
  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    const tStr = formatAddisTime24(new Date());
    const parsed = parseTimeToMinutes(tStr);
    return parsed >= 0 ? parsed : 12 * 60;
  });

  const timeGridScrollRef = useRef<HTMLDivElement | null>(null);
  const didAutoScrollRef = useRef(false);

  // Refresh Addis Ababa clock indicator every 30s
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setTodayIso(getAddisTodayIso());
      const parsed = parseTimeToMinutes(formatAddisTime24(now));
      if (parsed >= 0) setNowMinutes(parsed);
    };
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Scroll the 24-hour vertical grid to near the current hour once on mount
  useEffect(() => {
    if (didAutoScrollRef.current || organizeBy !== 'appointments') return;
    if (view !== 'day' && view !== 'week') return;
    const el = timeGridScrollRef.current;
    if (!el) return;
    const targetHour = Math.max(0, Math.floor(nowMinutes / 60) - 2);
    el.scrollTop = targetHour * HOUR_HEIGHT_PX;
    didAutoScrollRef.current = true;
  }, [organizeBy, view, nowMinutes]);

  const isDark = themeMode === 'dark';

  const { startDate, endDate } = useMemo(
    () => getVisibleDateRange(selectedDate, view),
    [selectedDate, view]
  );

  // Include 1 day prior so overnight appointments spanning midnight into startDate are loaded
  const fetchStartDate = useMemo(() => addDaysIso(startDate, -1), [startDate]);

  const {
    bookings: rawBookings,
    source: dataSource,
    loading,
    error,
    connectionState,
    refresh,
  } = useRealtimeCalendarBookings(fetchStartDate, endDate);

  const pendingRequestCount = useMemo(
    () => rawBookings.filter((b) => isPaymentPendingRequest(b)).length,
    [rawBookings]
  );

  const visibleRoleBookings = useMemo(
    () =>
      showPendingRequests
        ? rawBookings
        : rawBookings.filter((b) => !isPaymentPendingRequest(b)),
    [rawBookings, showPendingRequests]
  );

  const filteredBookings = useMemo(
    () => filterCalendarBookings(visibleRoleBookings, filters, services, resources),
    [visibleRoleBookings, filters, services, resources]
  );

  // Desktop drag-and-drop handler: recheck capacity across all participants before prompting confirmation
  const handleSlotDrop = (targetDate: string, targetHour: number) => {
    setDragOverSlot(null);
    const id = dragBookingId;
    setDragBookingId(null);
    if (!id) return;
    if (dataSource === 'live') {
      pushToast(
        'Server action required',
        'Live drag-and-drop rescheduling requires verified backend endpoints.',
        'warning'
      );
      return;
    }
    const bk = rawBookings.find((b) => b.id === id);
    if (!bk) return;
    const isTerminal =
      bk.bookingStatus === 'Completed' ||
      bk.bookingStatus === 'Cancelled' ||
      bk.bookingStatus === 'No-show' ||
      bk.bookingStatus === 'Expired';
    if (isTerminal) return;

    const targetStartTime = `${pad2(targetHour)}:00`;
    if (bk.date === targetDate && bk.startTime === targetStartTime) return;

    const durationMin = Math.max(15, getBookingDurationMinutes(bk));
    const startTotal = targetHour * 60;
    const endTotal = startTotal + durationMin;
    const nextEndDate = endTotal >= 24 * 60 ? addDaysIso(targetDate, 1) : targetDate;
    const wrappedEnd = endTotal % (24 * 60);
    const nextEndTime = `${pad2(Math.floor(wrappedEnd / 60))}:${pad2(wrappedEnd % 60)}`;

    const items =
      bk.participants && bk.participants.length > 0
        ? bk.participants.map((p) => ({ participantId: p.participantId, serviceId: p.serviceId }))
        : [{ participantId: 'p-1', serviceId: bk.serviceId }];

    const alloc = allocateGroupCapacity({
      date: targetDate,
      startTime: targetStartTime,
      items,
      bookings: rawBookings,
      capacities: serviceCapacities,
      services,
      openingHours: businessProfile.openingHours,
      excludeBookingId: bk.id,
    });

    if (!alloc.success) {
      pushToast(
        'Slot unavailable',
        alloc.error ||
          `Cannot move ${bk.customerName} to ${targetDate} ${targetStartTime} due to capacity conflict.`,
        'warning'
      );
      return;
    }

    setDropReason('');
    setPendingDrop({
      booking: bk,
      nextDate: targetDate,
      nextStartTime: targetStartTime,
      nextEndTime,
      nextEndDate,
      unitIds: alloc.assignments.map((a) => a.unitId),
      unitLabel: alloc.assignments.map((a) => a.unitLabel).join(', '),
    });
  };

  const confirmPendingDrop = () => {
    if (!pendingDrop) return;
    rescheduleBooking(
      pendingDrop.booking.id,
      pendingDrop.nextDate,
      pendingDrop.nextStartTime,
      pendingDrop.nextEndTime,
      actorName,
      actorRole,
      {
        nextEndDate: pendingDrop.nextEndDate,
        nextUnitIds: pendingDrop.unitIds,
        nextUnitLabel: pendingDrop.unitLabel,
        reason: dropReason.trim() || 'Rescheduled via calendar drag-and-drop',
      }
    );
    setPendingDrop(null);
    setDropReason('');
  };

  // Pointer-based bottom-edge resize: extend/shrink appointment duration in 30-min steps
  const applyDurationResize = (bk: BookingRecord, nextDurationMin: number) => {
    if (dataSource === 'live') {
      pushToast(
        'Server action required',
        'Live duration extension requires verified backend endpoints.',
        'warning'
      );
      return;
    }
    const clamped = Math.max(30, Math.min(12 * 60, nextDurationMin));
    const currentDur = getBookingDurationMinutes(bk);
    if (clamped === currentDur) return;

    const items =
      bk.participants && bk.participants.length > 0
        ? bk.participants.map((p) => ({
            participantId: p.participantId,
            serviceId: p.serviceId,
            durationMinutes: clamped,
          }))
        : [{ participantId: 'p-1', serviceId: bk.serviceId, durationMinutes: clamped }];

    const alloc = allocateGroupCapacity({
      date: bk.date,
      startTime: bk.startTime,
      items,
      bookings: rawBookings,
      capacities: serviceCapacities,
      services,
      openingHours: businessProfile.openingHours,
      excludeBookingId: bk.id,
    });

    if (!alloc.success) {
      pushToast(
        'Cannot extend hours',
        alloc.error ||
          `Not enough free room/station capacity to extend ${bk.customerName} to ${Math.floor(clamped / 60)}h ${pad2(clamped % 60)}m.`,
        'warning'
      );
      return;
    }

    const wrapped = addMinutesWithDateWrap(bk.date, bk.startTime, clamped);
    const hrs = Math.floor(clamped / 60);
    const mins = clamped % 60;
    const durLabel = mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
    rescheduleBooking(
      bk.id,
      bk.date,
      bk.startTime,
      wrapped.endTime,
      actorName,
      actorRole,
      {
        nextEndDate: wrapped.endDate,
        nextUnitIds: bk.assignedUnitIds ?? alloc.assignments.map((a) => a.unitId),
        nextUnitLabel: bk.capacityUnitLabel || alloc.assignments.map((a) => a.unitLabel).join(', '),
        reason: `Adjusted session duration to ${durLabel} via calendar`,
      }
    );
  };

  useEffect(() => {
    if (!resizingState) return;
    const onMove = (ev: PointerEvent) => {
      const deltaY = ev.clientY - resizingState.startY;
      const stepPx = HOUR_HEIGHT_PX / 2; // 30-min increments
      const snappedSteps = Math.round(deltaY / stepPx);
      const nextDur = Math.max(30, Math.min(12 * 60, resizingState.baseDurationMin + snappedSteps * 30));
      setResizingState((prev) => (prev ? { ...prev, previewDurationMin: nextDur } : null));
    };
    const onUp = () => {
      const finalState = resizingState;
      setResizingState(null);
      if (finalState.previewDurationMin !== finalState.baseDurationMin) {
        const bk = rawBookings.find((b) => b.id === finalState.bookingId);
        if (bk) {
          applyDurationResize(bk, finalState.previewDurationMin);
        }
      }
      window.setTimeout(() => {
        justResizedRef.current = false;
      }, 120);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [resizingState, rawBookings, serviceCapacities, services, businessProfile.openingHours]);

  const conflictMap = useMemo(
    () =>
      detectBookingConflicts(
        rawBookings,
        [],
        resources,
        businessProfile.openingHours,
        serviceCapacities,
        services
      ),
    [rawBookings, resources, businessProfile.openingHours, serviceCapacities, services]
  );

  const selectedBooking = useMemo(
    () => (selectedBookingId ? rawBookings.find((b) => b.id === selectedBookingId) ?? null : null),
    [selectedBookingId, rawBookings]
  );

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const monthDates = useMemo(() => getMonthGridDates(selectedDate), [selectedDate]);

  const gridDates = useMemo(() => {
    if (view === 'day' || organizeBy !== 'appointments') return [selectedDate];
    return weekDates;
  }, [view, organizeBy, selectedDate, weekDates]);

  const hourBounds = useMemo(
    () => getGridHourBounds(gridDates, businessProfile.openingHours, filteredBookings),
    [gridDates, businessProfile.openingHours, filteredBookings]
  );

  const hoursList = useMemo(() => {
    const arr: number[] = [];
    for (let h = hourBounds.startHour; h <= hourBounds.endHour; h++) {
      arr.push(h);
    }
    return arr;
  }, [hourBounds]);

  const gridHeightPx = hoursList.length * HOUR_HEIGHT_PX;
  const activeFilterCount = countActiveFilters(filters);

  const visibleSummary = useMemo(() => {
    const targetDates =
      view === 'day'
        ? [selectedDate]
        : view === 'week'
        ? weekDates
        : view === 'month'
        ? monthDates.filter((d) => isSameMonth(d, selectedDate))
        : [];
    const inView =
      view === 'schedule'
        ? filteredBookings.filter((b) => b.date >= startDate && b.date <= endDate)
        : filteredBookings.filter((b) => targetDates.some((d) => doesBookingTouchDate(b, d)));
    const totalMinutes = inView.reduce((sum, b) => sum + getBookingDurationMinutes(b), 0);
    return {
      count: inView.length,
      hours: Math.floor(totalMinutes / 60),
      minutes: totalMinutes % 60,
      conflicts: inView.filter((b) => (conflictMap.get(b.id)?.length ?? 0) > 0).length,
    };
  }, [filteredBookings, view, selectedDate, weekDates, monthDates, startDate, endDate, conflictMap]);

  const navigateStep = (dir: -1 | 1) => {
    if (view === 'day' || organizeBy !== 'appointments') {
      setSelectedDate((d) => addDaysIso(d, dir));
    } else if (view === 'week') {
      setSelectedDate((d) => addDaysIso(d, dir * 7));
    } else if (view === 'month') {
      setSelectedDate((d) => addMonthsIso(d, dir));
    } else {
      setSelectedDate((d) => addDaysIso(d, dir * 14));
    }
  };

  const openQuickBooking = (slot?: PrefillSlot) => {
    setPrefillSlot(
      slot ?? {
        date: selectedDate,
        startTime: availabilityTime,
        source: 'PHONE',
      }
    );
    setQuickModalOpen(true);
  };

  const rangeHeading = useMemo(() => {
    if (view === 'day' || organizeBy !== 'appointments') {
      return `${getLocaleDayShort(selectedDate, locale)}, ${getLocaleDayMonth(selectedDate, locale)}`;
    }
    if (view === 'week') {
      const a = weekDates[0];
      const b = weekDates[6];
      if (isSameMonth(a, b)) {
        return `${Number(a.slice(8))}–${Number(b.slice(8))} ${getLocaleMonthYear(a, locale)}`;
      }
      return `${getLocaleDayMonth(a, locale)} – ${getLocaleDayMonth(b, locale)}`;
    }
    return getLocaleMonthYear(selectedDate, locale);
  }, [view, organizeBy, selectedDate, weekDates, locale]);

  // Surface Tokens
  const workspaceShell = isDark
    ? 'rounded-3xl border border-white/10 bg-[#0e1511] text-[#EFF4F0] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.65)]'
    : 'rounded-3xl border border-[#E8E5DA] bg-white/95 text-[#292E29] shadow-[0_18px_46px_-26px_rgba(32,61,42,0.16)]';
  const subBarBorder = isDark ? 'border-white/10' : 'border-[#E8E5DA]';
  const mutedText = isDark ? 'text-[#9BB0A0]' : 'text-[#777B73]';
  const gridLine = isDark ? 'border-white/[0.08]' : 'border-[#ECE9E0]';
  const hourLabelColor = isDark ? 'text-[#899E8E]' : 'text-[#8B8F86]';

  // Reusable Appointment Card (NO operator name, clear room/station + VIP + overnight badges)
  const renderTimedCard = (
    bk: BookingRecord,
    pos: {
      topPx: number;
      heightPx: number;
      laneIndex: number;
      totalLanes: number;
      isOvernightStart?: boolean;
      isOvernightContinuation?: boolean;
    },
    columnKey: string,
    compact = false
  ) => {
    const palette = getCategoryPalette(bk.serviceId, services, isDark);
    const svc = services.find((s) => s.id === bk.serviceId);
    const conflicts: BookingConflict[] = conflictMap.get(bk.id) ?? [];
    const guestCount = getBookingParticipantCount(bk);
    const serviceCount = getBookingDistinctServiceCount(bk);
    const displayCustomer = getBookingDisplayCustomer(bk);
    const widthPct = 100 / pos.totalLanes;
    const startPct = pos.laneIndex * widthPct;
    const showStatusPill = pos.heightPx >= 64;
    const showMeta = pos.heightPx >= 48;

    const isPendingReq = isPaymentPendingRequest(bk);
    const isTerminal =
      bk.bookingStatus === 'Completed' ||
      bk.bookingStatus === 'Cancelled' ||
      bk.bookingStatus === 'No-show' ||
      bk.bookingStatus === 'Expired';
    const isResizingThis = resizingState?.bookingId === bk.id;
    const activeDurationMin = isResizingThis
      ? resizingState.previewDurationMin
      : getBookingDurationMinutes(bk);
    const liveWrappedEnd = isResizingThis
      ? addMinutesWithDateWrap(bk.date, bk.startTime, activeDurationMin)
      : null;
    const maxHeightPx = Math.max(44, gridHeightPx - pos.topPx);
    const displayHeightPx = isResizingThis
      ? Math.min(maxHeightPx, Math.max(44, (activeDurationMin / 60) * HOUR_HEIGHT_PX))
      : pos.heightPx;
    const canResize = !isPendingReq && !isTerminal && !pos.isOvernightStart;
    const isDraggable = !isPendingReq && !isTerminal && !isResizingThis;

    const previewHrs = Math.floor(activeDurationMin / 60);
    const previewMins = activeDurationMin % 60;
    const previewDurText = previewMins > 0 ? `${previewHrs}h ${previewMins}m` : `${previewHrs}h`;

    return (
      <button
        key={`${columnKey}-${bk.id}-${pos.isOvernightContinuation ? 'cont' : 'main'}`}
        type="button"
        draggable={isDraggable}
        onDragStart={(e) => {
          if (!isDraggable || justResizedRef.current) {
            e.preventDefault();
            return;
          }
          setDragBookingId(bk.id);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', bk.id);
        }}
        onDragEnd={() => {
          setDragBookingId(null);
          setDragOverSlot(null);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (justResizedRef.current) return;
          setSelectedBookingId(bk.id);
        }}
        style={{
          top: `${pos.topPx}px`,
          height: `${displayHeightPx}px`,
          width: `calc(${widthPct}% - 4px)`,
          insetInlineStart: `calc(${startPct}% + 2px)`,
        }}
        aria-label={`${bk.customerName}, ${bk.serviceName}, ${bk.startTime} to ${bk.endTime}, ${bk.bookingStatus}`}
        className={`group absolute overflow-hidden rounded-xl border text-start transition-all ${
          isResizingThis ? 'z-30 duration-0 ring-2 ring-[#D5AA55] shadow-lg' : 'z-10 duration-150 hover:z-20 hover:shadow-md'
        } ${
          isDraggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
        } focus:outline-none focus:ring-2 focus:ring-[#65A84F] ${
          isPendingReq
            ? 'border-dashed border-[#C99B3B] bg-[#FEF7E6]/95 opacity-90'
            : palette.bgClass
        } ${
          conflicts.length > 0
            ? 'border-[#C6655A] ring-1 ring-[#C6655A]/45'
            : isPendingReq
            ? 'border-[#C99B3B]'
            : palette.borderClass
        } ${pos.isOvernightContinuation ? 'border-t-2 border-t-dashed' : ''} ${
          pos.isOvernightStart ? 'border-b-2 border-b-dashed' : ''
        } ${dragBookingId === bk.id ? 'opacity-50' : ''}`}
      >
        <span
          className={`absolute inset-y-0 start-0 w-1 ${
            isPendingReq ? 'bg-[#C99B3B]' : palette.accentClass
          }`}
        />

        <div className={`ps-2.5 pe-2 pt-1.5 ${canResize ? 'pb-3.5' : 'pb-1.5'} h-full flex flex-col justify-between ${compact ? 'gap-0.5' : ''}`}>
          <div className="min-w-0">
            <div className="flex items-start justify-between gap-1">
              <p className={`text-[11px] font-semibold leading-tight truncate ${palette.titleClass}`}>
                {pos.isOvernightContinuation && (
                  <span className="me-1 opacity-75 font-mono text-[9px]">↳</span>
                )}
                {displayCustomer}
              </p>
              <div className="flex items-center gap-0.5 shrink-0">
                {svc?.isVip && (
                  <Sparkles className="h-3 w-3 text-[#B68823]" aria-label="VIP" />
                )}
                {conflicts.length > 0 && (
                  <AlertTriangle
                    className="h-3 w-3 text-[#C6655A]"
                    aria-label={conflicts[0].message}
                  />
                )}
              </div>
            </div>
            {showMeta && (
              <p className={`text-[10px] leading-tight truncate mt-0.5 ${palette.metaClass}`}>
                {t(`services.items.${bk.serviceId}.name`, bk.serviceName)}
              </p>
            )}
            <p className={`font-mono text-[10px] tabular-nums ltr-isolate mt-0.5 ${isResizingThis ? 'font-bold text-[#203D2A] bg-[#F7E39B]/85 inline-block rounded px-1' : palette.metaClass}`}>
              {isResizingThis && liveWrappedEnd
                ? `${bk.startTime}–${liveWrappedEnd.endTime}${liveWrappedEnd.crossesMidnight ? ' +1d' : ''} · ${previewDurText}`
                : pos.isOvernightContinuation
                ? `00:00–${bk.endTime} (cont.)`
                : pos.isOvernightStart
                ? `${bk.startTime}–24:00 → +1d`
                : formatTimeRange24(bk.startTime, bk.endTime)}
            </p>
          </div>

          {showStatusPill && (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              <span
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-semibold leading-none ${
                  isDark
                    ? 'bg-black/30 text-[#EFF4F0]'
                    : 'bg-white/85 text-[#203D2A] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${getStatusIndicatorDot(bk.bookingStatus)}`} />
                {t(`statuses.${bk.bookingStatus}`, bk.bookingStatus)}
              </span>
              {guestCount > 1 && (
                <span
                  className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-mono font-semibold leading-none ${
                    isDark ? 'bg-white/15 text-white' : 'bg-[#203D2A]/10 text-[#203D2A]'
                  }`}
                >
                  <Users className="h-2.5 w-2.5" />
                  {guestCount}
                  {serviceCount > 1 ? `·${serviceCount}` : ''}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Bottom Drag-to-Expand Duration Handle (30m steps) */}
        {canResize && (
          <span
            role="slider"
            aria-label="Drag bottom edge to expand or shorten booking hours"
            aria-valuemin={30}
            aria-valuemax={720}
            aria-valuenow={activeDurationMin}
            title="Drag to expand or shorten hours (+30m steps)"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              justResizedRef.current = true;
              setResizingState({
                bookingId: bk.id,
                startY: e.clientY,
                baseDurationMin: getBookingDurationMinutes(bk),
                previewDurationMin: getBookingDurationMinutes(bk),
              });
            }}
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 h-3 flex items-center justify-center cursor-ns-resize touch-none hover:bg-[#D5AA55]/25 transition-colors"
          >
            <span
              className={`h-[3px] w-7 rounded-full transition-all ${
                isResizingThis
                  ? 'bg-[#D5AA55] w-10'
                  : isDark
                  ? 'bg-white/35 group-hover:bg-[#D5AA55]'
                  : 'bg-[#203D2A]/25 group-hover:bg-[#D5AA55]'
              }`}
            />
          </span>
        )}
      </button>
    );
  };

  // Current Time Indicator Line
  const renderNowLine = (showLabel = false) => {
    const startMin = hourBounds.startHour * 60;
    const endMin = (hourBounds.endHour + 1) * 60;
    if (nowMinutes < startMin || nowMinutes > endMin) return null;
    const topPx = ((nowMinutes - startMin) / 60) * HOUR_HEIGHT_PX;
    const label = `${pad2(Math.floor(nowMinutes / 60))}:${pad2(nowMinutes % 60)}`;
    return (
      <div
        style={{ top: `${topPx}px` }}
        className="pointer-events-none absolute inset-x-0 z-30 flex items-center"
      >
        {showLabel && (
          <span
            className={`-ms-12 me-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ltr-isolate shadow-sm ${
              isDark ? 'bg-[#D5AA55] text-[#172119]' : 'bg-[#203D2A] text-white'
            }`}
          >
            {label}
          </span>
        )}
        <span className={`h-2 w-2 rounded-full shrink-0 ${isDark ? 'bg-[#D5AA55]' : 'bg-[#203D2A]'}`} />
        <span className={`h-[1.5px] flex-1 ${isDark ? 'bg-[#D5AA55]/85' : 'bg-[#203D2A]/85'}`} />
      </div>
    );
  };

  // Continuous 24-Hour Day / Week Multi-Column Time Grid (supports overnight segments cleanly)
  const renderTimeGrid = (dates: string[]) => {
    const columns = dates.map((iso) => ({
      key: iso,
      title: getLocaleDayShort(iso, locale),
      subtitle: String(Number(iso.slice(8))),
      isActive: iso === todayIso,
      isSelected: iso === selectedDate,
      isoDate: iso,
      segments: projectBookingsForDate(filteredBookings, iso),
    }));

    const minColWidth =
      dates.length === 1 ? '100%' : `${Math.max(columns.length, 1) * 160 + 64}px`;

    return (
      <div ref={timeGridScrollRef} className="overflow-auto max-h-[680px]">
        <div style={{ minWidth: minColWidth }}>
          {/* Column Headers */}
          <div
            className={`grid border-b sticky top-0 z-20 ${subBarBorder} ${
              isDark ? 'bg-[#121a15]' : 'bg-[#FAF9F5]'
            }`}
            style={{
              gridTemplateColumns: `64px repeat(${Math.max(columns.length, 1)}, minmax(0, 1fr))`,
            }}
          >
            <div className={`px-2 py-3 text-[10px] font-mono text-center ${mutedText} ltr-isolate`}>
              24H
            </div>
            {columns.map((col) => (
              <div
                key={col.key}
                className={`border-s ${gridLine} px-2 py-2.5 text-center ${
                  col.isActive
                    ? isDark
                      ? 'bg-[#65A84F]/15'
                      : 'bg-[#203D2A] text-white'
                    : col.isSelected
                    ? isDark
                      ? 'bg-white/[0.04]'
                      : 'bg-[#F5F1E7]'
                    : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedDate(col.isoDate)}
                  className="w-full cursor-pointer flex flex-col items-center gap-0.5"
                >
                  <span
                    className={`text-[10px] font-semibold uppercase tracking-wider ${
                      col.isActive && !isDark ? 'text-[#C9E5BF]' : mutedText
                    }`}
                  >
                    {col.title}
                  </span>
                  <span
                    className={`text-sm font-semibold font-mono tabular-nums ltr-isolate ${
                      col.isActive && !isDark
                        ? 'text-white'
                        : col.isActive && isDark
                        ? 'text-[#7DC266]'
                        : isDark
                        ? 'text-[#EFF4F0]'
                        : 'text-[#203D2A]'
                    }`}
                  >
                    {col.subtitle}
                  </span>
                </button>
              </div>
            ))}
          </div>

          {/* Time Grid Body (00:00–23:59) */}
          <div
            className="grid relative"
            style={{
              gridTemplateColumns: `64px repeat(${Math.max(columns.length, 1)}, minmax(0, 1fr))`,
            }}
          >
            {/* Hour Axis */}
            <div className="relative select-none" style={{ height: `${gridHeightPx}px` }}>
              {hoursList.map((hour, idx) => (
                <div
                  key={hour}
                  style={{ top: `${idx * HOUR_HEIGHT_PX}px`, height: `${HOUR_HEIGHT_PX}px` }}
                  className={`border-b ${gridLine} pe-2 pt-1 text-end font-mono text-[11px] tabular-nums ltr-isolate ${hourLabelColor}`}
                >
                  {pad2(hour)}:00
                </div>
              ))}
            </div>

            {/* Day Columns */}
            {columns.map((col, colIdx) => {
              const positioned = computeOverlapLayoutForSegments(
                col.segments,
                hourBounds.startHour,
                HOUR_HEIGHT_PX,
                44
              );
              const showNow = col.isoDate === todayIso && col.isActive;

              return (
                <div
                  key={col.key}
                  style={{ height: `${gridHeightPx}px` }}
                  className={`relative border-s ${gridLine} ${
                    col.isSelected
                      ? isDark
                        ? 'bg-white/[0.02]'
                        : 'bg-[#FBF9F4]/60'
                      : ''
                  }`}
                >
                  {/* Clickable & droppable empty hour slots */}
                  {hoursList.map((hour, idx) => {
                    const slotKey = `${col.isoDate}-${hour}`;
                    const isOver = dragOverSlot === slotKey;
                    return (
                      <button
                        key={hour}
                        type="button"
                        onDragOver={(e) => {
                          if (!dragBookingId) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverSlot !== slotKey) setDragOverSlot(slotKey);
                        }}
                        onDragLeave={() => {
                          if (dragOverSlot === slotKey) setDragOverSlot(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleSlotDrop(col.isoDate, hour);
                        }}
                        onClick={() =>
                          openQuickBooking({
                            date: col.isoDate,
                            startTime: `${pad2(hour)}:00`,
                            source: 'PHONE',
                          })
                        }
                        aria-label={`New booking ${col.isoDate} at ${pad2(hour)}:00`}
                        style={{ top: `${idx * HOUR_HEIGHT_PX}px`, height: `${HOUR_HEIGHT_PX}px` }}
                        className={`group absolute inset-x-0 border-b ${gridLine} transition-colors cursor-pointer ${
                          isOver
                            ? 'bg-[#65A84F]/22 ring-2 ring-inset ring-[#315B36]/60'
                            : isDark
                            ? 'hover:bg-[#65A84F]/[0.06]'
                            : 'hover:bg-[#65A84F]/[0.05]'
                        }`}
                      >
                        <span className="opacity-0 group-hover:opacity-100 absolute top-1 end-1.5 inline-flex items-center gap-0.5 rounded bg-[#315B36]/85 px-1.5 py-0.5 text-[9px] font-mono text-white transition-opacity ltr-isolate">
                          {isOver ? `Drop ${pad2(hour)}:00` : `+ ${pad2(hour)}:00`}
                        </span>
                      </button>
                    );
                  })}

                  {showNow && renderNowLine(colIdx === 0 || dates.length === 1)}

                  {positioned.map((pos) =>
                    renderTimedCard(pos.booking, pos, col.key, columns.length > 4)
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  // Render Month View (42 cells, Monday-first, overnight-aware)
  const renderMonthView = () => {
    const weekdayLabels = weekDates.map((d) => getLocaleDayShort(d, locale));
    return (
      <div className="overflow-x-auto">
        <div className="min-w-[680px]">
          <div
            className={`grid grid-cols-7 border-b ${subBarBorder} ${
              isDark ? 'bg-[#121a15]' : 'bg-[#FAF9F5]'
            }`}
          >
            {weekdayLabels.map((lbl) => (
              <div
                key={lbl}
                className={`py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider ${mutedText}`}
              >
                {lbl}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {monthDates.map((iso) => {
              const daySegments = projectBookingsForDate(filteredBookings, iso);
              const inMonth = isSameMonth(iso, selectedDate);
              const isToday = iso === todayIso;
              const visible = daySegments.slice(0, 3);
              const overflow = daySegments.length - visible.length;

              return (
                <div
                  key={iso}
                  onClick={() => {
                    setSelectedDate(iso);
                    setView('day');
                  }}
                  className={`min-h-[112px] border-b border-e ${gridLine} p-1.5 flex flex-col gap-1 transition-colors cursor-pointer ${
                    !inMonth
                      ? isDark
                        ? 'bg-black/20 opacity-50'
                        : 'bg-[#F5F1E7]/45 opacity-60'
                      : isDark
                      ? 'hover:bg-white/[0.03]'
                      : 'hover:bg-[#FAF8F2]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px] font-semibold tabular-nums ltr-isolate ${
                        isToday
                          ? 'bg-[#203D2A] text-white'
                          : isDark
                          ? 'text-[#E4EDE6]'
                          : 'text-[#292E29]'
                      }`}
                    >
                      {Number(iso.slice(8))}
                    </span>
                    {daySegments.length > 0 && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                          isDark ? 'bg-white/10 text-[#C4D3C7]' : 'bg-[#E8E5DA]/80 text-[#315B36]'
                        }`}
                      >
                        {daySegments.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 flex-1">
                    {visible.map((seg) => {
                      const bk = seg.booking;
                      const pal = getCategoryPalette(bk.serviceId, services, isDark);
                      const guests = getBookingParticipantCount(bk);
                      return (
                        <button
                          key={`${iso}-${bk.id}-${seg.isOvernightContinuation ? 'c' : 's'}`}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedBookingId(bk.id);
                          }}
                          className={`w-full rounded-md border px-1.5 py-0.5 text-start text-[10px] leading-tight truncate cursor-pointer flex items-center gap-1 ${pal.bgClass} ${pal.borderClass} ${pal.titleClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${getStatusIndicatorDot(
                              bk.bookingStatus
                            )}`}
                          />
                          <span className="font-mono shrink-0 ltr-isolate">
                            {seg.isOvernightContinuation ? '↳' : bk.startTime}
                          </span>
                          <span className="truncate font-medium">
                            {getBookingDisplayCustomer(bk)}
                          </span>
                          {guests > 1 && <Users className="h-2.5 w-2.5 shrink-0 ms-auto" />}
                        </button>
                      );
                    })}
                    {overflow > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedDate(iso);
                          setView('day');
                        }}
                        className={`w-full rounded-md px-1.5 py-0.5 text-start text-[10px] font-semibold cursor-pointer ${
                          isDark
                            ? 'text-[#7DC266] hover:bg-white/6'
                            : 'text-[#315B36] hover:bg-[#65A84F]/10'
                        }`}
                      >
                        +{overflow} {t('calWorkspace.moreItems', 'more')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  // Render Schedule / List View (default on mobile)
  const renderScheduleView = () => {
    const grouped = new Map<string, BookingRecord[]>();
    const list = filteredBookings
      .filter((b) => b.date >= startDate && b.date <= endDate)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));

    for (const bk of list) {
      const arr = grouped.get(bk.date) ?? [];
      arr.push(bk);
      grouped.set(bk.date, arr);
    }

    if (list.length === 0) {
      return (
        <div className="py-16 px-6 text-center space-y-3">
          <CalendarIcon className={`h-8 w-8 mx-auto ${mutedText}`} />
          <p className={`text-sm font-medium ${isDark ? 'text-[#E4EDE6]' : 'text-[#203D2A]'}`}>
            {t('calWorkspace.emptyTitle', 'No appointments match this view')}
          </p>
          <p className={`text-xs max-w-sm mx-auto ${mutedText}`}>
            {t(
              'calWorkspace.emptyHint',
              'Try switching dates, clearing active filters, or creating a new booking.'
            )}
          </p>
          <button
            type="button"
            onClick={() => openQuickBooking({ date: selectedDate, startTime: availabilityTime })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#315B36] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('navigation.newBooking', 'New booking')}
          </button>
        </div>
      );
    }

    return (
      <div className={`divide-y ${isDark ? 'divide-white/10' : 'divide-[#E8E5DA]'}`}>
        {Array.from(grouped.entries()).map(([iso, items]) => (
          <div key={iso} className="p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-xl font-mono text-xs font-bold tabular-nums ltr-isolate ${
                    iso === todayIso
                      ? 'bg-[#203D2A] text-white'
                      : isDark
                      ? 'bg-white/10 text-[#EFF4F0]'
                      : 'bg-[#F5F1E7] text-[#203D2A]'
                  }`}
                >
                  {Number(iso.slice(8))}
                </span>
                <p className={`text-sm font-semibold ${isDark ? 'text-[#EFF4F0]' : 'text-[#203D2A]'}`}>
                  {getLocaleDayShort(iso, locale)} · {getLocaleDayMonth(iso, locale)}
                  {iso === todayIso && (
                    <span className="ms-2 rounded-md bg-[#65A84F]/18 px-1.5 py-0.5 text-[10px] font-semibold text-[#65A84F]">
                      {t('calWorkspace.today', 'Today')}
                    </span>
                  )}
                </p>
              </div>
              <span className={`font-mono text-[11px] ${mutedText}`}>
                {items.length} {t('calWorkspace.appointmentsUnit', 'bookings')}
              </span>
            </div>

            <div className="space-y-2">
              {items.map((bk) => {
                const pal = getCategoryPalette(bk.serviceId, services, isDark);
                const svc = services.find((s) => s.id === bk.serviceId);
                const conflicts = conflictMap.get(bk.id) ?? [];
                const guestCount = getBookingParticipantCount(bk);
                const unitLabel = bk.capacityUnitLabel || bk.resourceName;
                return (
                  <button
                    key={bk.id}
                    type="button"
                    onClick={() => setSelectedBookingId(bk.id)}
                    className={`w-full relative overflow-hidden rounded-2xl border p-3.5 ps-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-start transition-all cursor-pointer ${
                      pal.bgClass
                    } ${conflicts.length > 0 ? 'border-[#C6655A]' : pal.borderClass}`}
                  >
                    <span className={`absolute inset-y-0 start-0 w-1 ${pal.accentClass}`} />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-mono text-xs font-bold tabular-nums ltr-isolate ${pal.titleClass}`}
                        >
                          {formatBookingIntervalLabel(bk.date, bk.startTime, bk.endTime, bk.endDate)}
                        </span>
                        <span className={`text-sm font-semibold ${pal.titleClass}`}>
                          {getBookingDisplayCustomer(bk)}
                        </span>
                        {svc?.isVip && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-[#FEF3D9] border border-[#C99B3B]/50 px-1.5 py-0.5 text-[9px] font-semibold text-[#7A530B]">
                            <Sparkles className="h-2.5 w-2.5" /> VIP
                          </span>
                        )}
                        {guestCount > 1 && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-[#203D2A]/12 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#203D2A]">
                            <Users className="h-3 w-3" /> {guestCount}
                          </span>
                        )}
                        {conflicts.length > 0 && (
                          <AlertTriangle className="h-3.5 w-3.5 text-[#C6655A]" />
                        )}
                      </div>
                      <p className={`text-xs ${pal.metaClass}`}>
                        {t(`services.items.${bk.serviceId}.name`, bk.serviceName)}
                        {unitLabel ? ` · ${unitLabel}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <BookingStatusBadge status={bk.bookingStatus} />
                      <span className={`font-mono text-[10px] ltr-isolate ${pal.metaClass}`}>
                        {bk.source === 'WALK_IN' ? 'Walk-in' : bk.source === 'PHONE' ? 'Phone' : bk.source}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-4 text-start">
      <div className={workspaceShell}>
        {/* Clean Reception Calendar Header (no Demo Preview clutter, no Staff/Admin tabs) */}
        <div className={`p-4 sm:p-6 border-b ${subBarBorder} space-y-4`}>
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1
                  className={`font-serif text-3xl sm:text-4xl leading-none ${
                    isDark ? 'text-white' : 'text-[#203D2A]'
                  }`}
                >
                  {t('navigation.calendar', 'Calendar')}
                </h1>
                {connectionState === 'error' && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#C6655A]/50 bg-[#C6655A]/15 px-2 py-0.5 text-[10px] font-semibold text-[#8C2F26]">
                    <AlertCircle className="h-3 w-3" /> Sync error
                  </span>
                )}
              </div>

              <p className={`text-xs ${mutedText}`}>
                {visibleSummary.count} {t('calWorkspace.appointmentsUnit', 'bookings')} ·{' '}
                <span className="font-mono tabular-nums ltr-isolate">
                  {visibleSummary.hours}h {visibleSummary.minutes}m
                </span>{' '}
                · 24/7 · Africa/Addis_Ababa
                {visibleSummary.conflicts > 0 && (
                  <span className="ms-2 inline-flex items-center gap-1 text-[#C6655A] font-semibold">
                    <AlertTriangle className="h-3 w-3" />
                    {visibleSummary.conflicts} {t('calWorkspace.alertsCount', 'capacity alert(s)')}
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setThemeMode((m) => (m === 'light' ? 'dark' : 'light'))}
                title={isDark ? 'Switch to light calendar' : 'Switch to dark calendar'}
                className={`inline-flex items-center justify-center rounded-xl border p-2 transition-colors cursor-pointer ${
                  isDark
                    ? 'border-white/14 bg-white/8 text-[#F3D89A] hover:bg-white/14'
                    : 'border-[#E8E5DA] bg-white text-[#5C615B] hover:bg-[#F5F1E7]'
                }`}
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {dataSource === 'live' && (
                <button
                  type="button"
                  onClick={refresh}
                  aria-label={t('common.refresh', 'Refresh')}
                  className={`inline-flex items-center justify-center rounded-xl border p-2 transition-colors cursor-pointer ${
                    isDark
                      ? 'border-white/14 bg-white/8 text-[#C4D3C7] hover:bg-white/14'
                      : 'border-[#E8E5DA] bg-white text-[#5C615B] hover:bg-[#F5F1E7]'
                  }`}
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  openQuickBooking({
                    date: selectedDate,
                    startTime: availabilityTime,
                    source: 'WALK_IN',
                  })
                }
                className={`hidden sm:inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  isDark
                    ? 'border-white/14 bg-white/6 text-[#EFF4F0] hover:bg-white/12'
                    : 'border-[#E8E5DA] bg-white text-[#203D2A] hover:bg-[#F5F1E7]'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5 text-[#A8794F]" />
                {t('navigation.walkIns', 'Walk-in')}
              </button>

              <button
                type="button"
                onClick={() =>
                  openQuickBooking({
                    date: selectedDate,
                    startTime: availabilityTime,
                    source: 'PHONE',
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#203D2A] hover:bg-[#315B36] px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer shadow-sm"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('navigation.newBooking', 'New booking')}
              </button>
            </div>
          </div>

          {/* Tabs: Appointments | Available Rooms & Stations */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pt-1">
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'appointments', label: t('calWorkspace.orgAppointments', 'Appointments') },
                  {
                    id: 'availability',
                    label: t('navigation.availableRooms', 'Available Rooms & Stations'),
                    icon: DoorOpen,
                  },
                ] as const
              ).map((tab) => {
                const active = organizeBy === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setOrganizeBy(tab.id)}
                    className={`relative inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer rounded-t-lg ${
                      active
                        ? isDark
                          ? 'text-white'
                          : 'text-[#203D2A]'
                        : `${mutedText} hover:text-[#315B36]`
                    }`}
                  >
                    {'icon' in tab && tab.icon && <tab.icon className="h-3.5 w-3.5" />}
                    {tab.label}
                    {active && (
                      <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#65A84F]" />
                    )}
                  </button>
                );
              })}
            </div>

            {organizeBy === 'appointments' && (
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-56">
                  <Search className="h-3.5 w-3.5 text-[#777B73] absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={filters.search}
                    onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                    placeholder={t('calWorkspace.searchPlaceholder', 'Search guest, phone, ref...')}
                    className={`w-full rounded-xl border ps-9 pe-7 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#65A84F]/25 ${
                      isDark
                        ? 'border-white/14 bg-[#19261d] text-[#EFF4F0] placeholder:text-[#7E9283]'
                        : 'border-[#E8E5DA] bg-white text-[#292E29] placeholder:text-[#8E928A]'
                    }`}
                  />
                  {filters.search && (
                    <button
                      type="button"
                      onClick={() => setFilters((f) => ({ ...f, search: '' }))}
                      aria-label={t('common.clear', 'Clear')}
                      className="absolute end-2 top-1/2 -translate-y-1/2 text-[#777B73] cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowPendingRequests((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                    showPendingRequests
                      ? 'border-[#C99B3B] bg-[#FEF3D9] text-[#7A530B]'
                      : isDark
                      ? 'border-white/14 bg-white/6 text-[#EFF4F0] hover:bg-white/12'
                      : 'border-[#E8E5DA] bg-white text-[#5C615B] hover:bg-[#F5F1E7]'
                  }`}
                >
                  <span>Show pending requests</span>
                  <span className="font-mono text-[10px] tabular-nums">({pendingRequestCount})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFilterPanelOpen((o) => !o)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                    filterPanelOpen || activeFilterCount > 0
                      ? 'border-[#315B36] bg-[#315B36] text-white'
                      : isDark
                      ? 'border-white/14 bg-white/6 text-[#EFF4F0] hover:bg-white/12'
                      : 'border-[#E8E5DA] bg-white text-[#292E29] hover:bg-[#F5F1E7]'
                  }`}
                >
                  <Filter className="h-3.5 w-3.5" />
                  <span>{t('calWorkspace.filterBtn', 'Filter')}</span>
                  {activeFilterCount > 0 && (
                    <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-white/25 px-1 font-mono text-[10px]">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Date Navigation + View Switcher (Appointments mode) */}
          {organizeBy === 'appointments' && (
            <>
              <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => navigateStep(-1)}
                      aria-label={t('common.previous', 'Previous')}
                      className={`rounded-lg border p-1.5 transition-colors cursor-pointer ${
                        isDark
                          ? 'border-white/12 hover:bg-white/10'
                          : 'border-[#E8E5DA] bg-white hover:bg-[#F5F1E7]'
                      }`}
                    >
                      {isRtl ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateStep(1)}
                      aria-label={t('common.next', 'Next')}
                      className={`rounded-lg border p-1.5 transition-colors cursor-pointer ${
                        isDark
                          ? 'border-white/12 hover:bg-white/10'
                          : 'border-[#E8E5DA] bg-white hover:bg-[#F5F1E7]'
                      }`}
                    >
                      {isRtl ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </button>
                  </div>

                  <h2 className={`text-base sm:text-lg font-semibold min-w-[140px] ${isDark ? 'text-white' : 'text-[#203D2A]'}`}>
                    {rangeHeading}
                  </h2>

                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayIso)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      selectedDate === todayIso
                        ? isDark
                          ? 'border-[#65A84F]/50 bg-[#65A84F]/20 text-[#9BE084]'
                          : 'border-[#65A84F]/45 bg-[#65A84F]/12 text-[#203D2A]'
                        : isDark
                        ? 'border-white/12 text-[#C4D3C7] hover:bg-white/8'
                        : 'border-[#E8E5DA] bg-white text-[#5C615B] hover:bg-[#F5F1E7]'
                    }`}
                  >
                    {t('calWorkspace.today', 'Today')}
                  </button>

                  <input
                    type="date"
                    dir="ltr"
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value) setSelectedDate(e.target.value);
                    }}
                    aria-label={t('calWorkspace.jumpToDate', 'Jump to date')}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-mono cursor-pointer ${
                      isDark
                        ? 'border-white/12 bg-[#19261d] text-[#E4EDE6]'
                        : 'border-[#E8E5DA] bg-white text-[#292E29]'
                    }`}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="hidden 2xl:flex items-center gap-1">
                    {QUICK_CATEGORIES.map((cat) => {
                      const active = filters.category === cat.key;
                      return (
                        <button
                          key={cat.key}
                          type="button"
                          onClick={() => setFilters((f) => ({ ...f, category: cat.key }))}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                            active
                              ? isDark
                                ? 'bg-[#EFF4F0] text-[#111a14]'
                                : 'bg-[#203D2A] text-white'
                              : isDark
                              ? 'text-[#A2B6A6] hover:bg-white/8'
                              : 'text-[#62665E] hover:bg-[#F5F1E7]'
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className={`inline-flex rounded-xl border p-0.5 ${
                      isDark ? 'border-white/12 bg-[#162119]' : 'border-[#E8E5DA] bg-[#F5F1E7]/75'
                    }`}
                  >
                    {(
                      [
                        { id: 'day', label: t('calWorkspace.viewDay', 'Day') },
                        { id: 'week', label: t('calWorkspace.viewWeek', 'Week') },
                        { id: 'month', label: t('calWorkspace.viewMonth', 'Month') },
                        { id: 'schedule', label: t('calWorkspace.viewSchedule', 'Schedule'), icon: true },
                      ] as const
                    ).map((mode) => {
                      const active = view === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setView(mode.id)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                            active
                              ? isDark
                                ? 'bg-[#2a3f30] text-white shadow-sm'
                                : 'bg-white text-[#203D2A] shadow-sm'
                              : `${mutedText} hover:text-[#315B36]`
                          }`}
                        >
                          {'icon' in mode && mode.icon && <List className="h-3 w-3" />}
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Mobile Horizontal 7-Day Strip */}
              <div className="md:hidden grid grid-cols-7 gap-1 pt-1">
                {weekDates.map((iso) => {
                  const active = iso === selectedDate;
                  const isToday = iso === todayIso;
                  const count = filteredBookings.filter((b) => doesBookingTouchDate(b, iso)).length;
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => setSelectedDate(iso)}
                      className={`rounded-xl py-2 flex flex-col items-center gap-0.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#203D2A] text-white'
                          : isToday
                          ? isDark
                            ? 'bg-[#65A84F]/20 text-[#9BE084]'
                            : 'bg-[#65A84F]/15 text-[#203D2A]'
                          : isDark
                          ? 'bg-white/5 text-[#C4D3C7]'
                          : 'bg-[#F5F1E7]/70 text-[#292E29]'
                      }`}
                    >
                      <span className="text-[9px] uppercase font-medium opacity-80">
                        {getLocaleDayShort(iso, locale).slice(0, 2)}
                      </span>
                      <span className="font-mono text-xs font-bold tabular-nums ltr-isolate">
                        {Number(iso.slice(8))}
                      </span>
                      <span
                        className={`h-1 w-1 rounded-full ${
                          count > 0 ? (active ? 'bg-[#D5AA55]' : 'bg-[#65A84F]') : 'bg-transparent'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Collapsible Filter Panel */}
        {organizeBy === 'appointments' && filterPanelOpen && (
          <div className={`px-4 sm:px-6 py-3 border-b ${subBarBorder}`}>
            <CalendarFilterPanel
              open={filterPanelOpen}
              onClose={() => setFilterPanelOpen(false)}
              filters={filters}
              onChange={setFilters}
              services={services}
              resources={resources}
              isDark={isDark}
              resultCount={filteredBookings.length}
            />
          </div>
        )}

        {/* Honest Error Banner */}
        {error && (
          <div className="mx-4 sm:mx-6 mt-4 rounded-2xl border border-[#C6655A]/50 bg-[#F5E8E8] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-[#7D2A2A]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {t('calWorkspace.errorTitle', 'Unable to load live bookings from Firebase')}
                </p>
                <p className="mt-0.5 opacity-90">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={refresh}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#7D2A2A] px-3.5 py-2 text-xs font-semibold text-white shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {t('common.retry', 'Retry')}
            </button>
          </div>
        )}

        {/* Main Content */}
        <div className="relative min-h-[420px]">
          {organizeBy === 'availability' ? (
            <div className="p-4 sm:p-6">
              <AvailableCapacityPanel
                date={selectedDate}
                time={availabilityTime}
                onDateChange={setSelectedDate}
                onTimeChange={setAvailabilityTime}
                onSelectBooking={(bk) => setSelectedBookingId(bk.id)}
              />
            </div>
          ) : loading && rawBookings.length === 0 ? (
            <div className="py-20 text-center space-y-2">
              <RefreshCw className={`h-6 w-6 animate-spin mx-auto ${mutedText}`} />
              <p className={`text-xs ${mutedText}`}>
                {t('calWorkspace.loadingText', 'Loading schedule (Africa/Addis_Ababa)...')}
              </p>
            </div>
          ) : view === 'day' ? (
            renderTimeGrid([selectedDate])
          ) : view === 'week' ? (
            renderTimeGrid(weekDates)
          ) : view === 'month' ? (
            renderMonthView()
          ) : (
            renderScheduleView()
          )}
        </div>

        {/* Bottom Legend Footer */}
        <div
          className={`px-4 sm:px-6 py-3 border-t flex flex-wrap items-center justify-between gap-2 text-[10px] ${subBarBorder} ${mutedText}`}
        >
          <div className="flex flex-wrap items-center gap-3">
            {[
              { color: 'bg-[#315B36]', label: 'Massage' },
              { color: 'bg-[#C9A66B]', label: 'Couples' },
              { color: 'bg-[#A8794F]', label: 'Morocco' },
              { color: 'bg-[#A3646F]', label: 'Pedicure' },
              { color: 'bg-[#465044]', label: 'Hair' },
              { color: 'bg-[#C99B3B]', label: 'VIP Suites' },
            ].map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-sm ${item.color}`} />
                {item.label}
              </span>
            ))}
          </div>
          <span className="font-mono ltr-isolate">
            {t('calWorkspace.slotTip', 'Click any empty time slot to book · 00:00–24:00 continuous')}
          </span>
        </div>
      </div>

      {/* Mobile Floating + New Booking Button */}
      <button
        type="button"
        onClick={() =>
          openQuickBooking({ date: selectedDate, startTime: availabilityTime, source: 'PHONE' })
        }
        aria-label={t('navigation.newBooking', 'New booking')}
        className="md:hidden fixed bottom-5 end-5 z-40 inline-flex h-13 w-13 items-center justify-center rounded-full bg-[#203D2A] text-white shadow-[0_12px_28px_-6px_rgba(32,61,42,0.55)] cursor-pointer"
      >
        <Plus className="h-6 w-6" />
      </button>

      {/* Appointment Detail Sheet (with integrated RescheduleModal) */}
      <AppointmentDetailSheet
        booking={selectedBooking}
        onClose={() => setSelectedBookingId(null)}
        allBookings={rawBookings}
        conflicts={selectedBooking ? conflictMap.get(selectedBooking.id) ?? [] : []}
        services={services}
        resources={resources}
        isDark={isDark}
        dataSource={dataSource}
      />

      {/* Quick Booking Modal */}
      <QuickBookingModal
        open={quickModalOpen}
        onClose={() => setQuickModalOpen(false)}
        prefill={prefillSlot}
        allBookings={rawBookings}
        isDark={isDark}
        onCreated={(bk) => {
          setSelectedDate(bk.date);
          setSelectedBookingId(bk.id);
        }}
      />

      {/* Desktop Drag-and-Drop Reschedule Confirmation Dialog */}
      {pendingDrop && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-md rounded-3xl border border-[#E8E5DA] bg-[#FCFBF7] p-6 space-y-4 shadow-2xl text-start">
            <h3 className="font-serif text-2xl text-[#203D2A]">Confirm Reschedule</h3>
            <p className="text-xs text-[#5C615B]">
              Moving <strong className="text-[#203D2A]">{pendingDrop.booking.customerName}</strong>{' '}
              (<span className="font-mono">{pendingDrop.booking.reference}</span>). Capacity has been verified and all verified payments remain preserved.
            </p>
            <div className="rounded-2xl border border-[#E8E5DA] bg-white p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#777B73]">Current slot</span>
                <span className="font-mono line-through text-[#8C2F26] ltr-isolate">
                  {pendingDrop.booking.date} {pendingDrop.booking.startTime}–{pendingDrop.booking.endTime}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#777B73]">New slot</span>
                <span className="font-mono font-semibold text-[#315B36] ltr-isolate">
                  {pendingDrop.nextDate} {pendingDrop.nextStartTime}–{pendingDrop.nextEndTime}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#777B73]">Assigned units</span>
                <span className="font-medium text-[#203D2A]">{pendingDrop.unitLabel || 'Auto-assigned'}</span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[#EFECE3] pt-2">
                <span className="text-[#777B73]">Preserved verified paid</span>
                <span className="font-mono font-semibold text-[#203D2A] tabular-nums">
                  {formatEtbFromMinor(
                    deriveBookingFinancials(pendingDrop.booking, financialLedger, [], []).verifiedPaidMinor
                  )}
                </span>
              </div>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-[#5C615B]">Reason (optional)</span>
              <input
                type="text"
                value={dropReason}
                onChange={(e) => setDropReason(e.target.value)}
                placeholder="Customer requested later time"
                className="w-full rounded-xl border border-[#DDD8CC] bg-white px-3 py-2 text-xs text-[#292E29]"
              />
            </label>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingDrop(null)}
                className="rounded-xl border border-[#DDD8CC] bg-white px-4 py-2 text-xs font-semibold text-[#5C615B] hover:bg-[#F5F1E7] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmPendingDrop}
                className="rounded-xl bg-[#203D2A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#315B36] cursor-pointer"
              >
                Confirm Move
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
