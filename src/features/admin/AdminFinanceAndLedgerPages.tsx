import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Lock,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useAuth } from '@/src/hooks/useAuth';
import { AuraButton } from '@/src/components/common/GlassMotion';
import {
  FormField,
  Modal,
  PageHeader,
  SampleDataNotice,
  inputClassName,
} from '@/src/components/common/UiPrimitives';
import { GlassMetricCard, GlassSurface } from '@/src/components/glass/GlassSystem';
import {
  buildLedgerCsv,
  computeFinancialSummary,
  computeReconciliationIssues,
  filterLedgerEntries,
} from '@/src/services/finance/ledgerEngine';
import { formatAddisDateIso, getTodayIso } from '@/src/utils/timeFormat';
import {
  formatEtbFromMinor,
  formatEtbSignedFromMinor,
  parseEtbInputToMinor,
} from '@/src/utils/money';
import type {
  FinancialLedgerEntry,
  FinancialLedgerEntryType,
  FinancialLedgerStatus,
} from '@/src/types';

type LedgerDatePreset =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'custom';

function getLedgerDateBounds(
  preset: LedgerDatePreset,
  customStart: string,
  customEnd: string
): { start: string; end: string } {
  const now = new Date();
  const today = formatAddisDateIso(now);
  const shift = (days: number) => formatAddisDateIso(new Date(now.getTime() + days * 86400000));
  if (preset === 'today') return { start: today, end: today };
  if (preset === 'yesterday') {
    const y = shift(-1);
    return { start: y, end: y };
  }
  if (preset === '7d') return { start: shift(-6), end: today };
  if (preset === '30d') return { start: shift(-29), end: today };
  if (preset === 'this_month') return { start: `${today.slice(0, 7)}-01`, end: today };
  if (preset === 'last_month') {
    const [yr, mo] = today.slice(0, 7).split('-').map(Number);
    const prevYr = mo === 1 ? yr - 1 : yr;
    const prevMo = mo === 1 ? 12 : mo - 1;
    const lastDay = new Date(yr, mo - 1, 0).getDate();
    return {
      start: `${prevYr}-${String(prevMo).padStart(2, '0')}-01`,
      end: `${prevYr}-${String(prevMo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
    };
  }
  if (preset === 'this_year') return { start: `${today.slice(0, 4)}-01-01`, end: today };
  return {
    start: customStart || shift(-29),
    end: customEnd || today,
  };
}

const ENTRY_TYPE_LABELS: Record<FinancialLedgerEntryType, string> = {
  PAYMENT_RECEIVED: 'Payment Received',
  REFUND_ISSUED: 'Refund Issued',
  EXPENSE_RECORDED: 'Expense Recorded',
  ADJUSTMENT: 'Adjustment',
  REVERSAL: 'Reversal',
};

export const AdminFinancialLedgerPage: React.FC = () => {
  const {
    bookings,
    paymentProofs,
    refunds,
    financialLedger,
    recordExpenseLedgerEntry,
    reverseLedgerEntry,
    recordLedgerAdjustment,
    pushToast,
  } = useAura();
  const { identity, effectiveRole } = useAuth();
  const { t } = useTranslation();

  const today = getTodayIso();
  const actorName = identity?.displayName || 'Administrator';
  const actorRole = effectiveRole || 'SUPER_ADMIN';
  const canMutateFinance = effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ACCOUNTANT' || !effectiveRole;

  const [tab, setTab] = useState<'transactions' | 'reconciliation' | 'expenses'>('transactions');
  const [datePreset, setDatePreset] = useState<LedgerDatePreset>('30d');
  const [customStart, setCustomStart] = useState(today);
  const [customEnd, setCustomEnd] = useState(today);
  const [typeFilter, setTypeFilter] = useState<FinancialLedgerEntryType | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<FinancialLedgerStatus | 'ALL'>('ALL');
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [recordedByFilter, setRecordedByFilter] = useState('ALL');
  const [query, setQuery] = useState('');

  // Reversal Modal
  const [reverseTarget, setReverseTarget] = useState<FinancialLedgerEntry | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  // Adjustment Modal
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);
  const [adjAmountInput, setAdjAmountInput] = useState('');
  const [adjSign, setAdjSign] = useState<'+' | '-'>('+');
  const [adjDesc, setAdjDesc] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [adjBookingRef, setAdjBookingRef] = useState('');
  const [adjError, setAdjError] = useState<string | null>(null);

  // Expense Form
  const [expAmountInput, setExpAmountInput] = useState('');
  const [expChannel, setExpChannel] = useState('Cash at Reception');
  const [expDesc, setExpDesc] = useState('');
  const [expError, setExpError] = useState<string | null>(null);

  const bounds = useMemo(
    () => getLedgerDateBounds(datePreset, customStart, customEnd),
    [datePreset, customStart, customEnd]
  );

  const channels = useMemo(() => {
    const set = new Set<string>();
    financialLedger.forEach((e) => {
      if (e.paymentChannel) set.add(e.paymentChannel);
    });
    return Array.from(set).sort();
  }, [financialLedger]);

  const recorders = useMemo(() => {
    const set = new Set<string>();
    financialLedger.forEach((e) => {
      if (e.recordedBy) set.add(e.recordedBy);
    });
    return Array.from(set).sort();
  }, [financialLedger]);

  const filteredEntries = useMemo(
    () =>
      filterLedgerEntries(financialLedger, {
        start: bounds.start,
        end: bounds.end,
        type: typeFilter,
        status: statusFilter,
        channel: channelFilter,
        recordedBy: recordedByFilter,
        query,
      }),
    [financialLedger, bounds, typeFilter, statusFilter, channelFilter, recordedByFilter, query]
  );

  const summary = useMemo(
    () =>
      computeFinancialSummary({
        ledgerEntries: financialLedger,
        bookings,
        proofs: paymentProofs,
        refunds,
        start: bounds.start,
        end: bounds.end,
      }),
    [financialLedger, bookings, paymentProofs, refunds, bounds]
  );

  const reconIssues = useMemo(
    () =>
      computeReconciliationIssues({
        ledgerEntries: financialLedger,
        bookings,
        proofs: paymentProofs,
        refunds,
      }),
    [financialLedger, bookings, paymentProofs, refunds]
  );

  const handleExportCsv = () => {
    const csv = buildLedgerCsv(filteredEntries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `babs-dreams-ledger-${bounds.start}-to-${bounds.end}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    pushToast(
      'CSV exported',
      `Exported ${filteredEntries.length} matching ledger entries (${bounds.start} to ${bounds.end}).`,
      'success'
    );
  };

  const handleConfirmReverse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTarget) return;
    if (!reverseReason.trim()) {
      pushToast('Reason required', 'Provide an audit reason before reversing a posted entry.', 'warning');
      return;
    }
    const res = reverseLedgerEntry({
      entryId: reverseTarget.id,
      reason: reverseReason.trim(),
      actor: actorName,
      role: actorRole,
    });
    if (res.ok) {
      setReverseTarget(null);
      setReverseReason('');
    }
  };

  const handleAdjustmentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAdjError(null);
    const parsed = parseEtbInputToMinor(adjAmountInput);
    if (parsed === null || parsed <= 0) {
      setAdjError('Enter a valid ETB amount greater than 0.');
      return;
    }
    if (!adjDesc.trim() || !adjReason.trim()) {
      setAdjError('Both description and audit reason are required.');
      return;
    }
    const matchedBk = adjBookingRef.trim()
      ? bookings.find((b) => b.reference.toLowerCase() === adjBookingRef.trim().toLowerCase())
      : undefined;
    const res = recordLedgerAdjustment({
      amountMinor: adjSign === '+' ? parsed : -parsed,
      bookingId: matchedBk?.id,
      bookingReference: adjBookingRef.trim() || undefined,
      description: adjDesc.trim(),
      reason: adjReason.trim(),
      actor: actorName,
      role: actorRole,
    });
    if (!res.ok) {
      setAdjError(res.error || 'Could not record adjustment.');
      return;
    }
    setShowAdjustmentModal(false);
    setAdjAmountInput('');
    setAdjDesc('');
    setAdjReason('');
    setAdjBookingRef('');
  };

  const handleExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setExpError(null);
    const parsed = parseEtbInputToMinor(expAmountInput);
    if (parsed === null || parsed <= 0) {
      setExpError('Enter a valid ETB expense amount greater than 0.');
      return;
    }
    if (!expDesc.trim()) {
      setExpError('Expense description is required.');
      return;
    }
    const res = recordExpenseLedgerEntry({
      amountMinor: parsed,
      paymentChannel: expChannel,
      description: expDesc.trim(),
      actor: actorName,
      role: actorRole,
    });
    if (!res.ok) {
      setExpError(res.error || 'Could not record expense.');
      return;
    }
    setExpAmountInput('');
    setExpDesc('');
    setTab('transactions');
  };

  const clearFilters = () => {
    setTypeFilter('ALL');
    setStatusFilter('ALL');
    setChannelFilter('ALL');
    setRecordedByFilter('ALL');
    setQuery('');
  };

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title={t('navigation.financialLedger', 'Financial Ledger')}
        subtitle="Immutable integer ETB santim ledger. Posted entries can never be edited or deleted — corrections require explicit reversals or adjustments."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {canMutateFinance && (
              <AuraButton
                variant="secondary"
                size="sm"
                onClick={() => setShowAdjustmentModal(true)}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" /> Record Adjustment
              </AuraButton>
            )}
            <AuraButton variant="primary" size="sm" onClick={handleExportCsv}>
              <Download className="h-3.5 w-3.5" /> Export CSV ({filteredEntries.length})
            </AuraButton>
          </div>
        }
      />

      <SampleDataNotice text="Financial Ledger starts empty until real verified payments, refunds, or expenses are recorded. Unverified WhatsApp/Telegram screenshots never count as received money." />

      {/* Date Range Presets */}
      <GlassSurface tone="solid" className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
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
            ] as Array<{ id: LedgerDatePreset; label: string }>
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setDatePreset(p.id)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                datePreset === p.id
                  ? 'border-[#315B36] bg-[#315B36] text-white'
                  : 'border-[#E8E5DA] bg-white text-[#5C615B] hover:bg-[#F5F1E7]'
              }`}
            >
              {p.label}
            </button>
          ))}
          <span className="ms-auto font-mono text-[11px] text-[#777B73] ltr-isolate">
            {bounds.start} → {bounds.end}
          </span>
        </div>

        {datePreset === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md pt-1">
            <FormField label="From">
              <input
                type="date"
                dir="ltr"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className={`${inputClassName} font-mono`}
              />
            </FormField>
            <FormField label="To">
              <input
                type="date"
                dir="ltr"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className={`${inputClassName} font-mono`}
              />
            </FormField>
          </div>
        )}
      </GlassSurface>

      {/* Honest Integer ETB KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <GlassMetricCard
          label="Verified Payments"
          value={formatEtbFromMinor(summary.verifiedPaymentsMinor)}
          tone="positive"
          icon={ArrowDownLeft}
        />
        <GlassMetricCard
          label="Refunds Issued"
          value={formatEtbFromMinor(summary.refundsIssuedMinor)}
          tone={summary.refundsIssuedMinor > 0 ? 'warning' : 'neutral'}
          icon={ArrowUpRight}
        />
        <GlassMetricCard
          label="Net Cash Receipts"
          value={formatEtbSignedFromMinor(summary.netCashReceiptsMinor)}
          tone="positive"
        />
        <GlassMetricCard
          label="Pending Proofs (Unverified)"
          value={`${summary.pendingProofsCount} · ${formatEtbFromMinor(summary.pendingProofsClaimedMinor)}`}
          tone={summary.pendingProofsCount > 0 ? 'warning' : 'neutral'}
        />
        <GlassMetricCard
          label="Outstanding Balances"
          value={formatEtbFromMinor(summary.outstandingBalancesMinor)}
        />
        <GlassMetricCard
          label="Confirmed Appt. Value"
          value={formatEtbFromMinor(summary.confirmedAppointmentValueMinor)}
        />
        <GlassMetricCard
          label="Completed Service Value"
          value={formatEtbFromMinor(summary.completedServiceValueMinor)}
        />
        {summary.hasExpenses ? (
          <GlassMetricCard
            label={`Net Operating (${formatEtbFromMinor(summary.expensesRecordedMinor)} exp.)`}
            value={formatEtbSignedFromMinor(summary.netOperatingResultMinor ?? 0)}
            tone={(summary.netOperatingResultMinor ?? 0) >= 0 ? 'positive' : 'warning'}
          />
        ) : (
          <GlassMetricCard
            label="Expenses Recorded"
            value="ETB 0.00"
          />
        )}
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap rounded-xl border border-[#E8E5DA] bg-white/80 p-1 gap-1">
        <button
          type="button"
          onClick={() => setTab('transactions')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'transactions' ? 'bg-[#315B36] text-white' : 'text-[#5C615B] hover:bg-[#F5F1E7]'
          }`}
        >
          Transactions ({filteredEntries.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('reconciliation')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'reconciliation'
              ? reconIssues.length > 0
                ? 'bg-[#A8794F] text-white'
                : 'bg-[#315B36] text-white'
              : 'text-[#5C615B] hover:bg-[#F5F1E7]'
          }`}
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          Reconciliation ({reconIssues.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('expenses')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'expenses' ? 'bg-[#315B36] text-white' : 'text-[#5C615B] hover:bg-[#F5F1E7]'
          }`}
        >
          <Plus className="h-3.5 w-3.5" />
          Expenses
        </button>
      </div>

      {/* Tab: Transactions */}
      {tab === 'transactions' && (
        <div className="space-y-4">
          <GlassSurface tone="solid" className="p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div className="relative lg:col-span-2">
                <Search className="h-4 w-4 text-[#777B73] absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search ref, customer, bank TxRef..."
                  className={`${inputClassName} ps-9`}
                />
              </div>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as FinancialLedgerEntryType | 'ALL')}
                className={inputClassName}
              >
                <option value="ALL">All types</option>
                {Object.entries(ENTRY_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as FinancialLedgerStatus | 'ALL')}
                className={inputClassName}
              >
                <option value="ALL">All statuses</option>
                <option value="POSTED">POSTED</option>
                <option value="REVERSED">REVERSED</option>
              </select>
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                className={inputClassName}
              >
                <option value="ALL">All channels</option>
                {channels.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
              <select
                value={recordedByFilter}
                onChange={(e) => setRecordedByFilter(e.target.value)}
                className={inputClassName}
              >
                <option value="ALL">All staff</option>
                {recorders.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            {(query || typeFilter !== 'ALL' || statusFilter !== 'ALL' || channelFilter !== 'ALL' || recordedByFilter !== 'ALL') && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#74551B] hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" /> Clear filters
              </button>
            )}
          </GlassSurface>

          {/* Desktop Ledger Table */}
          <GlassSurface tone="solid" className="hidden md:block overflow-x-auto">
            <table className="w-full text-start text-sm min-w-[920px]">
              <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
                <tr>
                  <th className="px-4 py-3 text-start">Date / Ref</th>
                  <th className="px-4 py-3 text-start">Type</th>
                  <th className="px-4 py-3 text-start">Description / Customer</th>
                  <th className="px-4 py-3 text-start">Channel</th>
                  <th className="px-4 py-3 text-end">Amount (ETB)</th>
                  <th className="px-4 py-3 text-start">Status</th>
                  <th className="px-4 py-3 text-start">Staff</th>
                  <th className="px-4 py-3 text-end">Audit Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E5DA]">
                {filteredEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#FAF9F4]">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-mono text-xs text-[#203D2A] ltr-isolate">
                        {entry.createdAt.slice(0, 16).replace('T', ' ')}
                      </p>
                      <p className="font-mono text-[10px] text-[#777B73] ltr-isolate">
                        {entry.transactionReference}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#203D2A]">
                      {ENTRY_TYPE_LABELS[entry.type]}
                    </td>
                    <td className="px-4 py-3 text-xs max-w-[260px]">
                      <p className="font-medium text-[#292E29] truncate">{entry.description}</p>
                      <p className="text-[11px] text-[#777B73] truncate">
                        {entry.customerName || '—'}
                        {entry.bookingReference ? ` · ${entry.bookingReference}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p>{entry.paymentChannel || '—'}</p>
                      {entry.externalReference && (
                        <p className="font-mono text-[10px] text-[#777B73] ltr-isolate">
                          {entry.externalReference}
                        </p>
                      )}
                    </td>
                    <td
                      className={`px-4 py-3 text-end font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                        entry.amountMinor < 0 || entry.type === 'REFUND_ISSUED' || entry.type === 'EXPENSE_RECORDED'
                          ? 'text-[#8C2F26]'
                          : 'text-[#203D2A]'
                      }`}
                    >
                      {formatEtbSignedFromMinor(entry.amountMinor)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          entry.status === 'POSTED'
                            ? 'bg-[#65A84F]/15 text-[#203D2A] border-[#65A84F]/40'
                            : 'bg-[#E8E5DA] text-[#5C615B] border-[#C8C2B4]'
                        }`}
                      >
                        {entry.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#777B73]">{entry.recordedBy}</td>
                    <td className="px-4 py-3 text-end whitespace-nowrap">
                      {canMutateFinance && entry.status === 'POSTED' && entry.type !== 'REVERSAL' ? (
                        <AuraButton
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setReverseTarget(entry);
                            setReverseReason('');
                          }}
                        >
                          Reverse
                        </AuraButton>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#777B73]">
                          <Lock className="h-3 w-3" /> Locked
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredEntries.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-xs text-[#777B73]">
                      No verified financial transactions recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </GlassSurface>

          {/* Mobile Transaction Cards */}
          <div className="space-y-3 md:hidden">
            {filteredEntries.length === 0 ? (
              <GlassSurface tone="solid" className="px-4 py-10 text-center text-xs text-[#777B73]">
                No verified financial transactions recorded yet.
              </GlassSurface>
            ) : (
              filteredEntries.map((entry) => (
                <GlassSurface key={entry.id} tone="solid" className="p-4 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-semibold text-[#203D2A] ltr-isolate truncate">
                        {entry.transactionReference}
                      </p>
                      <p className="font-mono text-[10px] text-[#777B73] ltr-isolate">
                        {entry.createdAt.slice(0, 16).replace('T', ' ')}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                        entry.amountMinor < 0 || entry.type === 'REFUND_ISSUED' || entry.type === 'EXPENSE_RECORDED'
                          ? 'text-[#8C2F26]'
                          : 'text-[#203D2A]'
                      }`}
                    >
                      {formatEtbSignedFromMinor(entry.amountMinor)}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[#203D2A]">{ENTRY_TYPE_LABELS[entry.type]}</p>
                    <p className="text-[#4C5149]">{entry.description}</p>
                    <p className="text-[11px] text-[#777B73]">
                      {entry.customerName || '—'}
                      {entry.bookingReference ? ` · ${entry.bookingReference}` : ''}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-[#E8E5DA] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          entry.status === 'POSTED'
                            ? 'bg-[#65A84F]/15 text-[#203D2A] border-[#65A84F]/40'
                            : 'bg-[#E8E5DA] text-[#5C615B] border-[#C8C2B4]'
                        }`}
                      >
                        {entry.status}
                      </span>
                      <span className="text-[11px] text-[#777B73]">
                        {entry.paymentChannel || '—'} · {entry.recordedBy}
                      </span>
                    </div>
                    {canMutateFinance && entry.status === 'POSTED' && entry.type !== 'REVERSAL' ? (
                      <AuraButton
                        variant="ghost"
                        size="sm"
                        className="min-h-[44px]"
                        onClick={() => {
                          setReverseTarget(entry);
                          setReverseReason('');
                        }}
                      >
                        Reverse
                      </AuraButton>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#777B73]">
                        <Lock className="h-3 w-3" /> Locked
                      </span>
                    )}
                  </div>
                </GlassSurface>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab: Reconciliation */}
      {tab === 'reconciliation' && (
        <div className="space-y-3">
          {reconIssues.length === 0 ? (
            <GlassSurface tone="solid" className="p-10 text-center space-y-2">
              <p className="font-serif text-xl text-[#203D2A]">Reconciliation Clean</p>
              <p className="text-xs text-[#777B73]">
                No unverified proofs, amount mismatches, duplicate references, orphan payments, cancelled-booking payments, pending refunds, missing evidence, or balance discrepancies detected.
              </p>
            </GlassSurface>
          ) : (
            reconIssues.map((issue) => (
              <GlassSurface key={issue.id} tone="solid" className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <AlertTriangle
                      className={`h-4 w-4 ${
                        issue.severity === 'high'
                          ? 'text-[#8C2F26]'
                          : issue.severity === 'medium'
                          ? 'text-[#A8794F]'
                          : 'text-[#315B36]'
                      }`}
                    />
                    <span className="font-semibold text-[#203D2A]">{issue.title}</span>
                    <span className="rounded bg-[#F5F1E7] border border-[#E8E5DA] px-1.5 py-0.5 font-mono text-[10px] text-[#5C615B]">
                      {issue.type}
                    </span>
                  </div>
                  <p className="text-[#4C5149]">{issue.description}</p>
                  <p className="text-[11px] text-[#777B73]">Action: {issue.suggestedAction}</p>
                </div>
                {typeof issue.amountMinor === 'number' && (
                  <span className="font-mono text-xs font-semibold text-[#203D2A] tabular-nums shrink-0">
                    {formatEtbFromMinor(issue.amountMinor)}
                  </span>
                )}
              </GlassSurface>
            ))
          )}
        </div>
      )}

      {/* Tab: Expenses */}
      {tab === 'expenses' && (
        <form onSubmit={handleExpenseSubmit} className="glass-light rounded-2xl p-6 space-y-4 max-w-2xl">
          <div>
            <h2 className="font-serif text-2xl text-[#203D2A]">Record Business Expense</h2>
            <p className="text-xs text-[#777B73] mt-0.5">
              Once an expense is recorded, the Financial Ledger calculates Net Operating Result separately from Cash Receipts.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Amount (ETB)" required>
              <input
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={expAmountInput}
                onChange={(e) => setExpAmountInput(e.target.value)}
                placeholder="e.g. 1200.00"
                className={`${inputClassName} font-mono tabular-nums`}
              />
            </FormField>
            <FormField label="Payment Channel" required>
              <select
                value={expChannel}
                onChange={(e) => setExpChannel(e.target.value)}
                className={inputClassName}
              >
                <option value="Cash at Reception">Cash at Reception</option>
                <option value="CBE Bank Transfer">CBE Bank Transfer</option>
                <option value="Awash Bank Transfer">Awash Bank Transfer</option>
                <option value="Telebirr Transfer">Telebirr Transfer</option>
                <option value="Other">Other</option>
              </select>
            </FormField>
          </div>
          <FormField label="Description" required>
            <input
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              placeholder="e.g. Massage oils & towels restock"
              className={inputClassName}
            />
          </FormField>
          {expError && (
            <p className="text-xs text-[#8C2F26] bg-[#FDF2F2] border border-[#D16969]/50 rounded-xl px-3 py-2">
              {expError}
            </p>
          )}
          <AuraButton type="submit" variant="primary" size="md">
            Record Expense to Ledger
          </AuraButton>
        </form>
      )}

      {/* Reversal Confirmation Modal */}
      <Modal
        open={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        title="Create Immutable Reversal"
      >
        {reverseTarget && (
          <form onSubmit={handleConfirmReverse} className="space-y-4 text-start">
            <p className="text-xs text-[#5C615B]">
              Original entry <strong className="font-mono">{reverseTarget.transactionReference}</strong> (
              <strong className="font-mono">{formatEtbSignedFromMinor(reverseTarget.amountMinor)}</strong>) will remain permanently in the ledger. A linked offsetting <strong className="font-mono">REVERSAL</strong> entry will be posted.
            </p>
            <FormField label="Audit Reason" required>
              <textarea
                rows={3}
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="Explain why this entry is being reversed..."
                className={inputClassName}
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <AuraButton variant="ghost" size="sm" type="button" onClick={() => setReverseTarget(null)}>
                Cancel
              </AuraButton>
              <AuraButton variant="primary" size="sm" type="submit">
                Post Reversal
              </AuraButton>
            </div>
          </form>
        )}
      </Modal>

      {/* Adjustment Modal */}
      <Modal
        open={showAdjustmentModal}
        onClose={() => setShowAdjustmentModal(false)}
        title="Record Ledger Adjustment"
      >
        <form onSubmit={handleAdjustmentSubmit} className="space-y-4 text-start">
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Direction">
              <select
                value={adjSign}
                onChange={(e) => setAdjSign(e.target.value as '+' | '-')}
                className={inputClassName}
              >
                <option value="+">Credit (+)</option>
                <option value="-">Debit (−)</option>
              </select>
            </FormField>
            <div className="col-span-2">
              <FormField label="Amount (ETB)" required>
                <input
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  value={adjAmountInput}
                  onChange={(e) => setAdjAmountInput(e.target.value)}
                  placeholder="e.g. 150.00"
                  className={`${inputClassName} font-mono tabular-nums`}
                />
              </FormField>
            </div>
          </div>
          <FormField label="Booking Reference (Optional)">
            <input
              dir="ltr"
              value={adjBookingRef}
              onChange={(e) => setAdjBookingRef(e.target.value)}
              placeholder="BAB-..."
              className={`${inputClassName} font-mono`}
            />
          </FormField>
          <FormField label="Description" required>
            <input
              value={adjDesc}
              onChange={(e) => setAdjDesc(e.target.value)}
              placeholder="Bank fee / rounding adjustment"
              className={inputClassName}
            />
          </FormField>
          <FormField label="Audit Reason" required>
            <textarea
              rows={2}
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="Mandatory justification for audit log"
              className={inputClassName}
            />
          </FormField>
          {adjError && (
            <p className="text-xs text-[#8C2F26] bg-[#FDF2F2] border border-[#D16969]/50 rounded-xl px-3 py-2">
              {adjError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <AuraButton variant="ghost" size="sm" type="button" onClick={() => setShowAdjustmentModal(false)}>
              Cancel
            </AuraButton>
            <AuraButton variant="primary" size="sm" type="submit">
              Post Adjustment
            </AuraButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
