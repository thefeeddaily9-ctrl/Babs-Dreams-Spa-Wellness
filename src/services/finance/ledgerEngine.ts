import type {
  BookingRecord,
  BookingRequestStatus,
  CustomerRecord,
  FinancialLedgerEntry,
  FinancialLedgerEntryType,
  FinancialLedgerStatus,
  FinancialPaymentState,
  PaymentProofRecord,
  RefundRecord,
  ServiceCapacity,
  SpaService,
} from '@/src/types';
import { normalizePhoneForMatch } from '@/src/services/business/businessConfig';
import { fromMinorUnits, sumMinor, toMinorUnits } from '@/src/utils/money';

/**
 * Pure Phase 1.08 Financial Ledger, Payment-First State, Reconciliation & Check-In Engine.
 * Zero floating-point arithmetic — every calculation runs on integer ETB minor units (santim).
 */

export const NON_CONFIRMED_REQUEST_STATUSES: BookingRequestStatus[] = [
  'DRAFT',
  'PAYMENT_PENDING',
  'PROOF_RECEIVED',
  'PAYMENT_UNDER_REVIEW',
  'PAYMENT_DISCREPANCY',
  'PAYMENT_VERIFIED',
  'EXPIRED',
];

export const CONFIRMED_APPOINTMENT_STATUSES = [
  'Confirmed',
  'Checked In',
  'In Service',
  'Completed',
] as const;

export function isConfirmedBookingRecord(booking: BookingRecord): boolean {
  if (booking.bookingStatus === 'Confirmed' || booking.bookingStatus === 'Checked In' || booking.bookingStatus === 'In Service' || booking.bookingStatus === 'Completed') {
    return true;
  }
  return false;
}

export function isPaymentPendingRequest(booking: BookingRecord): boolean {
  if (booking.bookingStatus === 'Cancelled' || booking.bookingStatus === 'No-show' || booking.bookingStatus === 'Completed') {
    return false;
  }
  if (booking.bookingStatus === 'Draft' || booking.bookingStatus === 'Awaiting Deposit' || booking.bookingStatus === 'Expired') {
    return true;
  }
  return Boolean(booking.requestStatus && NON_CONFIRMED_REQUEST_STATUSES.includes(booking.requestStatus));
}

/**
 * Checks whether a temporary capacity hold has expired (against current YYYY-MM-DD HH:mm Africa/Addis_Ababa).
 */
export function isHoldExpired(booking: BookingRecord, nowDateTime24: string): boolean {
  if (!booking.holdExpiresAt) return false;
  return booking.holdExpiresAt < nowDateTime24;
}

/**
 * Determines whether a booking currently consumes physical room/station capacity.
 * - Confirmed / Checked In / In Service always consume capacity.
 * - Payment-pending requests consume capacity ONLY if a valid non-expired temporary hold exists.
 */
export function doesBookingHoldCapacity(booking: BookingRecord, nowDateTime24?: string): boolean {
  if (booking.bookingStatus === 'Cancelled' || booking.bookingStatus === 'No-show' || booking.bookingStatus === 'Completed' || booking.bookingStatus === 'Expired') {
    return false;
  }
  if (booking.bookingStatus === 'Confirmed' || booking.bookingStatus === 'Checked In' || booking.bookingStatus === 'In Service') {
    return true;
  }
  if (booking.holdExpiresAt && nowDateTime24) {
    return !isHoldExpired(booking, nowDateTime24);
  }
  return false;
}

export interface DerivedBookingFinancials {
  totalAmountMinor: number | null;
  verifiedPaidMinor: number;
  refundedMinor: number;
  netPaidMinor: number;
  outstandingMinor: number | null;
  financialPaymentState: FinancialPaymentState;
  transactionCount: number;
  hasPendingProof: boolean;
  hasDiscrepancyProof: boolean;
}

/**
 * Derives authoritative payment status from immutable posted ledger entries + proofs + refunds.
 * NEVER counts pending/unverified screenshots or rejected proofs as collected revenue.
 */
export function deriveBookingFinancials(
  booking: BookingRecord,
  ledgerEntries: FinancialLedgerEntry[],
  proofs: PaymentProofRecord[],
  refunds: RefundRecord[] = []
): DerivedBookingFinancials {
  const totalMinor =
    typeof booking.totalAmountMinor === 'number'
      ? Math.round(booking.totalAmountMinor)
      : booking.totalPriceETB !== null && booking.totalPriceETB !== undefined
      ? toMinorUnits(booking.totalPriceETB)
      : null;

  const matchingLedger = ledgerEntries.filter(
    (e) =>
      e.status === 'POSTED' &&
      ((e.bookingId && e.bookingId === booking.id) ||
        (e.bookingReference && e.bookingReference === booking.reference))
  );

  // Exclude reversed entries by summing posted PAYMENT_RECEIVED, ADJUSTMENT (positive/negative), REVERSAL, REFUND_ISSUED
  const paidMinor = sumMinor(
    matchingLedger
      .filter((e) => e.type === 'PAYMENT_RECEIVED' || e.type === 'ADJUSTMENT' || e.type === 'REVERSAL')
      .map((e) => (e.type === 'REVERSAL' ? e.amountMinor : e.amountMinor))
  );

  const refundedMinor = sumMinor(
    matchingLedger
      .filter((e) => e.type === 'REFUND_ISSUED')
      .map((e) => Math.abs(e.amountMinor))
  );

  const netPaidMinor = Math.max(0, paidMinor - refundedMinor);

  const bookingProofs = proofs.filter(
    (p) => p.bookingId === booking.id || p.bookingReference === booking.reference
  );
  const hasPendingProof = bookingProofs.some(
    (p) => p.status === 'Proof received' || p.status === 'Under review'
  );
  const hasDiscrepancyProof = bookingProofs.some((p) => p.status === 'Discrepancy' || p.isDiscrepancy);
  const hasRejectedOnly =
    bookingProofs.length > 0 &&
    bookingProofs.every((p) => p.status === 'Rejected') &&
    paidMinor === 0;
  const hasPendingRefund = refunds.some(
    (r) =>
      r.bookingReference === booking.reference &&
      (r.status === 'Requested' || r.status === 'Under Review')
  );

  let state: FinancialPaymentState = 'NOT_PAID';
  if (hasPendingRefund) {
    state = 'REFUND_PENDING';
  } else if (refundedMinor > 0 && netPaidMinor === 0) {
    state = 'REFUNDED';
  } else if (refundedMinor > 0 && netPaidMinor > 0) {
    state = 'PARTIALLY_REFUNDED';
  } else if (hasDiscrepancyProof && (totalMinor === null || netPaidMinor < totalMinor)) {
    state = 'DISCREPANCY';
  } else if (totalMinor !== null && totalMinor > 0 && netPaidMinor >= totalMinor) {
    state = 'PAID';
  } else if (netPaidMinor > 0) {
    state = totalMinor === null ? 'PARTIALLY_PAID' : 'PARTIALLY_PAID';
  } else if (hasPendingProof) {
    const underReview = bookingProofs.some((p) => p.status === 'Under review');
    state = underReview ? 'UNDER_REVIEW' : 'PROOF_RECEIVED';
  } else if (hasRejectedOnly) {
    state = 'REJECTED';
  }

  const outstandingMinor =
    totalMinor !== null ? Math.max(0, totalMinor - netPaidMinor) : null;

  return {
    totalAmountMinor: totalMinor,
    verifiedPaidMinor: Math.max(0, paidMinor),
    refundedMinor,
    netPaidMinor,
    outstandingMinor,
    financialPaymentState: state,
    transactionCount: matchingLedger.length,
    hasPendingProof,
    hasDiscrepancyProof,
  };
}

export interface FinancialSummaryMetrics {
  verifiedPaymentsMinor: number;
  refundsIssuedMinor: number;
  netCashReceiptsMinor: number;
  expensesRecordedMinor: number;
  adjustmentsNetMinor: number;
  /** Only non-null when at least one EXPENSE_RECORDED entry exists in range. */
  netOperatingResultMinor: number | null;
  hasExpenses: boolean;
  pendingProofsCount: number;
  pendingProofsClaimedMinor: number;
  outstandingBalancesMinor: number;
  confirmedAppointmentValueMinor: number;
  completedServiceValueMinor: number;
  postedEntryCount: number;
}

export function isIsoDateInRange(dateOrDateTime: string, start: string, end: string): boolean {
  const iso = (dateOrDateTime || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return iso >= start && iso <= end;
}

/**
 * Computes completely separated, honest financial metrics from immutable posted ledger entries.
 * Never mixes appointment value with verified cash receipts, and never counts pending proofs as money.
 */
export function computeFinancialSummary(params: {
  ledgerEntries: FinancialLedgerEntry[];
  bookings: BookingRecord[];
  proofs: PaymentProofRecord[];
  refunds: RefundRecord[];
  start: string;
  end: string;
}): FinancialSummaryMetrics {
  const { ledgerEntries, bookings, proofs, refunds, start, end } = params;

  const periodPosted = ledgerEntries.filter(
    (e) => e.status === 'POSTED' && isIsoDateInRange(e.createdAt, start, end)
  );

  // Gross verified payments received (PAYMENT_RECEIVED minus any REVERSAL referencing a PAYMENT_RECEIVED)
  const paymentEntryIds = new Set(
    ledgerEntries.filter((e) => e.type === 'PAYMENT_RECEIVED').map((e) => e.id)
  );

  const verifiedIn = sumMinor(
    periodPosted
      .filter((e) => e.type === 'PAYMENT_RECEIVED')
      .map((e) => Math.abs(e.amountMinor))
  );
  const paymentReversals = sumMinor(
    periodPosted
      .filter((e) => e.type === 'REVERSAL' && e.relatedEntryId && paymentEntryIds.has(e.relatedEntryId))
      .map((e) => Math.abs(e.amountMinor))
  );
  const verifiedPaymentsMinor = Math.max(0, verifiedIn - paymentReversals);

  const refundsIssuedMinor = sumMinor(
    periodPosted
      .filter((e) => e.type === 'REFUND_ISSUED')
      .map((e) => Math.abs(e.amountMinor))
  );

  const expenseEntries = periodPosted.filter((e) => e.type === 'EXPENSE_RECORDED');
  const expensesRecordedMinor = sumMinor(expenseEntries.map((e) => Math.abs(e.amountMinor)));

  const adjustmentsNetMinor = sumMinor(
    periodPosted
      .filter((e) => e.type === 'ADJUSTMENT' || (e.type === 'REVERSAL' && (!e.relatedEntryId || !paymentEntryIds.has(e.relatedEntryId))))
      .map((e) => e.amountMinor)
  );

  const netCashReceiptsMinor = verifiedPaymentsMinor - refundsIssuedMinor + adjustmentsNetMinor;
  const hasExpenses = expenseEntries.length > 0;
  const netOperatingResultMinor = hasExpenses
    ? netCashReceiptsMinor - expensesRecordedMinor
    : null;

  const pendingProofs = proofs.filter(
    (p) =>
      (p.status === 'Proof received' || p.status === 'Under review' || p.status === 'Discrepancy') &&
      isIsoDateInRange(p.receivedDate || p.uploadedAt, start, end)
  );
  const pendingProofsClaimedMinor = sumMinor(
    pendingProofs.map((p) =>
      p.amountClaimedMinor !== undefined && p.amountClaimedMinor !== null
        ? p.amountClaimedMinor
        : toMinorUnits(p.amountClaimedETB)
    )
  );

  const periodBookings = bookings.filter((b) => isIsoDateInRange(b.date, start, end));
  let outstandingBalancesMinor = 0;
  let confirmedAppointmentValueMinor = 0;
  let completedServiceValueMinor = 0;

  for (const bk of periodBookings) {
    if (bk.bookingStatus === 'Cancelled' || bk.bookingStatus === 'No-show' || bk.bookingStatus === 'Expired') {
      continue;
    }
    const derived = deriveBookingFinancials(bk, ledgerEntries, proofs, refunds);
    if (derived.totalAmountMinor !== null) {
      if (isConfirmedBookingRecord(bk)) {
        confirmedAppointmentValueMinor += derived.totalAmountMinor;
      }
      if (bk.bookingStatus === 'Completed') {
        completedServiceValueMinor += derived.totalAmountMinor;
      }
      if (derived.outstandingMinor !== null) {
        outstandingBalancesMinor += derived.outstandingMinor;
      }
    }
  }

  return {
    verifiedPaymentsMinor,
    refundsIssuedMinor,
    netCashReceiptsMinor,
    expensesRecordedMinor,
    adjustmentsNetMinor,
    netOperatingResultMinor,
    hasExpenses,
    pendingProofsCount: pendingProofs.length,
    pendingProofsClaimedMinor,
    outstandingBalancesMinor,
    confirmedAppointmentValueMinor,
    completedServiceValueMinor,
    postedEntryCount: periodPosted.length,
  };
}

export type ReconciliationIssueType =
  | 'UNVERIFIED_PROOF'
  | 'AMOUNT_MISMATCH'
  | 'DUPLICATE_REFERENCE'
  | 'ORPHAN_PAYMENT'
  | 'PAYMENT_ON_CANCELLED'
  | 'REFUND_PENDING'
  | 'MISSING_EVIDENCE'
  | 'LEDGER_DISCREPANCY';

export interface ReconciliationIssue {
  id: string;
  type: ReconciliationIssueType;
  severity: 'high' | 'medium' | 'info';
  title: string;
  description: string;
  bookingId?: string;
  bookingReference?: string;
  proofId?: string;
  ledgerEntryId?: string;
  amountMinor?: number;
  suggestedAction: string;
}

/**
 * Scans actual ledger entries, bookings, payment proofs, and refunds to identify reconciliation exceptions.
 * Never auto-corrects discrepancies — surfaces explicit audit-traceable actions.
 */
export function computeReconciliationIssues(params: {
  ledgerEntries: FinancialLedgerEntry[];
  bookings: BookingRecord[];
  proofs: PaymentProofRecord[];
  refunds: RefundRecord[];
}): ReconciliationIssue[] {
  const { ledgerEntries, bookings, proofs, refunds } = params;
  const issues: ReconciliationIssue[] = [];
  const bookingsById = new Map(bookings.map((b) => [b.id, b]));
  const bookingsByRef = new Map(bookings.map((b) => [b.reference, b]));

  // 1. Unverified proofs & 2. Amount mismatches
  const refCounts = new Map<string, PaymentProofRecord[]>();
  for (const p of proofs) {
    if (p.status === 'Proof received' || p.status === 'Under review') {
      issues.push({
        id: `recon-unv-${p.id}`,
        type: 'UNVERIFIED_PROOF',
        severity: 'medium',
        title: `Proof awaiting verification (${p.bookingReference})`,
        description: `${p.customerName} sent ${p.fileName}${p.amountClaimedETB !== null ? ` claiming ETB ${p.amountClaimedETB.toLocaleString()}` : ''}. Not counted as received revenue yet.`,
        bookingId: p.bookingId,
        bookingReference: p.bookingReference,
        proofId: p.id,
        amountMinor: toMinorUnits(p.amountClaimedETB),
        suggestedAction: 'Review screenshot against bank statement and verify or reject.',
      });
    }
    if (
      p.status === 'Discrepancy' ||
      p.isDiscrepancy ||
      (p.amountClaimedETB !== null &&
        p.verifiedAmountETB !== null &&
        toMinorUnits(p.amountClaimedETB) !== toMinorUnits(p.verifiedAmountETB))
    ) {
      issues.push({
        id: `recon-mis-${p.id}`,
        type: 'AMOUNT_MISMATCH',
        severity: 'high',
        title: `Claimed vs verified mismatch (${p.bookingReference})`,
        description: `Claimed ETB ${p.amountClaimedETB ?? 0} differs from verified ETB ${p.verifiedAmountETB ?? 0}.`,
        bookingId: p.bookingId,
        bookingReference: p.bookingReference,
        proofId: p.id,
        amountMinor: Math.abs(toMinorUnits(p.amountClaimedETB) - toMinorUnits(p.verifiedAmountETB)),
        suggestedAction: 'Confirm with customer and record adjustment or additional payment if owed.',
      });
    }
    const normRef = p.transactionReference.trim().toLowerCase();
    if (normRef.length >= 3 && p.status !== 'Rejected') {
      const list = refCounts.get(normRef) ?? [];
      list.push(p);
      refCounts.set(normRef, list);
    }
  }

  // 3. Duplicate external references across proofs
  for (const [normRef, list] of refCounts.entries()) {
    if (list.length > 1) {
      issues.push({
        id: `recon-dup-${normRef}`,
        type: 'DUPLICATE_REFERENCE',
        severity: 'high',
        title: `Duplicate transaction reference (${list[0].transactionReference})`,
        description: `Found on ${list.map((x) => x.bookingReference).join(', ')}.`,
        proofId: list[0].id,
        suggestedAction: 'Reject duplicate proof or record explicit audit reversal if double-posted.',
      });
    }
  }

  // 4. Ledger orphan payments, 5. Payment on cancelled booking, 7. Missing evidence on bank transfer
  for (const e of ledgerEntries) {
    if (e.status !== 'POSTED' || e.type !== 'PAYMENT_RECEIVED') continue;
    const bk =
      (e.bookingId ? bookingsById.get(e.bookingId) : undefined) ||
      (e.bookingReference ? bookingsByRef.get(e.bookingReference) : undefined);

    if (!bk) {
      issues.push({
        id: `recon-orp-${e.id}`,
        type: 'ORPHAN_PAYMENT',
        severity: 'high',
        title: `Payment with no matching booking (${e.transactionReference})`,
        description: `${e.description} · ETB ${fromMinorUnits(e.amountMinor).toLocaleString()}.`,
        ledgerEntryId: e.id,
        amountMinor: e.amountMinor,
        suggestedAction: 'Link to valid booking reference or create an audit reversal.',
      });
    } else if (bk.bookingStatus === 'Cancelled') {
      const hasRefund = ledgerEntries.some(
        (r) =>
          r.type === 'REFUND_ISSUED' &&
          r.status === 'POSTED' &&
          (r.bookingId === bk.id || r.bookingReference === bk.reference)
      );
      if (!hasRefund) {
        issues.push({
          id: `recon-can-${e.id}`,
          type: 'PAYMENT_ON_CANCELLED',
          severity: 'high',
          title: `Payment linked to cancelled booking (${bk.reference})`,
          description: `Verified receipt ETB ${fromMinorUnits(e.amountMinor).toLocaleString()} remains on cancelled booking without refund entry.`,
          bookingId: bk.id,
          bookingReference: bk.reference,
          ledgerEntryId: e.id,
          amountMinor: e.amountMinor,
          suggestedAction: 'Issue refund entry or confirm retention per cancellation policy.',
        });
      }
    }

    const isBankTransfer = /bank|transfer|telebirr/i.test(e.paymentChannel || '');
    if (isBankTransfer && bk) {
      const hasProof = proofs.some(
        (p) => (p.bookingId === bk.id || p.bookingReference === bk.reference) && p.status === 'Verified'
      );
      if (!hasProof && !e.externalReference) {
        issues.push({
          id: `recon-evi-${e.id}`,
          type: 'MISSING_EVIDENCE',
          severity: 'info',
          title: `Missing bank evidence (${e.transactionReference})`,
          description: `Posted ${e.paymentChannel} payment has no verified screenshot or external reference.`,
          bookingId: bk.id,
          bookingReference: bk.reference,
          ledgerEntryId: e.id,
          amountMinor: e.amountMinor,
          suggestedAction: 'Attach verified screenshot or bank transaction reference.',
        });
      }
    }
  }

  // 6. Pending refunds
  for (const r of refunds) {
    if (r.status === 'Requested' || r.status === 'Under Review') {
      issues.push({
        id: `recon-ref-${r.id}`,
        type: 'REFUND_PENDING',
        severity: 'medium',
        title: `Refund pending (${r.bookingReference})`,
        description: `${r.customerName} · ${r.amountLabel} · ${r.reason}`,
        bookingReference: r.bookingReference,
        suggestedAction: 'Approve and post REFUND_ISSUED ledger entry, or decline with note.',
      });
    }
  }

  // 8. Ledger discrepancy (booking verifiedPaidMinor cache vs derived ledger sum)
  for (const bk of bookings) {
    if (typeof bk.verifiedPaidMinor === 'number') {
      const derived = deriveBookingFinancials(bk, ledgerEntries, proofs, refunds);
      if (Math.abs(derived.verifiedPaidMinor - bk.verifiedPaidMinor) > 0) {
        issues.push({
          id: `recon-disc-${bk.id}`,
          type: 'LEDGER_DISCREPANCY',
          severity: 'high',
          title: `Booking balance differs from ledger (${bk.reference})`,
          description: `Booking cache ETB ${fromMinorUnits(bk.verifiedPaidMinor)} vs posted ledger ETB ${fromMinorUnits(derived.verifiedPaidMinor)}.`,
          bookingId: bk.id,
          bookingReference: bk.reference,
          amountMinor: Math.abs(derived.verifiedPaidMinor - bk.verifiedPaidMinor),
          suggestedAction: 'Reconcile via authorized ADJUSTMENT or REVERSAL entry.',
        });
      }
    }
  }

  return issues;
}

export interface LedgerFilterOptions {
  start: string;
  end: string;
  type: FinancialLedgerEntryType | 'ALL';
  status: FinancialLedgerStatus | 'ALL';
  channel: string;
  recordedBy: string;
  query: string;
}

export function filterLedgerEntries(
  entries: FinancialLedgerEntry[],
  opts: LedgerFilterOptions
): FinancialLedgerEntry[] {
  const q = opts.query.trim().toLowerCase();
  return entries
    .filter((e) => {
      if (!isIsoDateInRange(e.createdAt, opts.start, opts.end)) return false;
      if (opts.type !== 'ALL' && e.type !== opts.type) return false;
      if (opts.status !== 'ALL' && e.status !== opts.status) return false;
      if (opts.channel !== 'ALL' && (e.paymentChannel || '').toLowerCase() !== opts.channel.toLowerCase()) {
        return false;
      }
      if (opts.recordedBy !== 'ALL' && (e.recordedBy || '').toLowerCase() !== opts.recordedBy.toLowerCase()) {
        return false;
      }
      if (q) {
        const hay = [
          e.transactionReference,
          e.description,
          e.customerName,
          e.bookingReference,
          e.externalReference,
          e.paymentChannel,
          e.recordedBy,
          e.verifiedBy,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  // Guard against spreadsheet formula injection
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildLedgerCsv(entries: FinancialLedgerEntry[]): string {
  const headers = [
    'Transaction Date',
    'Transaction Reference',
    'Type',
    'Description',
    'Customer',
    'Booking Reference',
    'Payment Channel',
    'External Reference',
    'Amount (ETB)',
    'Status',
    'Recorded By',
    'Verified By',
  ];
  const rows = entries.map((e) => [
    e.createdAt,
    e.transactionReference,
    e.type,
    e.description,
    e.customerName || '',
    e.bookingReference || '',
    e.paymentChannel || '',
    e.externalReference || '',
    fromMinorUnits(e.amountMinor).toFixed(2),
    e.status,
    e.recordedBy,
    e.verifiedBy || '',
  ]);
  return [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');
}

export function computeDailyRevenueTrends(
  entries: FinancialLedgerEntry[],
  start: string,
  end: string
): Array<{ date: string; receiptsETB: number; refundsETB: number; netETB: number }> {
  const byDay = new Map<string, { receiptsMinor: number; refundsMinor: number }>();
  for (const e of entries) {
    if (e.status !== 'POSTED' || !isIsoDateInRange(e.createdAt, start, end)) continue;
    const day = e.createdAt.slice(0, 10);
    const cur = byDay.get(day) ?? { receiptsMinor: 0, refundsMinor: 0 };
    if (e.type === 'PAYMENT_RECEIVED') cur.receiptsMinor += Math.abs(e.amountMinor);
    if (e.type === 'REFUND_ISSUED') cur.refundsMinor += Math.abs(e.amountMinor);
    byDay.set(day, cur);
  }
  return Array.from(byDay.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, v]) => ({
      date,
      receiptsETB: fromMinorUnits(v.receiptsMinor),
      refundsETB: fromMinorUnits(v.refundsMinor),
      netETB: fromMinorUnits(v.receiptsMinor - v.refundsMinor),
    }));
}

export function computeChannelDistribution(
  entries: FinancialLedgerEntry[],
  start: string,
  end: string
): Array<{ channel: string; amountMinor: number; amountETB: number; count: number }> {
  const map = new Map<string, { amountMinor: number; count: number }>();
  for (const e of entries) {
    if (e.status !== 'POSTED' || e.type !== 'PAYMENT_RECEIVED') continue;
    if (!isIsoDateInRange(e.createdAt, start, end)) continue;
    const ch = e.paymentChannel?.trim() || 'Unspecified';
    const cur = map.get(ch) ?? { amountMinor: 0, count: 0 };
    cur.amountMinor += Math.abs(e.amountMinor);
    cur.count += 1;
    map.set(ch, cur);
  }
  return Array.from(map.entries())
    .map(([channel, v]) => ({
      channel,
      amountMinor: v.amountMinor,
      amountETB: fromMinorUnits(v.amountMinor),
      count: v.count,
    }))
    .sort((a, b) => b.amountMinor - a.amountMinor);
}

export function computeServicePerformance(params: {
  services: SpaService[];
  capacities: ServiceCapacity[];
  bookings: BookingRecord[];
  ledgerEntries: FinancialLedgerEntry[];
  start: string;
  end: string;
}): Array<{
  serviceId: string;
  serviceName: string;
  isVip: boolean;
  bookingsCount: number;
  participantsCount: number;
  completedCount: number;
  cancelledCount: number;
  verifiedPaymentsMinor: number;
  configuredUnits: number;
  utilizationPct: number | null;
}> {
  const { services, capacities, bookings, ledgerEntries, start, end } = params;
  const periodBookings = bookings.filter((b) => isIsoDateInRange(b.date, start, end));
  const capBySvc = new Map(capacities.map((c) => [c.serviceId, c]));

  const daysSpan = Math.max(
    1,
    Math.round(
      (new Date(`${end}T00:00:00Z`).getTime() - new Date(`${start}T00:00:00Z`).getTime()) / 86400000
    ) + 1
  );

  return services.map((svc) => {
    const cap = capBySvc.get(svc.id);
    const configuredUnits = cap?.active ? cap.totalUnits : 0;
    let bookingsCount = 0;
    let participantsCount = 0;
    let completedCount = 0;
    let cancelledCount = 0;
    let bookedUnitHours = 0;
    const matchedBookingIds = new Set<string>();

    for (const bk of periodBookings) {
      const participants = bk.participants ?? [];
      const matchingParticipants = participants.filter((p) => p.serviceId === svc.id);
      const matchesPrimary = bk.serviceId === svc.id;

      if (matchingParticipants.length > 0 || matchesPrimary) {
        bookingsCount += 1;
        matchedBookingIds.add(bk.id);
        const count = matchingParticipants.length > 0 ? matchingParticipants.length : bk.participantCount ?? 1;
        participantsCount += count;
        if (bk.bookingStatus === 'Completed') completedCount += 1;
        if (bk.bookingStatus === 'Cancelled') cancelledCount += 1;
        if (bk.bookingStatus !== 'Cancelled' && bk.bookingStatus !== 'No-show' && svc.durationMinutes) {
          bookedUnitHours += (svc.durationMinutes / 60) * count;
        }
      }
    }

    const verifiedPaymentsMinor = sumMinor(
      ledgerEntries
        .filter(
          (e) =>
            e.status === 'POSTED' &&
            e.type === 'PAYMENT_RECEIVED' &&
            isIsoDateInRange(e.createdAt, start, end) &&
            (e.serviceId === svc.id || (e.bookingId && matchedBookingIds.has(e.bookingId) && !e.serviceId))
        )
        .map((e) => Math.abs(e.amountMinor))
    );

    const utilizationPct =
      configuredUnits > 0 && svc.durationMinutes
        ? Math.min(100, Math.round((bookedUnitHours / (configuredUnits * 24 * daysSpan)) * 1000) / 10)
        : null;

    return {
      serviceId: svc.id,
      serviceName: svc.name,
      isVip: Boolean(svc.isVip),
      bookingsCount,
      participantsCount,
      completedCount,
      cancelledCount,
      verifiedPaymentsMinor,
      configuredUnits,
      utilizationPct,
    };
  });
}

export interface PhoneCheckInSearchResult {
  normalizedQuery: string;
  matchedCustomers: CustomerRecord[];
  todayConfirmed: BookingRecord[];
  upcomingConfirmed: BookingRecord[];
  pendingRequests: BookingRecord[];
  pastBookings: BookingRecord[];
}

/**
 * Normalized Ethiopian phone search for customer arrival check-in.
 * Matches organizer phone, alternative phone, customer profile phone, and any participant phone.
 */
export function searchCheckInByPhone(params: {
  query: string;
  todayIso: string;
  bookings: BookingRecord[];
  customers: CustomerRecord[];
}): PhoneCheckInSearchResult {
  const norm = normalizePhoneForMatch(params.query);
  const rawLower = params.query.trim().toLowerCase();
  if (!norm || norm.length < 4) {
    return {
      normalizedQuery: norm,
      matchedCustomers: [],
      todayConfirmed: [],
      upcomingConfirmed: [],
      pendingRequests: [],
      pastBookings: [],
    };
  }

  const matchesPhone = (phone?: string) => {
    if (!phone) return false;
    const pNorm = normalizePhoneForMatch(phone);
    if (pNorm && (pNorm.includes(norm) || norm.includes(pNorm))) return true;
    return phone.toLowerCase().includes(rawLower);
  };

  const matchedCustomers = params.customers.filter(
    (c) => matchesPhone(c.phone) || matchesPhone(c.phoneNormalized)
  );
  const customerIds = new Set(matchedCustomers.map((c) => c.id));

  const matchedBookings = params.bookings.filter((b) => {
    if (customerIds.has(b.customerId)) return true;
    if (matchesPhone(b.customerPhone) || matchesPhone(b.alternativePhone)) return true;
    if ((b.participants ?? []).some((p) => matchesPhone(p.phone))) return true;
    return false;
  });

  const todayConfirmed: BookingRecord[] = [];
  const upcomingConfirmed: BookingRecord[] = [];
  const pendingRequests: BookingRecord[] = [];
  const pastBookings: BookingRecord[] = [];

  for (const bk of matchedBookings) {
    if (isPaymentPendingRequest(bk)) {
      pendingRequests.push(bk);
    } else if (
      (bk.bookingStatus === 'Confirmed' || bk.bookingStatus === 'Checked In' || bk.bookingStatus === 'In Service') &&
      bk.date === params.todayIso
    ) {
      todayConfirmed.push(bk);
    } else if (bk.bookingStatus === 'Confirmed' && bk.date > params.todayIso) {
      upcomingConfirmed.push(bk);
    } else {
      pastBookings.push(bk);
    }
  }

  const sortByTime = (a: BookingRecord, b: BookingRecord) =>
    `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`);

  return {
    normalizedQuery: norm,
    matchedCustomers,
    todayConfirmed: todayConfirmed.sort(sortByTime),
    upcomingConfirmed: upcomingConfirmed.sort(sortByTime),
    pendingRequests: pendingRequests.sort(sortByTime),
    pastBookings: pastBookings.sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`)),
  };
}
