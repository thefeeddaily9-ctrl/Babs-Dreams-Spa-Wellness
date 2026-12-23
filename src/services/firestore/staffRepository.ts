import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '@/src/services/firebase/config';
import { handleFirestoreError, OperationType } from '@/src/services/firebase/errorHandler';
import { COLLECTIONS } from './collections';
import { ROLE_DEFAULT_PERMISSIONS } from '@/src/services/auth/permissions';
import type {
  InvitationStatus,
  PermissionKey,
  StaffInvitationRecord,
  StaffProfileRecord,
  StaffRoleCode,
} from '@/src/services/auth/types';
import type { ServiceCategory } from '@/src/types';
import { formatAddisDateTime24 } from '@/src/utils/timeFormat';

function toStaffRecord(id: string, data: Record<string, unknown>): StaffProfileRecord {
  return {
    uid: String(data.uid ?? id),
    displayName: String(data.displayName ?? ''),
    email: String(data.email ?? ''),
    emailNormalized: String(data.emailNormalized ?? ''),
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : null,
    role: data.role as StaffRoleCode,
    permissions: Array.isArray(data.permissions) ? (data.permissions as PermissionKey[]) : [],
    assignedServices: Array.isArray(data.assignedServices)
      ? (data.assignedServices as ServiceCategory[])
      : [],
    department: String(data.department ?? ''),
    status: (data.status as StaffProfileRecord['status']) ?? 'INVITED',
    invitationId: typeof data.invitationId === 'string' ? data.invitationId : null,
    createdAt: formatAddisDateTime24(data.createdAt as { toDate: () => Date } | string | null),
    updatedAt: formatAddisDateTime24(data.updatedAt as { toDate: () => Date } | string | null),
    activatedAt: data.activatedAt
      ? formatAddisDateTime24(data.activatedAt as { toDate: () => Date } | string | null)
      : null,
    lastActiveAt: data.lastActiveAt
      ? formatAddisDateTime24(data.lastActiveAt as { toDate: () => Date } | string | null)
      : null,
  };
}

function isInviteExpired(expiresAt: unknown): boolean {
  if (!expiresAt) return false;
  if (typeof expiresAt === 'object' && expiresAt !== null && 'toMillis' in expiresAt) {
    const fn = (expiresAt as { toMillis: () => number }).toMillis;
    if (typeof fn === 'function') return fn.call(expiresAt) < Date.now();
  }
  if (typeof expiresAt === 'string') {
    const parsed = Date.parse(expiresAt);
    return Number.isFinite(parsed) && parsed < Date.now();
  }
  return false;
}

function toInvitationRecord(id: string, data: Record<string, unknown>): StaffInvitationRecord {
  const rawStatus = (data.status as InvitationStatus) ?? 'PENDING';
  const effectiveStatus: InvitationStatus =
    rawStatus === 'PENDING' && isInviteExpired(data.expiresAt) ? 'EXPIRED' : rawStatus;

  return {
    id,
    emailNormalized: String(data.emailNormalized ?? ''),
    role: data.role as StaffRoleCode,
    permissions: Array.isArray(data.permissions) ? (data.permissions as PermissionKey[]) : [],
    assignedServices: Array.isArray(data.assignedServices)
      ? (data.assignedServices as ServiceCategory[])
      : [],
    department: String(data.department ?? ''),
    status: effectiveStatus,
    invitedBy: String(data.invitedBy ?? ''),
    createdAt: formatAddisDateTime24(data.createdAt as { toDate: () => Date } | string | null),
    expiresAt: formatAddisDateTime24(data.expiresAt as { toDate: () => Date } | string | null),
    acceptedAt: data.acceptedAt
      ? formatAddisDateTime24(data.acceptedAt as { toDate: () => Date } | string | null)
      : null,
    acceptedByUid: typeof data.acceptedByUid === 'string' ? data.acceptedByUid : null,
  };
}

export async function fetchStaffProfileByUid(uid: string): Promise<StaffProfileRecord | null> {
  if (!db) return null;
  const path = `${COLLECTIONS.staff}/${uid}`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.staff, uid));
    if (!snap.exists()) return null;
    return toStaffRecord(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listStaffProfiles(maxResults = 50): Promise<StaffProfileRecord[]> {
  if (!db) return [];
  const path = COLLECTIONS.staff;
  try {
    const q = query(collection(db, COLLECTIONS.staff), limit(maxResults));
    const snap = await getDocs(q);
    return snap.docs.map((d) => toStaffRecord(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listStaffInvitations(maxResults = 50): Promise<StaffInvitationRecord[]> {
  if (!db) return [];
  const path = COLLECTIONS.staffInvitations;
  try {
    const q = query(
      collection(db, COLLECTIONS.staffInvitations),
      orderBy('createdAt', 'desc'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => toInvitationRecord(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function findPendingInvitationForEmail(
  email: string
): Promise<StaffInvitationRecord | null> {
  if (!db || !email.trim()) return null;
  const emailNormalized = email.trim().toLowerCase();
  const path = COLLECTIONS.staffInvitations;
  try {
    const q = query(
      collection(db, COLLECTIONS.staffInvitations),
      where('emailNormalized', '==', emailNormalized),
      where('status', '==', 'PENDING'),
      limit(5)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    for (const d of snap.docs) {
      const record = toInvitationRecord(d.id, d.data() as Record<string, unknown>);
      if (record.status === 'PENDING') {
        return record;
      }
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Super Admin creates a staff invitation document.
 * In production Blaze deployments, prefer calling Cloud Function `createStaffInvitation`
 * so an immutable backend auditLog entry is written simultaneously.
 */
export async function createStaffInvitationDoc(input: {
  email: string;
  role: StaffRoleCode;
  assignedServices: ServiceCategory[];
  department: string;
  invitedByUid: string;
  expiresInDays?: number;
}): Promise<StaffInvitationRecord> {
  if (!db) throw new Error('Firestore is not initialized.');
  const emailNormalized = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalized) || emailNormalized.length > 200) {
    throw new Error('Please enter a valid staff email address.');
  }

  // Prevent duplicate active PENDING invitations for the same normalized email
  const existingPending = await findPendingInvitationForEmail(emailNormalized);
  if (existingPending) {
    throw new Error('An active pending invitation already exists for this email address.');
  }

  const invId = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `${COLLECTIONS.staffInvitations}/${invId}`;
  const days = Math.min(Math.max(input.expiresInDays ?? 7, 1), 30);
  const expiresDate = new Date(Date.now() + days * 86400 * 1000);
  const permissions = ROLE_DEFAULT_PERMISSIONS[input.role] ?? [];

  try {
    await setDoc(doc(db, COLLECTIONS.staffInvitations, invId), {
      emailNormalized,
      role: input.role,
      permissions,
      assignedServices: input.assignedServices,
      department: input.department.trim().slice(0, 80),
      status: 'PENDING',
      invitedBy: input.invitedByUid,
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromDate(expiresDate),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    id: invId,
    emailNormalized,
    role: input.role,
    permissions,
    assignedServices: input.assignedServices,
    department: input.department.trim(),
    status: 'PENDING',
    invitedBy: input.invitedByUid,
    createdAt: formatAddisDateTime24(new Date()),
    expiresAt: formatAddisDateTime24(expiresDate),
    acceptedAt: null,
    acceptedByUid: null,
  };
}

export async function revokeStaffInvitationDoc(invitationId: string): Promise<void> {
  if (!db) return;
  const path = `${COLLECTIONS.staffInvitations}/${invitationId}`;
  const ref = doc(db, COLLECTIONS.staffInvitations, invitationId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error('Invitation record was not found.');
    }
    const status = (snap.data() as Record<string, unknown>).status;
    if (status !== 'PENDING') {
      throw new Error(`Only PENDING invitations can be revoked (current: ${String(status)}).`);
    }
    await updateDoc(ref, {
      status: 'REVOKED',
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('not found') || error.message.includes('Only PENDING'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
