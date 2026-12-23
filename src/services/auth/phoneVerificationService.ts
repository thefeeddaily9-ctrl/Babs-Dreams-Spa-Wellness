/**
 * Ethiopian Phone Number Normalization & Verification Foundation.
 *
 * IMPORTANT:
 * - Google Sign-In NEVER verifies a customer's phone number.
 * - No fake OTP or simulated SMS delivery exists here.
 * - Live SMS OTP verification requires enabling Firebase Phone Authentication
 *   and registering authorized domains + billing/SMS quotas in the Firebase Console.
 */

export interface NormalizedPhoneResult {
  valid: boolean;
  countryCode: string;
  raw: string;
  normalizedE164: string;
  error?: string;
}

export function normalizeEthiopianPhone(input: string, countryCode = '+251'): NormalizedPhoneResult {
  const raw = input.trim();
  if (!raw) {
    return { valid: true, countryCode, raw: '', normalizedE164: '' };
  }

  // Strip spaces, dashes, parentheses
  const compact = raw.replace(/[\s\-()]/g, '');

  // Already E.164 international format
  if (compact.startsWith('+')) {
    if (/^\+251[79]\d{8}$/.test(compact)) {
      return { valid: true, countryCode: '+251', raw, normalizedE164: compact };
    }
    if (/^\+[1-9]\d{7,14}$/.test(compact)) {
      return { valid: true, countryCode: compact.slice(0, 4), raw, normalizedE164: compact };
    }
    return {
      valid: false,
      countryCode,
      raw,
      normalizedE164: '',
      error: 'Enter a valid international phone number (e.g., +251911234567).',
    };
  }

  // Local Ethiopian format: 09XXXXXXXX or 07XXXXXXXX
  if (/^0[79]\d{8}$/.test(compact)) {
    return {
      valid: true,
      countryCode: '+251',
      raw,
      normalizedE164: `+251${compact.slice(1)}`,
    };
  }

  // 9XXXXXXXX or 7XXXXXXXX without leading 0
  if (/^[79]\d{8}$/.test(compact)) {
    return {
      valid: true,
      countryCode: '+251',
      raw,
      normalizedE164: `+251${compact}`,
    };
  }

  // Fallback international digits check
  const digits = compact.replace(/[^\d]/g, '');
  if (digits.length >= 9 && digits.length <= 15) {
    const prefix = countryCode.startsWith('+') ? countryCode : `+${countryCode}`;
    return {
      valid: true,
      countryCode: prefix,
      raw,
      normalizedE164: `${prefix}${digits.replace(/^0+/, '')}`,
    };
  }

  return {
    valid: false,
    countryCode,
    raw,
    normalizedE164: '',
    error: 'Use Ethiopian format (+251 9XXXXXXXX / 09XXXXXXXX) or valid international number.',
  };
}

export function getPhoneVerificationStatusInfo(): {
  smsProviderConfigured: boolean;
  setupRequirements: string[];
} {
  return {
    smsProviderConfigured: false,
    setupRequirements: [
      'Enable Phone Sign-In provider in Firebase Console → Authentication → Sign-in method.',
      'Configure SMS region allowlist to include Ethiopia (+251) and attach Blaze billing plan for live SMS.',
      'Add reCAPTCHA site key / authorized domain for browser-based OTP verification.',
    ],
  };
}
