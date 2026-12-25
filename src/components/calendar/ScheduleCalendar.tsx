import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BookingStatusBadge, PaymentStatusBadge } from '@/src/components/common/StatusBadge';
import { GlassSegmentedControl } from '@/src/components/common/GlassMotion';
import { Modal, inputClassName } from '@/src/components/common/UiPrimitives';
import type { BookingRecord, BookingStatus } from '@/src/types';
import { formatEditorialDate, formatTimeRange24, pad2 } from '@/src/utils/timeFormat';
import { useAura } from '@/src/app/providers/AuraProvider';
import { triggerHaptic } from '@/src/utils/haptics';

type CalendarView = 'day' | 'week' | 'month';
const HOURS_24 = Array.from({ length: 15 }, (_, i) => `${pad2(8 + i)}:00`);

export const ScheduleCalendar: React.FC<{
  bookings: BookingRecord[];
  title?: string;
  compact?: boolean;
}> = ({ bookings, title, compact = false }) => {
  const { services, staff, resources } = useAura();
  const { t } = useTranslation();
  const [view, setView] = useState<CalendarView>('day');
  const [selectedDate, setSelectedDate] = useState('2026-12-22');
  const [filterService, setFilterService] = useState('all');
  const [filterStaff, setFilterStaff] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | BookingStatus>('all');
  const [filterResource, setFilterResource] = useState('all');
  const [activeBooking, setActiveBooking] = useState<BookingRecord | null>(null);

  const filtered = useMemo(() => {
    return bookings.filter((b) => {
      if (filterService !== 'all' && b.serviceId !== filterService) return false;
      if (filterStaff !== 'all' && b.assignedStaffId !== filterStaff) return false;
      if (filterStatus !== 'all' && b.bookingStatus !== filterStatus) return false;
      if (filterResource !== 'all' && !b.resourceName.toLowerCase().includes(filterResource.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [bookings, filterService, filterStaff, filterStatus, filterResource]);

  const weekDates = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'];
  const monthDays = Array.from({ length: 31 }, (_, i) => `2026-12-${pad2(i + 1)}`);

  const shiftDate = (delta: number) => {
    triggerHaptic('selection');
    const [y, m, d] = selectedDate.split('-').map(Number);
    const next = new Date(y, m - 1, d + delta);
    setSelectedDate(`${next.getFullYear()}-${pad2(next.getMonth() + 1)}-${pad2(next.getDate())}`);
  };

  return (
    <div className="space-y-5 text-start">
      <div className="glass-light rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-serif text-2xl text-[#203D2A]">{title ?? t('navigation.calendar')}</h2>
            <div className="inline-flex items-center gap-1 rounded-xl bg-white/80 border border-[#E8E5DA] p-1">
              <button
                type="button"
                onClick={() => shiftDate(-1)}
                aria-label="Previous day"
                className="p-1.5 rounded-lg hover:bg-[#65A84F]/12 text-[#203D2A] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
              </button>
              <span className="px-2 text-xs font-medium text-[#292E29] whitespace-nowrap ltr-isolate">
                {formatEditorialDate(selectedDate)}
              </span>
              <button
                type="button"
                onClick={() => shiftDate(1)}
                aria-label="Next day"
                className="p-1.5 rounded-lg hover:bg-[#65A84F]/12 text-[#203D2A] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4 rtl:rotate-180" />
              </button>
            </div>
          </div>

          <GlassSegmentedControl
            layoutId="cal-view-switch"
            value={view}
            onChange={setView}
            options={[
              { value: 'day', label: t('calendar.day') },
              { value: 'week', label: t('calendar.week') },
              { value: 'month', label: t('calendar.month') },
            ]}
          />
        </div>

        {!compact && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-[#E8E5DA]">
            <select aria-label="Filter by service" value={filterService} onChange={(e) => setFilterService(e.target.value)} className={inputClassName}>
              <option value="all">{t('calendar.allServices')}</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>{t(`services.items.${s.id}.name`, s.name)}</option>
              ))}
            </select>
            <select aria-label="Filter by staff" value={filterStaff} onChange={(e) => setFilterStaff(e.target.value)} className={inputClassName}>
              <option value="all">{t('calendar.allStaff')}</option>
              {staff.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            <select aria-label="Filter by status" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as 'all' | BookingStatus)} className={inputClassName}>
              <option value="all">{t('calendar.allStatuses')}</option>
              {(['Draft', 'Awaiting Deposit', 'Confirmed', 'Checked In', 'In Service', 'Completed', 'Cancelled', 'No-show'] as BookingStatus[]).map((st) => (
                <option key={st} value={st}>{t(`statuses.${st}`, st)}</option>
              ))}
            </select>
            <select aria-label="Filter by resource" value={filterResource} onChange={(e) => setFilterResource(e.target.value)} className={inputClassName}>
              <option value="all">{t('calendar.allResources')}</option>
              {resources.map((r) => (
                <option key={r.id} value={r.name.split(' ')[0]}>{r.name}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {view === 'day' && (
        <div className="glass-light rounded-2xl overflow-hidden">
          <div className="divide-y divide-[#E8E5DA]">
            {HOURS_24.map((hourLabel) => {
              const hourPrefix = hourLabel.slice(0, 2);
              const slotItems = filtered.filter((b) => b.date === selectedDate && b.startTime.slice(0, 2) === hourPrefix);
              return (
                <div key={hourLabel} className="flex flex-col sm:flex-row sm:items-stretch min-h-[60px]">
                  <div className="w-full sm:w-24 shrink-0 px-4 py-2.5 sm:py-3.5 bg-[#F5F1E7]/80 sm:border-e border-b sm:border-b-0 border-[#E8E5DA] font-mono text-xs text-[#777B73] tabular-nums ltr-isolate text-start">
                    {hourLabel}
                  </div>
                  <div className="flex-1 p-2.5 flex flex-col gap-2">
                    {slotItems.length === 0 ? (
                      <span className="text-[11px] text-[#777B73]/60 self-start px-2 py-1">
                        {t('calendar.openSlot')}
                      </span>
                    ) : (
                      slotItems.map((bk) => (
                        <button
                          key={bk.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic('light');
                            setActiveBooking(bk);
                          }}
                          className="w-full text-start rounded-xl bg-white/92 border border-[#E8E5DA] hover:border-[#65A84F]/55 px-4 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-2 transition-colors cursor-pointer tactile-press"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-mono text-[#315B36] tabular-nums ltr-isolate text-start">
                              {formatTimeRange24(bk.startTime, bk.endTime)} · {bk.reference}
                            </p>
                            <p className="text-sm font-semibold text-[#292E29] mt-0.5 truncate">
                              {t(`services.items.${bk.serviceId}.name`, bk.serviceName)} — {bk.customerName}
                            </p>
                            <p className="text-xs text-[#777B73]">
                              {bk.assignedStaffName} · {bk.resourceName}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 flex-wrap shrink-0">
                            <BookingStatusBadge status={bk.bookingStatus} />
                            <PaymentStatusBadge status={bk.paymentStatus} />
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {view === 'week' && (
        <div className="overflow-x-auto aura-scrollbar pb-2">
          <div className="grid grid-cols-7 gap-3 min-w-[820px]">
            {weekDates.map((d) => {
              const items = filtered.filter((b) => b.date === d);
              const isSelected = d === selectedDate;
              return (
                <div key={d} className={`glass-light rounded-2xl p-3 flex flex-col gap-2 min-h-[220px] ${isSelected ? 'ring-1 ring-[#65A84F]/50' : ''}`}>
                  <button type="button" onClick={() => { setSelectedDate(d); setView('day'); }} className="text-start pb-2 border-b border-[#E8E5DA] cursor-pointer">
                    <p className="text-[11px] font-medium text-[#777B73]">{formatEditorialDate(d).split(',')[0]}</p>
                    <p className="num-display text-lg font-semibold text-[#203D2A] ltr-isolate">{d.slice(-2)}</p>
                  </button>
                  {items.length === 0 ? (
                    <p className="text-[11px] text-[#777B73]/60 mt-2">{t('calendar.noEntries')}</p>
                  ) : (
                    items.map((bk) => (
                      <button key={bk.id} type="button" onClick={() => setActiveBooking(bk)} className="text-start rounded-xl bg-white/92 border border-[#E8E5DA] p-2.5 hover:border-[#65A84F]/55 transition-colors cursor-pointer">
                        <p className="font-mono text-[11px] text-[#315B36] tabular-nums ltr-isolate">{bk.startTime}</p>
                        <p className="text-xs font-medium text-[#292E29] truncate mt-0.5">{t(`services.items.${bk.serviceId}.name`, bk.serviceName)}</p>
                        <p className="text-[11px] text-[#777B73] truncate">{bk.customerFirstName}</p>
                      </button>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {view === 'month' && (
        <div className="glass-light rounded-2xl p-4 sm:p-5">
          <div className="grid grid-cols-7 gap-2">
            {monthDays.map((d) => {
              const items = filtered.filter((b) => b.date === d);
              const isSelected = d === selectedDate;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => { triggerHaptic('selection'); setSelectedDate(d); setView('day'); }}
                  className={`rounded-xl border p-2 text-start min-h-[70px] transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#65A84F] text-white border-[#65A84F]' : 'bg-white/78 border-[#E8E5DA] hover:border-[#65A84F]/50 text-[#292E29]'
                  }`}
                >
                  <span className="font-mono text-xs tabular-nums ltr-isolate">{d.slice(-2)}</span>
                  {items.length > 0 && (
                    <p className={`mt-1 text-[10px] font-medium ${isSelected ? 'text-[#F5F1E7]' : 'text-[#315B36]'}`}>
                      {items.length}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <Modal open={Boolean(activeBooking)} onClose={() => setActiveBooking(null)} title={activeBooking ? t(`services.items.${activeBooking.serviceId}.name`, activeBooking.serviceName) : ''} subtitle={activeBooking ? `${activeBooking.reference}` : ''}>
        {activeBooking && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><p className="text-[#777B73]">{t('forms.date')}</p><p className="font-medium mt-0.5 ltr-isolate">{formatEditorialDate(activeBooking.date)}</p></div>
              <div><p className="text-[#777B73]">{t('booking.stepTime')}</p><p className="font-mono font-medium text-[#203D2A] mt-0.5 tabular-nums ltr-isolate">{formatTimeRange24(activeBooking.startTime, activeBooking.endTime)}</p></div>
              <div><p className="text-[#777B73]">{t('forms.fullName')}</p><p className="font-medium mt-0.5">{activeBooking.customerName}</p></div>
              <div><p className="text-[#777B73]">{t('forms.assignedOperator')}</p><p className="font-medium mt-0.5">{activeBooking.assignedStaffName}</p></div>
            </div>
            <div className="flex items-center gap-2 pt-3 border-t border-[#E8E5DA]">
              <BookingStatusBadge status={activeBooking.bookingStatus} />
              <PaymentStatusBadge status={activeBooking.paymentStatus} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
