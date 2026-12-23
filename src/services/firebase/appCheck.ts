import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
import { firebaseApp, firebaseConfigPublic, getRuntimeEnvironment } from './config';

let appCheckInstance: AppCheck | null = null;
let initialized = false;

export interface AppCheckStatus {
  configured: boolean;
  active: boolean;
  environment: string;
  note: string;
}

/**
 * Safely prepares Firebase App Check only when a reCAPTCHA site key is configured.
 * Enforcement should be enabled gradually in the Firebase Console after verifying valid clients.
 */
export function initAuraAppCheck(): AppCheckStatus {
  const env = getRuntimeEnvironment();
  const siteKey = firebaseConfigPublic.recaptchaSiteKey;

  if (!firebaseApp) {
    return {
      configured: false,
      active: false,
      environment: env,
      note: 'Firebase app is not initialized.',
    };
  }

  if (!siteKey) {
    return {
      configured: false,
      active: false,
      environment: env,
      note: 'Optional: set VITE_FIREBASE_RECAPTCHA_SITE_KEY to enable App Check monitoring before enforcement.',
    };
  }

  if (!initialized) {
    initialized = true;
    try {
      const debugFlag = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
        ?.VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN;
      if (env === 'development' && debugFlag === 'true' && typeof self !== 'undefined') {
        (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      }
      appCheckInstance = initializeAppCheck(firebaseApp, {
        provider: new ReCaptchaEnterpriseProvider(siteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } catch (err) {
      console.warn('App Check initialization skipped:', err instanceof Error ? err.message : err);
    }
  }

  return getAppCheckStatus();
}

export function getAppCheckStatus(): AppCheckStatus {
  const env = getRuntimeEnvironment();
  const siteKey = firebaseConfigPublic.recaptchaSiteKey;

  if (!firebaseApp) {
    return {
      configured: false,
      active: false,
      environment: env,
      note: 'Firebase app is not initialized.',
    };
  }

  if (!siteKey) {
    return {
      configured: false,
      active: false,
      environment: env,
      note: 'Optional: set VITE_FIREBASE_RECAPTCHA_SITE_KEY to enable App Check monitoring before enforcement.',
    };
  }

  return {
    configured: true,
    active: Boolean(appCheckInstance),
    environment: env,
    note: appCheckInstance
      ? 'App Check monitoring initialized with reCAPTCHA Enterprise.'
      : 'App Check key found, awaiting valid client domain verification.',
  };
}
