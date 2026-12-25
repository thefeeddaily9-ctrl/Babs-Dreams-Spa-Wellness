import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Building2,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  Download,
  FileCheck2,
  FileSpreadsheet,
  Search,
  Users,
} from 'lucide-react';
import {
  getVipBadgeClasses,
  resolveCustomerVipTier,
} from '@/src/services/business/vipMembership';
import type { VipTierId } from '@/src/types';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useAuth } from '@/src/hooks/useAuth';
import { AuraButton, GlassSegmentedControl } from '@/src/components/common/GlassMotion';
import { BookingStatusBadge, PaymentStatusBadge } from '@/src/components/common/StatusBadge';
import {
  EmptyState,
  LoadingSkeleton,
  Modal,
  PageHeader,
  SampleDataNotice,
  inputClassName,
} from '@/src/components/common/UiPrimitives';
import {
  GlassFilterPanel,
  GlassMetricCard,
  GlassSurface,
} from '@/src/components/glass/GlassSystem';
import { ScheduleCalendar } from '@/src/components/calendar/ScheduleCalendar';
import { formatEtbPrice } from '@/src/services/shop/shopValidation';
import { fetchResourcesList } from '@/src/services/firestore/catalogRepository';
import { fetchRecentBookingsForStaff, type FirestoreBookingDoc } from '@/src/services/bookings/bookingRepository';
import {
  formatAddisDateIso,
  formatAddisTime24,
  formatEditorialDate,
  formatTimeRange24,
} from '@/src/utils/timeFormat';
import {
  computeChannelDistribution,
  computeDailyRevenueTrends,
  computeFinancialSummary,
  computeServicePerformance,
  isConfirmedBookingRecord,
  isPaymentPendingRequest,
} from '@/src/services/finance/ledgerEngine';
import { formatEtbFromMinor, formatEtbSignedFromMinor } from '@/src/utils/money';
import type { BookingRecord, BookingStatus, SpaResource } from '@/src/types';

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

type DateRangeKey =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'custom';

function getDateBoundsIso(range: DateRangeKey, customStart: string, customEnd: string): { start: string; end: string } {
  const now = new Date();
  const todayIso = formatAddisDateIso(now);
  const shiftDays = (days: number) => {
    const d = new Date(now.getTime() + days * 86400000);
    return formatAddisDateIso(d);
  };
  if (range === 'today') return { start: todayIso, end: todayIso };
  if (range === 'yesterday') {
    const y = shiftDays(-1);
    return { start: y, end: y };
  }
  if (range === '7d') return { start: shiftDays(-6), end: todayIso };
  if (range === '30d') return { start: shiftDays(-29), end: todayIso };
  if (range === 'this_month') {
    return { start: `${todayIso.slice(0, 7)}-01`, end: todayIso };
  }
  if (range === 'last_month') {
    const [yr, mo] = todayIso.slice(0, 7).split('-').map(Number);
    const prevYr = mo === 1 ? yr - 1 : yr;
    const prevMo = mo === 1 ? 12 : mo - 1;
    const lastDay = new Date(yr, mo - 1, 0).getDate();
    return {
      start: `${prevYr}-${String(prevMo).padStart(2, '0')}-01`,
      end: `${prevYr}-${String(prevMo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
    };
  }
  if (range === 'this_year') {
    return { start: `${todayIso.slice(0, 4)}-01-01`, end: todayIso };
  }
  return {
    start: customStart || shiftDays(-29),
    end: customEnd || todayIso,
  };
}

function inIsoRange(dateStr: string, start: string, end: string): boolean {
  const d = dateStr.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return true;
  return d >= start && d <= end;
}

export const AdminOverviewPage: React.FC = () => {
  const {
    bookings: sampleBookings,
    paymentProofs,
    refunds,
    financialLedger,
    services,
    serviceCapacities,
    auditLogs,
    businessProfile,
  } = useAura();
  const { authReady, isAuthenticated, identity, effectiveRole } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [liveBookings, setLiveBookings] = useState<FirestoreBookingDoc[]>([]);
  const [loadingLive, setLoadingLive] = useState(true);
  const [period, setPeriod] = useState<DateRangeKey>('30d');
  const [customStart, setCustomStart] = useState(() => formatAddisDateIso(new Date()));
  const [customEnd, setCustomEnd] = useState(() => formatAddisDateIso(new Date()));

  const todayIso = useMemo(() => formatAddisDateIso(new Date()), []);
  const nowTime = useMemo(() => formatAddisTime24(new Date()), []);
  const bounds = useMemo(
    () => getDateBoundsIso(period, customStart, customEnd),
    [period, customStart, customEnd]
  );

  useEffect(() => {
    if (!authReady) return;
    if (!isAuthenticated || !effectiveRole) {
      setLiveBookings([]);
      setLoadingLive(false);
      return;
    }

    const isReceptionOrAbove =
      effectiveRole === 'SUPER_ADMIN' ||
      effectiveRole === 'MANAGER' ||
      effectiveRole === 'RECEPTIONIST' ||
      effectiveRole === 'ACCOUNTANT';

    let active = true;
    setLoadingLive(true);
    void (isReceptionOrAbove ? fetchRecentBookingsForStaff(80) : Promise.resolve([]))
      .then((bkRes) => {
        if (!active) return;
        setLiveBookings(bkRes);
      })
      .finally(() => {
        if (active) setLoadingLive(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, isAuthenticated, effectiveRole]);

  const useLiveBookings = isAuthenticated && liveBookings.length > 0;

  const periodBookings = useMemo(
    () => sampleBookings.filter((b) => inIsoRange(b.date, bounds.start, bounds.end)),
    [sampleBookings, bounds]
  );

  const summary = useMemo(
    () =>
      computeFinancialSummary({
        ledgerEntries: financialLedger,
        bookings: sampleBookings,
        proofs: paymentProofs,
        refunds,
        start: bounds.start,
        end: bounds.end,
      }),
    [financialLedger, sampleBookings, paymentProofs, refunds, bounds]
  );

  const revenueTrends = useMemo(
    () => computeDailyRevenueTrends(financialLedger, bounds.start, bounds.end),
    [financialLedger, bounds]
  );

  const channelDist = useMemo(
    () => computeChannelDistribution(financialLedger, bounds.start, bounds.end),
    [financialLedger, bounds]
  );

  const servicePerf = useMemo(
    () =>
      computeServicePerformance({
        services,
        capacities: serviceCapacities,
        bookings: sampleBookings,
        ledgerEntries: financialLedger,
        start: bounds.start,
        end: bounds.end,
      }).sort((a, b) => b.bookingsCount - a.bookingsCount),
    [services, serviceCapacities, sampleBookings, financialLedger, bounds]
  );

  // Receptionist activity derived strictly from recorded bookings, ledger, and audit logs
  const receptionistActivity = useMemo(() => {
    const map = new Map<
      string,
      { name: string; bookingsCreated: number; paymentsRecorded: number; verifiedMinor: number; reschedules: number }
    >();
    const ensure = (name: string) => {
      const key = name || 'Unassigned';
      if (!map.has(key)) {
        map.set(key, { name: key, bookingsCreated: 0, paymentsRecorded: 0, verifiedMinor: 0, reschedules: 0 });
      }
      return map.get(key)!;
    };
    for (const bk of periodBookings) {
      if (bk.createdBy) ensure(bk.createdBy).bookingsCreated += 1;
    }
    for (const entry of financialLedger) {
      if (entry.status !== 'POSTED' || !inIsoRange(entry.createdAt, bounds.start, bounds.end)) continue;
      const row = ensure(entry.recordedBy);
      if (entry.type === 'PAYMENT_RECEIVED') {
        row.paymentsRecorded += 1;
        row.verifiedMinor += Math.abs(entry.amountMinor);
      }
    }
    for (const log of auditLogs) {
      if (!inIsoRange(log.timestamp, bounds.start, bounds.end)) continue;
      if (/reschedul/i.test(log.action)) {
        ensure(log.user).reschedules += 1;
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.verifiedMinor - a.verifiedMinor || b.bookingsCreated - a.bookingsCreated
    );
  }, [periodBookings, financialLedger, auditLogs, bounds]);

  const confirmedCount = useLiveBookings
    ? liveBookings.filter((b) => b.bookingStatus.toUpperCase() === 'CONFIRMED').length
    : periodBookings.filter((b) => isConfirmedBookingRecord(b)).length;

  const pendingReqCount = periodBookings.filter((b) => isPaymentPendingRequest(b)).length;

  const awaitingProofCount = paymentProofs.filter(
    (p) => p.status === 'Proof received' || p.status === 'Under review' || p.status === 'Discrepancy'
  ).length;

  const completedCount = useLiveBookings
    ? liveBookings.filter((b) => b.bookingStatus.toUpperCase() === 'COMPLETED').length
    : periodBookings.filter((b) => b.bookingStatus === 'Completed').length;

  const greetingName =
    isAuthenticated && identity ? identity.firstName || identity.displayName : "Bab's Dreams";

  return (
    <div className="space-y-6 text-start">
      {/* Owner Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-mono text-[#A8794F] ltr-isolate">
            {todayIso} · {nowTime} (Africa/Addis_Ababa)
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#203D2A]">
            {t('adminDashboard.welcomeHeading', { name: greetingName })}
          </h1>
          <p className="text-xs text-[#777B73]">
            Payment-first operations monitor · All financials derive strictly from the immutable Financial Ledger.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link to="/admin/ledger">
            <AuraButton variant="primary" size="sm">
              <CreditCard className="h-3.5 w-3.5" />
              <span>Financial Ledger</span>
            </AuraButton>
          </Link>
          <Link to="/admin/payment-proofs">
            <AuraButton variant="secondary" size="sm">
              <FileCheck2 className="h-3.5 w-3.5" />
              <span>{t('babs.navPaymentProofs', 'Payment Proofs')}</span>
            </AuraButton>
          </Link>
        </div>
      </div>

      {/* Period Selector */}
      <GlassSurface tone="solid" className="p-4 flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'today', label: 'Today' },
            { id: 'yesterday', label: 'Yesterday' },
            { id: '7d', label: '7 days' },
            { id: '30d', label: '30 days' },
            { id: 'this_month', label: 'This month' },
            { id: 'last_month', label: 'Last month' },
            { id: 'this_year', label: 'This year' },
            { id: 'custom', label: 'Custom' },
          ] as Array<{ id: DateRangeKey; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setPeriod(item.id)}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
              period === item.id
                ? 'border-[#315B36] bg-[#315B36] text-white'
                : 'border-[#E8E5DA] bg-white text-[#5C615B] hover:bg-[#F5F1E7]'
            }`}
          >
            {item.label}
          </button>
        ))}
        {period === 'custom' && (
          <div className="flex items-center gap-2 ms-2">
            <input
              type="date"
              dir="ltr"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-lg border border-[#E8E5DA] bg-white px-2 py-1 font-mono text-xs"
            />
            <span className="text-xs text-[#777B73]">→</span>
            <input
              type="date"
              dir="ltr"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-lg border border-[#E8E5DA] bg-white px-2 py-1 font-mono text-xs"
            />
          </div>
        )}
        <span className="ms-auto font-mono text-[11px] text-[#777B73] ltr-isolate">
          {bounds.start} → {bounds.end}
        </span>
      </GlassSurface>

      {!businessProfile.phoneNumberConfigured && (
        <div className="rounded-2xl border border-[#D5AA55]/45 bg-[#D5AA55]/12 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#6B4F19]">
          <span>
            Reception phone, WhatsApp, and Telegram contact details are still marked as placeholders. Public click-to-call links stay hidden until configured.
          </span>
          <Link to="/admin/business" className="font-semibold underline shrink-0">
            Configure now
          </Link>
        </div>
      )}

      {/* Clickable Owner KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <GlassMetricCard
          label="Verified Cash Receipts"
          value={formatEtbSignedFromMinor(summary.netCashReceiptsMinor)}
          icon={CreditCard}
          tone="positive"
          onClick={() => navigate('/admin/ledger')}
        />
        <GlassMetricCard
          label="Pending Proofs"
          value={awaitingProofCount}
          icon={Clock}
          tone={awaitingProofCount > 0 ? 'warning' : 'neutral'}
          onClick={() => navigate('/admin/payment-proofs')}
        />
        <GlassMetricCard
          label="Payment Pending Req."
          value={pendingReqCount}
          icon={Calendar}
          tone={pendingReqCount > 0 ? 'warning' : 'neutral'}
          onClick={() => navigate('/admin/bookings')}
        />
        <GlassMetricCard
          label="Confirmed Appts."
          value={confirmedCount}
          icon={CalendarCheck}
          tone="positive"
          onClick={() => navigate('/admin/bookings')}
        />
        <GlassMetricCard
          label="Completed"
          value={completedCount}
          icon={CheckCircle2}
          tone="positive"
          onClick={() => navigate('/admin/bookings')}
        />
        <GlassMetricCard
          label="Outstanding"
          value={formatEtbFromMinor(summary.outstandingBalancesMinor)}
          icon={BarChart3}
          onClick={() => navigate('/admin/ledger')}
        />
      </div>

      {/* Ledger-Backed Recharts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <GlassSurface tone="solid" className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl text-[#203D2A]">Verified Cash Flow Trend</h2>
            <span className="text-[11px] text-[#777B73]">Posted ledger only</span>
          </div>
          {revenueTrends.length === 0 ? (
            <div className="h-56 flex items-center justify-center rounded-xl border border-dashed border-[#E8E5DA] text-xs text-[#777B73] text-center px-4">
              No verified financial transactions recorded yet.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8E5DA" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="receiptsETB" stroke="#315B36" fill="#65A84F" fillOpacity={0.25} name="Verified Receipts (ETB)" />
                  <Area type="monotone" dataKey="refundsETB" stroke="#8C2F26" fill="#C6655A" fillOpacity={0.18} name="Refunds (ETB)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </GlassSurface>

        <GlassSurface tone="solid" className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl text-[#203D2A]">Receipts by Payment Channel</h2>
            <span className="text-[11px] text-[#777B73]">Posted ledger only</span>
          </div>
          {channelDist.length === 0 ? (
            <div className="h-56 flex items-center justify-center rounded-xl border border-dashed border-[#E8E5DA] text-xs text-[#777B73] text-center px-4">
              No verified financial transactions recorded yet.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={channelDist}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8E5DA" />
                  <XAxis dataKey="channel" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="amountETB" fill="#315B36" radius={[6, 6, 0, 0]} name="ETB" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </GlassSurface>
      </div>

      {/* Service Performance & Receptionist Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <GlassSurface tone="solid" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E8E5DA] flex items-center justify-between">
            <h2 className="font-serif text-xl text-[#203D2A]">Service Performance (11 Services)</h2>
            <Link to="/admin/services" className="text-xs font-medium text-[#315B36] hover:underline">
              Manage →
            </Link>
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-start text-xs min-w-[480px]">
              <thead className="bg-[#F5F1E7] text-[10px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
                <tr>
                  <th className="px-4 py-2.5 text-start">Service</th>
                  <th className="px-4 py-2.5 text-end">Bookings</th>
                  <th className="px-4 py-2.5 text-end">Guests</th>
                  <th className="px-4 py-2.5 text-end">Completed</th>
                  <th className="px-4 py-2.5 text-end">Verified Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E5DA]">
                {servicePerf.map((row) => (
                  <tr key={row.serviceId}>
                    <td className="px-4 py-2.5 font-medium text-[#203D2A]">
                      {row.serviceName}
                      {row.isVip && (
                        <span className="ms-1.5 rounded bg-[#FEF3D9] border border-[#C99B3B]/50 px-1 py-0.5 text-[9px] font-semibold text-[#7A530B]">
                          VIP
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-end font-mono tabular-nums">{row.bookingsCount}</td>
                    <td className="px-4 py-2.5 text-end font-mono tabular-nums">{row.participantsCount}</td>
                    <td className="px-4 py-2.5 text-end font-mono tabular-nums">{row.completedCount}</td>
                    <td className="px-4 py-2.5 text-end font-mono tabular-nums text-[#315B36]">
                      {formatEtbFromMinor(row.verifiedPaymentsMinor)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="divide-y divide-[#E8E5DA] md:hidden">
            {servicePerf.map((row) => (
              <div key={row.serviceId} className="p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#203D2A]">
                    {row.serviceName}
                    {row.isVip && (
                      <span className="ms-1.5 rounded bg-[#FEF3D9] border border-[#C99B3B]/50 px-1 py-0.5 text-[9px] font-semibold text-[#7A530B]">
                        VIP
                      </span>
                    )}
                  </span>
                  <span className="font-mono font-semibold text-[#315B36] tabular-nums">
                    {formatEtbFromMinor(row.verifiedPaymentsMinor)}
                  </span>
                </div>
                <p className="text-[11px] text-[#777B73] tabular-nums">
                  {row.bookingsCount} bookings · {row.participantsCount} guests · {row.completedCount} completed
                </p>
              </div>
            ))}
          </div>
        </GlassSurface>

        <GlassSurface tone="solid" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E8E5DA] flex items-center justify-between">
            <h2 className="font-serif text-xl text-[#203D2A]">Receptionist Activity Summary</h2>
            <Link to="/admin/audit-logs" className="text-xs font-medium text-[#315B36] hover:underline">
              Audit Logs →
            </Link>
          </div>
          {loadingLive ? (
            <div className="p-5">
              <LoadingSkeleton rows={3} />
            </div>
          ) : receptionistActivity.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#777B73]">
              No staff activity recorded in this period yet.
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-start text-xs min-w-[420px]">
                  <thead className="bg-[#F5F1E7] text-[10px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
                    <tr>
                      <th className="px-4 py-2.5 text-start">Staff</th>
                      <th className="px-4 py-2.5 text-end">Bookings</th>
                      <th className="px-4 py-2.5 text-end">Verified Entries</th>
                      <th className="px-4 py-2.5 text-end">Total Verified</th>
                      <th className="px-4 py-2.5 text-end">Reschedules</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E5DA]">
                    {receptionistActivity.map((r) => (
                      <tr key={r.name}>
                        <td className="px-4 py-2.5 font-medium text-[#203D2A]">{r.name}</td>
                        <td className="px-4 py-2.5 text-end font-mono tabular-nums">{r.bookingsCreated}</td>
                        <td className="px-4 py-2.5 text-end font-mono tabular-nums">{r.paymentsRecorded}</td>
                        <td className="px-4 py-2.5 text-end font-mono tabular-nums text-[#315B36]">
                          {formatEtbFromMinor(r.verifiedMinor)}
                        </td>
                        <td className="px-4 py-2.5 text-end font-mono tabular-nums">{r.reschedules}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="divide-y divide-[#E8E5DA] md:hidden">
                {receptionistActivity.map((r) => (
                  <div key={r.name} className="p-3.5 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#203D2A]">{r.name}</span>
                      <span className="font-mono font-semibold text-[#315B36] tabular-nums">
                        {formatEtbFromMinor(r.verifiedMinor)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#777B73] tabular-nums">
                      {r.bookingsCreated} bookings · {r.paymentsRecorded} verified · {r.reschedules} reschedules
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </GlassSurface>
      </div>
    </div>
  );
};

interface AnalyticsRow {
  id: string;
  date: string;
  reference: string;
  customer: string;
  service: string;
  source: string;
  status: string;
  paymentStatus: string;
  guests: number;
  amountETB: number | null;
}

type AnalyticsSortKey =
  | 'date'
  | 'reference'
  | 'customer'
  | 'service'
  | 'source'
  | 'status'
  | 'paymentStatus'
  | 'guests'
  | 'amountETB';

export const AdminAnalyticsPage: React.FC = () => {
  const { bookings: sampleBookings, paymentProofs, pushToast } = useAura();
  const { t } = useTranslation();
  const { authReady, isAuthenticated, effectiveRole } = useAuth();

  const [range, setRange] = useState<DateRangeKey>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<AnalyticsSortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [bookings, setBookings] = useState<FirestoreBookingDoc[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authReady) return;
    if (!isAuthenticated || !effectiveRole) {
      setBookings([]);
      setLoading(false);
      return;
    }

    const isReceptionOrAbove =
      effectiveRole === 'SUPER_ADMIN' ||
      effectiveRole === 'MANAGER' ||
      effectiveRole === 'RECEPTIONIST' ||
      effectiveRole === 'ACCOUNTANT';

    let active = true;
    setLoading(true);
    void (isReceptionOrAbove ? fetchRecentBookingsForStaff(200) : Promise.resolve([]))
      .then((bRes) => {
        if (!active) return;
        setBookings(bRes);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, isAuthenticated, effectiveRole]);

  const bounds = useMemo(
    () => getDateBoundsIso(range, customStart, customEnd),
    [range, customStart, customEnd]
  );

  const isPreviewSource = !isAuthenticated || bookings.length === 0;

  const allRows = useMemo<AnalyticsRow[]>(() => {
    if (bookings.length > 0) {
      return bookings.map((b) => ({
        id: `bk-${b.id}`,
        date: `${b.bookingDate} ${b.startTime}`,
        reference: b.bookingReference,
        customer: b.customerNameSnapshot || '—',
        service: (b.serviceNameSnapshots ?? []).filter(Boolean).join(', ') || '—',
        source: b.bookingSource || 'PHONE',
        status: b.bookingStatus,
        paymentStatus: b.paymentStatus,
        guests: b.participantCount ?? 1,
        amountETB: typeof b.amountPaidETB === 'number' ? b.amountPaidETB : null,
      }));
    }
    return sampleBookings.map((b) => ({
      id: `sbk-${b.id}`,
      date: `${b.date} ${b.startTime}`,
      reference: b.reference,
      customer: b.customerName,
      service: b.serviceName,
      source: b.source,
      status: b.bookingStatus,
      paymentStatus: b.manualPaymentStatus || b.paymentStatus,
      guests: b.participantCount ?? 1,
      amountETB: null,
    }));
  }, [bookings, sampleBookings]);

  const statusOptions = useMemo(() => Array.from(new Set(allRows.map((r) => r.status))).sort(), [allRows]);
  const sourceOptions = useMemo(() => Array.from(new Set(allRows.map((r) => r.source))).sort(), [allRows]);

  const filteredAndSorted = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = allRows.filter((r) => {
      if (!inIsoRange(r.date, bounds.start, bounds.end)) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (sourceFilter !== 'ALL' && r.source !== sourceFilter) return false;
      if (!term) return true;
      return (
        r.reference.toLowerCase().includes(term) ||
        r.customer.toLowerCase().includes(term) ||
        r.service.toLowerCase().includes(term) ||
        r.status.toLowerCase().includes(term)
      );
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortKey === 'amountETB') {
        return ((a.amountETB ?? -1) - (b.amountETB ?? -1)) * mult;
      }
      if (sortKey === 'guests') {
        return (a.guests - b.guests) * mult;
      }
      return String(a[sortKey] ?? '').localeCompare(String(b[sortKey] ?? '')) * mult;
    });
  }, [allRows, bounds, statusFilter, sourceFilter, search, sortKey, sortDir]);

  const summary = useMemo(() => {
    const confirmed = filteredAndSorted.filter((r) => r.status.toUpperCase() === 'CONFIRMED').length;
    const verifiedProofs = paymentProofs.filter((p) => p.status === 'Verified').length;
    // Revenue strictly from COMPLETED & PAID services — never pending/proof-received
    const completedVerifiedRevenueETB = filteredAndSorted
      .filter((r) => r.status.toUpperCase() === 'COMPLETED' && r.paymentStatus.toUpperCase() === 'PAID')
      .reduce((sum, r) => sum + (r.amountETB ?? 0), 0);
    return {
      total: filteredAndSorted.length,
      confirmed,
      verifiedProofs,
      completedVerifiedRevenueETB,
    };
  }, [filteredAndSorted, paymentProofs]);

  const byDay = useMemo(() => {
    const map = new Map<string, { label: string; bookings: number; guests: number }>();
    for (const r of filteredAndSorted) {
      const k = r.date.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
      const cur = map.get(k) ?? { label: k.slice(5), bookings: 0, guests: 0 };
      cur.bookings += 1;
      cur.guests += r.guests;
      map.set(k, cur);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);
  }, [filteredAndSorted]);

  const toggleSort = (key: AnalyticsSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'date' || key === 'amountETB' || key === 'guests' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (key: AnalyticsSortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="h-3 w-3 opacity-45 shrink-0" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-[#315B36] shrink-0" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#315B36] shrink-0" />
    );
  };

  const handleExportExcel = () => {
    const dataRows = filteredAndSorted.map((r) => ({
      'Date (24h)': r.date,
      Reference: r.reference,
      Customer: r.customer,
      Service: r.service,
      Guests: r.guests,
      Source: r.source,
      Status: r.status,
      'Payment Status': r.paymentStatus,
      'Paid Amount (ETB)': r.amountETB ?? '',
    }));

    const summaryRows = [
      { Metric: 'Business', Value: "Bab's Dreams" },
      { Metric: 'Report Range Start', Value: bounds.start },
      { Metric: 'Report Range End', Value: bounds.end },
      { Metric: 'Timezone', Value: 'Africa/Addis_Ababa (24H)' },
      { Metric: 'Status Filter', Value: statusFilter },
      { Metric: 'Source Filter', Value: sourceFilter },
      { Metric: 'Search Filter', Value: search.trim() || 'None' },
      { Metric: 'Total Bookings', Value: summary.total },
      { Metric: 'Confirmed Bookings', Value: summary.confirmed },
      { Metric: 'Verified Payment Proofs', Value: summary.verifiedProofs },
      { Metric: 'Completed Paid Revenue (ETB)', Value: summary.completedVerifiedRevenueETB },
      { Metric: 'Data Source', Value: isPreviewSource ? 'Sample Preview' : 'Live Firestore' },
      { Metric: 'Exported At (24h)', Value: `${formatAddisDateIso(new Date())} ${formatAddisTime24(new Date())}` },
    ];

    const wb = XLSX.utils.book_new();
    const wsData = XLSX.utils.json_to_sheet(dataRows);
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(wb, wsData, 'Bookings');
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

    const filename = `babs-analytics-${bounds.start}_${bounds.end}.xlsx`;
    XLSX.writeFile(wb, filename);
    pushToast(t('analyticsTable.exportedExcelTitle'), `${filteredAndSorted.length} rows → ${filename}`, 'success');
  };

  const columns: Array<{ key: AnalyticsSortKey; label: string; align?: 'start' | 'end' }> = [
    { key: 'date', label: t('forms.date') },
    { key: 'reference', label: t('payments.reference') },
    { key: 'customer', label: t('forms.fullName') },
    { key: 'service', label: t('forms.service') },
    { key: 'guests', label: 'Guests', align: 'end' },
    { key: 'source', label: t('analyticsTable.source') },
    { key: 'status', label: t('payments.status') },
    { key: 'paymentStatus', label: t('navigation.payments') },
    { key: 'amountETB', label: t('analyticsTable.amountETB'), align: 'end' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('navigation.analytics')}
        subtitle="Bab's Dreams spa bookings, guest volume, and verified completed-service revenue (ETB · 24H)."
        action={
          <AuraButton
            variant="primary"
            size="sm"
            disabled={filteredAndSorted.length === 0}
            onClick={handleExportExcel}
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>{t('analyticsTable.exportExcel')}</span>
          </AuraButton>
        }
      />

      {isPreviewSource && !loading && (
        <SampleDataNotice text={t('analyticsTable.previewNotice')} />
      )}

      {/* Filters */}
      <GlassFilterPanel className="space-y-3">
        <div className="overflow-x-auto pb-1 no-scrollbar">
          <GlassSegmentedControl
            layoutId="admin-analytics-range"
            value={range}
            onChange={setRange}
            options={[
              { value: 'today', label: t('reports.ranges.today') },
              { value: 'yesterday', label: t('reports.ranges.yesterday') },
              { value: '7d', label: t('reports.ranges.7d') },
              { value: '30d', label: t('reports.ranges.30d') },
              { value: 'this_month', label: t('reports.ranges.this_month') },
              { value: 'last_month', label: t('reports.ranges.last_month') },
              { value: 'this_year', label: t('reports.ranges.this_year') },
              { value: 'custom', label: t('reports.ranges.custom') },
            ]}
          />
        </div>

        {range === 'custom' && (
          <div className="flex flex-wrap items-center gap-3">
            <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className={`${inputClassName} w-44`} />
            <span className="text-xs text-[#777B73]">→</span>
            <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className={`${inputClassName} w-44`} />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative">
            <Search className="h-4 w-4 text-[#777B73] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('analyticsTable.searchPlaceholder')}
              className={`${inputClassName} ps-10`}
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={inputClassName}>
            <option value="ALL">{t('calendar.allStatuses')}</option>
            {statusOptions.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
          <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className={inputClassName}>
            <option value="ALL">{t('analyticsTable.allSources')}</option>
            {sourceOptions.map((src) => (
              <option key={src} value={src}>{src}</option>
            ))}
          </select>
        </div>
      </GlassFilterPanel>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <GlassMetricCard label={t('analyticsTable.totalRecords')} value={summary.total} icon={BarChart3} />
        <GlassMetricCard label={t('statuses.Confirmed')} value={summary.confirmed} icon={CalendarCheck} />
        <GlassMetricCard label="Verified Proofs" value={summary.verifiedProofs} icon={FileCheck2} tone="positive" />
        <GlassMetricCard
          label="Completed Paid Revenue"
          value={formatEtbPrice(summary.completedVerifiedRevenueETB)}
          hint="Completed & verified only"
          icon={CreditCard}
          tone="positive"
        />
      </div>

      {/* Trend Chart */}
      <GlassSurface tone="solid" className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="font-serif text-xl text-[#203D2A]">Bookings & Guest Volume</h2>
          <span className="font-mono text-xs text-[#777B73] ltr-isolate">
            {bounds.start} → {bounds.end}
          </span>
        </div>
        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : byDay.length === 0 ? (
          <EmptyState
            title={t('adminDashboard.noLiveDataYet')}
            description={t('adminDashboard.noLiveBookingsDesc')}
          />
        ) : (
          <div className="h-56 w-full ltr-isolate">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={byDay}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E5DA" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#777B73' }} />
                <YAxis tick={{ fontSize: 11, fill: '#777B73' }} allowDecimals={false} />
                <Tooltip />
                <Area type="monotone" dataKey="bookings" stroke="#65A84F" fill="#65A84F" fillOpacity={0.22} />
                <Area type="monotone" dataKey="guests" stroke="#D5AA55" fill="#D5AA55" fillOpacity={0.26} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </GlassSurface>

      {/* Sortable Analytics Table */}
      <GlassSurface tone="solid" className="hidden md:block overflow-x-auto aura-scrollbar">
        <table className="w-full text-start text-sm min-w-[900px]">
          <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
            <tr>
              {columns.map((col) => (
                <th key={col.key} className={`px-4 py-3 ${col.align === 'end' ? 'text-end' : 'text-start'}`}>
                  <button
                    type="button"
                    onClick={() => toggleSort(col.key)}
                    className={`inline-flex items-center gap-1.5 hover:text-[#203D2A] transition-colors cursor-pointer ${
                      col.align === 'end' ? 'flex-row-reverse' : ''
                    }`}
                  >
                    <span>{col.label}</span>
                    {renderSortIcon(col.key)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E5DA]">
            {filteredAndSorted.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-xs text-[#777B73]">
                  {t('common.noResults', 'No matching bookings found.')}
                </td>
              </tr>
            ) : (
              filteredAndSorted.map((row) => (
                <tr key={row.id} className="hover:bg-[#F5F1E7]/45 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs tabular-nums ltr-isolate whitespace-nowrap">{row.date}</td>
                  <td className="px-4 py-3 font-mono text-xs ltr-isolate">{row.reference}</td>
                  <td className="px-4 py-3 text-xs font-medium text-[#292E29]">{row.customer}</td>
                  <td className="px-4 py-3 text-xs text-[#777B73] max-w-[220px] truncate">{row.service}</td>
                  <td className="px-4 py-3 font-mono text-xs text-end tabular-nums">{row.guests}</td>
                  <td className="px-4 py-3 font-mono text-xs text-[#777B73]">{row.source}</td>
                  <td className="px-4 py-3 text-xs font-medium text-[#203D2A]">{row.status}</td>
                  <td className="px-4 py-3 text-xs text-[#777B73]">{row.paymentStatus}</td>
                  <td className="px-4 py-3 font-mono text-xs text-end tabular-nums ltr-isolate whitespace-nowrap">
                    {row.amountETB !== null ? formatEtbPrice(row.amountETB) : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </GlassSurface>

      {/* Mobile Cards */}
      <div className="grid grid-cols-1 gap-3 md:hidden">
        {filteredAndSorted.map((row) => (
          <GlassSurface key={row.id} tone="solid" className="p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-semibold text-[#A8794F] ltr-isolate">{row.reference}</span>
              <span className="font-mono text-[#777B73] ltr-isolate">{row.date}</span>
            </div>
            <p className="font-medium text-sm text-[#203D2A]">{row.customer}</p>
            <p className="text-[#777B73]">{row.service} ({row.guests} guest{row.guests > 1 ? 's' : ''})</p>
            <div className="pt-2 border-t border-[#E8E5DA] flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[#777B73]">{row.source}</span>
              <span className="font-medium text-[#203D2A]">
                {row.status} · {row.paymentStatus}
              </span>
            </div>
          </GlassSurface>
        ))}
      </div>
    </div>
  );
};

export const AdminBookingsPage: React.FC = () => {
  const { bookings } = useAura();
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [drawerItem, setDrawerItem] = useState<BookingRecord | null>(null);

  const filtered = useMemo(() => {
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.bookingStatus !== statusFilter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          b.reference.toLowerCase().includes(q) ||
          b.customerName.toLowerCase().includes(q) ||
          b.serviceName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [bookings, query, statusFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('navigation.bookings')}
        subtitle="Central register of online, phone, and walk-in reservations."
      />
      <GlassFilterPanel className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-[#777B73] absolute start-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`${t('common.search')}...`}
            className={`${inputClassName} ps-10`}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | BookingStatus)}
          className={`${inputClassName} sm:w-52`}
        >
          <option value="all">{t('calendar.allStatuses')}</option>
          {(['Draft', 'Awaiting Deposit', 'Confirmed', 'Checked In', 'In Service', 'Completed', 'Cancelled'] as BookingStatus[]).map((s) => (
            <option key={s} value={s}>{t(`statuses.${s}`)}</option>
          ))}
        </select>
      </GlassFilterPanel>

      <GlassSurface tone="solid" className="hidden md:block overflow-x-auto aura-scrollbar">
        <table className="w-full text-start text-sm min-w-[880px]">
          <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
            <tr>
              <th className="px-4 py-3 text-start">{t('payments.reference')}</th>
              <th className="px-4 py-3 text-start">{t('forms.fullName')}</th>
              <th className="px-4 py-3 text-start">{t('forms.service')}</th>
              <th className="px-4 py-3 text-start">{t('forms.date')}</th>
              <th className="px-4 py-3 text-start">{t('payments.timestamp')}</th>
              <th className="px-4 py-3 text-start">{t('calWorkspace.assignedResource', 'Room / station')}</th>
              <th className="px-4 py-3 text-start">Source</th>
              <th className="px-4 py-3 text-start">{t('payments.booking')}</th>
              <th className="px-4 py-3 text-start">{t('navigation.payments')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E5DA]">
            {filtered.map((bk) => (
              <tr
                key={bk.id}
                onClick={() => setDrawerItem(bk)}
                className="hover:bg-[#F5F1E7]/50 cursor-pointer transition-colors"
              >
                <td className="px-4 py-3 font-mono text-xs ltr-isolate text-start">{bk.reference}</td>
                <td className="px-4 py-3 font-medium text-[#292E29]">{bk.customerName}</td>
                <td className="px-4 py-3">{bk.serviceName}</td>
                <td className="px-4 py-3 text-xs ltr-isolate text-start">{bk.date}</td>
                <td className="px-4 py-3 font-mono text-xs tabular-nums ltr-isolate text-start">{bk.startTime}</td>
                <td className="px-4 py-3 text-xs">{bk.capacityUnitLabel || bk.resourceName}</td>
                <td className="px-4 py-3 font-mono text-xs text-[#777B73]">{bk.source}</td>
                <td className="px-4 py-3"><BookingStatusBadge status={bk.bookingStatus} /></td>
                <td className="px-4 py-3"><PaymentStatusBadge status={bk.paymentStatus} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </GlassSurface>

      <div className="space-y-3 md:hidden">
        {filtered.map((bk) => (
          <GlassSurface
            key={bk.id}
            tone="solid"
            className="p-4 space-y-2 text-xs cursor-pointer"
            onClick={() => setDrawerItem(bk)}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-semibold text-[#A8794F] ltr-isolate">{bk.reference}</span>
              <span className="font-mono text-[#777B73] ltr-isolate tabular-nums">
                {bk.date} · {bk.startTime}
              </span>
            </div>
            <p className="font-semibold text-sm text-[#203D2A]">{bk.customerName}</p>
            <p className="text-[#4C5149]">{bk.serviceName}</p>
            <div className="pt-2 border-t border-[#E8E5DA] flex flex-wrap items-center gap-2">
              <BookingStatusBadge status={bk.bookingStatus} />
              <PaymentStatusBadge status={bk.paymentStatus} />
              <span className="ms-auto font-mono text-[10px] text-[#777B73]">{bk.source}</span>
            </div>
          </GlassSurface>
        ))}
      </div>

      <Modal
        open={Boolean(drawerItem)}
        onClose={() => setDrawerItem(null)}
        title={drawerItem?.reference ?? ''}
        subtitle={t('admin.sampleTag')}
      >
        {drawerItem && (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-[#777B73]">{t('forms.fullName')}</span>
              <span className="font-medium text-[#292E29]">{drawerItem.customerName}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#777B73]">{t('forms.service')}</span>
              <span>{drawerItem.serviceName}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#777B73]">{t('forms.date')}</span>
              <span className="ltr-isolate">{formatEditorialDate(drawerItem.date)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#777B73]">{t('payments.timestamp')}</span>
              <span className="font-mono tabular-nums ltr-isolate">{formatTimeRange24(drawerItem.startTime, drawerItem.endTime)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#777B73]">{t('services.assignedSpace')}</span>
              <span>{drawerItem.resourceName}</span>
            </div>
            <div className="flex items-center gap-2 pt-3 border-t border-[#E8E5DA]">
              <BookingStatusBadge status={drawerItem.bookingStatus} />
              <PaymentStatusBadge status={drawerItem.paymentStatus} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export const AdminCalendarPage: React.FC = () => {
  const { bookings } = useAura();
  const { t } = useTranslation();
  return (
    <div className="space-y-5">
      <PageHeader
        title={t('navigation.calendar')}
        subtitle="Business-wide scheduling view using strict 24-hour labels."
      />
      <SampleDataNotice text={t('common.sampleNotice')} />
      <ScheduleCalendar bookings={bookings} title={t('navigation.bookings')} />
    </div>
  );
};

export const AdminCustomersPage: React.FC = () => {
  const { customers, vipTiers, assignCustomerVipTier } = useAura();
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('navigation.customers')}
        subtitle="Guest directory with automatic and manual VIP membership tiers."
        action={
          <Link
            to="/admin/vip"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#203D2A] hover:bg-[#315B36] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
          >
            <Crown className="h-3.5 w-3.5 text-[#F7E39B]" />
            Manage VIP Tiers
          </Link>
        }
      />
      <SampleDataNotice text={t('common.sampleNotice')} />
      <GlassSurface tone="solid" className="overflow-x-auto aura-scrollbar">
        <table className="w-full text-start text-sm min-w-[760px]">
          <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
            <tr>
              <th className="px-4 py-3 text-start">{t('forms.fullName')}</th>
              <th className="px-4 py-3 text-start">{t('forms.phone')}</th>
              <th className="px-4 py-3 text-start">{t('navigation.bookings')}</th>
              <th className="px-4 py-3 text-start">VIP Tier</th>
              <th className="px-4 py-3 text-start">{t('forms.date')}</th>
              <th className="px-4 py-3 text-end">Assign</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E5DA]">
            {customers.map((c) => {
              const vip = resolveCustomerVipTier(c, vipTiers);
              return (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-medium text-[#292E29]">{c.fullName}</td>
                  <td className="px-4 py-3 font-mono text-xs ltr-isolate text-start">{c.phone}</td>
                  <td className="px-4 py-3 font-mono tabular-nums">{c.totalBookings}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${getVipBadgeClasses(vip.tier.id)}`}>
                      {vip.tier.name}
                      {vip.hasDiscount ? ` · ${vip.tier.discountPercent}% off` : ''}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs ltr-isolate text-start">{c.lastVisit}</td>
                  <td className="px-4 py-3 text-end">
                    <select
                      value={c.vipTierOverride ?? 'auto'}
                      onChange={(e) => {
                        const val = e.target.value;
                        assignCustomerVipTier(
                          c.id,
                          val === 'auto' ? null : (val as VipTierId)
                        );
                      }}
                      aria-label={`Set VIP tier for ${c.fullName}`}
                      className="rounded-lg border border-[#E8E5DA] bg-[#FCFBF7] px-2 py-1 text-xs font-medium text-[#203D2A]"
                    >
                      <option value="auto">Auto</option>
                      {vipTiers
                        .filter((tier) => tier.active)
                        .map((tier) => (
                          <option key={tier.id} value={tier.id}>
                            {tier.name}
                          </option>
                        ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </GlassSurface>
    </div>
  );
};

export const AdminReportsPage: React.FC = () => {
  const { paymentProofs, pushToast } = useAura();
  const { authReady, isAuthenticated, effectiveRole } = useAuth();
  const { t } = useTranslation();

  const [range, setRange] = useState<DateRangeKey>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [bookings, setBookings] = useState<FirestoreBookingDoc[]>([]);
  const [resources, setResources] = useState<SpaResource[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authReady) return;
    if (!isAuthenticated || !effectiveRole) {
      setBookings([]);
      setResources([]);
      setLoading(false);
      return;
    }

    const isReceptionOrAbove =
      effectiveRole === 'SUPER_ADMIN' ||
      effectiveRole === 'MANAGER' ||
      effectiveRole === 'RECEPTIONIST' ||
      effectiveRole === 'ACCOUNTANT';

    let active = true;
    setLoading(true);
    void Promise.allSettled([
      isReceptionOrAbove ? fetchRecentBookingsForStaff(200) : Promise.resolve([]),
      fetchResourcesList(50),
    ])
      .then(([bRes, rRes]) => {
        if (!active) return;
        if (bRes.status === 'fulfilled') setBookings(bRes.value);
        if (rRes.status === 'fulfilled') setResources(rRes.value);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, isAuthenticated, effectiveRole]);

  const bounds = useMemo(
    () => getDateBoundsIso(range, customStart, customEnd),
    [range, customStart, customEnd]
  );

  const filteredBookings = useMemo(
    () => bookings.filter((b) => inIsoRange(b.bookingDate, bounds.start, bounds.end)),
    [bookings, bounds]
  );

  const pendingProofs = paymentProofs.filter(
    (p) => p.status === 'Proof received' || p.status === 'Under review' || p.status === 'New proof requested'
  ).length;
  const verifiedProofsTotal = paymentProofs
    .filter((p) => p.status === 'Verified')
    .reduce((sum, p) => sum + (p.verifiedAmountETB ?? 0), 0);
  const completedPaidETB = filteredBookings
    .filter((b) => b.bookingStatus.toUpperCase() === 'COMPLETED' && b.paymentStatus.toUpperCase() === 'PAID')
    .reduce((sum, b) => sum + (b.amountPaidETB ?? 0), 0);

  const reportCards = [
    {
      id: 'bookings',
      title: t('reports.categories.bookings'),
      desc: t('reports.descriptions.bookings'),
      count: `${filteredBookings.length}`,
      canExport: filteredBookings.length > 0,
      onExport: () => {
        downloadCsv(
          `babs-bookings-${bounds.start}_${bounds.end}.csv`,
          ['Reference', 'Date', 'Start (24h)', 'End (24h)', 'Customer', 'Source', 'Booking Status', 'Payment Status', 'Paid ETB', 'Balance ETB'],
          filteredBookings.map((b) => [
            b.bookingReference,
            b.bookingDate,
            b.startTime,
            b.endTime,
            b.customerNameSnapshot ?? '',
            b.bookingSource,
            b.bookingStatus,
            b.paymentStatus,
            b.amountPaidETB ?? '',
            b.remainingBalanceETB ?? '',
          ])
        );
        pushToast(t('reports.exportedTitle'), `babs-bookings-${bounds.start}_${bounds.end}.csv`, 'success');
      },
    },
    {
      id: 'services',
      title: t('reports.categories.services'),
      desc: t('reports.descriptions.services'),
      count: `${new Set(filteredBookings.flatMap((b) => b.serviceNameSnapshots ?? [])).size}`,
      canExport: filteredBookings.length > 0,
      onExport: () => {
        const counts = new Map<string, number>();
        for (const b of filteredBookings) {
          for (const s of b.serviceNameSnapshots ?? []) {
            counts.set(s, (counts.get(s) ?? 0) + 1);
          }
        }
        downloadCsv(
          `babs-services-${bounds.start}_${bounds.end}.csv`,
          ['Service', 'Booking Count'],
          Array.from(counts.entries())
        );
        pushToast(t('reports.exportedTitle'), `babs-services-${bounds.start}_${bounds.end}.csv`, 'success');
      },
    },
    {
      id: 'payment_proofs',
      title: 'Payment Proofs Audit',
      desc: 'Manual transfer screenshots reviewed with staff name, role, and timestamp.',
      count: `${paymentProofs.length}`,
      canExport: paymentProofs.length > 0,
      onExport: () => {
        downloadCsv(
          `babs-payment-proofs-${bounds.start}_${bounds.end}.csv`,
          ['Proof ID', 'Booking Ref', 'Customer', 'Method', 'TxRef', 'Claimed ETB', 'Verified ETB', 'Status', 'Uploaded By', 'Reviewed By', 'Reviewed At'],
          paymentProofs.map((p) => [
            p.id,
            p.bookingReference,
            p.customerName,
            p.paymentMethodName,
            p.transactionReference,
            p.amountClaimedETB ?? '',
            p.verifiedAmountETB ?? '',
            p.status,
            p.uploadedBy,
            p.reviewedBy ?? '',
            p.reviewedAt ?? '',
          ])
        );
        pushToast(t('reports.exportedTitle'), `babs-payment-proofs-${bounds.start}_${bounds.end}.csv`, 'success');
      },
    },
    {
      id: 'payments',
      title: t('reports.categories.payments'),
      desc: 'Verified booking deposits and completed service payments only.',
      count: formatEtbPrice(completedPaidETB),
      canExport: filteredBookings.length > 0,
      onExport: () => {
        downloadCsv(
          `babs-payments-${bounds.start}_${bounds.end}.csv`,
          ['Reference', 'Date', 'Booking Status', 'Payment Status', 'Verified Paid ETB'],
          filteredBookings.map((b) => [
            b.bookingReference,
            b.bookingDate,
            b.bookingStatus,
            b.paymentStatus,
            b.amountPaidETB ?? 0,
          ])
        );
        pushToast(t('reports.exportedTitle'), `babs-payments-${bounds.start}_${bounds.end}.csv`, 'success');
      },
    },
    {
      id: 'resources',
      title: t('reports.categories.resources'),
      desc: resources.some((r) => typeof r.capacity === 'number')
        ? t('reports.descriptions.resources')
        : t('adminDashboard.resourceCapacityUnconfigured'),
      count: `${resources.length}`,
      canExport: false,
      onExport: () => {},
    },
    {
      id: 'staff',
      title: t('reports.categories.staff'),
      desc: t('reports.descriptions.staff'),
      count: `${new Set(filteredBookings.flatMap((b) => b.assignedStaffUids ?? [])).size}`,
      canExport: false,
      onExport: () => {},
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('navigation.reports')}
        subtitle="Bab's Dreams spa operational reports. Pending or proof-received amounts are never counted as revenue."
      />

      {/* Financial Integrity Separation */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <GlassMetricCard
          label="Completed Paid Revenue"
          value={formatEtbPrice(completedPaidETB)}
          hint="Completed services only"
          icon={CheckCircle2}
          tone="positive"
        />
        <GlassMetricCard
          label="Verified Proof Total"
          value={formatEtbPrice(verifiedProofsTotal)}
          hint="Manually verified deposits"
          icon={FileCheck2}
        />
        <GlassMetricCard
          label="Proofs Awaiting Review"
          value={pendingProofs}
          hint="Not counted as revenue"
          icon={Clock}
          tone={pendingProofs > 0 ? 'warning' : 'neutral'}
        />
      </div>

      {/* Date Ranges */}
      <GlassFilterPanel className="space-y-3">
        <div className="overflow-x-auto no-scrollbar">
          <GlassSegmentedControl
            layoutId="admin-reports-range"
            value={range}
            onChange={setRange}
            options={[
              { value: 'today', label: t('reports.ranges.today') },
              { value: 'yesterday', label: t('reports.ranges.yesterday') },
              { value: '7d', label: t('reports.ranges.7d') },
              { value: '30d', label: t('reports.ranges.30d') },
              { value: 'this_month', label: t('reports.ranges.this_month') },
              { value: 'last_month', label: t('reports.ranges.last_month') },
              { value: 'this_year', label: t('reports.ranges.this_year') },
              { value: 'custom', label: t('reports.ranges.custom') },
            ]}
          />
        </div>
        {range === 'custom' && (
          <div className="flex flex-wrap items-center gap-3">
            <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className={`${inputClassName} w-44`} />
            <span className="text-xs text-[#777B73]">→</span>
            <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className={`${inputClassName} w-44`} />
          </div>
        )}
        <p className="text-[11px] font-mono text-[#777B73] ltr-isolate">
          {bounds.start} → {bounds.end} · Africa/Addis_Ababa (24H)
        </p>
      </GlassFilterPanel>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {reportCards.map((r) => (
            <GlassSurface key={r.id} tone="solid" className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#A8794F]">{r.title}</p>
                <p className="num-display text-2xl font-semibold text-[#203D2A] ltr-isolate">{r.count}</p>
                <p className="text-xs text-[#777B73] leading-relaxed">{r.desc}</p>
              </div>
              {r.canExport ? (
                <AuraButton variant="secondary" size="sm" onClick={r.onExport}>
                  <Download className="h-3.5 w-3.5" />
                  <span>{t('reports.exportCsv')}</span>
                </AuraButton>
              ) : (
                <span className="text-[11px] text-[#777B73] italic">{t('reports.exportUnavailable')}</span>
              )}
            </GlassSurface>
          ))}
        </div>
      )}
    </div>
  );
};
