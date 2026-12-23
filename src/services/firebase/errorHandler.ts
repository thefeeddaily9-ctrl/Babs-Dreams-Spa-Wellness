import { auth } from './config';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

/**
 * Required structured Firestore error wrapper preserving auth and path context
 * for diagnosing security-rule denials without exposing secrets.
 */
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const user = auth?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface AppErrorSummary {
  code: string;
  message: string;
}

/**
 * Maps Firebase Auth / Firestore / Storage error codes into safe, user-friendly
 * messages without leaking internal stack traces or secrets.
 */
export function mapFirebaseErrorMessage(error: unknown): AppErrorSummary {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  const rawMessage = error instanceof Error ? error.message.toLowerCase() : '';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return { code: 'popup_closed', message: 'Sign-in window was closed before completion.' };
  }
  if (code === 'auth/popup-blocked') {
    return { code: 'popup_blocked', message: 'Your browser blocked the sign-in popup. Please allow popups and try again.' };
  }
  if (code === 'auth/network-request-failed' || rawMessage.includes('offline')) {
    return { code: 'network_error', message: 'Network connection interrupted. Please check your internet and try again.' };
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return { code: 'account_conflict', message: 'An account already exists with this email using a different sign-in method.' };
  }
  if (code === 'auth/operation-not-allowed') {
    return { code: 'provider_disabled', message: 'This sign-in provider is not yet enabled in Firebase Authentication.' };
  }
  if (code === 'auth/user-token-expired' || code === 'auth/requires-recent-login') {
    return { code: 'session_expired', message: 'Your session expired. Please sign in again.' };
  }
  if (code === 'auth/unauthorized-domain') {
    return { code: 'unauthorized_domain', message: 'This domain must be added to Authorized Domains in Firebase Authentication.' };
  }
  if (code === 'permission-denied' || code === 'storage/unauthorized') {
    return { code: 'permission_denied', message: 'You do not have permission to perform this action.' };
  }
  if (code === 'resource-exhausted' || rawMessage.includes('quota exceeded')) {
    return { code: 'quota_exceeded', message: 'Database daily quota reached. Please try again after midnight Pacific or upgrade the Firebase plan.' };
  }
  if (code === 'unavailable') {
    return { code: 'service_unavailable', message: 'The service is temporarily unavailable. Please try again shortly.' };
  }
  if (code === 'storage/canceled') {
    return { code: 'upload_canceled', message: 'File upload was cancelled.' };
  }
  if (code === 'storage/quota-exceeded') {
    return { code: 'storage_quota', message: 'Storage quota exceeded.' };
  }
  if (code === 'unauthenticated') {
    return { code: 'unauthenticated', message: 'Please sign in to continue.' };
  }

  return {
    code: code || 'unknown_error',
    message: 'Something went wrong while communicating with the backend. Please try again.',
  };
}
