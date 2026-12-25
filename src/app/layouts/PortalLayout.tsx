import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Building2,
  Clock,
  Globe,
  HelpCircle,
  LogOut,
  Menu,
  Settings,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuraLogo } from '@/src/components/common/AuraLogo';
import { LanguageSwitcher } from '@/src/components/common/LanguageSwitcher';
import { PWAInstallButton } from '@/src/components/common/PWAInstallButton';
import {
  ADMIN_TOUR_STEPS,
  ProductTour,
  RECEPTION_TOUR_STEPS,
  hasSeenTour,
  markTourSeen,
} from '@/src/components/common/ProductTour';
import { ProfileAvatar } from '@/src/components/common/UiPrimitives';
import { CustomerAvatar } from '@/src/components/customer/CustomerAvatar';
import {
  GlassNotificationPanel,
  GlassProfileMenu,
  GlassSegmentIndicator,
  GlassSidebar,
  GlassTopbar,
  type NotificationItem,
} from '@/src/components/glass/GlassSystem';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useAuth } from '@/src/hooks/useAuth';
import { ROLE_LABELS } from '@/src/services/auth/permissions';
import type { PermissionKey } from '@/src/services/auth/types';
import { formatAddisDateIso, formatAddisTime24 } from '@/src/utils/timeFormat';
import { triggerHaptic } from '@/src/utils/haptics';

export interface PortalNavItem {
  to: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  /** If authenticated with a staff role, show when user has ANY of these permissions. */
  anyPermission?: PermissionKey[];
  /** Hidden from Admin/Manager and all non-Super-Admin roles. */
  superAdminOnly?: boolean;
  group?: 'core' | 'commerce' | 'operations' | 'system';
}

interface PortalLayoutProps {
  areaTitleKey: string;
  areaSubtitleKey: string;
  userName: string;
  userRoleLabel: string;
  navItems: PortalNavItem[];
  mobileBottomNav?: boolean;
}

export const PortalLayout: React.FC<PortalLayoutProps> = ({
  areaTitleKey,
  areaSubtitleKey,
  userName,
  userRoleLabel,
  navItems,
  mobileBottomNav = false,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [nowClock, setNowClock] = useState(() => ({
    date: formatAddisDateIso(new Date()),
    time: formatAddisTime24(new Date()),
  }));

  const location = useLocation();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { bookings, businessProfile } = useAura();
  const { isAuthenticated, identity, effectiveRole, can, signOut } = useAuth();
  const isRtl = i18n.language === 'ar';
  const portalArea = location.pathname.startsWith('/admin')
    ? 'admin'
    : location.pathname.startsWith('/reception')
    ? 'reception'
    : null;
  const tourStorageKey = portalArea ? `babs_tour_done_${portalArea}_v1` : null;
  const [tourOpen, setTourOpen] = useState(false);

  // Auto-open Canva-style walkthrough once on first visit to Reception or Super Admin
  useEffect(() => {
    if (!tourStorageKey) return;
    if (hasSeenTour(tourStorageKey)) return;
    const timer = window.setTimeout(() => {
      setTourOpen(true);
    }, 550);
    return () => window.clearTimeout(timer);
  }, [tourStorageKey]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = new Date();
      setNowClock({
        date: formatAddisDateIso(now),
        time: formatAddisTime24(now),
      });
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  const resolvedName = isAuthenticated && identity ? identity.displayName : userName;
  const resolvedEmail = isAuthenticated && identity ? identity.email : undefined;
  const resolvedRole = isAuthenticated
    ? effectiveRole
      ? ROLE_LABELS[effectiveRole]
      : t('auth.verified')
    : userRoleLabel;
  const resolvedPhoto = isAuthenticated && identity ? identity.photoURL : null;

  const visibleNavItems = useMemo(() => {
    if (!isAuthenticated || !effectiveRole || effectiveRole === 'SUPER_ADMIN') {
      return navItems;
    }
    return navItems.filter((item) => {
      if (item.superAdminOnly) return false;
      if (!item.anyPermission || item.anyPermission.length === 0) return true;
      return item.anyPermission.some((perm) => can(perm));
    });
  }, [navItems, isAuthenticated, effectiveRole, can]);

  useEffect(() => {
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  const currentItem = visibleNavItems.find((i) =>
    i.end ? location.pathname === i.to : location.pathname.startsWith(i.to)
  );
  const areaTitle = t(areaTitleKey);
  const areaSubtitle = t(areaSubtitleKey);

  const pendingSmsCount = bookings.filter(
    (b) =>
      b.requestStatus === 'PAYMENT_PENDING' ||
      (b.bookingStatus === 'Awaiting Deposit' && b.financialPaymentState !== 'PAID')
  ).length;

  const notifications: NotificationItem[] = useMemo(() => {
    if (!location.pathname.startsWith('/admin') && !location.pathname.startsWith('/reception')) {
      return [];
    }
    const items: NotificationItem[] = [];
    if (pendingSmsCount > 0) {
      items.push({
        id: 'pending-bank-sms',
        title: `${pendingSmsCount} booking(s) waiting for bank SMS`,
        description: 'Confirm once you verify the transfer message from your bank or Telebirr.',
        tone: 'warning',
        onClick: () =>
          navigate(location.pathname.startsWith('/admin') ? '/admin/bookings' : '/reception/payments'),
      });
    }
    if (!businessProfile.phoneNumberConfigured && location.pathname.startsWith('/admin')) {
      items.push({
        id: 'phone-pending',
        title: t('babs.notifPhoneTitle', 'Business phone not configured'),
        description: t('babs.notifPhoneDesc', 'Add real phone, WhatsApp, and Telegram details in Business & Contact.'),
        tone: 'info',
        onClick: () => navigate('/admin/business'),
      });
    }
    return items;
  }, [location.pathname, navigate, t, pendingSmsCount, businessProfile.phoneNumberConfigured]);

  const profileMenuItems = useMemo(() => {
    const items = [
      {
        id: 'public-site',
        label: t('navigation.publicWebsite'),
        icon: Globe,
        onClick: () => navigate('/'),
      },
    ];
    if (location.pathname.startsWith('/admin')) {
      items.push(
        {
          id: 'business-contact',
          label: t('babs.navBusinessContact', 'Business & Contact'),
          icon: Building2,
          onClick: () => navigate('/admin/business'),
        },
        {
          id: 'admin-settings',
          label: t('navigation.settings'),
          icon: Settings,
          onClick: () => navigate('/admin/settings'),
        }
      );
    }
    if (isAuthenticated) {
      items.push({
        id: 'sign-out',
        label: t('auth.signOut'),
        icon: LogOut,
        onClick: () => {
          void signOut().then(() => navigate('/login'));
        },
      });
    }
    return items;
  }, [isAuthenticated, location.pathname, navigate, signOut, t]);

  const avatarNode = resolvedPhoto ? (
    <CustomerAvatar name={resolvedName} photoURL={resolvedPhoto} size="sm" />
  ) : (
    <ProfileAvatar name={resolvedName} size="sm" />
  );

  const navLayoutId = `portal-nav-${location.pathname.split('/')[1] || 'root'}`;

  return (
    <div className="min-h-screen flex aura-ambient-canvas text-[#292E29]">
      {/* Desktop Glass Sidebar — mirrors automatically in Arabic RTL */}
      <GlassSidebar>
        <div className="px-2 pb-5 border-b border-[#E8E5DA]">
          <AuraLogo tone="dark" showDescriptor size="md" enableStaffEntry={false} />
          <p className="mt-3 text-xs font-semibold text-[#203D2A]">{areaTitle}</p>
          <p className="text-[11px] text-[#777B73]">{areaSubtitle}</p>
        </div>

        <nav
          className="mt-4 flex-1 overflow-y-auto aura-scrollbar space-y-1 pe-1"
          aria-label={areaTitle}
        >
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                data-tour={`nav-${item.to}`}
                onClick={() => triggerHaptic('light')}
                className={({ isActive }) =>
                  `relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-white'
                      : 'text-[#292E29]/82 hover:bg-[#65A84F]/10 hover:text-[#203D2A]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <GlassSegmentIndicator active={isActive} layoutId={navLayoutId} />
                    <Icon className="relative z-10 h-4 w-4 shrink-0" />
                    <span className="relative z-10 truncate">{t(item.labelKey)}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="pt-4 mt-4 border-t border-[#E8E5DA] space-y-2.5">
          <PWAInstallButton compact className="w-full" />
          <div className="flex items-center gap-2.5 px-2">
            {avatarNode}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#203D2A] truncate">{resolvedName}</p>
              <p className="text-[11px] text-[#777B73] truncate">{resolvedRole}</p>
            </div>
          </div>
          <Link
            to="/"
            className="flex min-h-[44px] items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#777B73] hover:text-[#315B36] hover:bg-[#65A84F]/10 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180 shrink-0" />
            <span className="truncate">{t('common.backToWebsite')}</span>
          </Link>
        </div>
      </GlassSidebar>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <GlassTopbar>
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setSidebarOpen(true);
              }}
              aria-label={t('common.open')}
              className="lg:hidden inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#203D2A] hover:bg-[#65A84F]/10 cursor-pointer shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 text-start">
              <p className="text-xs text-[#777B73] truncate">
                {areaTitle}
                {currentItem ? ` / ${t(currentItem.labelKey)}` : ''}
              </p>
              <p className="text-sm font-semibold text-[#203D2A] truncate lg:hidden">
                {currentItem ? t(currentItem.labelKey) : areaTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-mono text-[#777B73] px-2.5 py-1 rounded-lg bg-[#F5F1E7]/90 border border-[#E8E5DA] tabular-nums ltr-isolate whitespace-nowrap"
              title="Africa/Addis_Ababa (24-hour)"
            >
              <Clock className="h-3 w-3 text-[#65A84F]" />
              {nowClock.date} · {nowClock.time}
            </span>
            {portalArea && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setTourOpen(true);
                }}
                aria-label="Start guided tour"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5AA55]/50 bg-[#D5AA55]/14 hover:bg-[#D5AA55]/24 px-2.5 py-1 text-[11px] font-semibold text-[#5E4514] transition-colors cursor-pointer whitespace-nowrap"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#A8794F]" />
                <span className="hidden sm:inline">Guide</span>
              </button>
            )}
            <LanguageSwitcher tone="light" />
            <GlassNotificationPanel
              title={t('adminDashboard.notificationsTitle')}
              emptyText={t('adminDashboard.notificationsEmpty')}
              items={notifications}
              ariaLabel={t('adminDashboard.notificationsTitle')}
            />
            <span className="hidden sm:inline text-[11px] font-medium text-[#74551B] bg-[#D5AA55]/18 px-2.5 py-1 rounded-lg border border-[#D5AA55]/40 whitespace-nowrap ltr-isolate">
              {isAuthenticated ? 'Google Auth' : t('common.demoPreview')}
            </span>
            <GlassProfileMenu
              avatar={avatarNode}
              name={resolvedName}
              roleLabel={resolvedRole}
              email={resolvedEmail}
              items={profileMenuItems}
              ariaLabel={t('customer.accountMenuLabel')}
            />
          </div>
        </GlassTopbar>

        {/* Mobile Drawer — slides from right in RTL, left in LTR */}
        <AnimatePresence>
          {sidebarOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSidebarOpen(false)}
                className="fixed inset-0 bg-[#203D2A]/40 backdrop-blur-sm"
              />
              <motion.aside
                initial={{ x: isRtl ? '100%' : '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: isRtl ? '100%' : '-100%' }}
                transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                className="relative z-10 w-72 max-w-[82vw] h-full glass-light-strong p-5 flex flex-col text-start pb-[max(1.25rem,env(safe-area-inset-bottom))]"
              >
                <div className="flex items-start justify-between pb-4 border-b border-[#E8E5DA]">
                  <div>
                    <AuraLogo tone="dark" showDescriptor size="sm" enableStaffEntry={false} />
                    <p className="mt-2 text-xs font-semibold text-[#203D2A]">{areaTitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSidebarOpen(false)}
                    aria-label={t('common.close')}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#777B73] hover:bg-[#65A84F]/10 cursor-pointer shrink-0"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <nav className="mt-4 flex-1 overflow-y-auto space-y-1 no-scrollbar">
                  {visibleNavItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        onClick={() => triggerHaptic('light')}
                        className={({ isActive }) =>
                          `flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                            isActive
                              ? 'bg-[#65A84F] text-white'
                              : 'text-[#292E29] hover:bg-[#65A84F]/10'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{t(item.labelKey)}</span>
                      </NavLink>
                    );
                  })}
                </nav>
                <div className="mt-4 pt-4 border-t border-[#E8E5DA] space-y-2.5">
                  <PWAInstallButton compact className="w-full" />
                  <Link
                    to="/"
                    className="flex min-h-[44px] items-center gap-2 text-xs font-medium text-[#777B73]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                    {t('common.backToWebsite')}
                  </Link>
                </div>
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        <main
          className={`flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 ${
            mobileBottomNav ? 'pb-24 lg:pb-8' : 'pb-24 lg:pb-8'
          }`}
        >
          <div className="mx-auto max-w-7xl">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              <Outlet />
            </motion.div>
          </div>
        </main>

        {/* Mobile-First Bottom Tab Bar (Operator workspace) */}
        {mobileBottomNav && (
          <nav
            aria-label={t('common.open')}
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 glass-light-strong border-t border-[#E8E5DA] px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
          >
            <div className="grid grid-cols-4 gap-1">
              {visibleNavItems.slice(0, 4).map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => triggerHaptic('selection')}
                    className={({ isActive }) =>
                      `flex flex-col items-center justify-center gap-1 rounded-xl py-2 min-h-[48px] text-[10px] font-medium transition-colors ${
                        isActive ? 'text-[#315B36] bg-[#65A84F]/14' : 'text-[#777B73]'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" />
                    <span className="truncate max-w-full px-1">{t(item.labelKey)}</span>
                  </NavLink>
                );
              })}
            </div>
          </nav>
        )}
      </div>

      {portalArea && (
        <ProductTour
          open={tourOpen}
          steps={portalArea === 'admin' ? ADMIN_TOUR_STEPS : RECEPTION_TOUR_STEPS}
          tourTitle={portalArea === 'admin' ? 'Admin Guide' : 'Reception Guide'}
          onClose={() => {
            if (tourStorageKey) markTourSeen(tourStorageKey);
            setTourOpen(false);
          }}
        />
      )}
    </div>
  );
};
