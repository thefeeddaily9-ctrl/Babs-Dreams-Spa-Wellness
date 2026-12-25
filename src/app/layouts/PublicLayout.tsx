import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, MessageCircle, PhoneCall, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuraLogo } from '@/src/components/common/AuraLogo';
import { AuraButton } from '@/src/components/common/GlassMotion';
import { LanguageSwitcher } from '@/src/components/common/LanguageSwitcher';
import { AuraHoloFooter } from '@/src/components/footer/AuraHoloFooter';
import { PWAInstallButton } from '@/src/components/common/PWAInstallButton';
import { useAura } from '@/src/app/providers/AuraProvider';
import {
  buildTelHref,
  buildWhatsAppClickToChatUrl,
  isRealConfiguredPhone,
} from '@/src/services/business/businessConfig';
import { triggerHaptic } from '@/src/utils/haptics';

export const PublicLayout: React.FC = () => {
  const location = useLocation();
  const { businessProfile } = useAura();
  const { t } = useTranslation();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isHomeHero = location.pathname === '/';
  const telHref = isRealConfiguredPhone(businessProfile.phoneNumber)
    ? buildTelHref(businessProfile.phoneNumber)
    : null;
  const whatsappUrl = buildWhatsAppClickToChatUrl(
    businessProfile.whatsappNumber,
    "Hello Bab's Dreams, I would like to book an appointment."
  );

  const navLinks = [
    { to: '/', label: t('navigation.home'), end: true },
    { to: '/services', label: t('navigation.services') },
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
          className={`mx-auto max-w-7xl rounded-2xl transition-all duration-300 px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-6 ${
            overDarkHero ? 'glass-hero-nav text-[#F5F1E7]' : 'glass-light-strong text-[#292E29]'
          }`}
        >
          {/* Start: Bab's Dreams Wordmark (5-click discreet staff login entry) */}
          <AuraLogo
            tone={overDarkHero ? 'light' : 'dark'}
            showDescriptor
            enableStaffEntry
            wordmarkClassName={
              overDarkHero
                ? 'font-bold bg-gradient-to-r from-[#F5DF9E] via-[#D5AA55] to-[#E6BE68] bg-clip-text text-transparent drop-shadow-[0_1px_1px_rgba(20,38,26,0.45)]'
                : 'font-bold bg-gradient-to-r from-[#8F6519] via-[#B88628] to-[#9E701C] bg-clip-text text-transparent'
            }
          />

          {/* Center: Clean single-line public navigation */}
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

          {/* End: Language Switcher + Message Us + Call to Book */}
          <div className="hidden lg:flex items-center gap-3 shrink-0">
            <LanguageSwitcher tone={overDarkHero ? 'hero' : 'light'} />
            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Message Bab's Dreams on WhatsApp"
                title="Open WhatsApp chat with Bab's Dreams"
                onClick={() => triggerHaptic('light')}
                className={`inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors px-2 py-1.5 rounded-xl ${
                  overDarkHero
                    ? 'text-[#F5F1E7]/90 hover:bg-white/12'
                    : 'text-[#292E29] hover:bg-[#65A84F]/10 hover:text-[#315B36]'
                }`}
              >
                <MessageCircle className="h-4 w-4" />
                {t('babs.messageUs', 'Message Us')}
              </a>
            ) : (
              <Link
                to="/book#contact"
                onClick={() => triggerHaptic('light')}
                className={`inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors px-2 py-1.5 rounded-xl ${
                  overDarkHero
                    ? 'text-[#F5F1E7]/90 hover:bg-white/12'
                    : 'text-[#292E29] hover:bg-[#65A84F]/10 hover:text-[#315B36]'
                }`}
              >
                <MessageCircle className="h-4 w-4" />
                {t('babs.messageUs', 'Message Us')}
              </Link>
            )}
            {telHref ? (
              <a
                href={telHref}
                aria-label={`Call Bab's Dreams at ${businessProfile.phoneNumber}`}
                onClick={() => triggerHaptic('light')}
              >
                <AuraButton variant={overDarkHero ? 'glass' : 'primary'} size="sm">
                  <PhoneCall className="h-3.5 w-3.5" />
                  {t('babs.callToBook', 'Call to Book')}
                </AuraButton>
              </a>
            ) : (
              <Link to="/book#contact">
                <AuraButton variant={overDarkHero ? 'glass' : 'primary'} size="sm">
                  <PhoneCall className="h-3.5 w-3.5" />
                  {t('babs.callToBook', 'Call to Book')}
                </AuraButton>
              </Link>
            )}
          </div>

          {/* Mobile Controls: Language + Menu (>=44px touch targets) */}
          <div className="flex lg:hidden items-center gap-1 shrink-0">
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
                {whatsappUrl ? (
                  <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="w-full">
                    <AuraButton variant="secondary" className="w-full min-h-[44px]">
                      <MessageCircle className="h-4 w-4" />
                      {t('babs.messageUs', 'Message Us')}
                    </AuraButton>
                  </a>
                ) : (
                  <Link to="/book#contact" className="w-full">
                    <AuraButton variant="secondary" className="w-full min-h-[44px]">
                      <MessageCircle className="h-4 w-4" />
                      {t('babs.messageUs', 'Message Us')}
                    </AuraButton>
                  </Link>
                )}
                {telHref ? (
                  <a
                    href={telHref}
                    className="w-full"
                    aria-label={`Call Bab's Dreams at ${businessProfile.phoneNumber}`}
                    onClick={() => triggerHaptic('light')}
                  >
                    <AuraButton variant="primary" className="w-full min-h-[44px]">
                      <PhoneCall className="h-4 w-4" />
                      {t('babs.callToBook', 'Call to Book')}
                    </AuraButton>
                  </a>
                ) : (
                  <Link to="/book#contact" className="w-full">
                    <AuraButton variant="primary" className="w-full min-h-[44px]">
                      <PhoneCall className="h-4 w-4" />
                      {t('babs.callToBook', 'Call to Book')}
                    </AuraButton>
                  </Link>
                )}
              </div>
              <div className="mt-3">
                <PWAInstallButton />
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
      <div className="pb-20 lg:pb-0">
        <AuraHoloFooter />
      </div>

      {/* Mobile Sticky Quick-Action Bar (safe-area aware, public site only) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 glass-light-strong border-t border-[#E8E5DA] px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-md grid grid-cols-2 gap-2.5">
          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[46px] tactile-press items-center justify-center gap-1.5 rounded-xl border border-[#DDD8CC] bg-white/95 text-[#203D2A] text-xs font-semibold shadow-sm"
            >
              <MessageCircle className="h-4 w-4 text-[#315B36] shrink-0" />
              <span className="truncate">{t('babs.messageUs', 'Message Us')}</span>
            </a>
          ) : (
            <Link
              to="/book#contact"
              className="inline-flex min-h-[46px] tactile-press items-center justify-center gap-1.5 rounded-xl border border-[#DDD8CC] bg-white/95 text-[#203D2A] text-xs font-semibold shadow-sm"
            >
              <MessageCircle className="h-4 w-4 text-[#315B36] shrink-0" />
              <span className="truncate">{t('babs.messageUs', 'Message Us')}</span>
            </Link>
          )}
          {telHref ? (
            <a
              href={telHref}
              aria-label={`Call Bab's Dreams at ${businessProfile.phoneNumber}`}
              onClick={() => triggerHaptic('light')}
              className="inline-flex min-h-[46px] tactile-press items-center justify-center gap-1.5 rounded-xl bg-[#203D2A] text-[#F5F1E7] text-xs font-semibold shadow-sm"
            >
              <PhoneCall className="h-4 w-4 text-[#D5AA55] shrink-0" />
              <span className="truncate">{t('babs.callToBook', 'Call to Book')}</span>
            </a>
          ) : (
            <Link
              to="/book#contact"
              className="inline-flex min-h-[46px] tactile-press items-center justify-center gap-1.5 rounded-xl bg-[#203D2A] text-[#F5F1E7] text-xs font-semibold shadow-sm"
            >
              <PhoneCall className="h-4 w-4 text-[#D5AA55] shrink-0" />
              <span className="truncate">{t('babs.callToBook', 'Call to Book')}</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};
