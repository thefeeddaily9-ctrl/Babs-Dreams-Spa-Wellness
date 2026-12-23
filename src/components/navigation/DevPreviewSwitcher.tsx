import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import {
  Briefcase,
  Globe,
  Layers,
  ShieldCheck,
  User,
  Users,
  Vibrate,
  X,
} from 'lucide-react';
import { useAura } from '@/src/app/providers/AuraProvider';
import { triggerHaptic } from '@/src/utils/haptics';

export const DevPreviewSwitcher: React.FC = () => {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { hapticsOn, toggleHaptics } = useAura();
  const { t } = useTranslation();

  const areas = [
    {
      label: t('navigation.publicWebsite'),
      path: '/',
      icon: Globe,
      match: (p: string) =>
        p === '/' ||
        p.startsWith('/services') ||
        p === '/about' ||
        p === '/wellness' ||
        p === '/contact' ||
        p.startsWith('/book') ||
        p === '/login',
    },
    { label: t('navigation.customerPortal'), path: '/account', icon: User, match: (p: string) => p.startsWith('/account') },
    { label: t('navigation.receptionist'), path: '/reception', icon: Users, match: (p: string) => p.startsWith('/reception') },
    { label: t('navigation.serviceOperator'), path: '/staff', icon: Briefcase, match: (p: string) => p.startsWith('/staff') },
    { label: t('navigation.superAdmin'), path: '/admin', icon: ShieldCheck, match: (p: string) => p.startsWith('/admin') },
  ];

  const onMobileBottomBarRoute =
    location.pathname.startsWith('/account') || location.pathname.startsWith('/staff');
  const onPortalSidebarRoute =
    location.pathname.startsWith('/admin') ||
    location.pathname.startsWith('/reception') ||
    location.pathname.startsWith('/staff');

  return (
    <div
      className={`fixed z-40 transition-all ${
        onPortalSidebarRoute ? 'end-4' : 'start-4'
      } ${
        onMobileBottomBarRoute
          ? 'bottom-[calc(5.75rem+env(safe-area-inset-bottom))] lg:bottom-4'
          : 'bottom-4'
      }`}
    >
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.94 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="mb-2.5 w-64 glass-light-strong rounded-2xl p-3 text-start"
          >
            <div className="flex items-center justify-between px-2 pb-2 mb-1.5 border-b border-[#E8E5DA]">
              <span className="text-[11px] font-semibold tracking-wide text-[#203D2A]">
                {t('common.devPreviewTitle')}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t('common.close')}
                className="text-[#777B73] hover:text-[#292E29] p-0.5 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="px-2 pb-2 text-[10px] leading-snug text-[#777B73]">
              {t('common.devPreviewNote')}
            </p>
            <div className="flex flex-col gap-1">
              {areas.map((area) => {
                const Icon = area.icon;
                const active = area.match(location.pathname);
                return (
                  <button
                    key={area.path}
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      navigate(area.path);
                      setOpen(false);
                    }}
                    className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-start transition-colors cursor-pointer tactile-press ${
                      active
                        ? 'bg-[#65A84F] text-white'
                        : 'text-[#292E29] hover:bg-[#65A84F]/10'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{area.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-2 pt-2 border-t border-[#E8E5DA] flex items-center justify-between px-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#777B73]">
                <Vibrate className="h-3.5 w-3.5" />
                {t('common.haptics')}
              </span>
              <button
                type="button"
                onClick={toggleHaptics}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  hapticsOn
                    ? 'bg-[#65A84F]/16 text-[#203D2A]'
                    : 'bg-[#E8E5DA] text-[#777B73]'
                }`}
              >
                {hapticsOn ? t('common.on') : t('common.off')}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => {
          triggerHaptic('light');
          setOpen((o) => !o);
        }}
        className="glass-light-strong inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium text-[#203D2A] hover:bg-white transition-all cursor-pointer tactile-press"
      >
        <Layers className="h-3.5 w-3.5 text-[#D5AA55]" />
        <span>{t('common.previewSwitcher')}</span>
      </button>
    </div>
  );
};
