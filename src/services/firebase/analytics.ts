import { getAnalytics, isSupported, logEvent, type Analytics } from 'firebase/analytics';
import { firebaseApp, firebaseConfigPublic, getRuntimeEnvironment } from './config';

export type AuraAnalyticsEventName =
  | 'page_view'
  | 'service_view'
  | 'booking_started'
  | 'booking_step_completed'
  | 'booking_abandoned'
  | 'login_success'
  | 'login_failure'
  | 'profile_updated'
  | 'language_changed'
  | 'staff_login'
  | 'staff_invitation_accepted'
  | 'shop_view'
  | 'product_view'
  | 'add_to_cart'
  | 'remove_from_cart'
  | 'begin_checkout'
  | 'order_created'
  | 'purchase_completed';

const BLOCKED_PII_KEYS = new Set([
  'email',
  'emailnormalized',
  'phone',
  'phonenumber',
  'phonenumbernormalized',
  'name',
  'displayname',
  'firstname',
  'lastname',
  'notes',
  'customernotes',
  'password',
  'token',
  'credential',
  'secret',
  'apikey',
  'authorization',
  'address',
  'ip',
  'uid',
]);

let analyticsInstance: Analytics | null = null;
let initAttempted = false;
const recentEventTimestamps = new Map<string, number>();
const DEDUPE_WINDOW_MS = 1500;

export function getAnalyticsConfigStatus(): {
  configured: boolean;
  measurementId: string;
  environment: string;
} {
  return {
    configured: Boolean(firebaseConfigPublic.measurementId && !firebaseConfigPublic.measurementId.startsWith('MY_')),
    measurementId: firebaseConfigPublic.measurementId,
    environment: getRuntimeEnvironment(),
  };
}

async function ensureAnalytics(): Promise<Analytics | null> {
  if (analyticsInstance) return analyticsInstance;
  if (initAttempted) return null;
  initAttempted = true;

  const status = getAnalyticsConfigStatus();
  const envFlag = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_ENABLE_ANALYTICS;
  if (!firebaseApp || !status.configured || envFlag === 'false') return null;

  try {
    const supported = await isSupported();
    if (!supported) return null;
    analyticsInstance = getAnalytics(firebaseApp);
    return analyticsInstance;
  } catch {
    return null;
  }
}

/**
 * Privacy-conscious GA4 / Firebase Analytics event logger.
 * Strips any accidental PII keys and separates development vs production traffic.
 */
export function trackAuraEvent(
  eventName: AuraAnalyticsEventName,
  params: Record<string, string | number | boolean | null | undefined> = {}
): void {
  const safeParams: Record<string, string | number | boolean> = {
    aura_env: getRuntimeEnvironment(),
  };

  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined) continue;
    if (BLOCKED_PII_KEYS.has(key.toLowerCase())) continue;
    if (typeof value === 'string') {
      safeParams[key] = value.slice(0, 100);
    } else {
      safeParams[key] = value;
    }
  }

  // Dedupe rapid duplicate page_view / service_view triggers from React StrictMode or re-renders
  const signature = `${eventName}:${JSON.stringify(safeParams)}`;
  const now = Date.now();
  const prevTs = recentEventTimestamps.get(signature);
  if (prevTs && now - prevTs < DEDUPE_WINDOW_MS) return;
  recentEventTimestamps.set(signature, now);
  if (recentEventTimestamps.size > 100) {
    recentEventTimestamps.clear();
  }

  void ensureAnalytics().then((instance) => {
    if (!instance) return;
    try {
      logEvent(instance, eventName as string, safeParams);
    } catch {
      // Never break user flows due to analytics blockers
    }
  });
}
