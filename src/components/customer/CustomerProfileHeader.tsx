import React from 'react';
import { BadgeCheck, Mail, Phone, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CustomerAvatar } from './CustomerAvatar';
import type { CustomerProfile } from '@/src/types';

interface CustomerProfileHeaderProps {
  profile: CustomerProfile | null;
  previewName: string;
  previewEmail: string;
  previewPhone: string;
  actions?: React.ReactNode;
}

export const CustomerProfileHeader: React.FC<CustomerProfileHeaderProps> = ({
  profile,
  previewName,
  previewEmail,
  previewPhone,
  actions,
}) => {
  const { t } = useTranslation();
  const isGoogle = profile?.provider === 'google.com';
  const displayName = profile?.displayName || previewName;
  const email = profile?.email || previewEmail;
  const phone = profile?.phoneNumber || previewPhone;

  return (
    <div className="relative overflow-hidden glass-light-strong rounded-3xl p-6 sm:p-8 text-start">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-0 h-[2px] led-glow-line"
      />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
          <CustomerAvatar
            name={displayName}
            photoURL={profile?.photoURL ?? null}
            size="xl"
            ring
            alt={displayName}
          />
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#203D2A] leading-tight truncate">
                {displayName}
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border whitespace-nowrap ${
                  isGoogle
                    ? 'bg-[#65A84F]/12 text-[#315B36] border-[#65A84F]/35'
                    : 'bg-[#D5AA55]/18 text-[#6B4F19] border-[#D5AA55]/45'
                }`}
              >
                {isGoogle ? (
                  <>
                    <BadgeCheck className="h-3.5 w-3.5" />
                    {t('auth.providerGoogle')}
                  </>
                ) : (
                  <>
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {t('auth.previewUnauthenticated')}
                  </>
                )}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#777B73]">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Mail className="h-3.5 w-3.5 text-[#A8794F] shrink-0" />
                <span className="ltr-isolate truncate">{email || '—'}</span>
                {profile && (
                  <span
                    className={`ms-1 text-[10px] font-medium ${
                      profile.emailVerified ? 'text-[#315B36]' : 'text-[#A8794F]'
                    }`}
                  >
                    {profile.emailVerified ? t('auth.verified') : t('auth.unverified')}
                  </span>
                )}
              </span>

              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-[#A8794F] shrink-0" />
                <span className="ltr-isolate font-mono tabular-nums">{phone || '—'}</span>
                <span
                  className={`ms-1 text-[10px] font-medium ${
                    profile?.phoneVerified ? 'text-[#315B36]' : 'text-[#A8794F]'
                  }`}
                >
                  {profile?.phoneVerified ? t('auth.verified') : t('auth.phonePending')}
                </span>
              </span>
            </div>
          </div>
        </div>

        {actions && <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>}
      </div>
    </div>
  );
};
