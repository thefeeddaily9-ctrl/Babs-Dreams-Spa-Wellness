import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { db } from '@/src/services/firebase/config';
import { handleFirestoreError, OperationType } from '@/src/services/firebase/errorHandler';
import { COLLECTIONS } from '@/src/services/firestore/collections';

/**
 * Phase 2 Booking Schema & Read Repository.
 *
 * NOTE (Phase 2 Exclusions):
 * Live slot availability calculation, atomic resource reservations,
 * double-booking prevention, Chapa/Telebirr verification, and deposit math
 * belong to Phases 3 & 4 and are intentionally NOT implemented here.
 */
export interface FirestoreBookingDoc {
  id: string;
  bookingReference: string;
  customerUid: string;
  customerNameSnapshot?: string;
  customerPhoneSnapshot?: string;
  customerEmailSnapshot?: string;
  serviceIds?: string[];
  serviceNameSnapshots?: string[];
  bookingDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm (24h)
  endTime: string; // HH:mm (24h)
  assignedStaffUids?: string[];
  resourceIds?: string[];
  bookingSource: 'ONLINE' | 'PHONE' | 'WALK_IN' | 'ADMIN';
  bookingStatus: string;
  paymentStatus: string;
  priceETB?: number | null;
  depositRequiredETB?: number | null;
  amountPaidETB?: number | null;
  remainingBalanceETB?: number | null;
  customerNotes?: string;
  internalNotes?: string;
  participantCount?: number;
  createdByUid: string;
}

export async function fetchBookingsForCustomer(
  customerUid: string,
  maxResults = 30
): Promise<FirestoreBookingDoc[]> {
  if (!db || !customerUid) return [];
  const path = COLLECTIONS.bookings;
  try {
    const q = query(
      collection(db, COLLECTIONS.bookings),
      where('customerUid', '==', customerUid),
      orderBy('bookingDate', 'desc'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<FirestoreBookingDoc, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchRecentBookingsForStaff(
  maxResults = 50
): Promise<FirestoreBookingDoc[]> {
  if (!db) return [];
  const path = COLLECTIONS.bookings;
  try {
    const q = query(
      collection(db, COLLECTIONS.bookings),
      orderBy('bookingDate', 'desc'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<FirestoreBookingDoc, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAssignedBookingsForOperator(
  staffUid: string,
  maxResults = 30
): Promise<FirestoreBookingDoc[]> {
  if (!db || !staffUid) return [];
  const path = COLLECTIONS.bookings;
  try {
    const q = query(
      collection(db, COLLECTIONS.bookings),
      where('assignedStaffUids', 'array-contains', staffUid),
      orderBy('bookingDate', 'desc'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<FirestoreBookingDoc, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
