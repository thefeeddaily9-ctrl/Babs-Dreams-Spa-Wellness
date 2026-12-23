import React from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Calendar, CreditCard, Home, Plus, ShoppingBag, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuraLogo } from '@/src/components/common/AuraLogo';
import { LanguageSwitcher } from '@/src/components/common/LanguageSwitcher';
import { CustomerAccountMenu } from './CustomerAccountMenu';
import { CustomerAvatar } from './CustomerAvatar';
import { useCustomerIdentity } from '@/src/hooks/useCustomerIdentity';
import { useAura } from '@/src/app/providers/AuraProvider';
import { triggerHaptic } from '@/src/utils/haptics';

interface IslandDestination {
  to: string;
  labelKey: string;
  shortLabelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  isProfile?: boolean;
}

const CUSTOMER_DESTINATIONS: IslandDestination[] = [
  { to: '/account', labelKey: 'navigation.overview', shortLabelKey: 'navigation.home', icon: Home, end: true },
  { to: '/account/bookings', labelKey: 'navigation.myBookings', shortLabelKey: 'navigation.bookings', icon: Calendar },
  { to: '/account/payments', labelKey: 'navigation.payments', shortLabelKey: 'navigation.payments', icon: CreditCard },
  { to: '/account/profile', labelKey: 'navigation.profile', shortLabelKey: 'navigation.profile', icon: User, isProfile: true },
];

export const CustomerIslandNavigation: React.FC = () => {
  const location = useLocation();
  const { t } = useTranslation();
  const { profile } = useCustomerIdentity();
  const { customers } = useAura();
  const displayName = profile?.displayName || customers[0]?.fullName || '';
  const photoURL = profile?.photoURL ?? null;

  const isRouteActive = (dest: IslandDestination) =>
    dest.end ? location.pathname === dest.to : location.pathname.startsWith(dest.to);

  return (
    <>
      {/* Desktop Floating Morphic Glass Navigation Island */}
      <header className="hidden lg:block sticky top-4 z-40 px-6 pointer-events-none">
        <nav
          aria-label={t('customer.portalTitle')}
          className="pointer-events-auto mx-auto max-w-[1220px] glass-island rounded-full px-4 ps-5 py-2 flex items-center justify-between gap-4 relative"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-10 bottom-0 h-[1px] led-glow-line opacity-70"
          />

          {/* Brand */}
          <div className="shrink-0">
            <AuraLogo tone="dark" showDescriptor={false} size="sm" enableStaffEntry={false} />
          </div>

          {/* Primary Center Destinations with Animated Grass-Green Morphic Pill */}
          <div className="flex items-center gap-1 rounded-full bg-[#E8E5DA]/45 p-1 border border-white/80">
            {CUSTOMER_DESTINATIONS.map((dest) => {
              const Icon = dest.icon;
              const active = isRouteActive(dest);
              return (
                <NavLink
                  key={dest.to}
                  to={dest.to}
                  end={dest.end}
                  onClick={() => triggerHaptic('selection')}
                  className={`relative inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5AA55] ${
                    active ? 'text-white' : 'text-[#292E29]/82 hover:text-[#203D2A]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="customer-desktop-island-pill"
                      transition={{ type: 'spring', stiffness: 410, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#65A84F] shadow-[0_8px_20px_-10px_rgba(49,91,54,0.75)] ring-1 ring-[#D5AA55]/45"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                  <span className="relative z-10">{t(dest.labelKey)}</span>
                </NavLink>
              );
            })}
          </div>

          {/* Right Controls: Language, Quick Book & Account Menu */}
          <div className="flex items-center gap-2.5 shrink-0">
            <LanguageSwitcher tone="light" />
            <Link
              to="/orders"
              onClick={() => triggerHaptic('light')}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/75 hover:bg-white border border-[#E8E5DA] text-[#203D2A] px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap"
            >
              <ShoppingBag className="h-3.5 w-3.5 text-[#315B36]" />
              {t('navigation.orders')}
            </Link>
            <Link
              to="/book"
              onClick={() => triggerHaptic('light')}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#203D2A] hover:bg-[#315B36] text-[#F5F1E7] px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap tactile-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5AA55]"
            >
              <Plus className="h-3.5 w-3.5 text-[#D5AA55]" />
              {t('common.bookNow')}
            </Link>
            <CustomerAccountMenu />
          </div>
        </nav>
      </header>

      {/* Mobile Compact Floating Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 px-3 pt-2.5 pb-1 pointer-events-none">
        <div className="pointer-events-auto mx-auto max-w-lg glass-island rounded-full px-3.5 py-2 flex items-center justify-between gap-2">
          <AuraLogo tone="dark" showDescriptor={false} size="sm" enableStaffEntry={false} />
          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher tone="light" />
            <CustomerAccountMenu compact />
          </div>
        </div>
      </header>

      {/* Mobile Floating Bottom Navigation Island (Apple-style native dock) */}
      <nav
        aria-label={t('customer.mobileIslandLabel')}
        className="lg:hidden fixed bottom-[max(0.85rem,env(safe-area-inset-bottom))] inset-x-3.5 max-w-md mx-auto z-40 glass-island-mobile rounded-[28px] p-1.5"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-12 top-0 h-[1px] led-glow-line opacity-80"
        />
        <div className="grid grid-cols-4 gap-1">
          {CUSTOMER_DESTINATIONS.map((dest) => {
            const Icon = dest.icon;
            const active = isRouteActive(dest);
            return (
              <NavLink
                key={dest.to}
                to={dest.to}
                end={dest.end}
                onClick={() => triggerHaptic('selection')}
                className={`relative flex flex-col items-center justify-center gap-1 rounded-[22px] py-2 min-h-[54px] text-[10px] font-medium transition-colors tactile-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5AA55] ${
                  active ? 'text-[#203D2A]' : 'text-[#777B73] hover:text-[#292E29]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="customer-mobile-island-indicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-[22px] bg-[#65A84F]/16 border border-[#65A84F]/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
                  />
                )}
                <span className="relative z-10 flex items-center justify-center">
                  {dest.isProfile && photoURL ? (
                    <CustomerAvatar
                      name={displayName}
                      photoURL={photoURL}
                      size="xs"
                      className={active ? 'ring-2 ring-[#65A84F]' : ''}
                    />
                  ) : (
                    <Icon
                      className={`h-[18px] w-[18px] transition-colors ${
                        active ? 'text-[#315B36]' : 'text-[#777B73]'
                      }`}
                    />
                  )}
                </span>
                <span className="relative z-10 truncate max-w-full px-1 leading-none">
                  {t(dest.shortLabelKey)}
                </span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </>
  );
};
