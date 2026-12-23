export type GoogleAuthErrorCode =
  | 'config_missing'
  | 'popup_closed'
  | 'popup_blocked'
  | 'network_error'
  | 'provider_error';

export interface GoogleIdentityPayload {
  uid: string;
  displayName: string;
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  photoURL: string | null;
  provider: 'google.com';
  providerUserId: string;
  googlePhoneNumber: string | null;
}

export interface GoogleAuthResult {
  ok: boolean;
  identity?: GoogleIdentityPayload;
  errorCode?: GoogleAuthErrorCode;
  errorDetail?: string;
}

const REQUIRED_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

export function getMissingFirebaseConfigKeys(): string[] {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  return REQUIRED_ENV_KEYS.filter((key) => {
    const val = env[key];
    return !val || val.trim().length === 0 || val.startsWith('MY_');
  });
}

export function isFirebaseAuthConfigured(): boolean {
  return getMissingFirebaseConfigKeys().length === 0;
}

export function getFirebaseAuthSetupChecklist(): string[] {
  return [
    'Firebase project configuration (firebase-applet-config.json or VITE_FIREBASE_* environment variables)',
    'Google Sign-In provider enabled inside Firebase Authentication',
    'Authorized JavaScript origin / domain registered for this preview URL',
    'Firestore database & security rules scoped to authenticated customer UID',
  ];
}

/**
 * Splits a Google display name cleanly into first/last names without inventing data.
 */
export function splitDisplayName(displayName: string): { firstName: string; lastName: string } {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(' '),
  };
}

/**
 * Maps a raw Firebase/Google User object to the normalized AURA identity payload.
 * Kept pure so the real Firebase SDK callback can feed it directly once provisioned.
 */
export function mapProviderUserToIdentity(user: {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  emailVerified?: boolean;
  photoURL?: string | null;
  phoneNumber?: string | null;
  providerData?: Array<{ providerId?: string; uid?: string }>;
}): GoogleIdentityPayload {
  const googleProvider = user.providerData?.find((p) => p.providerId === 'google.com');
  const displayName = (user.displayName ?? '').trim();
  const { firstName, lastName } = splitDisplayName(displayName);

  return {
    uid: user.uid,
    displayName: displayName || (user.email ? user.email.split('@')[0] : ''),
    firstName,
    lastName,
    email: (user.email ?? '').trim(),
    emailVerified: Boolean(user.emailVerified),
    photoURL: user.photoURL && user.photoURL.trim().length > 0 ? user.photoURL.trim() : null,
    provider: 'google.com',
    providerUserId: googleProvider?.uid ?? user.uid,
    googlePhoneNumber: user.phoneNumber ?? null,
  };
}

/**
 * Authentication service boundary for Google Sign-In.
 *
 * IMPORTANT: No Firebase credentials are invented and no fake sign-in is returned.
 * Until a real Firebase project and Google OAuth provider are configured via
 * AI Studio Firebase Setup / environment variables, `signInWithGoogle()` returns
 * `{ ok: false, errorCode: 'config_missing' }`.
 */
export async function signInWithGoogle(): Promise<GoogleAuthResult> {
  if (!isFirebaseAuthConfigured()) {
    return {
      ok: false,
      errorCode: 'config_missing',
      errorDetail: `Missing configuration: ${getMissingFirebaseConfigKeys().join(', ')}`,
    };
  }

  return {
    ok: false,
    errorCode: 'provider_error',
    errorDetail: 'Firebase SDK binding is pending project provisioning.',
  };
}

export async function signOutCustomer(): Promise<void> {
  // When Firebase Auth is provisioned, call `signOut(auth)` here.
  return;
}

export function subscribeToAuthState(
  onUserChanged: (identity: GoogleIdentityPayload | null) => void
): () => void {
  // When Firebase Auth is provisioned, wire `onAuthStateChanged(auth, ...)` here
  // and pass `mapProviderUserToIdentity(user)` into `onUserChanged`.
  onUserChanged(null);
  return () => {};
}
