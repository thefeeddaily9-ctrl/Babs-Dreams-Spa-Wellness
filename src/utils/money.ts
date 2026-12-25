/**
 * Integer Minor-Unit Monetary Arithmetic for ETB (1 ETB = 100 santim).
 * Avoids floating-point rounding errors across bookings, payments, refunds, and the financial ledger.
 */

export const MINOR_UNITS_PER_ETB = 100;

/**
 * Converts a major-unit ETB amount (e.g. 1250.5) to exact integer santim (125050).
 */
export function toMinorUnits(amountEtb: number | null | undefined): number {
  if (amountEtb === null || amountEtb === undefined || !Number.isFinite(amountEtb)) {
    return 0;
  }
  return Math.round(amountEtb * MINOR_UNITS_PER_ETB);
}

/**
 * Converts integer santim back to a major-unit ETB number strictly for display or serialization.
 */
export function fromMinorUnits(minor: number): number {
  if (!Number.isFinite(minor)) return 0;
  return Math.round(minor) / MINOR_UNITS_PER_ETB;
}

/**
 * Safely parses a user-entered ETB string (e.g. "1,500.50") to integer santim.
 * Returns null if blank or invalid.
 */
export function parseEtbInputToMinor(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return null;
    return Math.round(raw * MINOR_UNITS_PER_ETB);
  }
  const cleaned = raw.replace(/[,\s]/g, '').trim();
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [wholeStr, fracStr = ''] = cleaned.split('.');
  const whole = Number.parseInt(wholeStr, 10);
  const frac = Number.parseInt(fracStr.padEnd(2, '0').slice(0, 2), 10);
  if (!Number.isFinite(whole) || !Number.isFinite(frac)) return null;
  return whole * MINOR_UNITS_PER_ETB + frac;
}

/**
 * Sums an array of integer minor-unit values.
 */
export function sumMinor(values: Array<number | null | undefined>): number {
  let total = 0;
  for (const v of values) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      total += Math.round(v);
    }
  }
  return total;
}

/**
 * Formats integer santim as readable ETB currency (e.g., "ETB 3,000" or "ETB 3,000.50").
 */
export function formatEtbFromMinor(
  minor: number | null | undefined,
  options?: { showDecimalsAlways?: boolean; includeCurrency?: boolean }
): string {
  if (minor === null || minor === undefined || !Number.isFinite(minor)) return 'TBD';
  const rounded = Math.round(minor);
  const isNeg = rounded < 0;
  const abs = Math.abs(rounded);
  const whole = Math.floor(abs / MINOR_UNITS_PER_ETB);
  const frac = abs % MINOR_UNITS_PER_ETB;
  const wholeFormatted = whole.toLocaleString('en-US');
  const numStr =
    options?.showDecimalsAlways || frac !== 0
      ? `${wholeFormatted}.${String(frac).padStart(2, '0')}`
      : wholeFormatted;
  const prefix = options?.includeCurrency === false ? '' : 'ETB ';
  return `${isNeg ? '−' : ''}${prefix}${numStr}`;
}

/**
 * Formats signed integer santim for ledger debit/credit presentation (e.g., "+ETB 1,000" / "−ETB 500").
 */
export function formatEtbSignedFromMinor(minor: number): string {
  const rounded = Math.round(minor);
  if (rounded === 0) return 'ETB 0';
  const formatted = formatEtbFromMinor(Math.abs(rounded));
  return rounded > 0 ? `+${formatted}` : `−${formatted}`;
}
