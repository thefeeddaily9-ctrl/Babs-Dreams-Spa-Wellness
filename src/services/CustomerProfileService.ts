import type { CustomerPreferences, CustomerProfile } from '@/src/types';
import type { GoogleIdentityPayload } from '@/src/services/GoogleAuthService';
import type { SupportedLang } from '@/src/i18n';
import { formatDateTime24 } from '@/src/utils/timeFormat';

const PROFILE_STORAGE_PREFIX = 'aura_customer_profile_';

export const DEFAULT_CUSTOMER_PREFERENCES: CustomerPreferences = {
  quietArrival: false,
  warmTowelNote: '',
  appointmentReminders: true,
};

function getStorageKey(uid: string): string {
  return `${PROFILE_STORAGE_PREFIX}${uid}`;
}

export function validateCustomerPhone(phone: string): boolean {
  const cleaned = phone.trim();
  if (!cleaned) return true; // Optional until verified booking flow requires it
  const digitsOnly = cleaned.replace(/[^\d]/g, '');
  return digitsOnly.length >= 7 && digitsOnly.length <= 15;
}

/**
 * Safe UID-keyed merge strategy:
 * - Always updates Google-controlled identity fields from the authenticated identity.
 * - Preserves customer-owned fields (phoneNumber, phoneVerified, preferredLanguage, preferences, createdAt).
 * - Never overwrites a manually verified phone number with a blank or unavailable Google phone field.
 * - Never treats Google Sign-In as automatic phone verification.
 */
export function mergeGoogleIdentityIntoProfile(
  identity: GoogleIdentityPayload,
  existing: CustomerProfile | null,
  fallbackLanguage: SupportedLang = 'en'
): CustomerProfile {
  const now24 = formatDateTime24(new Date());

  const resolvedPhone = existing?.phoneVerified
    ? existing.phoneNumber
    : existing?.phoneNumber?.trim()
    ? existing.phoneNumber
    : identity.googlePhoneNumber?.trim() ?? '';

  return {
    uid: identity.uid,
    displayName: identity.displayName,
    firstName: identity.firstName,
    lastName: identity.lastName,
    email: identity.email,
    emailVerified: identity.emailVerified,
    photoURL: identity.photoURL,
    phoneNumber: resolvedPhone,
    // Google sign-in never automatically verifies a customer's phone number.
    phoneVerified: existing?.phoneVerified ?? false,
    provider: 'google.com',
    providerUserId: identity.providerUserId,
    preferredLanguage: existing?.preferredLanguage ?? fallbackLanguage,
    preferences: existing?.preferences ?? { ...DEFAULT_CUSTOMER_PREFERENCES },
    createdAt: existing?.createdAt ?? now24,
    updatedAt: now24,
    lastLoginAt: now24,
  };
}

/**
 * Local UID-scoped persistence adapter.
 * When Firestore is provisioned, replace read/write bodies with
 * `getDoc(doc(db, 'customers', uid))` and `setDoc(..., { merge: true })`.
 */
export function loadCustomerProfileByUid(uid: string): CustomerProfile | null {
  if (!uid || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CustomerProfile;
    return parsed?.uid === uid ? parsed : null;
  } catch {
    return null;
  }
}

export function saveCustomerProfileByUid(profile: CustomerProfile): CustomerProfile {
  if (!profile.uid || typeof window === 'undefined') return profile;
  const normalized: CustomerProfile = {
    ...profile,
    updatedAt: formatDateTime24(new Date()),
  };
  try {
    window.localStorage.setItem(getStorageKey(profile.uid), JSON.stringify(normalized));
  } catch {
    // ignore storage quota or privacy restrictions
  }
  return normalized;
}

export function applyCustomerOwnedUpdates(
  profile: CustomerProfile,
  patch: {
    phoneNumber?: string;
    preferredLanguage?: SupportedLang;
    preferences?: Partial<CustomerPreferences>;
  }
): CustomerProfile {
  const phoneChanged =
    typeof patch.phoneNumber === 'string' &&
    patch.phoneNumber.trim() !== profile.phoneNumber.trim();

  return saveCustomerProfileByUid({
    ...profile,
    phoneNumber:
      typeof patch.phoneNumber === 'string' ? patch.phoneNumber.trim() : profile.phoneNumber,
    // Changing the phone number resets verification until the separate verification flow completes.
    phoneVerified: phoneChanged ? false : profile.phoneVerified,
    preferredLanguage: patch.preferredLanguage ?? profile.preferredLanguage,
    preferences: patch.preferences
      ? { ...profile.preferences, ...patch.preferences }
      : profile.preferences,
  });
}

export function clearActiveCustomerMemory(): void {
  // Placeholder hook for clearing any volatile session caches on sign-out/account switch.
  // UID-scoped persistent records remain isolated per UID and are never read cross-account.
}
