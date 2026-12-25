import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Clock, Mail, MapPin, Phone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuraLogo } from '@/src/components/common/AuraLogo';
import { LanguageSwitcher } from '@/src/components/common/LanguageSwitcher';
import {
  FacebookIcon,
  GoogleMapsIcon,
  InstagramIcon,
  TelegramIcon,
  TikTokIcon,
  WhatsAppIcon,
} from '@/src/components/common/BrandIcons';
import { Modal } from '@/src/components/common/UiPrimitives';
import { useAura } from '@/src/app/providers/AuraProvider';
import {
  buildTelHref,
  buildTelegramContactUrl,
  buildWhatsAppClickToChatUrl,
  isRealConfiguredEmail,
  isRealConfiguredPhone,
  isRealConfiguredTelegram,
  OFFICIAL_MAPS_URL,
} from '@/src/services/business/businessConfig';
import { formatTimeRange24 } from '@/src/utils/timeFormat';

const LazyHoloMosaic = lazy(() =>
  import('./HoloMosaic').then((m) => ({ default: m.HoloMosaic }))
);

type PolicyKey = 'privacy' | 'terms' | 'booking';

function isValidExternalUrl(url: string | undefined): boolean {
  if (!url) return false;
  return /^https?:\/\//i.test(url.trim());
}

export const AuraHoloFooter: React.FC = () => {
  const { cms, businessProfile, services } = useAura();
  const { t } = useTranslation();
  const [activePolicy, setActivePolicy] = useState<PolicyKey | null>(null);
  const footerRef = useRef<HTMLElement>(null);
  const [mountMosaic, setMountMosaic] = useState(false);

  useEffect(() => {
    const el = footerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setMountMosaic(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setMountMosaic(true);
          observer.disconnect();
        }
      },
      { rootMargin: '400px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const activeServices = useMemo(
    () => services.filter((s) => s.active).slice(0, 8),
    [services]
  );

  const navLinks = [
    { to: '/', label: t('navigation.home') },
    { to: '/services', label: t('navigation.services') },
    { to: '/wellness', label: t('navigation.wellness') },
    { to: '/about', label: t('navigation.about') },
    { to: '/contact', label: t('navigation.contact') },
    { to: '/book', label: t('babs.howToBookTitle', 'How to Book') },
  ];

  const mapsUrl = isValidExternalUrl(businessProfile.googleMapsUrl)
    ? businessProfile.googleMapsUrl
    : isValidExternalUrl(cms.googleMapsUrl)
    ? cms.googleMapsUrl
    : OFFICIAL_MAPS_URL;

  const phoneOk = isRealConfiguredPhone(businessProfile.phoneNumber);
  const telHref = phoneOk ? buildTelHref(businessProfile.phoneNumber) : null;
  const whatsappUrl = buildWhatsAppClickToChatUrl(
    businessProfile.whatsappNumber,
    "Hello Bab's Dreams, I would like to book an appointment."
  );
  const telegramUrl = isRealConfiguredTelegram(businessProfile.telegramHandle)
    ? buildTelegramContactUrl(businessProfile.telegramHandle)
    : null;
  const emailOk = isRealConfiguredEmail(businessProfile.email);

  const socialItems = [
    { key: 'instagram', label: 'Instagram', url: cms.socialLinks.instagram, Icon: InstagramIcon },
    { key: 'tiktok', label: 'TikTok', url: cms.socialLinks.tiktok, Icon: TikTokIcon },
    { key: 'facebook', label: 'Facebook', url: cms.socialLinks.facebook, Icon: FacebookIcon },
    { key: 'whatsapp', label: 'WhatsApp', url: whatsappUrl ?? '', Icon: WhatsAppIcon },
    { key: 'telegram', label: 'Telegram', url: telegramUrl ?? '', Icon: TelegramIcon },
  ].filter((item) => isValidExternalUrl(item.url));

  const policyContent = useMemo(() => {
    if (!activePolicy) return null;
    if (activePolicy === 'privacy') {
      return {
        title: t('common.privacy'),
        body: t('footer.privacyBody'),
      };
    }
    if (activePolicy === 'terms') {
      return {
        title: t('common.terms'),
        body: t('footer.termsBody'),
      };
    }
    return {
      title: t('footer.bookingPolicy'),
      body: t('footer.bookingPolicyBody'),
    };
  }, [activePolicy, t]);

  const hours = businessProfile.openingHours;
  const monFri = hours[0];
  const sat = hours[5];
  const sun = hours[6];

  return (
    <footer ref={footerRef} className="relative mt-20 overflow-hidden bg-[#182e1f] text-[#F5F1E7] lg:min-h-[600px] flex flex-col">
      {/* Golden LED Top Hairline */}
      <div className="relative z-20 h-[2px] w-full led-glow-line shrink-0" aria-hidden="true" />

      {/* Layer 1: HoloMosaic WebGL2 Canvas (lazy-mounted when near viewport) */}
      <div className="absolute inset-0 z-0 pointer-events-none" aria-hidden="true">
        {mountMosaic && (
          <Suspense fallback={null}>
            <LazyHoloMosaic
              color="#4b7b02"
              metalColor="#eab308"
              spectrum="full"
              tileSize={1}
              gap={0.08}
              scatter={0.3}
              tilt={0.35}
              saturation={0.1}
              intensity={1.25}
              ripple={0.6}
              glitter={0.85}
              sheen={0.8}
              grain={0.08}
              speed={0.5}
              intro={true}
              mouseInteraction={true}
              flipOnClick={true}
            />
          </Suspense>
        )}
      </div>

      {/* Layer 2: Translucent Botanical Dark Readability Overlay */}
      <div
        className="absolute inset-0 z-10 pointer-events-none bg-gradient-to-b from-[#132619]/78 via-[#183020]/74 to-[#0f1f14]/88 backdrop-blur-[1.5px]"
        aria-hidden="true"
      />

      {/* Layer 3: Structured Footer Content */}
      <div className="relative z-20 flex-1 flex flex-col justify-between mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pt-10 pb-8 lg:pt-20 lg:pb-12 text-start">
        {/* Top positioning strip */}
        <div className="mb-8 sm:mb-12 pb-6 sm:pb-8 border-b border-white/14 flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6">
          <div className="space-y-3 max-w-2xl">
            <AuraLogo tone="light" showDescriptor size="lg" enableStaffEntry />
            <p className="text-sm sm:text-base text-[#F5F1E7]/85 leading-relaxed">
              {t('homepage.heroSubheading')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {telHref ? (
              <a
                href={telHref}
                aria-label={`Call Bab's Dreams at ${businessProfile.phoneNumber}`}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#D5AA55] hover:bg-[#c99b42] text-[#172c1e] px-5 py-2.5 min-h-[44px] text-xs font-semibold tracking-wide transition-colors"
              >
                <span>{t('babs.callToBook', 'Call to Book')}</span>
                <ArrowUpRight className="h-4 w-4 rtl:rotate-[-90deg]" />
              </a>
            ) : (
              <Link
                to="/book#contact"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#D5AA55] hover:bg-[#c99b42] text-[#172c1e] px-5 py-2.5 min-h-[44px] text-xs font-semibold tracking-wide transition-colors"
              >
                <span>{t('babs.callToBook', 'Call to Book')}</span>
                <ArrowUpRight className="h-4 w-4 rtl:rotate-[-90deg]" />
              </Link>
            )}
            <Link
              to="/services"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white/12 hover:bg-white/20 border border-white/22 text-[#F5F1E7] px-5 py-2.5 min-h-[44px] text-xs font-medium backdrop-blur-md transition-colors"
            >
              <span>{t('navigation.services')}</span>
            </Link>
          </div>
        </div>

        {/* Main 4-Column Navigation & Details Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          {/* Location & Brand Info */}
          <div className="sm:col-span-2 lg:col-span-4 space-y-4">
            <h3 className="font-sans text-[11px] font-semibold tracking-[0.2em] uppercase text-[#D5AA55]">
              {t('homepage.visitUs')}
            </h3>
            <p className="text-sm text-[#F5F1E7]/82 leading-relaxed max-w-sm flex items-start gap-2.5">
              <MapPin className="h-4 w-4 text-[#D5AA55] shrink-0 mt-0.5" />
              <span>{businessProfile.locationLabel || t('common.locationFull')}</span>
            </p>
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-white/12 hover:bg-white/22 border border-white/20 px-3.5 py-2 min-h-[40px] text-xs font-medium text-[#F5F1E7] backdrop-blur-md transition-colors"
            >
              <GoogleMapsIcon className="h-4 w-4 shrink-0" />
              <span>Google Maps — {t('common.directions')}</span>
            </a>

            <div className="pt-2 space-y-1.5 text-xs text-[#F5F1E7]/78">
              <p className="font-medium text-[#F5F1E7] inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#D5AA55]" />
                <span>{t('homepage.openingHoursLabel')}</span>
              </p>
              {monFri && (
                <p className="font-sans font-medium tracking-[0.01em] tabular-nums ltr-isolate text-start">
                  Mon–Fri — {formatTimeRange24(monFri.open, monFri.close)}
                </p>
              )}
              {sat && (
                <p className="font-sans font-medium tracking-[0.01em] tabular-nums ltr-isolate text-start">
                  Sat — {formatTimeRange24(sat.open, sat.close)}
                </p>
              )}
              {sun && (
                <p className="font-sans font-medium tracking-[0.01em] tabular-nums ltr-isolate text-start">
                  Sun — {formatTimeRange24(sun.open, sun.close)}
                </p>
              )}
            </div>
          </div>

          {/* Navigation */}
          <div className="lg:col-span-2">
            <h3 className="font-sans text-[11px] font-semibold tracking-[0.2em] uppercase text-[#D5AA55] mb-4">
              {t('navigation.navigationHeading')}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#F5F1E7]/85">
              {navLinks.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="inline-flex py-0.5 hover:text-[#D5AA55] transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Active Services Only */}
          <div className="lg:col-span-3">
            <h3 className="font-sans text-[11px] font-semibold tracking-[0.2em] uppercase text-[#D5AA55] mb-4">
              {t('navigation.servicesHeading')}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#F5F1E7]/85">
              {activeServices.map((service) => (
                <li key={service.id}>
                  <Link
                    to={`/services/${service.id}`}
                    className="inline-flex py-0.5 hover:text-[#D5AA55] transition-colors"
                  >
                    {t(`services.items.${service.id}.name`, service.name)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact (real configured details only) */}
          <div className="sm:col-span-2 lg:col-span-3 space-y-4">
            <h3 className="font-sans text-[11px] font-semibold tracking-[0.2em] uppercase text-[#D5AA55]">
              {t('navigation.contactHeading')}
            </h3>
            <div className="space-y-2.5 text-sm text-[#F5F1E7]/85">
              {telHref && (
                <a
                  href={telHref}
                  className="flex items-center gap-2 hover:text-[#D5AA55] transition-colors"
                >
                  <Phone className="h-3.5 w-3.5 text-[#D5AA55] shrink-0" />
                  <span className="ltr-isolate">{businessProfile.phoneNumber}</span>
                </a>
              )}
              {emailOk && (
                <a
                  href={`mailto:${businessProfile.email}`}
                  className="flex items-center gap-2 hover:text-[#D5AA55] transition-colors"
                >
                  <Mail className="h-3.5 w-3.5 text-[#D5AA55] shrink-0" />
                  <span className="ltr-isolate truncate">{businessProfile.email}</span>
                </a>
              )}
              {!telHref && !emailOk && !whatsappUrl && !telegramUrl && (
                <p className="text-xs text-[#F5F1E7]/72 leading-relaxed">
                  {t('footer.contactPending')}
                </p>
              )}
            </div>

            {socialItems.length > 0 && (
              <div className="pt-2 flex flex-wrap items-center gap-2">
                {socialItems.map(({ key, label, url, Icon }) => (
                  <a
                    key={key}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    title={label}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/12 hover:bg-white/22 border border-white/18 transition-colors"
                  >
                    <Icon className="h-4 w-4" />
                  </a>
                ))}
              </div>
            )}

            <p className="text-[11px] text-[#F5F1E7]/65 leading-relaxed pt-1">
              {t('footer.timezoneNote')}
            </p>
          </div>
        </div>

        {/* Bottom Legal & Language Bar */}
        <div className="mt-14 pt-6 border-t border-white/16 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-[#F5F1E7]/76">
          <p>© {new Date().getFullYear()} {t('common.copyright')}</p>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button
              type="button"
              onClick={() => setActivePolicy('privacy')}
              className="hover:text-[#F5F1E7] transition-colors cursor-pointer py-1"
            >
              {t('common.privacy')}
            </button>
            <button
              type="button"
              onClick={() => setActivePolicy('terms')}
              className="hover:text-[#F5F1E7] transition-colors cursor-pointer py-1"
            >
              {t('common.terms')}
            </button>
            <button
              type="button"
              onClick={() => setActivePolicy('booking')}
              className="hover:text-[#F5F1E7] transition-colors cursor-pointer py-1"
            >
              {t('footer.bookingPolicy')}
            </button>
            <LanguageSwitcher tone="dark" className="[&>div]:bottom-full [&>div]:top-auto [&>div]:mb-2 [&>div]:mt-0" />
          </div>
        </div>
      </div>

      <Modal
        open={Boolean(activePolicy)}
        onClose={() => setActivePolicy(null)}
        title={policyContent?.title ?? ''}
        subtitle="Bab's Dreams — Addis Ababa"
      >
        <p className="text-sm text-[#292E29] leading-relaxed whitespace-pre-line">
          {policyContent?.body}
        </p>
      </Modal>
    </footer>
  );
};
