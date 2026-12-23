import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuraLogo } from '@/src/components/common/AuraLogo';
import { AuraButton } from '@/src/components/common/GlassMotion';
import { LanguageSwitcher } from '@/src/components/common/LanguageSwitcher';
import { AuraHoloFooter } from '@/src/components/footer/AuraHoloFooter';
import { useCart } from '@/src/app/providers/CartProvider';
import { triggerHaptic } from '@/src/utils/haptics';

export const PublicLayout: React.FC = () => {
  const location = useLocation();
  const { itemCount } = useCart();
  const { t } = useTranslation();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isHomeHero = location.pathname === '/';

  const navLinks = [
    { to: '/', label: t('navigation.home'), end: true },
    { to: '/services', label: t('navigation.services') },
    { to: '/shop', label: t('navigation.shop') },
    { to: '/wellness', label: t('navigation.wellness') },
    { to: '/about', label: t('navigation.about') },
    { to: '/contact', label: t('navigation.contact') },
  ];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  const overDarkHero = isHomeHero && !scrolled && !mobileOpen;

  return (
    <div className="min-h-screen flex flex-col aura-ambient-canvas text-[#292E29]">
      {/* Sticky iOS Morphic Liquid Glass Header */}
      <header
        className="fixed top-0 inset-x-0 z-40 transition-all duration-300 px-3 sm:px-6"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
      >
        <div
          className={`mx-auto max-w-7xl rounded-2xl transition-all duration-300 px-3.5 sm:px-6 h-16 flex items-center justify-between gap-2.5 sm:gap-4 lg:gap-6 ${
            overDarkHero ? 'glass-hero-nav text-[#F5F1E7]' : 'glass-light-strong text-[#292E29]'
          }`}
        >
          {/* Start: AURA Wordmark */}
          <AuraLogo
            tone={overDarkHero ? 'light' : 'dark'}
            showDescriptor
            enableStaffEntry
          />

          {/* Center: Clean single-line navigation */}
          <nav className="hidden lg:flex items-center gap-6" aria-label="Primary navigation">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => triggerHaptic('light')}
                className={({ isActive }) =>
                  `relative text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors py-1 ${
                    overDarkHero
                      ? isActive
                        ? 'text-[#F5F1E7]'
                        : 'text-[#F5F1E7]/85 hover:text-[#F5F1E7]'
                      : isActive
                      ? 'text-[#315B36]'
                      : 'text-[#777B73] hover:text-[#203D2A]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {item.label}
                    {isActive && (
                      <motion.span
                        layoutId="public-nav-underline"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className={`absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full ${
                          overDarkHero ? 'bg-[#D5AA55]' : 'bg-[#65A84F]'
                        }`}
                      />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          {/* End: Language Switcher + Cart + Sign In + Book Action */}
          <div className="hidden lg:flex items-center gap-3 shrink-0">
            <LanguageSwitcher tone={overDarkHero ? 'hero' : 'light'} />
            <Link
              to="/cart"
              aria-label={t('shop.viewCart')}
              onClick={() => triggerHaptic('light')}
              className={`relative inline-flex items-center justify-center rounded-xl p-2 transition-colors ${
                overDarkHero
                  ? 'text-[#F5F1E7]/90 hover:bg-white/15'
                  : 'text-[#203D2A] hover:bg-[#65A84F]/10'
              }`}
            >
              <ShoppingBag className="h-4 w-4" />
              {itemCount > 0 && (
                <span className="absolute -top-0.5 -end-0.5 min-w-[16px] h-4 rounded-full bg-[#65A84F] text-white text-[10px] font-semibold flex items-center justify-center px-1 tabular-nums">
                  {itemCount}
                </span>
              )}
            </Link>
            <Link
              to="/login"
              onClick={() => triggerHaptic('light')}
              className={`text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors px-1 ${
                overDarkHero
                  ? 'text-[#F5F1E7]/90 hover:text-[#F5F1E7]'
                  : 'text-[#292E29] hover:text-[#315B36]'
              }`}
            >
              {t('navigation.signIn')}
            </Link>
            <Link to="/book">
              <AuraButton
                variant={overDarkHero ? 'glass' : 'primary'}
                size="sm"
              >
                {t('common.bookAppointment')}
              </AuraButton>
            </Link>
          </div>

          {/* Mobile Controls: Cart + Language + Menu (>=44px touch targets) */}
          <div className="flex lg:hidden items-center gap-1 shrink-0">
            <Link
              to="/cart"
              aria-label={t('shop.viewCart')}
              onClick={() => triggerHaptic('light')}
              className={`relative inline-flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                overDarkHero
                  ? 'text-[#F5F1E7] hover:bg-white/15'
                  : 'text-[#203D2A] hover:bg-[#65A84F]/10'
              }`}
            >
              <ShoppingBag className="h-[18px] w-[18px]" />
              {itemCount > 0 && (
                <span className="absolute top-1.5 end-1.5 min-w-[16px] h-4 rounded-full bg-[#65A84F] text-white text-[10px] font-semibold flex items-center justify-center px-1 tabular-nums">
                  {itemCount}
                </span>
              )}
            </Link>
            <LanguageSwitcher tone={overDarkHero ? 'hero' : 'light'} />
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setMobileOpen((prev) => !prev);
              }}
              aria-label={mobileOpen ? t('common.close') : 'Menu'}
              aria-expanded={mobileOpen}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                overDarkHero
                  ? 'text-[#F5F1E7] hover:bg-white/15'
                  : 'text-[#203D2A] hover:bg-[#65A84F]/10'
              }`}
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Glass Drawer Menu */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="lg:hidden mx-auto max-w-7xl mt-2.5 glass-light-strong rounded-2xl p-5 text-start"
            >
              <nav className="flex flex-col divide-y divide-[#E8E5DA]/80">
                {navLinks.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => triggerHaptic('light')}
                    className={({ isActive }) =>
                      `py-3.5 text-base font-medium transition-colors ${
                        isActive ? 'text-[#65A84F]' : 'text-[#292E29]'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>
              <div className="mt-4 pt-4 border-t border-[#E8E5DA]">
                <LanguageSwitcher variant="segmented" className="w-full justify-between" />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Link to="/login" className="w-full">
                  <AuraButton variant="secondary" className="w-full">
                    {t('navigation.signIn')}
                  </AuraButton>
                </Link>
                <Link to="/book" className="w-full">
                  <AuraButton variant="primary" className="w-full">
                    {t('common.bookNow')}
                  </AuraButton>
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        >
          <Outlet />
        </motion.div>
      </main>

      {/* HoloMosaic Premium Public Footer (public routes only) */}
      <AuraHoloFooter />
    </div>
  );
};
