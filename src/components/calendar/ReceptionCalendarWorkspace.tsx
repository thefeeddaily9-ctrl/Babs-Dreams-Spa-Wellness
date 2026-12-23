import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  List,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Sun,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useRealtimeCalendarBookings } from '@/src/hooks/useRealtimeCalendarBookings';
import {
  addDaysIso,
  addMonthsIso,
  computeOverlapLayout,
  countActiveFilters,
  detectBookingConflicts,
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
  resolveBusinessHoursForDate,
  type BookingConflict,
} from '@/src/services/bookings/calendarEngine';
import { parseTimeToMinutes } from '@/src/services/bookings/groupBooking';
import { formatAddisTime24, formatTimeRange24, pad2 } from '@/src/utils/timeFormat';
import { BookingStatusBadge } from '@/src/components/common/StatusBadge';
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

const HOUR_HEIGHT_PX = 68;
const QUICK_CATEGORIES: Array<{ key: 'all' | ServiceCategory; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'Massage', label: 'Massage' },
  { key: 'Bath & Thermal', label: 'Thermal' },
  { key: 'Hands & Feet', label: 'Hands & Feet' },
  { key: 'Grooming', label: 'Grooming' },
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

  const { services, staff, resources, cms } = useAura();
  const [todayIso, setTodayIso] = useState<string>(() => getAddisTodayIso());
  const [selectedDate, setSelectedDate] = useState<string>(() => getAddisTodayIso());
  const [view, setView] = useState<CalendarViewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'schedule' : 'week'
  );
  const [organizeBy, setOrganizeBy] = useState<CalendarOrganizeMode>('appointments');
  const [themeMode, setThemeMode] = useState<CalendarThemeMode>('light');
  const [filters, setFilters] = useState<CalendarFilterState>(EMPTY_CALENDAR_FILTERS);
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [prefillSlot, setPrefillSlot] = useState<PrefillSlot | null>(null);
  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    const tStr = formatAddisTime24(new Date());
    const parsed = parseTimeToMinutes(tStr);
    return parsed >= 0 ? parsed : 12 * 60;
  });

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

  const isDark = themeMode === 'dark';

  const { startDate, endDate } = useMemo(
    () => getVisibleDateRange(selectedDate, view),
    [selectedDate, view]
  );

  const {
    bookings: rawBookings,
    source: dataSource,
    loading,
    error,
    connectionState,
    lastUpdatedAt,
    refresh,
  } = useRealtimeCalendarBookings(startDate, endDate);

  const filteredBookings = useMemo(
    () => filterCalendarBookings(rawBookings, filters, services, resources),
    [rawBookings, filters, services, resources]
  );

  const conflictMap = useMemo(
    () => detectBookingConflicts(rawBookings, staff, resources, cms.openingHours),
    [rawBookings, staff, resources, cms.openingHours]
  );

  const selectedBooking = useMemo(
    () => (selectedBookingId ? rawBookings.find((b) => b.id === selectedBookingId) ?? null : null),
    [selectedBookingId, rawBookings]
  );

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const monthDates = useMemo(() => getMonthGridDates(selectedDate), [selectedDate]);

  const activeOperators = useMemo(
    () =>
      staff.filter(
        (m) =>
          (m.role === 'Service Operator' || m.serviceCategories.length > 0) &&
          m.status !== 'Suspended'
      ),
    [staff]
  );

  const activeResources = useMemo(
    () => resources.filter((r) => r.status !== 'Inactive'),
    [resources]
  );

  const gridDates = useMemo(() => {
    if (view === 'day' || organizeBy !== 'appointments') return [selectedDate];
    return weekDates;
  }, [view, organizeBy, selectedDate, weekDates]);

  const hourBounds = useMemo(
    () => getGridHourBounds(gridDates, cms.openingHours, filteredBookings),
    [gridDates, cms.openingHours, filteredBookings]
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
    const rangeSet = new Set(
      view === 'day'
        ? [selectedDate]
        : view === 'week'
        ? weekDates
        : view === 'month'
        ? monthDates.filter((d) => isSameMonth(d, selectedDate))
        : []
    );
    const inView =
      view === 'schedule'
        ? filteredBookings.filter((b) => b.date >= startDate && b.date <= endDate)
        : filteredBookings.filter((b) => rangeSet.has(b.date));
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
        startTime: '14:00',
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

  // Reusable Appointment Card (used in Day, Week, Staff, Resource views)
  const renderTimedCard = (
    bk: BookingRecord,
    pos: { topPx: number; heightPx: number; laneIndex: number; totalLanes: number },
    compact = false
  ) => {
    const palette = getCategoryPalette(bk.serviceId, services, isDark);
    const conflicts: BookingConflict[] = conflictMap.get(bk.id) ?? [];
    const guestCount = getBookingParticipantCount(bk);
    const serviceCount = getBookingDistinctServiceCount(bk);
    const displayCustomer = getBookingDisplayCustomer(bk);
    const widthPct = 100 / pos.totalLanes;
    const startPct = pos.laneIndex * widthPct;
    const showStatusPill = pos.heightPx >= 66;
    const showMeta = pos.heightPx >= 50;

    return (
      <button
        key={bk.id}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setSelectedBookingId(bk.id);
        }}
        style={{
          top: `${pos.topPx}px`,
          height: `${pos.heightPx}px`,
          width: `calc(${widthPct}% - 4px)`,
          insetInlineStart: `calc(${startPct}% + 2px)`,
        }}
        aria-label={`${bk.customerName}, ${bk.serviceName}, ${bk.startTime} to ${bk.endTime}, ${bk.bookingStatus}`}
        className={`group absolute z-10 overflow-hidden rounded-xl border text-start transition-all duration-150 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#65A84F] hover:z-20 hover:shadow-md ${
          palette.bgClass
        } ${
          conflicts.length > 0 ? 'border-[#C6655A] ring-1 ring-[#C6655A]/45' : palette.borderClass
        }`}
      >
        {/* Left/Start accent bar (RTL-safe) */}
        <span className={`absolute inset-y-0 start-0 w-1 ${palette.accentClass}`} />

        <div className={`ps-2.5 pe-2 py-1.5 h-full flex flex-col justify-between ${compact ? 'gap-0.5' : ''}`}>
          <div className="min-w-0">
            <div className="flex items-start justify-between gap-1">
              <p className={`text-[11px] font-semibold leading-tight truncate ${palette.titleClass}`}>
                {displayCustomer}
              </p>
              {conflicts.length > 0 && (
                <AlertTriangle
                  className="h-3 w-3 shrink-0 text-[#C6655A]"
                  aria-label={conflicts[0].message}
                />
              )}
            </div>
            {showMeta && (
              <p className={`text-[10px] leading-tight truncate mt-0.5 ${palette.metaClass}`}>
                {t(`services.items.${bk.serviceId}.name`, bk.serviceName)}
              </p>
            )}
            <p className={`font-mono text-[10px] tabular-nums ltr-isolate mt-0.5 ${palette.metaClass}`}>
              {formatTimeRange24(bk.startTime, bk.endTime)}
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

  // Render Day / Week Multi-Column Time Grid
  const renderTimeGrid = (dates: string[], columnMode: 'dates' | 'staff' | 'resources') => {
    const columns =
      columnMode === 'dates'
        ? dates.map((iso) => ({
            key: iso,
            title: getLocaleDayShort(iso, locale),
            subtitle: String(Number(iso.slice(8))),
            subMeta: '',
            isActive: iso === todayIso,
            isSelected: iso === selectedDate,
            isoDate: iso,
            staffId: undefined as string | undefined,
            resourceId: undefined as string | undefined,
            closed: resolveBusinessHoursForDate(iso, cms.openingHours).closed,
            bookings: filteredBookings.filter((b) => b.date === iso),
          }))
        : columnMode === 'staff'
        ? activeOperators.map((op) => ({
            key: op.id,
            title: op.name,
            subtitle: op.shiftRange,
            subMeta: op.availability,
            isActive: op.availability === 'Available',
            isSelected: false,
            isoDate: selectedDate,
            staffId: op.id,
            resourceId: undefined as string | undefined,
            closed: op.availability === 'Off Shift',
            bookings: filteredBookings.filter(
              (b) =>
                b.date === selectedDate &&
                (b.assignedStaffId === op.id ||
                  (b.participants?.some((p) => p.assignedOperatorId === op.id) ?? false))
            ),
          }))
        : activeResources.map((res) => {
            const token = res.name.split(' ')[0].toLowerCase();
            return {
              key: res.id,
              title: res.name,
              subtitle: res.capacityLabel,
              subMeta: res.category,
              isActive: res.status === 'Active',
              isSelected: false,
              isoDate: selectedDate,
              staffId: undefined as string | undefined,
              resourceId: res.id,
              closed: res.status === 'Configuration Pending',
              bookings: filteredBookings.filter(
                (b) =>
                  b.date === selectedDate &&
                  (b.resourceName.toLowerCase().includes(token) ||
                    b.resourceName.toLowerCase().includes(res.id.toLowerCase()) ||
                    (b.participants?.some((p) =>
                      p.assignedResourceIds.some(
                        (rid) =>
                          rid.toLowerCase().includes(res.id.toLowerCase()) ||
                          rid.toLowerCase().includes(token)
                      )
                    ) ?? false))
              ),
            };
          });

    const minColWidth = columnMode === 'dates' && dates.length === 1 ? '100%' : `${Math.max(columns.length, 1) * 165 + 64}px`;

    return (
      <div className="overflow-x-auto aura-scrollbar">
        <div style={{ minWidth: minColWidth }}>
          {/* Column Headers */}
          <div className={`grid border-b sticky top-0 z-20 ${subBarBorder} ${isDark ? 'bg-[#121a15]' : 'bg-[#FAF9F5]'}`}
               style={{ gridTemplateColumns: `64px repeat(${Math.max(columns.length, 1)}, minmax(0, 1fr))` }}>
            <div className={`px-2 py-3 text-[10px] font-mono text-center ${mutedText} ltr-isolate`}>
              EAT
            </div>
            {columns.map((col) => (
              <div
                key={col.key}
                className={`border-s ${gridLine} px-2 py-2.5 text-center ${
                  columnMode === 'dates' && col.isActive
                    ? isDark
                      ? 'bg-[#65A84F]/15'
                      : 'bg-[#203D2A] text-white'
                    : columnMode === 'dates' && col.isSelected
                    ? isDark
                      ? 'bg-white/[0.04]'
                      : 'bg-[#F5F1E7]'
                    : ''
                }`}
              >
                {columnMode === 'dates' ? (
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
                    {col.closed && (
                      <span className="text-[9px] text-[#C6655A] font-medium">
                        {t('calWorkspace.closedLabel', 'Closed')}
                      </span>
                    )}
                  </button>
                ) : (
                  <div className="space-y-0.5">
                    <p className={`text-xs font-semibold truncate ${isDark ? 'text-[#EFF4F0]' : 'text-[#203D2A]'}`}>
                      {col.title}
                    </p>
                    <p className={`text-[10px] font-mono ltr-isolate truncate ${mutedText}`}>
                      {col.subtitle}
                    </p>
                    {col.subMeta && (
                      <span
                        className={`inline-block rounded-md px-1.5 py-0.5 text-[9px] font-medium ${
                          col.subMeta === 'Available'
                            ? 'bg-[#65A84F]/15 text-[#315B36]'
                            : col.subMeta === 'In Session'
                            ? 'bg-[#D5AA55]/20 text-[#74551B]'
                            : isDark
                            ? 'bg-white/10 text-[#9BB0A0]'
                            : 'bg-[#E8E5DA] text-[#5C615B]'
                        }`}
                      >
                        {col.subMeta}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Time Grid Body */}
          <div
            className="grid relative"
            style={{ gridTemplateColumns: `64px repeat(${Math.max(columns.length, 1)}, minmax(0, 1fr))` }}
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

            {/* Day / Lane Columns */}
            {columns.map((col, colIdx) => {
              const positioned = computeOverlapLayout(
                col.bookings,
                hourBounds.startHour,
                HOUR_HEIGHT_PX,
                46
              );
              const showNow = col.isoDate === todayIso && (columnMode !== 'dates' || col.isActive);

              return (
                <div
                  key={col.key}
                  style={{ height: `${gridHeightPx}px` }}
                  className={`relative border-s ${gridLine} ${
                    col.closed
                      ? isDark
                        ? 'bg-white/[0.015]'
                        : 'bg-[#F3F0E8]/55'
                      : col.isSelected && columnMode === 'dates'
                      ? isDark
                        ? 'bg-white/[0.02]'
                        : 'bg-[#FBF9F4]/60'
                      : ''
                  }`}
                >
                  {/* Clickable empty hour slots */}
                  {hoursList.map((hour, idx) => (
                    <button
                      key={hour}
                      type="button"
                      onClick={() =>
                        openQuickBooking({
                          date: col.isoDate,
                          startTime: `${pad2(hour)}:00`,
                          staffId: col.staffId,
                          resourceId: col.resourceId,
                          source: 'PHONE',
                        })
                      }
                      aria-label={`New booking ${col.isoDate} at ${pad2(hour)}:00`}
                      style={{ top: `${idx * HOUR_HEIGHT_PX}px`, height: `${HOUR_HEIGHT_PX}px` }}
                      className={`group absolute inset-x-0 border-b ${gridLine} transition-colors cursor-pointer ${
                        isDark ? 'hover:bg-[#65A84F]/[0.06]' : 'hover:bg-[#65A84F]/[0.05]'
                      }`}
                    >
                      <span className="opacity-0 group-hover:opacity-100 absolute top-1 end-1.5 inline-flex items-center gap-0.5 rounded bg-[#315B36]/85 px-1.5 py-0.5 text-[9px] font-mono text-white transition-opacity ltr-isolate">
                        + {pad2(hour)}:00
                      </span>
                    </button>
                  ))}

                  {/* Current-time indicator */}
                  {showNow && renderNowLine(colIdx === 0 || dates.length === 1)}

                  {/* Appointments */}
                  {positioned.map((pos) => renderTimedCard(pos.booking, pos, columns.length > 4))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  // Render Month View (42 cells, Monday-first)
  const renderMonthView = () => {
    const weekdayLabels = weekDates.map((d) => getLocaleDayShort(d, locale));
    return (
      <div className="overflow-x-auto aura-scrollbar">
        <div className="min-w-[680px]">
          <div className={`grid grid-cols-7 border-b ${subBarBorder} ${isDark ? 'bg-[#121a15]' : 'bg-[#FAF9F5]'}`}>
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
              const dayItems = filteredBookings
                .filter((b) => b.date === iso)
                .sort((a, b) => a.startTime.localeCompare(b.startTime));
              const inMonth = isSameMonth(iso, selectedDate);
              const isToday = iso === todayIso;
              const visible = dayItems.slice(0, 3);
              const overflow = dayItems.length - visible.length;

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
                    {dayItems.length > 0 && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                          isDark ? 'bg-white/10 text-[#C4D3C7]' : 'bg-[#E8E5DA]/80 text-[#315B36]'
                        }`}
                      >
                        {dayItems.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 flex-1">
                    {visible.map((bk) => {
                      const pal = getCategoryPalette(bk.serviceId, services, isDark);
                      const guests = getBookingParticipantCount(bk);
                      return (
                        <button
                          key={bk.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedBookingId(bk.id);
                          }}
                          className={`w-full rounded-md border px-1.5 py-0.5 text-start text-[10px] leading-tight truncate cursor-pointer flex items-center gap-1 ${pal.bgClass} ${pal.borderClass} ${pal.titleClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${getStatusIndicatorDot(bk.bookingStatus)}`} />
                          <span className="font-mono shrink-0 ltr-isolate">{bk.startTime}</span>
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
                          isDark ? 'text-[#7DC266] hover:bg-white/6' : 'text-[#315B36] hover:bg-[#65A84F]/10'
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

  // Render Schedule / List View (default on mobile!)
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
            onClick={() => openQuickBooking({ date: selectedDate, startTime: '14:00' })}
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
                <div>
                  <p className={`text-sm font-semibold ${isDark ? 'text-[#EFF4F0]' : 'text-[#203D2A]'}`}>
                    {getLocaleDayShort(iso, locale)} · {getLocaleDayMonth(iso, locale)}
                    {iso === todayIso && (
                      <span className="ms-2 rounded-md bg-[#65A84F]/18 px-1.5 py-0.5 text-[10px] font-semibold text-[#65A84F]">
                        {t('calWorkspace.today', 'Today')}
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <span className={`font-mono text-[11px] ${mutedText}`}>
                {items.length} {t('calWorkspace.appointmentsUnit', 'bookings')}
              </span>
            </div>

            <div className="space-y-2">
              {items.map((bk) => {
                const pal = getCategoryPalette(bk.serviceId, services, isDark);
                const conflicts = conflictMap.get(bk.id) ?? [];
                const guestCount = getBookingParticipantCount(bk);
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
                        <span className={`font-mono text-xs font-bold tabular-nums ltr-isolate ${pal.titleClass}`}>
                          {formatTimeRange24(bk.startTime, bk.endTime)}
                        </span>
                        <span className={`text-sm font-semibold ${pal.titleClass}`}>
                          {getBookingDisplayCustomer(bk)}
                        </span>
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
                        {t(`services.items.${bk.serviceId}.name`, bk.serviceName)} · {bk.assignedStaffName} · {bk.resourceName}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <BookingStatusBadge status={bk.bookingStatus} />
                      <span className={`font-mono text-[10px] ltr-isolate ${pal.metaClass}`}>
                        {bk.source}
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
      {/* Main Calendar Container */}
      <div className={workspaceShell}>
        {/* Top Header */}
        <div className={`p-4 sm:p-6 border-b ${subBarBorder} space-y-4`}>
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className={`font-serif text-3xl sm:text-4xl leading-none ${isDark ? 'text-white' : 'text-[#203D2A]'}`}>
                  {t('navigation.calendar', 'Calendar')}
                </h1>

                {/* Connection / Data Source Pill */}
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-semibold tracking-wide ${
                    connectionState === 'connected'
                      ? 'border-[#65A84F]/40 bg-[#65A84F]/15 text-[#315B36]'
                      : connectionState === 'error'
                      ? 'border-[#C6655A]/50 bg-[#C6655A]/15 text-[#8C2F26]'
                      : connectionState === 'loading'
                      ? 'border-[#D5AA55]/45 bg-[#D5AA55]/15 text-[#74551B]'
                      : isDark
                      ? 'border-[#D5AA55]/40 bg-[#D5AA55]/12 text-[#F3D89A]'
                      : 'border-[#D5AA55]/45 bg-[#F8F0DD] text-[#6F5019]'
                  }`}
                >
                  {connectionState === 'connected' ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : connectionState === 'error' ? (
                    <AlertCircle className="h-3 w-3" />
                  ) : (
                    <Clock className="h-3 w-3" />
                  )}
                  {connectionState === 'connected'
                    ? t('calWorkspace.statusLive', 'Live Firebase')
                    : connectionState === 'loading'
                    ? t('calWorkspace.statusLoading', 'Syncing...')
                    : connectionState === 'error'
                    ? t('calWorkspace.statusError', 'Sync Error')
                    : t('calWorkspace.statusPreview', 'Demo Preview')}
                  {lastUpdatedAt && (
                    <span className="font-mono ltr-isolate opacity-80">· {lastUpdatedAt}</span>
                  )}
                </span>
              </div>

              <p className={`text-xs ${mutedText}`}>
                {visibleSummary.count} {t('calWorkspace.appointmentsUnit', 'bookings')} ·{' '}
                <span className="font-mono tabular-nums ltr-isolate">
                  {visibleSummary.hours}h {visibleSummary.minutes}m
                </span>{' '}
                · Africa/Addis_Ababa (24H)
                {visibleSummary.conflicts > 0 && (
                  <span className="ms-2 inline-flex items-center gap-1 text-[#C6655A] font-semibold">
                    <AlertTriangle className="h-3 w-3" />
                    {visibleSummary.conflicts} {t('calWorkspace.alertsCount', 'alert(s)')}
                  </span>
                )}
              </p>
            </div>

            {/* Right Header Controls */}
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
                onClick={() => openQuickBooking({ date: selectedDate, startTime: '14:00', source: 'WALK_IN' })}
                className={`hidden sm:inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  isDark
                    ? 'border-white/14 bg-white/6 text-[#EFF4F0] hover:bg-white/12'
                    : 'border-[#E8E5DA] bg-white text-[#203D2A] hover:bg-[#F5F1E7]'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5 text-[#A8794F]" />
                {t('navigation.walkIns', 'Walk-ins')}
              </button>

              <button
                type="button"
                onClick={() => openQuickBooking({ date: selectedDate, startTime: '14:00', source: 'PHONE' })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#203D2A] hover:bg-[#315B36] px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer shadow-sm"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('navigation.newBooking', 'New booking')}
              </button>
            </div>
          </div>

          {/* Organization Tabs + Search & Filter */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pt-1">
            <div className="flex items-center gap-1 overflow-x-auto aura-scrollbar pb-0.5">
              {(
                [
                  { id: 'appointments', label: t('calWorkspace.orgAppointments', 'Appointments') },
                  { id: 'staff', label: t('calWorkspace.orgStaff', 'Staff') },
                  { id: 'resources', label: t('calWorkspace.orgResources', 'Rooms & Resources') },
                ] as const
              ).map((tab) => {
                const active = organizeBy === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setOrganizeBy(tab.id)}
                    className={`relative whitespace-nowrap px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer rounded-t-lg ${
                      active
                        ? isDark
                          ? 'text-white'
                          : 'text-[#203D2A]'
                        : `${mutedText} hover:text-[#315B36]`
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#65A84F]" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-56">
                <Search className="h-3.5 w-3.5 text-[#777B73] absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={filters.search}
                  onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                  placeholder={t('calWorkspace.searchPlaceholder', 'Search guest, ref, service...')}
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
          </div>

          {/* Date Navigation + View Mode Switcher + Category Quick Pills */}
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
              {/* Reference 1 inspired category quick pills */}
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

              {/* View Mode Switcher */}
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
                  const active = view === mode.id && organizeBy === 'appointments';
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        setOrganizeBy('appointments');
                        setView(mode.id);
                      }}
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
              const count = filteredBookings.filter((b) => b.date === iso).length;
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
        </div>

        {/* Collapsible Filter Panel */}
        {filterPanelOpen && (
          <div className={`px-4 sm:px-6 py-3 border-b ${subBarBorder}`}>
            <CalendarFilterPanel
              open={filterPanelOpen}
              onClose={() => setFilterPanelOpen(false)}
              filters={filters}
              onChange={setFilters}
              staff={staff}
              services={services}
              resources={resources}
              isDark={isDark}
              resultCount={filteredBookings.length}
            />
          </div>
        )}

        {/* Honest Error Banner (NEVER falls back silently to sample data on real error!) */}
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

        {/* Calendar Content Area */}
        <div className="relative min-h-[420px]">
          {loading && rawBookings.length === 0 ? (
            <div className="py-20 text-center space-y-2">
              <RefreshCw className={`h-6 w-6 animate-spin mx-auto ${mutedText}`} />
              <p className={`text-xs ${mutedText}`}>
                {t('calWorkspace.loadingText', 'Loading schedule (Africa/Addis_Ababa)...')}
              </p>
            </div>
          ) : organizeBy === 'staff' ? (
            renderTimeGrid([selectedDate], 'staff')
          ) : organizeBy === 'resources' ? (
            renderTimeGrid([selectedDate], 'resources')
          ) : view === 'day' ? (
            renderTimeGrid([selectedDate], 'dates')
          ) : view === 'week' ? (
            renderTimeGrid(weekDates, 'dates')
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
              { color: 'bg-[#A8794F]', label: 'Moroccan' },
              { color: 'bg-[#3E6B66]', label: 'Thermal' },
              { color: 'bg-[#A3646F]', label: 'Hands & Feet' },
              { color: 'bg-[#465044]', label: 'Grooming' },
            ].map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-sm ${item.color}`} />
                {item.label}
              </span>
            ))}
          </div>
          <span className="font-mono ltr-isolate">
            {t('calWorkspace.slotTip', 'Click any empty time slot to book · Click appointment for actions')}
          </span>
        </div>
      </div>

      {/* Mobile Floating + New Booking Button */}
      <button
        type="button"
        onClick={() => openQuickBooking({ date: selectedDate, startTime: '14:00', source: 'PHONE' })}
        aria-label={t('navigation.newBooking', 'New booking')}
        className="md:hidden fixed bottom-5 end-5 z-40 inline-flex h-13 w-13 items-center justify-center rounded-full bg-[#203D2A] text-white shadow-[0_12px_28px_-6px_rgba(32,61,42,0.55)] cursor-pointer"
      >
        <Plus className="h-6 w-6" />
      </button>

      {/* Appointment Detail Drawer / Bottom Sheet */}
      <AppointmentDetailSheet
        booking={selectedBooking}
        onClose={() => setSelectedBookingId(null)}
        allBookings={rawBookings}
        conflicts={selectedBooking ? conflictMap.get(selectedBooking.id) ?? [] : []}
        services={services}
        staff={staff}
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
    </div>
  );
};
