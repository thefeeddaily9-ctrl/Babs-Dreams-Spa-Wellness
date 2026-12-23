import React from 'react';
import { AuthProvider, useAuth } from '@/src/app/providers/AuthProvider';
import { getFirebaseAuthSetupChecklist } from '@/src/services/GoogleAuthService';
import type { CustomerPreferences, CustomerProfile } from '@/src/types';
import type { SupportedLang } from '@/src/i18n';

export type IdentityStatus =
  | 'loading'
  | 'signed_out'
  | 'config_required'
  | 'authenticated'
  | 'error';

interface CustomerIdentityContextValue {
  status: IdentityStatus;
  isConfigured: boolean;
  isAuthenticated: boolean;
  setupChecklist: string[];
  profile: CustomerProfile | null;
  errorCode: string | null;
  errorDetail: string | null;
  signInWithGoogle: () => Promise<boolean>;
  switchGoogleAccount: () => Promise<boolean>;
  signOut: () => Promise<void>;
  updateCustomerOwnedFields: (patch: {
    phoneNumber?: string;
    preferredLanguage?: SupportedLang;
    preferences?: Partial<CustomerPreferences>;
  }) => void;
  clearError: () => void;
}

/**
 * Thin wrapper delegating exclusively to the single authoritative AuthProvider
 * so there are never duplicate or conflicting auth observers in the app.
 */
export const CustomerIdentityProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  return <AuthProvider>{children}</AuthProvider>;
};

export function useCustomerIdentity(): CustomerIdentityContextValue {
  const auth = useAuth();
  return {
    status: auth.status,
    isConfigured: auth.isConfigured,
    isAuthenticated: auth.isAuthenticated,
    setupChecklist: getFirebaseAuthSetupChecklist(),
    profile: auth.profile,
    errorCode: auth.errorCode,
    errorDetail: auth.errorDetail,
    signInWithGoogle: auth.signInWithGoogle,
    switchGoogleAccount: auth.switchGoogleAccount,
    signOut: auth.signOut,
    updateCustomerOwnedFields: (patch) => {
      void auth.updateCustomerOwnedFields(patch);
    },
    clearError: auth.clearError,
  };
}
