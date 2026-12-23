import React from 'react';
import { Filter, RotateCcw, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type {
  BookingSource,
  BookingStatus,
  PaymentStatus,
  ServiceCategory,
  SpaResource,
  SpaService,
  StaffMember,
} from '@/src/types';
import {
  EMPTY_CALENDAR_FILTERS,
  type CalendarFilterState,
} from './calendarTypes';
import { countActiveFilters } from '@/src/services/bookings/calendarEngine';

const ALL_BOOKING_STATUSES: BookingStatus[] = [
  'Draft',
  'Awaiting Deposit',
  'Confirmed',
  'Checked In',
  'In Service',
  'Completed',
  'Cancelled',
  'No-show',
  'Expired',
];

const ALL_PAYMENT_STATUSES: PaymentStatus[] = [
  'Not Started',
  'Initiated',
  'Pending',
  'Partially Paid',
  'Paid',
  'Failed',
  'Refunded',
  'Partially Refunded',
  'Reconciliation Required',
];

const ALL_SOURCES: BookingSource[] = ['ONLINE', 'PHONE', 'WALK_IN'];

const ALL_CATEGORIES: ServiceCategory[] = [
  'Massage',
  'Bath & Thermal',
  'Hands & Feet',
  'Grooming',
];

interface CalendarFilterPanelProps {
  open: boolean;
  onClose: () => void;
  filters: CalendarFilterState;
  onChange: (next: CalendarFilterState) => void;
  staff: StaffMember[];
  services: SpaService[];
  resources: SpaResource[];
  isDark: boolean;
  resultCount: number;
}

export const CalendarFilterPanel: React.FC<CalendarFilterPanelProps> = ({
  open,
  onClose,
  filters,
  onChange,
  staff,
  services,
  resources,
  isDark,
  resultCount,
}) => {
  const { t } = useTranslation();
  if (!open) return null;

  const activeCount = countActiveFilters(filters);

  const selectClass = isDark
    ? 'w-full rounded-xl border border-white/14 bg-[#19261d] px-3 py-2 text-xs text-[#E8EFE9] focus:border-[#65A84F] focus:outline-none focus:ring-2 focus:ring-[#65A84F]/25'
    : 'w-full rounded-xl border border-[#E8E5DA] bg-white px-3 py-2 text-xs text-[#292E29] focus:border-[#65A84F] focus:outline-none focus:ring-2 focus:ring-[#65A84F]/20';

  const labelClass = isDark
    ? 'text-[10px] font-semibold uppercase tracking-wider text-[#9BB0A0]'
    : 'text-[10px] font-semibold uppercase tracking-wider text-[#777B73]';

  const update = <K extends keyof CalendarFilterState>(key: K, value: CalendarFilterState[K]) => {
    onChange({ ...filters, [key]: value });
  };

  const resetAll = () => {
    onChange({ ...EMPTY_CALENDAR_FILTERS, search: filters.search });
  };

  const body = (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Filter className={`h-4 w-4 ${isDark ? 'text-[#7DC266]' : 'text-[#315B36]'}`} />
          <span className={`text-sm font-semibold ${isDark ? 'text-[#F1F5F1]' : 'text-[#203D2A]'}`}>
            {t('calWorkspace.filtersTitle', 'Filter appointments')}
          </span>
          {activeCount > 0 && (
            <span className="inline-flex items-center rounded-md bg-[#65A84F] px-1.5 py-0.5 text-[10px] font-semibold text-white">
              {activeCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-[11px] font-mono tabular-nums ${isDark ? 'text-[#9BB0A0]' : 'text-[#777B73]'}`}>
            {resultCount} {t('calWorkspace.resultsLabel', 'shown')}
          </span>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={resetAll}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                isDark
                  ? 'text-[#D5AA55] hover:bg-white/8'
                  : 'text-[#74551B] hover:bg-[#D5AA55]/14'
              }`}
            >
              <RotateCcw className="h-3 w-3" />
              {t('calWorkspace.clearFilters', 'Clear filters')}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close', 'Close')}
            className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
              isDark ? 'text-[#9BB0A0] hover:bg-white/10' : 'text-[#777B73] hover:bg-[#E8E5DA]/60'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <label className="space-y-1 text-start">
          <span className={labelClass}>{t('calWorkspace.filterStaff', 'Staff')}</span>
          <select
            value={filters.staffId}
            onChange={(e) => update('staffId', e.target.value)}
            className={selectClass}
          >
            <option value="all">{t('calWorkspace.allStaff', 'All staff')}</option>
            {staff.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-start">
          <span className={labelClass}>{t('calWorkspace.filterCategory', 'Category')}</span>
          <select
            value={filters.category}
            onChange={(e) => update('category', e.target.value)}
            className={selectClass}
          >
            <option value="all">{t('calWorkspace.allCategories', 'All categories')}</option>
            {ALL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-start">
          <span className={labelClass}>{t('calWorkspace.filterService', 'Service')}</span>
          <select
            value={filters.serviceId}
            onChange={(e) => update('serviceId', e.target.value)}
            className={selectClass}
          >
            <option value="all">{t('calWorkspace.allServices', 'All services')}</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {t(`services.items.${s.id}.name`, s.name)}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-start">
          <span className={labelClass}>{t('calWorkspace.filterResource', 'Room / resource')}</span>
          <select
            value={filters.resourceId}
            onChange={(e) => update('resourceId', e.target.value)}
            className={selectClass}
          >
            <option value="all">{t('calWorkspace.allResources', 'All resources')}</option>
            {resources.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-start">
          <span className={labelClass}>{t('calWorkspace.filterBookingStatus', 'Booking status')}</span>
          <select
            value={filters.bookingStatus}
            onChange={(e) => update('bookingStatus', e.target.value as CalendarFilterState['bookingStatus'])}
            className={selectClass}
          >
            <option value="all">{t('calWorkspace.allStatuses', 'All statuses')}</option>
            {ALL_BOOKING_STATUSES.map((st) => (
              <option key={st} value={st}>
                {t(`statuses.${st}`, st)}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-start">
          <span className={labelClass}>{t('calWorkspace.filterPaymentStatus', 'Payment status')}</span>
          <select
            value={filters.paymentStatus}
            onChange={(e) => update('paymentStatus', e.target.value as CalendarFilterState['paymentStatus'])}
            className={selectClass}
          >
            <option value="all">{t('calWorkspace.allPayments', 'All payments')}</option>
            {ALL_PAYMENT_STATUSES.map((ps) => (
              <option key={ps} value={ps}>
                {t(`statuses.${ps}`, ps)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`${labelClass} me-1`}>{t('calWorkspace.filterSource', 'Source')}:</span>
          <button
            type="button"
            onClick={() => update('source', 'all')}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium border transition-colors cursor-pointer ${
              filters.source === 'all'
                ? 'bg-[#203D2A] text-white border-[#203D2A]'
                : isDark
                ? 'border-white/12 text-[#C4D3C7] hover:bg-white/8'
                : 'border-[#E8E5DA] bg-white text-[#5C615B] hover:border-[#65A84F]/50'
            }`}
          >
            {t('calWorkspace.allSources', 'All')}
          </button>
          {ALL_SOURCES.map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => update('source', src)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-mono border transition-colors cursor-pointer ltr-isolate ${
                filters.source === src
                  ? 'bg-[#315B36] text-white border-[#315B36]'
                  : isDark
                  ? 'border-white/12 text-[#C4D3C7] hover:bg-white/8'
                  : 'border-[#E8E5DA] bg-white text-[#5C615B] hover:border-[#65A84F]/50'
              }`}
            >
              {src}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="md:hidden w-full rounded-xl bg-[#315B36] py-2.5 text-xs font-semibold text-white cursor-pointer"
        >
          {t('calWorkspace.applyFilters', 'Apply filters')} ({resultCount})
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible panel */}
      <div
        className={`hidden md:block rounded-2xl border p-4 shadow-sm ${
          isDark
            ? 'border-white/12 bg-[#142018]/95'
            : 'border-[#E8E5DA] bg-white/92 backdrop-blur-md'
        }`}
      >
        {body}
      </div>

      {/* Mobile slide-up drawer */}
      <div className="md:hidden fixed inset-0 z-50 flex items-end bg-black/45 backdrop-blur-[2px]">
        <div
          className="absolute inset-0"
          onClick={onClose}
          aria-hidden="true"
        />
        <div
          className={`relative w-full max-h-[85vh] overflow-y-auto rounded-t-3xl border-t p-5 shadow-2xl ${
            isDark
              ? 'border-white/12 bg-[#121c15] text-[#F1F5F1]'
              : 'border-[#E8E5DA] bg-[#FBF9F4] text-[#292E29]'
          }`}
        >
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#C8C2B4]/60" />
          {body}
        </div>
      </div>
    </>
  );
};
