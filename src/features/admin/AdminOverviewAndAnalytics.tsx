import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import {
  Area,
  AreaChart,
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
  Calendar,
  CalendarCheck,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  PackageOpen,
  Receipt,
  Search,
  ShoppingBag,
  Store,
} from 'lucide-react';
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
import {
  fetchAllOrdersAdmin,
  fetchAllProductsAdmin,
} from '@/src/services/shop/shopRepository';
import {
  computeShopReportMetrics,
  formatEtbPrice,
  getStockHealth,
} from '@/src/services/shop/shopValidation';
import { fetchResourcesList } from '@/src/services/firestore/catalogRepository';
import { fetchRecentBookingsForStaff, type FirestoreBookingDoc } from '@/src/services/bookings/bookingRepository';
import type { OrderRecord, ProductRecord } from '@/src/services/shop/types';
import {
  formatAddisDateIso,
  formatAddisTime24,
  formatEditorialDate,
  formatTimeRange24,
} from '@/src/utils/timeFormat';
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
  const { bookings: sampleBookings } = useAura();
  const { authReady, isAuthenticated, identity, effectiveRole, can } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [liveProducts, setLiveProducts] = useState<ProductRecord[]>([]);
  const [liveOrders, setLiveOrders] = useState<OrderRecord[]>([]);
  const [liveBookings, setLiveBookings] = useState<FirestoreBookingDoc[]>([]);
  const [loadingLive, setLoadingLive] = useState(true);

  const todayIso = useMemo(() => formatAddisDateIso(new Date()), []);
  const nowTime = useMemo(() => formatAddisTime24(new Date()), []);

  useEffect(() => {
    if (!authReady) return;
    if (!isAuthenticated || !effectiveRole) {
      setLiveProducts([]);
      setLiveOrders([]);
      setLiveBookings([]);
      setLoadingLive(false);
      return;
    }

    const isReceptionOrAbove =
      effectiveRole === 'SUPER_ADMIN' ||
      effectiveRole === 'MANAGER' ||
      effectiveRole === 'RECEPTIONIST' ||
      effectiveRole === 'ACCOUNTANT';
    const allowReadProducts =
      effectiveRole === 'SUPER_ADMIN' || can('manage_products') || can('manage_inventory');
    const allowReadOrders =
      effectiveRole === 'SUPER_ADMIN' || can('view_orders') || can('manage_orders');

    let active = true;
    setLoadingLive(true);
    void Promise.allSettled([
      allowReadProducts ? fetchAllProductsAdmin(120) : Promise.resolve([]),
      allowReadOrders ? fetchAllOrdersAdmin(80) : Promise.resolve([]),
      isReceptionOrAbove ? fetchRecentBookingsForStaff(80) : Promise.resolve([]),
    ])
      .then(([prodRes, ordRes, bkRes]) => {
        if (!active) return;
        if (prodRes.status === 'fulfilled') setLiveProducts(prodRes.value);
        if (ordRes.status === 'fulfilled') setLiveOrders(ordRes.value);
        if (bkRes.status === 'fulfilled') setLiveBookings(bkRes.value);
      })
      .finally(() => {
        if (active) setLoadingLive(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, isAuthenticated, effectiveRole, can]);

  const useLiveBookings = isAuthenticated && liveBookings.length > 0;

  const todaysBookingsCount = useLiveBookings
    ? liveBookings.filter((b) => b.bookingDate === todayIso).length
    : sampleBookings.filter((b) => b.date === todayIso).length;

  const confirmedCount = useLiveBookings
    ? liveBookings.filter((b) => b.bookingStatus.toUpperCase() === 'CONFIRMED').length
    : sampleBookings.filter((b) => b.bookingStatus === 'Confirmed').length;

  const lowStockCount = useMemo(() => {
    return liveProducts.filter((p) => {
      const h = getStockHealth(p);
      return h === 'LOW_STOCK' || h === 'OUT_OF_STOCK';
    }).length;
  }, [liveProducts]);

  const recentRows = useMemo(() => {
    const items: Array<{
      id: string;
      type: 'Booking' | 'Order';
      reference: string;
      customer: string;
      date: string;
      status: string;
    }> = [];

    if (useLiveBookings) {
      for (const b of liveBookings.slice(0, 5)) {
        items.push({
          id: `bk-${b.id}`,
          type: 'Booking',
          reference: b.bookingReference,
          customer: b.customerNameSnapshot || '—',
          date: `${b.bookingDate} ${b.startTime}`,
          status: b.bookingStatus,
        });
      }
    } else {
      for (const b of sampleBookings.slice(0, 5)) {
        items.push({
          id: `sbk-${b.id}`,
          type: 'Booking',
          reference: b.reference,
          customer: b.customerName,
          date: `${b.date} ${b.startTime}`,
          status: b.bookingStatus,
        });
      }
    }

    for (const o of liveOrders.slice(0, 5)) {
      items.push({
        id: `ord-${o.id}`,
        type: 'Order',
        reference: o.orderNumber,
        customer: o.customerSnapshot.fullName || '—',
        date: o.createdAt,
        status: o.orderStatus,
      });
    }

    return items.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  }, [useLiveBookings, liveBookings, sampleBookings, liveOrders]);

  const greetingName =
    isAuthenticated && identity ? identity.firstName || identity.displayName : t('admin.title');

  return (
    <div className="space-y-6">
      {/* Simple Clean Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-mono text-[#A8794F] ltr-isolate">
            {todayIso} · {nowTime} (Africa/Addis_Ababa)
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#203D2A]">
            {t('adminDashboard.welcomeHeading', { name: greetingName })}
          </h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link to="/admin/shop">
            <AuraButton variant="primary" size="sm">
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>{t('navigation.shopManagement')}</span>
            </AuraButton>
          </Link>
          <Link to="/admin/bookings">
            <AuraButton variant="secondary" size="sm">
              <Calendar className="h-3.5 w-3.5" />
              <span>{t('navigation.bookings')}</span>
            </AuraButton>
          </Link>
        </div>
      </div>

      {/* Single Row of 4 Calm KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <GlassMetricCard
          label={t('adminDashboard.kpiTodaysBookings')}
          value={todaysBookingsCount}
          icon={Calendar}
          onClick={() => navigate('/admin/bookings')}
        />
        <GlassMetricCard
          label={t('adminDashboard.kpiConfirmedBookings')}
          value={confirmedCount}
          icon={CalendarCheck}
          tone="positive"
          onClick={() => navigate('/admin/bookings')}
        />
        <GlassMetricCard
          label={t('adminDashboard.kpiShopOrders')}
          value={liveOrders.length}
          icon={Store}
          onClick={() => navigate('/admin/orders')}
        />
        <GlassMetricCard
          label={t('adminDashboard.kpiLowStock')}
          value={lowStockCount}
          icon={PackageOpen}
          tone={lowStockCount > 0 ? 'warning' : 'neutral'}
          onClick={() => navigate('/admin/shop')}
        />
      </div>

      {/* Compact Quick Links */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { to: '/admin/bookings', label: t('navigation.bookings'), icon: Calendar },
          { to: '/admin/shop', label: t('navigation.shopManagement'), icon: ShoppingBag },
          { to: '/admin/orders', label: t('navigation.orders'), icon: Store },
          { to: '/admin/analytics', label: t('navigation.analytics'), icon: BarChart3 },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="glass-light rounded-2xl px-4 py-3.5 flex items-center justify-between gap-2 text-xs font-medium text-[#203D2A] hover:bg-white/90 transition-colors"
            >
              <span className="inline-flex items-center gap-2 min-w-0 truncate">
                <Icon className="h-4 w-4 text-[#65A84F] shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#777B73] rtl:rotate-180 shrink-0" />
            </Link>
          );
        })}
      </div>

      {/* Single Clean Recent Activity Table */}
      <GlassSurface tone="solid" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8E5DA] flex items-center justify-between gap-3">
          <h2 className="font-serif text-xl text-[#203D2A]">{t('adminDashboard.recentActivityTitle')}</h2>
          <Link to="/admin/analytics" className="text-xs font-medium text-[#315B36] hover:underline">
            {t('adminDashboard.viewAllAnalytics')}
          </Link>
        </div>
        {loadingLive ? (
          <div className="p-5">
            <LoadingSkeleton rows={3} />
          </div>
        ) : recentRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#777B73]">
            {t('adminDashboard.noLiveDataYet')}
          </div>
        ) : (
          <div className="overflow-x-auto aura-scrollbar">
            <table className="w-full text-start text-sm min-w-[560px]">
              <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
                <tr>
                  <th className="px-5 py-2.5 text-start">{t('analyticsTable.type')}</th>
                  <th className="px-5 py-2.5 text-start">{t('payments.reference')}</th>
                  <th className="px-5 py-2.5 text-start">{t('forms.fullName')}</th>
                  <th className="px-5 py-2.5 text-start">{t('forms.date')}</th>
                  <th className="px-5 py-2.5 text-start">{t('payments.status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E5DA]">
                {recentRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F5F1E7]/40 transition-colors">
                    <td className="px-5 py-3 text-xs font-medium text-[#A8794F]">{row.type}</td>
                    <td className="px-5 py-3 font-mono text-xs ltr-isolate text-start">{row.reference}</td>
                    <td className="px-5 py-3 text-xs text-[#292E29]">{row.customer}</td>
                    <td className="px-5 py-3 font-mono text-xs tabular-nums ltr-isolate text-start text-[#777B73]">
                      {row.date}
                    </td>
                    <td className="px-5 py-3 text-xs font-medium text-[#203D2A]">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassSurface>
    </div>
  );
};

interface AnalyticsRow {
  id: string;
  date: string;
  type: 'BOOKING' | 'ORDER';
  reference: string;
  customer: string;
  item: string;
  source: string;
  status: string;
  paymentStatus: string;
  amountETB: number | null;
}

type AnalyticsSortKey =
  | 'date'
  | 'type'
  | 'reference'
  | 'customer'
  | 'item'
  | 'source'
  | 'status'
  | 'paymentStatus'
  | 'amountETB';

export const AdminAnalyticsPage: React.FC = () => {
  const { bookings: sampleBookings, pushToast } = useAura();
  const { t } = useTranslation();
  const { authReady, isAuthenticated, effectiveRole, can } = useAuth();

  const [range, setRange] = useState<DateRangeKey>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'BOOKING' | 'ORDER'>('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<AnalyticsSortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [bookings, setBookings] = useState<FirestoreBookingDoc[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authReady) return;
    if (!isAuthenticated || !effectiveRole) {
      setOrders([]);
      setBookings([]);
      setLoading(false);
      return;
    }

    const isReceptionOrAbove =
      effectiveRole === 'SUPER_ADMIN' ||
      effectiveRole === 'MANAGER' ||
      effectiveRole === 'RECEPTIONIST' ||
      effectiveRole === 'ACCOUNTANT';
    const allowReadOrders =
      effectiveRole === 'SUPER_ADMIN' || can('view_orders') || can('manage_orders');

    let active = true;
    setLoading(true);
    void Promise.allSettled([
      allowReadOrders ? fetchAllOrdersAdmin(200) : Promise.resolve([]),
      isReceptionOrAbove ? fetchRecentBookingsForStaff(200) : Promise.resolve([]),
    ])
      .then(([oRes, bRes]) => {
        if (!active) return;
        if (oRes.status === 'fulfilled') setOrders(oRes.value);
        if (bRes.status === 'fulfilled') setBookings(bRes.value);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, isAuthenticated, effectiveRole, can]);

  const bounds = useMemo(
    () => getDateBoundsIso(range, customStart, customEnd),
    [range, customStart, customEnd]
  );

  const isPreviewSource = !isAuthenticated || (bookings.length === 0 && orders.length === 0);

  const allRows = useMemo<AnalyticsRow[]>(() => {
    const rows: AnalyticsRow[] = [];

    if (bookings.length > 0) {
      for (const b of bookings) {
        rows.push({
          id: `bk-${b.id}`,
          date: `${b.bookingDate} ${b.startTime}`,
          type: 'BOOKING',
          reference: b.bookingReference,
          customer: b.customerNameSnapshot || '—',
          item: (b.serviceNameSnapshots ?? []).filter(Boolean).join(', ') || '—',
          source: b.bookingSource || 'ONLINE',
          status: b.bookingStatus,
          paymentStatus: b.paymentStatus,
          amountETB: typeof b.amountPaidETB === 'number' ? b.amountPaidETB : null,
        });
      }
    } else if (!isAuthenticated) {
      for (const b of sampleBookings) {
        rows.push({
          id: `sbk-${b.id}`,
          date: `${b.date} ${b.startTime}`,
          type: 'BOOKING',
          reference: b.reference,
          customer: b.customerName,
          item: b.serviceName,
          source: b.source,
          status: b.bookingStatus,
          paymentStatus: b.paymentStatus,
          amountETB: null,
        });
      }
    }

    for (const o of orders) {
      rows.push({
        id: `ord-${o.id}`,
        date: o.createdAt,
        type: 'ORDER',
        reference: o.orderNumber,
        customer: o.customerSnapshot.fullName || '—',
        item: o.itemsSnapshot.map((i) => `${i.name} ×${i.quantity}`).join(', ') || '—',
        source: 'SHOP',
        status: o.orderStatus,
        paymentStatus: o.paymentStatus,
        amountETB: o.totalETB,
      });
    }

    return rows;
  }, [bookings, orders, isAuthenticated, sampleBookings]);

  const statusOptions = useMemo(() => {
    return Array.from(new Set(allRows.map((r) => r.status))).sort();
  }, [allRows]);

  const sourceOptions = useMemo(() => {
    return Array.from(new Set(allRows.map((r) => r.source))).sort();
  }, [allRows]);

  const filteredAndSorted = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = allRows.filter((r) => {
      if (!inIsoRange(r.date, bounds.start, bounds.end)) return false;
      if (typeFilter !== 'ALL' && r.type !== typeFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (sourceFilter !== 'ALL' && r.source !== sourceFilter) return false;
      if (!term) return true;
      return (
        r.reference.toLowerCase().includes(term) ||
        r.customer.toLowerCase().includes(term) ||
        r.item.toLowerCase().includes(term) ||
        r.status.toLowerCase().includes(term)
      );
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortKey === 'amountETB') {
        return ((a.amountETB ?? -1) - (b.amountETB ?? -1)) * mult;
      }
      return String(a[sortKey] ?? '').localeCompare(String(b[sortKey] ?? '')) * mult;
    });
  }, [allRows, bounds, typeFilter, statusFilter, sourceFilter, search, sortKey, sortDir]);

  const summary = useMemo(() => {
    const bookingCount = filteredAndSorted.filter((r) => r.type === 'BOOKING').length;
    const orderCount = filteredAndSorted.filter((r) => r.type === 'ORDER').length;
    const verifiedPaidETB = filteredAndSorted
      .filter((r) => r.paymentStatus.toUpperCase() === 'PAID')
      .reduce((sum, r) => sum + (r.amountETB ?? 0), 0);
    return { total: filteredAndSorted.length, bookingCount, orderCount, verifiedPaidETB };
  }, [filteredAndSorted]);

  const byDay = useMemo(() => {
    const map = new Map<string, { label: string; bookings: number; orders: number }>();
    for (const r of filteredAndSorted) {
      const k = r.date.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
      const cur = map.get(k) ?? { label: k.slice(5), bookings: 0, orders: 0 };
      if (r.type === 'BOOKING') cur.bookings += 1;
      else cur.orders += 1;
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
      setSortDir(key === 'date' || key === 'amountETB' ? 'desc' : 'asc');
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
      Type: r.type,
      Reference: r.reference,
      Customer: r.customer,
      'Service / Product': r.item,
      Source: r.source,
      Status: r.status,
      'Payment Status': r.paymentStatus,
      'Amount (ETB)': r.amountETB ?? '',
    }));

    const summaryRows = [
      { Metric: 'Report Range Start', Value: bounds.start },
      { Metric: 'Report Range End', Value: bounds.end },
      { Metric: 'Timezone', Value: 'Africa/Addis_Ababa (24H)' },
      { Metric: 'Type Filter', Value: typeFilter },
      { Metric: 'Status Filter', Value: statusFilter },
      { Metric: 'Source Filter', Value: sourceFilter },
      { Metric: 'Search Filter', Value: search.trim() || 'None' },
      { Metric: 'Total Records', Value: summary.total },
      { Metric: 'Bookings', Value: summary.bookingCount },
      { Metric: 'Shop Orders', Value: summary.orderCount },
      { Metric: 'Verified PAID Total (ETB)', Value: summary.verifiedPaidETB },
      { Metric: 'Data Source', Value: isPreviewSource ? 'Sample Preview' : 'Live Firestore' },
      { Metric: 'Exported At (24h)', Value: `${formatAddisDateIso(new Date())} ${formatAddisTime24(new Date())}` },
    ];

    const wb = XLSX.utils.book_new();
    const wsData = XLSX.utils.json_to_sheet(dataRows);
    wsData['!cols'] = [
      { wch: 18 },
      { wch: 10 },
      { wch: 18 },
      { wch: 22 },
      { wch: 30 },
      { wch: 12 },
      { wch: 18 },
      { wch: 16 },
      { wch: 14 },
    ];
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    wsSummary['!cols'] = [{ wch: 28 }, { wch: 32 }];

    XLSX.utils.book_append_sheet(wb, wsData, 'Analytics');
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

    const filename = `aura-analytics-${bounds.start}_${bounds.end}.xlsx`;
    XLSX.writeFile(wb, filename);
    pushToast(t('analyticsTable.exportedExcelTitle'), `${filteredAndSorted.length} rows → ${filename}`, 'success');
  };

  const columns: Array<{ key: AnalyticsSortKey; label: string; align?: 'start' | 'end' }> = [
    { key: 'date', label: t('forms.date') },
    { key: 'type', label: t('analyticsTable.type') },
    { key: 'reference', label: t('payments.reference') },
    { key: 'customer', label: t('forms.fullName') },
    { key: 'item', label: t('analyticsTable.item') },
    { key: 'source', label: t('analyticsTable.source') },
    { key: 'status', label: t('payments.status') },
    { key: 'paymentStatus', label: t('navigation.payments') },
    { key: 'amountETB', label: t('analyticsTable.amountETB'), align: 'end' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('navigation.analytics')}
        subtitle={t('adminDashboard.analyticsSubtitle')}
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
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className={`${inputClassName} w-44`}
            />
            <span className="text-xs text-[#777B73]">→</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className={`${inputClassName} w-44`}
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="h-4 w-4 text-[#777B73] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('analyticsTable.searchPlaceholder')}
              className={`${inputClassName} ps-10`}
              aria-label={t('analyticsTable.searchPlaceholder')}
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'ALL' | 'BOOKING' | 'ORDER')}
            className={inputClassName}
            aria-label={t('analyticsTable.type')}
          >
            <option value="ALL">{t('analyticsTable.allTypes')}</option>
            <option value="BOOKING">{t('navigation.bookings')}</option>
            <option value="ORDER">{t('navigation.orders')}</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={inputClassName}
            aria-label={t('payments.status')}
          >
            <option value="ALL">{t('calendar.allStatuses')}</option>
            {statusOptions.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className={inputClassName}
            aria-label={t('analyticsTable.source')}
          >
            <option value="ALL">{t('analyticsTable.allSources')}</option>
            {sourceOptions.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>
        </div>
      </GlassFilterPanel>

      {/* Filtered Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <GlassMetricCard label={t('analyticsTable.totalRecords')} value={summary.total} icon={BarChart3} />
        <GlassMetricCard label={t('navigation.bookings')} value={summary.bookingCount} icon={Calendar} />
        <GlassMetricCard label={t('navigation.orders')} value={summary.orderCount} icon={Store} />
        <GlassMetricCard
          label={t('adminDashboard.kpiPaymentsCollected')}
          value={formatEtbPrice(summary.verifiedPaidETB)}
          hint={t('adminDashboard.paidOnlyHint')}
          icon={CreditCard}
          tone="positive"
        />
      </div>

      {/* Single Clean Trend Chart */}
      <GlassSurface tone="solid" className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="font-serif text-xl text-[#203D2A]">{t('adminDashboard.activityTrendTitle')}</h2>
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
                <Area type="monotone" dataKey="orders" stroke="#D5AA55" fill="#D5AA55" fillOpacity={0.26} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </GlassSurface>

      {/* Sortable Analytics Table (Desktop) */}
      <GlassSurface tone="solid" className="hidden md:block overflow-x-auto aura-scrollbar">
        <table className="w-full text-start text-sm min-w-[920px]">
          <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-3 ${col.align === 'end' ? 'text-end' : 'text-start'}`}
                >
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
                  {t('shop.noMatchesTitle')}
                </td>
              </tr>
            ) : (
              filteredAndSorted.map((row) => (
                <tr key={row.id} className="hover:bg-[#F5F1E7]/45 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs tabular-nums ltr-isolate whitespace-nowrap">
                    {row.date}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-[#A8794F]">
                    {row.type === 'BOOKING' ? t('analyticsTable.typeBooking') : t('analyticsTable.typeOrder')}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs ltr-isolate">{row.reference}</td>
                  <td className="px-4 py-3 text-xs font-medium text-[#292E29]">{row.customer}</td>
                  <td className="px-4 py-3 text-xs text-[#777B73] max-w-[220px] truncate">{row.item}</td>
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

      {/* Mobile Card Stack (no horizontal scroll) */}
      <div className="grid grid-cols-1 gap-3 md:hidden">
        {filteredAndSorted.map((row) => (
          <GlassSurface key={row.id} tone="solid" className="p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#A8794F]">
                {row.type === 'BOOKING' ? t('analyticsTable.typeBooking') : t('analyticsTable.typeOrder')}
              </span>
              <span className="font-mono text-[#777B73] ltr-isolate">{row.date}</span>
            </div>
            <p className="font-medium text-sm text-[#203D2A]">{row.customer}</p>
            <p className="text-[#777B73]">{row.item}</p>
            <div className="pt-2 border-t border-[#E8E5DA] flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono ltr-isolate">{row.reference}</span>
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

      <GlassSurface tone="solid" className="overflow-x-auto aura-scrollbar">
        <table className="w-full text-start text-sm min-w-[880px]">
          <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
            <tr>
              <th className="px-4 py-3 text-start">{t('payments.reference')}</th>
              <th className="px-4 py-3 text-start">{t('forms.fullName')}</th>
              <th className="px-4 py-3 text-start">{t('forms.service')}</th>
              <th className="px-4 py-3 text-start">{t('forms.date')}</th>
              <th className="px-4 py-3 text-start">{t('payments.timestamp')}</th>
              <th className="px-4 py-3 text-start">{t('navigation.staff')}</th>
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
                <td className="px-4 py-3 text-xs">{bk.assignedStaffName}</td>
                <td className="px-4 py-3 font-mono text-xs text-[#777B73]">{bk.source}</td>
                <td className="px-4 py-3"><BookingStatusBadge status={bk.bookingStatus} /></td>
                <td className="px-4 py-3"><PaymentStatusBadge status={bk.paymentStatus} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </GlassSurface>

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
  const { customers } = useAura();
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('navigation.customers')}
        subtitle="Privacy-conscious sample guest directory."
      />
      <SampleDataNotice text={t('common.sampleNotice')} />
      <GlassSurface tone="solid" className="overflow-x-auto aura-scrollbar">
        <table className="w-full text-start text-sm min-w-[680px]">
          <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
            <tr>
              <th className="px-4 py-3 text-start">{t('forms.fullName')}</th>
              <th className="px-4 py-3 text-start">{t('forms.phone')}</th>
              <th className="px-4 py-3 text-start">{t('forms.email')}</th>
              <th className="px-4 py-3 text-start">{t('navigation.bookings')}</th>
              <th className="px-4 py-3 text-start">{t('forms.date')}</th>
              <th className="px-4 py-3 text-start">{t('payments.status')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E5DA]">
            {customers.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3 font-medium text-[#292E29]">{c.fullName}</td>
                <td className="px-4 py-3 font-mono text-xs ltr-isolate text-start">{c.phone}</td>
                <td className="px-4 py-3 text-xs text-[#777B73] ltr-isolate text-start">{c.email}</td>
                <td className="px-4 py-3 font-mono tabular-nums">{c.totalBookings}</td>
                <td className="px-4 py-3 text-xs ltr-isolate text-start">{c.lastVisit}</td>
                <td className="px-4 py-3 text-xs">{c.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </GlassSurface>
    </div>
  );
};

export const AdminReportsPage: React.FC = () => {
  const { pushToast } = useAura();
  const { authReady, isAuthenticated, effectiveRole, can } = useAuth();
  const { t } = useTranslation();

  const [range, setRange] = useState<DateRangeKey>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [bookings, setBookings] = useState<FirestoreBookingDoc[]>([]);
  const [resources, setResources] = useState<SpaResource[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authReady) return;
    if (!isAuthenticated || !effectiveRole) {
      setOrders([]);
      setProducts([]);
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
    const allowReadOrders =
      effectiveRole === 'SUPER_ADMIN' || can('view_orders') || can('manage_orders');
    const allowReadProducts =
      effectiveRole === 'SUPER_ADMIN' || can('manage_products') || can('manage_inventory');

    let active = true;
    setLoading(true);
    void Promise.allSettled([
      allowReadOrders ? fetchAllOrdersAdmin(200) : Promise.resolve([]),
      allowReadProducts ? fetchAllProductsAdmin(200) : Promise.resolve([]),
      isReceptionOrAbove ? fetchRecentBookingsForStaff(200) : Promise.resolve([]),
      fetchResourcesList(50),
    ])
      .then(([oRes, pRes, bRes, rRes]) => {
        if (!active) return;
        if (oRes.status === 'fulfilled') setOrders(oRes.value);
        if (pRes.status === 'fulfilled') setProducts(pRes.value);
        if (bRes.status === 'fulfilled') setBookings(bRes.value);
        if (rRes.status === 'fulfilled') setResources(rRes.value);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, isAuthenticated, effectiveRole, can]);

  const bounds = useMemo(
    () => getDateBoundsIso(range, customStart, customEnd),
    [range, customStart, customEnd]
  );

  const filteredOrders = useMemo(
    () => orders.filter((o) => inIsoRange(o.createdAt, bounds.start, bounds.end)),
    [orders, bounds]
  );
  const filteredBookings = useMemo(
    () => bookings.filter((b) => inIsoRange(b.bookingDate, bounds.start, bounds.end)),
    [bookings, bounds]
  );
  const shopMetrics = useMemo(
    () => computeShopReportMetrics(filteredOrders, products),
    [filteredOrders, products]
  );

  const pendingOrUnpaidOrders = filteredOrders.filter(
    (o) => o.paymentStatus === 'UNPAID' || o.paymentStatus === 'PENDING' || o.paymentStatus === 'PENDING_VERIFICATION'
  ).length;
  const refundedOrders = filteredOrders.filter((o) => o.paymentStatus === 'REFUNDED').length;

  const reportCards = [
    {
      id: 'bookings',
      title: t('reports.categories.bookings'),
      desc: t('reports.descriptions.bookings'),
      count: `${filteredBookings.length}`,
      canExport: filteredBookings.length > 0,
      onExport: () => {
        downloadCsv(
          `aura-bookings-${bounds.start}_${bounds.end}.csv`,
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
        pushToast(t('reports.exportedTitle'), `aura-bookings-${bounds.start}_${bounds.end}.csv`, 'success');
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
          `aura-services-${bounds.start}_${bounds.end}.csv`,
          ['Service', 'Booking Count'],
          Array.from(counts.entries())
        );
        pushToast(t('reports.exportedTitle'), `aura-services-${bounds.start}_${bounds.end}.csv`, 'success');
      },
    },
    {
      id: 'shop_sales',
      title: t('reports.categories.shop_sales'),
      desc: t('reports.descriptions.shop_sales'),
      count: formatEtbPrice(shopMetrics.verifiedCollectedRevenueETB),
      canExport: filteredOrders.length > 0,
      onExport: () => {
        downloadCsv(
          `aura-shop-orders-${bounds.start}_${bounds.end}.csv`,
          ['Order #', 'Date (24h)', 'Customer', 'Order Status', 'Payment Status', 'Fulfillment Status', 'Subtotal ETB', 'Delivery Fee ETB', 'Total ETB'],
          filteredOrders.map((o) => [
            o.orderNumber,
            o.createdAt,
            o.customerSnapshot.fullName,
            o.orderStatus,
            o.paymentStatus,
            o.fulfillmentStatus,
            o.subtotalETB,
            o.deliveryFeeETB,
            o.totalETB,
          ])
        );
        pushToast(t('reports.exportedTitle'), `aura-shop-orders-${bounds.start}_${bounds.end}.csv`, 'success');
      },
    },
    {
      id: 'payments',
      title: t('reports.categories.payments'),
      desc: t('reports.descriptions.payments'),
      count: formatEtbPrice(
        filteredBookings.reduce((s, b) => s + (b.amountPaidETB ?? 0), 0) +
          shopMetrics.verifiedCollectedRevenueETB
      ),
      canExport: filteredOrders.length > 0 || filteredBookings.length > 0,
      onExport: () => {
        downloadCsv(
          `aura-payments-${bounds.start}_${bounds.end}.csv`,
          ['Type', 'Reference', 'Date', 'Payment Status', 'Verified Paid ETB'],
          [
            ...filteredOrders.map((o) => [
              'ORDER',
              o.orderNumber,
              o.createdAt,
              o.paymentStatus,
              o.paymentStatus === 'PAID' ? o.totalETB : 0,
            ]),
            ...filteredBookings.map((b) => [
              'BOOKING',
              b.bookingReference,
              b.bookingDate,
              b.paymentStatus,
              b.amountPaidETB ?? 0,
            ]),
          ]
        );
        pushToast(t('reports.exportedTitle'), `aura-payments-${bounds.start}_${bounds.end}.csv`, 'success');
      },
    },
    {
      id: 'reconciliation',
      title: t('reports.categories.reconciliation'),
      desc: t('reports.descriptions.reconciliation'),
      count: `${pendingOrUnpaidOrders} / ${refundedOrders}`,
      canExport: false,
      onExport: () => {},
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
    {
      id: 'customers',
      title: t('reports.categories.customers'),
      desc: t('reports.descriptions.customers'),
      count: `${new Set([
        ...filteredBookings.map((b) => b.customerUid),
        ...filteredOrders.map((o) => o.customerUid),
      ].filter(Boolean)).size}`,
      canExport: false,
      onExport: () => {},
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('navigation.reports')}
        subtitle={t('reports.subtitle')}
      />

      {/* Financial Integrity Separation Notice */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <GlassMetricCard
          label={t('reports.grossOrderValue')}
          value={formatEtbPrice(shopMetrics.grossOrderValueETB)}
          hint={t('reports.excludesCancelled')}
          icon={Store}
        />
        <GlassMetricCard
          label={t('reports.verifiedPaidOrders')}
          value={formatEtbPrice(shopMetrics.verifiedCollectedRevenueETB)}
          hint={t('adminDashboard.paidOnlyHint')}
          icon={CheckCircle2}
          tone="positive"
        />
        <GlassMetricCard
          label={t('reports.pendingPaymentsCount')}
          value={pendingOrUnpaidOrders}
          hint={t('reports.notCountedAsRevenue')}
          icon={Receipt}
          tone={pendingOrUnpaidOrders > 0 ? 'warning' : 'neutral'}
        />
      </div>

      {/* 8 Date Ranges (Africa/Addis_Ababa) */}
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
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className={`${inputClassName} w-44`}
            />
            <span className="text-xs text-[#777B73]">→</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className={`${inputClassName} w-44`}
            />
          </div>
        )}
        <p className="text-[11px] font-mono text-[#777B73] ltr-isolate">
          {bounds.start} → {bounds.end} · Africa/Addis_Ababa (24H)
        </p>
      </GlassFilterPanel>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {reportCards.map((r) => (
            <GlassSurface key={r.id} tone="solid" className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#A8794F]">
                  {r.title}
                </p>
                <p className="font-serif text-2xl text-[#203D2A] tabular-nums ltr-isolate">
                  {r.count}
                </p>
                <p className="text-xs text-[#777B73] leading-relaxed">{r.desc}</p>
              </div>
              {r.canExport ? (
                <AuraButton variant="secondary" size="sm" onClick={r.onExport}>
                  <Download className="h-3.5 w-3.5" />
                  <span>{t('reports.exportCsv')}</span>
                </AuraButton>
              ) : (
                <span className="text-[11px] text-[#777B73] italic">
                  {t('reports.exportUnavailable')}
                </span>
              )}
            </GlassSurface>
          ))}
        </div>
      )}
    </div>
  );
};
