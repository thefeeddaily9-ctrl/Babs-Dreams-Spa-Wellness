import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '@/src/services/firebase/config';
import { handleFirestoreError, OperationType } from '@/src/services/firebase/errorHandler';
import { COLLECTIONS } from './collections';
import type { FirebaseGoogleIdentity } from '@/src/services/auth/googleAuthService';
import { normalizeEthiopianPhone } from '@/src/services/auth/phoneVerificationService';
import type { CustomerPreferences, CustomerProfile } from '@/src/types';
import type { SupportedLang } from '@/src/i18n';
import { formatAddisDateTime24 } from '@/src/utils/timeFormat';
import { DEFAULT_CUSTOMER_PREFERENCES } from '@/src/services/CustomerProfileService';

export interface FirestoreUserDoc {
  uid: string;
  displayName?: string;
  firstName?: string;
  lastName?: string;
  email: string;
  emailNormalized: string;
  emailVerified: boolean;
  photoURL?: string | null;
  phoneNumber?: string;
  phoneNumberNormalized?: string;
  phoneVerified?: boolean;
  provider?: 'google.com' | 'phone';
  providerUserId?: string;
  preferredLanguage: SupportedLang;
  accountType: 'CUSTOMER' | 'STAFF' | 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
  createdAt?: unknown;
  updatedAt?: unknown;
  lastLoginAt?: unknown;
}

function mapFirestoreUserToCustomerProfile(
  userDoc: FirestoreUserDoc,
  prefs: CustomerPreferences
): CustomerProfile {
  return {
    uid: userDoc.uid,
    displayName: userDoc.displayName ?? '',
    firstName: userDoc.firstName ?? '',
    lastName: userDoc.lastName ?? '',
    email: userDoc.email,
    emailVerified: Boolean(userDoc.emailVerified),
    photoURL: userDoc.photoURL ?? null,
    phoneNumber: userDoc.phoneNumber ?? '',
    phoneVerified: Boolean(userDoc.phoneVerified),
    provider: 'google.com',
    providerUserId: userDoc.providerUserId ?? userDoc.uid,
    preferredLanguage: userDoc.preferredLanguage ?? 'en',
    preferences: prefs,
    createdAt: formatAddisDateTime24(userDoc.createdAt as { toDate: () => Date } | string | null),
    updatedAt: formatAddisDateTime24(userDoc.updatedAt as { toDate: () => Date } | string | null),
    lastLoginAt: formatAddisDateTime24(userDoc.lastLoginAt as { toDate: () => Date } | string | null),
  };
}

export async function fetchCustomerPreferences(uid: string): Promise<CustomerPreferences> {
  if (!db) return { ...DEFAULT_CUSTOMER_PREFERENCES };
  const path = `${COLLECTIONS.customerPreferences}/${uid}`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.customerPreferences, uid));
    if (!snap.exists()) return { ...DEFAULT_CUSTOMER_PREFERENCES };
    const data = snap.data() as Partial<CustomerPreferences>;
    return {
      quietArrival: Boolean(data.quietArrival),
      appointmentReminders: data.appointmentReminders !== false,
      warmTowelNote: typeof data.warmTowelNote === 'string' ? data.warmTowelNote : '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Safe UID-keyed Google identity sync into `users/{uid}` and `customerPreferences/{uid}`.
 * - Creates the profile cleanly as `accountType: 'CUSTOMER'` with `phoneVerified: false` on first sign-in.
 * - On returning sign-in, updates ONLY Google-owned fields + `lastLoginAt` while preserving
 *   `phoneNumber`, `phoneVerified`, `preferredLanguage`, `accountType`, `status`, and `createdAt`.
 */
export async function syncGoogleIdentityToFirestore(
  identity: FirebaseGoogleIdentity,
  fallbackLanguage: SupportedLang = 'en'
): Promise<CustomerProfile> {
  if (!db) {
    throw new Error('Firestore is not initialized.');
  }

  const userPath = `${COLLECTIONS.users}/${identity.uid}`;
  const userRef = doc(db, COLLECTIONS.users, identity.uid);

  let existing: FirestoreUserDoc | null = null;
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      existing = snap.data() as FirestoreUserDoc;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!existing) {
    const phoneNorm = normalizeEthiopianPhone(identity.phoneNumber ?? '');
    const createPayload = {
      uid: identity.uid,
      displayName: identity.displayName.slice(0, 120),
      firstName: identity.firstName.slice(0, 80),
      lastName: identity.lastName.slice(0, 80),
      email: identity.email.slice(0, 200),
      emailNormalized: identity.emailNormalized.slice(0, 200),
      emailVerified: Boolean(identity.emailVerified),
      photoURL: identity.photoURL ? identity.photoURL.slice(0, 600) : null,
      phoneNumber: phoneNorm.raw.slice(0, 32),
      phoneNumberNormalized: phoneNorm.normalizedE164.slice(0, 24),
      // Google Sign-In NEVER automatically verifies a phone number
      phoneVerified: false,
      provider: 'google.com' as const,
      providerUserId: identity.providerUserId.slice(0, 128),
      preferredLanguage: fallbackLanguage,
      accountType: 'CUSTOMER' as const,
      status: 'ACTIVE' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
    };

    try {
      await setDoc(userRef, createPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }

    const prefsRef = doc(db, COLLECTIONS.customerPreferences, identity.uid);
    const prefsPath = `${COLLECTIONS.customerPreferences}/${identity.uid}`;
    try {
      await setDoc(prefsRef, {
        uid: identity.uid,
        quietArrival: false,
        appointmentReminders: true,
        warmTowelNote: '',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, prefsPath);
    }

    const nowStr = formatAddisDateTime24(new Date());
    return {
      uid: identity.uid,
      displayName: createPayload.displayName,
      firstName: createPayload.firstName,
      lastName: createPayload.lastName,
      email: createPayload.email,
      emailVerified: createPayload.emailVerified,
      photoURL: createPayload.photoURL,
      phoneNumber: createPayload.phoneNumber,
      phoneVerified: false,
      provider: 'google.com',
      providerUserId: createPayload.providerUserId,
      preferredLanguage: fallbackLanguage,
      preferences: { ...DEFAULT_CUSTOMER_PREFERENCES },
      createdAt: nowStr,
      updatedAt: nowStr,
      lastLoginAt: nowStr,
    };
  }

  // Returning user — preserve customer-owned fields, update Google-controlled identity only
  const safeEmail = (identity.email || existing.email || '').slice(0, 200);
  const safeEmailNormalized = (identity.emailNormalized || existing.emailNormalized || safeEmail.toLowerCase()).slice(0, 200);
  const safePhoto = identity.photoURL && /^https?:\/\//i.test(identity.photoURL)
    ? identity.photoURL.slice(0, 600)
    : existing.photoURL ?? null;

  const updatePayload = {
    displayName: (identity.displayName || existing.displayName || '').slice(0, 120),
    firstName: (identity.firstName || existing.firstName || '').slice(0, 80),
    lastName: (identity.lastName || existing.lastName || '').slice(0, 80),
    email: safeEmail,
    emailNormalized: safeEmailNormalized,
    emailVerified: Boolean(identity.emailVerified),
    photoURL: safePhoto,
    provider: 'google.com' as const,
    providerUserId: identity.providerUserId.slice(0, 128),
    updatedAt: serverTimestamp(),
    lastLoginAt: serverTimestamp(),
  };

  try {
    await updateDoc(userRef, updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  const prefs = await fetchCustomerPreferences(identity.uid);
  return mapFirestoreUserToCustomerProfile(
    {
      ...existing,
      ...updatePayload,
      lastLoginAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    prefs
  );
}

/**
 * Persists customer-owned fields (`phoneNumber`, `preferredLanguage`, and `customerPreferences/{uid}`).
 * - Validates phone format before writing.
 * - Resets `phoneVerified: true -> false` when `phoneNumber` changes (permitted by hardened rules).
 * - Never sets `phoneVerified: false -> true`, `accountType`, or `status`.
 */
export async function updateCustomerOwnedProfileInFirestore(
  uid: string,
  patch: {
    phoneNumber?: string;
    preferredLanguage?: SupportedLang;
    preferences?: Partial<CustomerPreferences>;
  }
): Promise<void> {
  if (!db) return;

  if (patch.phoneNumber !== undefined || patch.preferredLanguage !== undefined) {
    const userPath = `${COLLECTIONS.users}/${uid}`;
    const userRef = doc(db, COLLECTIONS.users, uid);
    const userUpdate: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.phoneNumber !== undefined) {
      const normalized = normalizeEthiopianPhone(patch.phoneNumber);
      if (!normalized.valid) {
        throw new Error(normalized.error ?? 'Invalid phone number format.');
      }
      userUpdate.phoneNumber = normalized.raw.slice(0, 32);
      userUpdate.phoneNumberNormalized = normalized.normalizedE164.slice(0, 24);
      // Read current doc to reset phoneVerified ONLY if phone number actually changed
      try {
        const currentSnap = await getDoc(userRef);
        if (currentSnap.exists()) {
          const cur = currentSnap.data() as FirestoreUserDoc;
          if (cur.phoneVerified === true && cur.phoneNumber !== userUpdate.phoneNumber) {
            userUpdate.phoneVerified = false;
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, userPath);
      }
    }
    if (patch.preferredLanguage !== undefined) {
      userUpdate.preferredLanguage = patch.preferredLanguage;
    }
    try {
      await updateDoc(userRef, userUpdate);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  }

  if (patch.preferences) {
    const prefsPath = `${COLLECTIONS.customerPreferences}/${uid}`;
    const existingPrefs = await fetchCustomerPreferences(uid);
    const nextPrefs = {
      uid,
      quietArrival: patch.preferences.quietArrival ?? existingPrefs.quietArrival,
      appointmentReminders:
        patch.preferences.appointmentReminders ?? existingPrefs.appointmentReminders,
      warmTowelNote: (patch.preferences.warmTowelNote ?? existingPrefs.warmTowelNote).slice(0, 400),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, COLLECTIONS.customerPreferences, uid), nextPrefs);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, prefsPath);
    }
  }
}
