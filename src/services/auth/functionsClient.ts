import { httpsCallable } from 'firebase/functions';
import { functionsClient } from '@/src/services/firebase/config';

/**
 * Typed client bindings for privileged Firebase Cloud Functions (Blaze plan).
 * When Functions are not yet deployed, callers handle errors gracefully without faking success.
 */
export const callCreateStaffInvitation = (payload: {
  email: string;
  role: string;
  department: string;
  assignedServices: string[];
  expiresInDays?: number;
}) => {
  if (!functionsClient) throw new Error('Firebase Functions not initialized.');
  return httpsCallable<typeof payload, { ok: boolean; invitationId: string }>(
    functionsClient,
    'createStaffInvitation'
  )(payload);
};

export const callAcceptStaffInvitation = (invitationId: string) => {
  if (!functionsClient) throw new Error('Firebase Functions not initialized.');
  return httpsCallable<{ invitationId: string }, { ok: boolean; role: string }>(
    functionsClient,
    'acceptStaffInvitation'
  )({ invitationId });
};

export const callRevokeStaffInvitation = (invitationId: string) => {
  if (!functionsClient) throw new Error('Firebase Functions not initialized.');
  return httpsCallable<{ invitationId: string }, { ok: boolean }>(
    functionsClient,
    'revokeStaffInvitation'
  )({ invitationId });
};

export const callAssignStaffRole = (uid: string, role: string) => {
  if (!functionsClient) throw new Error('Firebase Functions not initialized.');
  return httpsCallable<{ uid: string; role: string }, { ok: boolean; role: string }>(
    functionsClient,
    'assignStaffRole'
  )({ uid, role });
};

export const callSetStaffStatus = (uid: string, status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED') => {
  if (!functionsClient) throw new Error('Firebase Functions not initialized.');
  return httpsCallable<{ uid: string; status: string }, { ok: boolean; status: string }>(
    functionsClient,
    'setStaffStatus'
  )({ uid, status });
};
