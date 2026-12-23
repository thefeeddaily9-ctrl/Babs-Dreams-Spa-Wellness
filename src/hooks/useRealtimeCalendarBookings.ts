import { useCallback, useEffect, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { db, getFirebaseConfigStatus } from '@/src/services/firebase/config';
import { COLLECTIONS } from '@/src/services/firestore/collections';
import { useAuth } from '@/src/hooks/useAuth';
import { useAura } from '@/src/app/providers/AuraProvider';
import type { BookingRecord } from '@/src/types';
import { mapFirestoreBookingToRecord } from '@/src/services/bookings/calendarEngine';
import type { FirestoreBookingDoc } from '@/src/services/bookings/bookingRepository';
import { formatAddisTime24 } from '@/src/utils/timeFormat';

export type CalendarConnectionState = 'connected' | 'loading' | 'preview' | 'error' | 'offline';

export interface UseRealtimeCalendarBookingsResult {
  bookings: BookingRecord[];
  source: 'live' | 'preview';
  loading: boolean;
  error: string | null;
  connectionState: CalendarConnectionState;
  lastUpdatedAt: string | null;
  refresh: () => void;
}

/**
 * Subscribes cleanly to real Firebase `bookings` within `[startDate, endDate]`
 * using the existing `(bookingDate ASC, startTime ASC)` composite index.
 *
 * Security & Honesty rules:
 * - Gated on authReady + isAuthenticated + staff booking read permissions so
 *   unauthenticated visitors never emit Firestore permission-denied noise.
 * - Never silently substitutes sample data when an authenticated live query fails.
 */
export function useRealtimeCalendarBookings(
  startDate: string,
  endDate: string
): UseRealtimeCalendarBookingsResult {
  const { authReady, isAuthenticated, effectiveRole, can } = useAuth();
  const { bookings: previewBookings, staff, resources } = useAura();
  const [liveBookings, setLiveBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const firebaseConfigured = getFirebaseConfigStatus().configured && Boolean(db);
  const canReadLiveBookings =
    firebaseConfigured &&
    authReady &&
    isAuthenticated &&
    (effectiveRole === 'SUPER_ADMIN' ||
      effectiveRole === 'MANAGER' ||
      effectiveRole === 'RECEPTIONIST' ||
      can('edit_bookings') ||
      can('create_bookings'));

  const refresh = useCallback(() => {
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!canReadLiveBookings || !db) {
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    const q = query(
      collection(db, COLLECTIONS.bookings),
      where('bookingDate', '>=', startDate),
      where('bookingDate', '<=', endDate),
      orderBy('bookingDate', 'asc'),
      orderBy('startTime', 'asc'),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const mapped = snapshot.docs.map((d) =>
          mapFirestoreBookingToRecord(
            {
              id: d.id,
              ...(d.data() as Omit<FirestoreBookingDoc, 'id'>),
            },
            staff,
            resources
          )
        );
        setLiveBookings(mapped);
        setLastUpdatedAt(formatAddisTime24(new Date()));
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(err.message || 'Unable to load real-time bookings from Firebase.');
        setLoading(false);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [canReadLiveBookings, startDate, endDate, staff, resources, reloadTick]);

  if (!canReadLiveBookings) {
    return {
      bookings: previewBookings,
      source: 'preview',
      loading: false,
      error: null,
      connectionState: firebaseConfigured ? 'preview' : 'offline',
      lastUpdatedAt: null,
      refresh,
    };
  }

  return {
    bookings: error ? [] : liveBookings,
    source: 'live',
    loading,
    error,
    connectionState: error ? 'error' : loading ? 'loading' : 'connected',
    lastUpdatedAt,
    refresh,
  };
}
