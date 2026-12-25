import type {
  BookingSource,
  BookingStatus,
  PaymentStatus,
} from '@/src/types';

export type CalendarViewMode = 'day' | 'week' | 'month' | 'schedule';
export type CalendarOrganizeMode = 'appointments' | 'availability';
export type CalendarThemeMode = 'light' | 'dark';

export interface CalendarFilterState {
  search: string;
  staffId?: string; // Legacy optional — Bab's Dreams schedules by service capacity
  serviceId: string; // 'all' | service.id
  category: string; // 'all' | ServiceCategory | 'VIP'
  resourceId: string; // 'all' | resource.id / name substring
  bookingStatus: 'all' | BookingStatus;
  paymentStatus: 'all' | PaymentStatus;
  source: 'all' | BookingSource;
}

export const EMPTY_CALENDAR_FILTERS: CalendarFilterState = {
  search: '',
  staffId: 'all',
  serviceId: 'all',
  category: 'all',
  resourceId: 'all',
  bookingStatus: 'all',
  paymentStatus: 'all',
  source: 'all',
};

export interface PrefillSlot {
  date: string;
  startTime: string;
  serviceId?: string;
  resourceId?: string;
  source?: BookingSource;
}
