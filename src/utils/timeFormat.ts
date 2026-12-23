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
 * Generates clean 24-hour time slots for booking & calendar pickers.
 */
export function generateTimeSlots24(startHour = 8, endHour = 21, stepMinutes = 60): string[] {
  const slots: string[] = [];
  for (let total = startHour * 60; total <= endHour * 60; total += stepMinutes) {
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (h < 24) {
      slots.push(formatTime24(h, m));
    }
  }
  return slots;
}

/**
 * Adds minutes to an HH:mm 24-hour string and returns a strict 24-hour HH:mm string.
 */
export function addMinutesToTime24(time24: string, minutesToAdd: number): string {
  const [h, m] = toTime24String(time24).split(':').map(Number);
  const total = Math.min(23 * 60 + 59, Math.max(0, h * 60 + m + minutesToAdd));
  return formatTime24(Math.floor(total / 60), total % 60);
}

/**
 * Formats a YYYY-MM-DD date string into a readable locale-safe editorial string without AM/PM.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatEditorialDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return `${DAYS[d.getDay()]}, ${pad2(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function getTodayIso(): string {
  return formatAddisDateIso(new Date());
}
