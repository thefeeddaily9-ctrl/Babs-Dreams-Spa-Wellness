/**
 * AURA Spa & Wellness — Strict 24-hour & Africa/Addis_Ababa time utilities.
 * Never returns AM/PM regardless of browser locale or active UI language.
 */

export const AURA_TIMEZONE = 'Africa/Addis_Ababa';

export function pad2(num: number): string {
  return String(Math.max(0, Math.floor(num))).padStart(2, '0');
}

/**
 * Formats hours and minutes into strict 24-hour HH:mm string (e.g., "09:30", "18:00").
 */
export function formatTime24(hours: number, minutes = 0): string {
  const safeH = ((Math.floor(hours) % 24) + 24) % 24;
  const safeM = ((Math.floor(minutes) % 60) + 60) % 60;
  return `${pad2(safeH)}:${pad2(safeM)}`;
}

export function isValidTime24(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim());
}

/**
 * Converts a Date or timestamp into strict 24-hour HH:mm in Africa/Addis_Ababa timezone.
 */
export function formatAddisTime24(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: AURA_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      hourCycle: 'h23',
    }).formatToParts(date);
    const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
    const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
    const normalizedHour = hour === '24' ? '00' : hour;
    return `${normalizedHour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
  } catch {
    return formatTime24(date.getHours(), date.getMinutes());
  }
}

/**
 * Converts a Date into YYYY-MM-DD in Africa/Addis_Ababa timezone.
 */
export function formatAddisDateIso(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: AURA_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value ?? String(date.getFullYear());
    const m = parts.find((p) => p.type === 'month')?.value ?? pad2(date.getMonth() + 1);
    const d = parts.find((p) => p.type === 'day')?.value ?? pad2(date.getDate());
    return `${y}-${m}-${d}`;
  } catch {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }
}

/**
 * Converts a Date (or Firestore Timestamp-like object with toDate()) into
 * "YYYY-MM-DD HH:mm" in Africa/Addis_Ababa strict 24-hour format.
 */
export function formatAddisDateTime24(
  input: Date | string | number | { toDate: () => Date } | null | undefined = new Date()
): string {
  if (!input) return '—';
  let date: Date;
  if (input instanceof Date) {
    date = input;
  } else if (typeof input === 'object' && typeof input.toDate === 'function') {
    date = input.toDate();
  } else if (typeof input === 'string' || typeof input === 'number') {
    const parsed = new Date(input);
    if (Number.isNaN(parsed.getTime())) {
      return typeof input === 'string' ? input : '—';
    }
    date = parsed;
  } else {
    return '—';
  }
  return `${formatAddisDateIso(date)} ${formatAddisTime24(date)}`;
}

/**
 * Normalizes any HH:mm input or Date object into strict 24-hour HH:mm format.
 */
export function toTime24String(value: string | Date): string {
  if (value instanceof Date) {
    return formatAddisTime24(value);
  }
  const match = value.trim().match(/^(\d{1,2}):(\d{1,2})$/);
  if (!match) return '00:00';
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return '00:00';
  }
  return formatTime24(h, m);
}

/**
 * Formats a start and end time into a 24-hour range with en-dash (e.g., "08:00–22:00").
 */
export function formatTimeRange24(start: string, end: string): string {
  return `${toTime24String(start)}–${toTime24String(end)}`;
}

/**
 * Formats a Date into YYYY-MM-DD HH:mm using strict 24-hour time in Africa/Addis_Ababa.
 */
export function formatDateTime24(date: Date = new Date()): string {
  return `${formatAddisDateIso(date)} ${formatAddisTime24(date)}`;
}

/**
 * Parses an HH:mm 24-hour string into minutes since 00:00 (supports "24:00" -> 1440).
 */
export function toMinutes24(value: string): number {
  const trimmed = String(value ?? '').trim();
  if (trimmed === '24:00') return 1440;
  const match = trimmed.match(/^(\d{1,2}):(\d{1,2})$/);
  if (!match) return 0;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  if (h === 24 && m === 0) return 1440;
  return Math.max(0, Math.min(23, h)) * 60 + Math.max(0, Math.min(59, m));
}

/**
 * Formats minutes since 00:00 into strict 24-hour HH:mm (wraps modulo 1440).
 */
export function formatMinutes24(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  return formatTime24(Math.floor(wrapped / 60), wrapped % 60);
}

/**
 * Converts a YYYY-MM-DD date string into an integer UTC epoch day index.
 */
export function isoDateToEpochDay(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return 0;
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

/**
 * Adds whole days to a YYYY-MM-DD date string safely without timezone drift.
 */
export function addDaysToIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

/**
 * Returns signed day difference (toIso - fromIso).
 */
export function diffDaysIso(fromIso: string, toIso: string): number {
  return isoDateToEpochDay(toIso) - isoDateToEpochDay(fromIso);
}

/**
 * Converts a local (Africa/Addis_Ababa) date + HH:mm pair into an absolute minute timeline integer.
 */
export function parseLocalDateTimeToEpochMin(isoDate: string, hhmm: string): number {
  return isoDateToEpochDay(isoDate) * 1440 + toMinutes24(hhmm);
}

/**
 * Generates clean 24-hour time slots for booking & calendar pickers (defaults to full 24/7 day).
 */
export function generateTimeSlots24(startHour = 0, endHour = 23, stepMinutes = 30): string[] {
  const slots: string[] = [];
  const lastMinute = endHour >= 23 ? 23 * 60 + (60 - stepMinutes) : endHour * 60;
  for (let total = startHour * 60; total <= lastMinute; total += stepMinutes) {
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (h < 24) {
      slots.push(formatTime24(h, m));
    }
  }
  return slots;
}

/**
 * Adds minutes to an HH:mm 24-hour string and wraps cleanly across midnight (strict 24-hour HH:mm).
 */
export function addMinutesToTime24(time24: string, minutesToAdd: number): string {
  const base = toMinutes24(time24);
  return formatMinutes24(base + minutesToAdd);
}

/**
 * Adds duration minutes to a YYYY-MM-DD + HH:mm start, returning end date, end time, and midnight wrap flag.
 */
export function addMinutesWithDateWrap(
  dateIso: string,
  startTime24: string,
  durationMinutes: number
): { endDate: string; endTime: string; crossesMidnight: boolean; dayOffset: number } {
  const startMin = toMinutes24(startTime24);
  const safeDuration = Math.max(1, Math.round(durationMinutes));
  const totalEndMin = startMin + safeDuration;
  const dayOffset = Math.floor(totalEndMin / 1440);
  const endTime = formatMinutes24(totalEndMin);
  const endDate = dayOffset === 0 ? dateIso : addDaysToIsoDate(dateIso, dayOffset);
  return {
    endDate,
    endTime,
    crossesMidnight: dayOffset > 0,
    dayOffset,
  };
}

/**
 * Returns true if a booking crosses midnight (either explicit endDate > date or endTime <= startTime).
 */
export function isOvernightInterval(
  dateIso: string,
  startTime: string,
  endTime: string,
  endDate?: string
): boolean {
  if (endDate && endDate > dateIso) return true;
  return toMinutes24(endTime) <= toMinutes24(startTime);
}

/**
 * Resolves the effective endDate of a booking interval.
 */
export function resolveEffectiveEndDate(
  dateIso: string,
  startTime: string,
  endTime: string,
  endDate?: string
): string {
  if (endDate && endDate >= dateIso) return endDate;
  return toMinutes24(endTime) <= toMinutes24(startTime)
    ? addDaysToIsoDate(dateIso, 1)
    : dateIso;
}

/**
 * Formats a booking interval clearly in strict 24-hour format, annotating next-day wrap when overnight.
 */
export function formatBookingIntervalLabel(
  dateIso: string,
  startTime: string,
  endTime: string,
  endDate?: string
): string {
  const s = toTime24String(startTime);
  const e = toTime24String(endTime);
  if (isOvernightInterval(dateIso, startTime, endTime, endDate)) {
    const resolvedEnd = resolveEffectiveEndDate(dateIso, startTime, endTime, endDate);
    return `${s}–${e} (+1d ${resolvedEnd.slice(5)})`;
  }
  return `${s}–${e}`;
}

/**
 * Formats a YYYY-MM-DD date string into a readable locale-safe editorial string without AM/PM.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatEditorialDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return `${DAYS[d.getUTCDay()]}, ${pad2(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function getTodayIso(): string {
  return formatAddisDateIso(new Date());
}

export function getNowAddisTime24(): string {
  return formatAddisTime24(new Date());
}
