import { initializeApp, getApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  type Auth,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';
import {
  connectStorageEmulator,
  getStorage,
  type FirebaseStorage,
} from 'firebase/storage';
import {
  connectFunctionsEmulator,
  getFunctions,
  type Functions,
} from 'firebase/functions';
import appletConfig from '../../../firebase-applet-config.json';

export type AuraRuntimeEnv = 'development' | 'staging' | 'production';

export interface AuraFirebaseConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
  measurementId: string;
  recaptchaSiteKey: string;
  functionsRegion: string;
}

export interface FirebaseConfigValidation {
  configured: boolean;
  missingFields: string[];
  environment: AuraRuntimeEnv;
  usingEmulators: boolean;
  projectId: string;
  firestoreDatabaseId: string;
}

function readEnv(key: string): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const value = env[key];
  return typeof value === 'string' ? value.trim() : '';
}

function isPlaceholderValue(value: string): boolean {
  if (!value) return true;
  return (
    value.startsWith('MY_') ||
    value.includes('remixed-project-id') ||
    value.includes('remixed-firestore-database-id')
  );
}

export function getRuntimeEnvironment(): AuraRuntimeEnv {
  const raw = readEnv('VITE_APP_ENV').toLowerCase();
  if (raw === 'production' || raw === 'prod') return 'production';
  if (raw === 'staging') return 'staging';
  return 'development';
}

export function shouldUseFirebaseEmulators(): boolean {
  return readEnv('VITE_USE_FIREBASE_EMULATORS') === 'true' && getRuntimeEnvironment() !== 'production';
}

export function resolveFirebaseConfig(): AuraFirebaseConfig {
  const base = appletConfig as Partial<AuraFirebaseConfig>;
  return {
    apiKey: readEnv('VITE_FIREBASE_API_KEY') || (base.apiKey ?? ''),
    authDomain: readEnv('VITE_FIREBASE_AUTH_DOMAIN') || (base.authDomain ?? ''),
    projectId: readEnv('VITE_FIREBASE_PROJECT_ID') || (base.projectId ?? ''),
    storageBucket: readEnv('VITE_FIREBASE_STORAGE_BUCKET') || (base.storageBucket ?? ''),
    messagingSenderId: readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID') || (base.messagingSenderId ?? ''),
    appId: readEnv('VITE_FIREBASE_APP_ID') || (base.appId ?? ''),
    firestoreDatabaseId:
      readEnv('VITE_FIREBASE_DATABASE_ID') || (base.firestoreDatabaseId ?? '(default)'),
    measurementId: readEnv('VITE_FIREBASE_MEASUREMENT_ID') || (base.measurementId ?? ''),
    recaptchaSiteKey:
      readEnv('VITE_FIREBASE_RECAPTCHA_SITE_KEY') || (base.recaptchaSiteKey ?? ''),
    functionsRegion: readEnv('VITE_FIREBASE_FUNCTIONS_REGION') || 'us-central1',
  };
}

export function getFirebaseConfigStatus(): FirebaseConfigValidation {
  const cfg = resolveFirebaseConfig();
  const required: Array<[keyof AuraFirebaseConfig, string]> = [
    ['apiKey', cfg.apiKey],
    ['authDomain', cfg.authDomain],
    ['projectId', cfg.projectId],
    ['appId', cfg.appId],
    ['storageBucket', cfg.storageBucket],
  ];
  const missingFields = required
    .filter(([, val]) => isPlaceholderValue(val))
    .map(([key]) => key);

  return {
    configured: missingFields.length === 0,
    missingFields,
    environment: getRuntimeEnvironment(),
    usingEmulators: shouldUseFirebaseEmulators(),
    projectId: isPlaceholderValue(cfg.projectId) ? '' : cfg.projectId,
    firestoreDatabaseId: isPlaceholderValue(cfg.firestoreDatabaseId)
      ? ''
      : cfg.firestoreDatabaseId,
  };
}

const configStatus = getFirebaseConfigStatus();
const resolvedConfig = resolveFirebaseConfig();

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let storageInstance: FirebaseStorage | null = null;
let functionsInstance: Functions | null = null;
let emulatorsConnected = false;

if (configStatus.configured) {
  appInstance = getApps().length
    ? getApp()
    : initializeApp({
        apiKey: resolvedConfig.apiKey,
        authDomain: resolvedConfig.authDomain,
        projectId: resolvedConfig.projectId,
        storageBucket: resolvedConfig.storageBucket,
        messagingSenderId: resolvedConfig.messagingSenderId,
        appId: resolvedConfig.appId,
        ...(resolvedConfig.measurementId ? { measurementId: resolvedConfig.measurementId } : {}),
      });

  authInstance = getAuth(appInstance);
  // CRITICAL: Always pass the provisioned named Firestore database ID explicitly.
  const isExpectedProjectDefaultFallback =
    resolvedConfig.projectId === 'starlit-seeker-bhl8x' &&
    (!resolvedConfig.firestoreDatabaseId || resolvedConfig.firestoreDatabaseId === '(default)');
  if (isExpectedProjectDefaultFallback) {
    console.warn(
      'Warning: project starlit-seeker-bhl8x is configured with a named Firestore database. Verify VITE_FIREBASE_DATABASE_ID / firebase-applet-config.json.'
    );
  }
  dbInstance =
    resolvedConfig.firestoreDatabaseId && resolvedConfig.firestoreDatabaseId !== '(default)'
      ? getFirestore(appInstance, resolvedConfig.firestoreDatabaseId)
      : getFirestore(appInstance);
  storageInstance = getStorage(appInstance);
  functionsInstance = getFunctions(appInstance, resolvedConfig.functionsRegion);

  if (shouldUseFirebaseEmulators() && !emulatorsConnected) {
    try {
      connectAuthEmulator(authInstance, 'http://127.0.0.1:9099', { disableWarnings: true });
      connectFirestoreEmulator(dbInstance, '127.0.0.1', 8080);
      connectStorageEmulator(storageInstance, '127.0.0.1', 9199);
      connectFunctionsEmulator(functionsInstance, '127.0.0.1', 5001);
      emulatorsConnected = true;
    } catch {
      // Ignore duplicate emulator connection during hot reloads
    }
  }

  // Optional Firebase App Check initialization (only active when a real reCAPTCHA v3 site key is supplied)
  if (
    typeof window !== 'undefined' &&
    resolvedConfig.recaptchaSiteKey &&
    !isPlaceholderValue(resolvedConfig.recaptchaSiteKey)
  ) {
    void import('firebase/app-check')
      .then(({ initializeAppCheck, ReCaptchaV3Provider }) => {
        initializeAppCheck(appInstance!, {
          provider: new ReCaptchaV3Provider(resolvedConfig.recaptchaSiteKey),
          isTokenAutoRefreshEnabled: true,
        });
      })
      .catch(() => {
        // Non-blocking: App Check remains inactive if key or script fails to load
      });
  }
}

export const firebaseApp = appInstance;
export const auth = authInstance;
export const db = dbInstance;
export const storage = storageInstance;
export const functionsClient = functionsInstance;
export const firebaseConfigPublic = resolvedConfig;

export function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.addScope('email');
  provider.addScope('profile');
  // Always let users cleanly switch Google accounts when signing in
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

export type FirestoreConnectionState = 'unconfigured' | 'checking' | 'connected' | 'offline' | 'error';

let lastConnectionCheck: Promise<FirestoreConnectionState> | null = null;

/**
 * Validates Firestore reachability once at app boot using getDocFromServer.
 * A permission-denied response still confirms the client reached Firestore servers.
 */
export function testConnection(): Promise<FirestoreConnectionState> {
  if (!dbInstance || !configStatus.configured) {
    return Promise.resolve('unconfigured');
  }
  if (lastConnectionCheck) return lastConnectionCheck;

  lastConnectionCheck = (async () => {
    try {
      await getDocFromServer(doc(dbInstance!, 'test', 'connection'));
      return 'connected';
    } catch (error) {
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      if (msg.includes('the client is offline') || msg.includes('failed to fetch')) {
        console.error('Firestore connection offline: please verify Firebase configuration.');
        return 'offline';
      }
      // Permission denied means the server responded cleanly under strict default-deny rules
      if (msg.includes('permission') || msg.includes('insufficient')) {
        return 'connected';
      }
      return 'error';
    }
  })();

  return lastConnectionCheck;
}
