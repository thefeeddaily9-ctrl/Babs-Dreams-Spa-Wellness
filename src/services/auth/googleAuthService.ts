import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  createGoogleProvider,
  getFirebaseConfigStatus,
} from '@/src/services/firebase/config';
import { mapFirebaseErrorMessage } from '@/src/services/firebase/errorHandler';
import { splitDisplayName } from '@/src/services/GoogleAuthService';

export interface FirebaseGoogleIdentity {
  uid: string;
  displayName: string;
  firstName: string;
  lastName: string;
  email: string;
  emailNormalized: string;
  emailVerified: boolean;
  photoURL: string | null;
  provider: 'google.com';
  providerUserId: string;
  phoneNumber: string | null;
}

export interface FirebaseAuthActionResult {
  ok: boolean;
  identity?: FirebaseGoogleIdentity;
  errorCode?: string;
  errorMessage?: string;
}

export function normalizeFirebaseUser(user: User): FirebaseGoogleIdentity {
  const googleProviderData = user.providerData?.find((p) => p.providerId === 'google.com');
  const displayName = (user.displayName ?? googleProviderData?.displayName ?? '').trim();
  const { firstName, lastName } = splitDisplayName(displayName);
  const email = (user.email ?? googleProviderData?.email ?? '').trim();
  const photoURL = (user.photoURL ?? googleProviderData?.photoURL ?? '').trim() || null;

  return {
    uid: user.uid,
    displayName: displayName || (email ? email.split('@')[0] : 'Guest'),
    firstName,
    lastName,
    email,
    emailNormalized: email.toLowerCase(),
    emailVerified: Boolean(user.emailVerified),
    photoURL,
    provider: 'google.com',
    providerUserId: googleProviderData?.uid ?? user.uid,
    phoneNumber: user.phoneNumber ?? null,
  };
}

/**
 * Performs genuine Google Sign-In using Firebase Authentication (`signInWithPopup`).
 * Never simulates or returns a fake user session.
 */
export async function signInWithFirebaseGoogle(): Promise<FirebaseAuthActionResult> {
  const status = getFirebaseConfigStatus();
  if (!status.configured || !auth) {
    return {
      ok: false,
      errorCode: 'config_missing',
      errorMessage: `Missing Firebase configuration: ${status.missingFields.join(', ')}`,
    };
  }

  try {
    const provider = createGoogleProvider();
    const credential = await signInWithPopup(auth, provider);
    return {
      ok: true,
      identity: normalizeFirebaseUser(credential.user),
    };
  } catch (error) {
    const mapped = mapFirebaseErrorMessage(error);
    return {
      ok: false,
      errorCode: mapped.code,
      errorMessage: mapped.message,
    };
  }
}

export async function signOutFromFirebase(): Promise<void> {
  if (!auth) return;
  await firebaseSignOut(auth);
}

/**
 * Switches Google account cleanly by signing out the current session first
 * and opening the Google account chooser (`prompt: 'select_account'`).
 */
export async function switchFirebaseGoogleAccount(): Promise<FirebaseAuthActionResult> {
  await signOutFromFirebase();
  return signInWithFirebaseGoogle();
}

export function subscribeToFirebaseAuth(
  callback: (identity: FirebaseGoogleIdentity | null, rawUser: User | null) => void
): () => void {
  if (!auth) {
    callback(null, null);
    return () => {};
  }
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      callback(null, null);
      return;
    }
    callback(normalizeFirebaseUser(user), user);
  });
}
