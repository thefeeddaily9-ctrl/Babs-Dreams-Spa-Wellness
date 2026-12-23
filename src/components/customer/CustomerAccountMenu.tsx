import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, BadgeCheck, ChevronDown, LogIn, LogOut, Settings, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCustomerIdentity } from '@/src/hooks/useCustomerIdentity';
import { useAura } from '@/src/app/providers/AuraProvider';
import { LanguageSwitcher } from '@/src/components/common/LanguageSwitcher';
import { CustomerAvatar } from './CustomerAvatar';
import { triggerHaptic } from '@/src/utils/haptics';

interface CustomerAccountMenuProps {
  compact?: boolean;
}

export const CustomerAccountMenu: React.FC<CustomerAccountMenuProps> = ({ compact = false }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { customers, pushToast } = useAura();
  const { isAuthenticated, profile, signOut } = useCustomerIdentity();

  const fallbackCustomer = customers[0];
  const displayName = profile?.displayName || fallbackCustomer?.fullName || t('customer.guestLabel');
  const displayEmail = profile?.email || fallbackCustomer?.email || '';
  const photoURL = profile?.photoURL ?? null;

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    if (open) {
      document.addEventListener('mousedown', onPointerDown);
      document.addEventListener('keydown', onKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleSignOut = async () => {
    setOpen(false);
    triggerHaptic('selection');
    await signOut();
    pushToast(t('auth.signedOutTitle'), t('auth.signedOutDesc'), 'neutral');
    navigate('/login');
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          triggerHaptic('selection');
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t('customer.accountMenuLabel')}
        className="inline-flex items-center gap-2 rounded-full p-1 pe-2 bg-white/70 hover:bg-white border border-[#E8E5DA] transition-colors cursor-pointer tactile-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5AA55] focus-visible:ring-offset-1"
      >
        <CustomerAvatar name={displayName} photoURL={photoURL} size="sm" />
        {!compact && (
          <>
            <span className="max-w-[100px] truncate text-xs font-medium text-[#203D2A]">
              {profile?.firstName || displayName.split(' ')[0]}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-[#777B73] transition-transform duration-200 ${
                open ? 'rotate-180' : ''
              }`}
            />
          </>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="absolute end-0 mt-2.5 w-72 max-w-[calc(100vw-2rem)] z-50 glass-island rounded-2xl overflow-hidden text-start"
          >
            <div aria-hidden="true" className="h-[2px] w-full led-glow-line" />

            <div className="p-4 flex items-center gap-3 border-b border-[#E8E5DA]">
              <CustomerAvatar name={displayName} photoURL={photoURL} size="md" ring />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#203D2A] truncate">{displayName}</p>
                {displayEmail && (
                  <p className="text-[11px] text-[#777B73] truncate ltr-isolate text-start">
                    {displayEmail}
                  </p>
                )}
                <span
                  className={`mt-1 inline-flex items-center gap-1 text-[10px] font-medium ${
                    isAuthenticated ? 'text-[#315B36]' : 'text-[#A8794F]'
                  }`}
                >
                  {isAuthenticated ? (
                    <>
                      <BadgeCheck className="h-3 w-3" />
                      {t('auth.providerGoogle')}
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-3 w-3" />
                      {t('auth.previewUnauthenticated')}
                    </>
                  )}
                </span>
              </div>
            </div>

            <div className="p-3 border-b border-[#E8E5DA] space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#777B73] px-1">
                {t('common.language')}
              </p>
              <LanguageSwitcher variant="segmented" className="w-full justify-between" />
            </div>

            <div className="p-2 space-y-0.5">
              <Link
                to="/account/profile"
                role="menuitem"
                onClick={() => {
                  triggerHaptic('light');
                  setOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-[#292E29] hover:bg-[#65A84F]/10 hover:text-[#203D2A] transition-colors"
              >
                <Settings className="h-4 w-4 text-[#315B36]" />
                {t('customer.accountSettings')}
              </Link>

              <Link
                to="/"
                role="menuitem"
                onClick={() => {
                  triggerHaptic('light');
                  setOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-[#292E29] hover:bg-[#65A84F]/10 hover:text-[#203D2A] transition-colors"
              >
                <ArrowLeft className="h-4 w-4 text-[#777B73] rtl:rotate-180" />
                {t('common.backToWebsite')}
              </Link>

              {isAuthenticated ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-[#991B1B] hover:bg-[#991B1B]/8 transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  {t('auth.signOut')}
                </button>
              ) : (
                <Link
                  to="/login"
                  role="menuitem"
                  onClick={() => {
                    triggerHaptic('light');
                    setOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-[#315B36] hover:bg-[#65A84F]/10 transition-colors"
                >
                  <LogIn className="h-4 w-4" />
                  {t('auth.signInGoogle')}
                </Link>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
