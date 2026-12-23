import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CustomerPreferences, CustomerProfile } from '@/src/types';
import type { SupportedLang } from '@/src/i18n';
import {
  getFirebaseConfigStatus,
  testConnection,
  type FirestoreConnectionState,
} from '@/src/services/firebase/config';
import { initAuraAppCheck } from '@/src/services/firebase/appCheck';
import { trackAuraEvent } from '@/src/services/firebase/analytics';
import {
  signInWithFirebaseGoogle,
  signOutFromFirebase,
  subscribeToFirebaseAuth,
  switchFirebaseGoogleAccount,
  type FirebaseGoogleIdentity,
} from '@/src/services/auth/googleAuthService';
import {
  syncGoogleIdentityToFirestore,
  updateCustomerOwnedProfileInFirestore,
} from '@/src/services/firestore/customerRepository';
import {
  fetchStaffProfileByUid,
  findPendingInvitationForEmail,
} from '@/src/services/firestore/staffRepository';
import { callAcceptStaffInvitation } from '@/src/services/auth/functionsClient';
import { hasPermission } from '@/src/services/auth/permissions';
import type {
  PermissionKey,
  StaffInvitationRecord,
  StaffProfileRecord,
  StaffRoleCode,
} from '@/src/services/auth/types';

export type AuthStatus =
  | 'loading'
  | 'signed_out'
  | 'config_required'
  | 'authenticated'
  | 'error';

export interface AuthContextValue {
  status: AuthStatus;
  authReady: boolean;
  isConfigured: boolean;
  isAuthenticated: boolean;
  connectionState: FirestoreConnectionState;
  projectId: string;
  firestoreDatabaseId: string;
  environment: string;
  identity: FirebaseGoogleIdentity | null;
  profile: CustomerProfile | null;
  staffProfile: StaffProfileRecord | null;
  effectiveRole: StaffRoleCode | null;
  isSuperAdmin: boolean;
  pendingInvitation: StaffInvitationRecord | null;
  errorCode: string | null;
  errorDetail: string | null;
  can: (permission: PermissionKey) => boolean;
  signInWithGoogle: () => Promise<boolean>;
  switchGoogleAccount: () => Promise<boolean>;
  signOut: () => Promise<void>;
  acceptPendingInvitation: () => Promise<{ ok: boolean; message: string }>;
  updateCustomerOwnedFields: (patch: {
    phoneNumber?: string;
    preferredLanguage?: SupportedLang;
    preferences?: Partial<CustomerPreferences>;
  }) => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { i18n } = useTranslation();
  const cfg = getFirebaseConfigStatus();

  const [status, setStatus] = useState<AuthStatus>(
    cfg.configured ? 'loading' : 'config_required'
  );
  const [authReady, setAuthReady] = useState(!cfg.configured);
  const [connectionState, setConnectionState] = useState<FirestoreConnectionState>(
    cfg.configured ? 'checking' : 'unconfigured'
  );
  const [identity, setIdentity] = useState<FirebaseGoogleIdentity | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [staffProfile, setStaffProfile] = useState<StaffProfileRecord | null>(null);
  const [pendingInvitation, setPendingInvitation] = useState<StaffInvitationRecord | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);

  // One-time boot: App Check monitoring + Firestore connectivity probe
  useEffect(() => {
    initAuraAppCheck();
    if (!cfg.configured) return;
    let active = true;
    void testConnection().then((state) => {
      if (active) setConnectionState(state);
    });
    return () => {
      active = false;
    };
  }, [cfg.configured]);

  // Single authoritative Firebase Auth state observer
  useEffect(() => {
    if (!cfg.configured) {
      setStatus('config_required');
      setAuthReady(true);
      return () => {};
    }

    let cancelled = false;
    const unsubscribe = subscribeToFirebaseAuth((nextIdentity) => {
      if (cancelled) return;

      // Immediately clear previous user's state on sign-out or account switch
      if (!nextIdentity) {
        setIdentity(null);
        setProfile(null);
        setStaffProfile(null);
        setPendingInvitation(null);
        setStatus('signed_out');
        setAuthReady(true);
        return;
      }

      setIdentity(nextIdentity);
      setErrorCode(null);
      setErrorDetail(null);

      const currentLang = (['en', 'am', 'fr', 'ar'].includes(i18n.language)
        ? i18n.language
        : 'en') as SupportedLang;

      void (async () => {
        try {
          const syncedProfile = await syncGoogleIdentityToFirestore(nextIdentity, currentLang);
          if (cancelled) return;
          setProfile(syncedProfile);

          // Check staff authorization record (never granted by client route alone)
          let loadedStaff: StaffProfileRecord | null = null;
          try {
            loadedStaff = await fetchStaffProfileByUid(nextIdentity.uid);
          } catch {
            loadedStaff = null;
          }
          if (cancelled) return;
          setStaffProfile(loadedStaff);

          // Check for a pending invitation matching the verified email
          if (!loadedStaff && nextIdentity.emailVerified) {
            try {
              const invite = await findPendingInvitationForEmail(nextIdentity.emailNormalized);
              if (!cancelled) setPendingInvitation(invite);
            } catch {
              if (!cancelled) setPendingInvitation(null);
            }
          } else {
            setPendingInvitation(null);
          }

          setStatus('authenticated');
          setAuthReady(true);
          trackAuraEvent(loadedStaff ? 'staff_login' : 'login_success', {
            method: 'google.com',
            role: loadedStaff?.role ?? 'CUSTOMER',
          });
        } catch (err) {
          if (cancelled) return;
          const msg = err instanceof Error ? err.message : 'Profile sync failed.';
          setErrorCode('profile_sync_error');
          setErrorDetail(msg);
          setStatus('authenticated'); // User IS authenticated with Firebase Auth
          setAuthReady(true);
        }
      })();
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.configured]);

  // Persist language changes into the signed-in user's Firestore profile
  useEffect(() => {
    if (!identity || !profile) return;
    const currentLang = i18n.language as SupportedLang;
    if (['en', 'am', 'fr', 'ar'].includes(currentLang) && profile.preferredLanguage !== currentLang) {
      setProfile((prev) => (prev ? { ...prev, preferredLanguage: currentLang } : null));
      void updateCustomerOwnedProfileInFirestore(identity.uid, {
        preferredLanguage: currentLang,
      }).catch(() => {});
      trackAuraEvent('language_changed', { language: currentLang });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i18n.language]);

  const effectiveRole: StaffRoleCode | null =
    staffProfile?.status === 'ACTIVE'
      ? staffProfile.role
      : null;

  // Note: server-side Firestore rules enforce the real bootstrap check (`email_verified == true`
  // AND matching verified email). Frontend checks `staffProfile` OR exposes read-only hint.
  const isSuperAdmin = effectiveRole === 'SUPER_ADMIN';

  const can = useCallback(
    (permission: PermissionKey) => {
      if (!effectiveRole) return false;
      return hasPermission(effectiveRole, permission, staffProfile?.permissions);
    },
    [effectiveRole, staffProfile?.permissions]
  );

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setErrorCode(null);
    setErrorDetail(null);
    const result = await signInWithFirebaseGoogle();
    if (!result.ok) {
      setErrorCode(result.errorCode ?? 'provider_error');
      setErrorDetail(result.errorMessage ?? 'Google Sign-In did not complete.');
      trackAuraEvent('login_failure', { reason: result.errorCode ?? 'unknown' });
      return false;
    }
    return true;
  }, []);

  const switchGoogleAccount = useCallback(async (): Promise<boolean> => {
    setIdentity(null);
    setProfile(null);
    setStaffProfile(null);
    setPendingInvitation(null);
    setErrorCode(null);
    setErrorDetail(null);
    const result = await switchFirebaseGoogleAccount();
    if (!result.ok) {
      setErrorCode(result.errorCode ?? 'provider_error');
      setErrorDetail(result.errorMessage ?? 'Account switch did not complete.');
      return false;
    }
    return true;
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    await signOutFromFirebase();
    setIdentity(null);
    setProfile(null);
    setStaffProfile(null);
    setPendingInvitation(null);
    setErrorCode(null);
    setErrorDetail(null);
    setStatus(cfg.configured ? 'signed_out' : 'config_required');
  }, [cfg.configured]);

  const acceptPendingInvitation = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!pendingInvitation) {
      return { ok: false, message: 'No pending staff invitation found for this email.' };
    }
    try {
      const res = await callAcceptStaffInvitation(pendingInvitation.id);
      trackAuraEvent('staff_invitation_accepted', { role: res.data.role });
      if (identity) {
        const refreshed = await fetchStaffProfileByUid(identity.uid);
        setStaffProfile(refreshed);
        setPendingInvitation(null);
      }
      return { ok: true, message: `Staff access activated (${res.data.role}).` };
    } catch {
      return {
        ok: false,
        message:
          'Cloud Functions are not yet deployed on this Firebase project. Deploy functions/ on a Blaze plan to activate invitations server-side.',
      };
    }
  }, [identity, pendingInvitation]);

  const updateCustomerOwnedFields = useCallback(
    async (patch: {
      phoneNumber?: string;
      preferredLanguage?: SupportedLang;
      preferences?: Partial<CustomerPreferences>;
    }) => {
      if (!identity) return;
      setProfile((prev) => {
        if (!prev) return null;
        const phoneChanged =
          typeof patch.phoneNumber === 'string' &&
          patch.phoneNumber.trim() !== prev.phoneNumber.trim();
        return {
          ...prev,
          phoneNumber: patch.phoneNumber !== undefined ? patch.phoneNumber.trim() : prev.phoneNumber,
          phoneVerified: phoneChanged ? false : prev.phoneVerified,
          preferredLanguage: patch.preferredLanguage ?? prev.preferredLanguage,
          preferences: patch.preferences
            ? { ...prev.preferences, ...patch.preferences }
            : prev.preferences,
        };
      });
      await updateCustomerOwnedProfileInFirestore(identity.uid, patch);
      trackAuraEvent('profile_updated', {
        updated_phone: patch.phoneNumber !== undefined,
        updated_preferences: Boolean(patch.preferences),
      });
    },
    [identity]
  );

  const clearError = useCallback(() => {
    setErrorCode(null);
    setErrorDetail(null);
    if (!identity) {
      setStatus(cfg.configured ? 'signed_out' : 'config_required');
    }
  }, [cfg.configured, identity]);

  return (
    <AuthContext.Provider
      value={{
        status,
        authReady,
        isConfigured: cfg.configured,
        isAuthenticated: status === 'authenticated' && identity !== null,
        connectionState,
        projectId: cfg.projectId,
        firestoreDatabaseId: cfg.firestoreDatabaseId,
        environment: cfg.environment,
        identity,
        profile,
        staffProfile,
        effectiveRole,
        isSuperAdmin,
        pendingInvitation,
        errorCode,
        errorDetail,
        can,
        signInWithGoogle,
        switchGoogleAccount,
        signOut,
        acceptPendingInvitation,
        updateCustomerOwnedFields,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
