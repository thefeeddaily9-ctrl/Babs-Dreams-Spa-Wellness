import React, { Suspense, lazy, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  HeartHandshake,
  Leaf,
  MapPin,
  MessageCircle,
  PhoneCall,
  Send,
  Shield,
  Sparkles,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { GoogleMapsIcon, TelegramIcon, WhatsAppIcon } from '@/src/components/common/BrandIcons';
import {
  AuraButton,
  AuraImage,
  GlassSegmentedControl,
  RevealBlock,
  SpotlightGlassCard,
} from '@/src/components/common/GlassMotion';
import { ServiceCard } from '@/src/components/common/ServiceCard';
import {
  buildTelHref,
  buildTelegramContactUrl,
  buildWhatsAppClickToChatUrl,
  isRealConfiguredEmail,
  OFFICIAL_MAPS_URL,
} from '@/src/services/business/businessConfig';

const LazyAuraGoogleMap = lazy(() =>
  import('@/src/components/common/AuraGoogleMap').then((m) => ({ default: m.AuraGoogleMap }))
);
import { SPA_IMAGES } from '@/src/services/sampleData';
import { formatTimeRange24 } from '@/src/utils/timeFormat';
import type { ServiceCategory } from '@/src/types';

type FilterOption = 'All' | ServiceCategory;

export const HomePage: React.FC = () => {
  const { services, cms, businessProfile } = useAura();
  const { t } = useTranslation();
  const [category, setCategory] = useState<FilterOption>('All');

  const telHref = businessProfile.phoneNumberConfigured
    ? buildTelHref(businessProfile.phoneNumber)
    : null;
  const whatsappUrl = buildWhatsAppClickToChatUrl(
    businessProfile.whatsappNumber,
    "Hello Bab's Dreams, I would like to book an appointment."
  );
  const telegramUrl = buildTelegramContactUrl(businessProfile.telegramHandle);
  const emailConfigured = isRealConfiguredEmail(businessProfile.email);

  const whyPoints = [
    { title: t('homepage.why1Title'), description: t('homepage.why1Desc'), icon: HeartHandshake },
    { title: t('homepage.why2Title'), description: t('homepage.why2Desc'), icon: Leaf },
    { title: t('homepage.why3Title'), description: t('homepage.why3Desc'), icon: Sparkles },
    { title: t('homepage.why4Title'), description: t('homepage.why4Desc'), icon: Shield },
  ];

  const bookingSteps = [
    { num: '01', icon: Sparkles, title: t('babs.step1Title', 'Choose your service'), desc: t('babs.step1Desc', 'Browse our calm menu of massage, bath, thermal, nail, and grooming treatments.') },
    { num: '02', icon: PhoneCall, title: t('babs.step2Title', 'Call reception'), desc: t('babs.step2Desc', 'Speak directly with our team to check live availability for individuals or groups.') },
    { num: '03', icon: CalendarCheck, title: t('babs.step3Title', 'Arrange your appointment'), desc: t('babs.step3Desc', 'Our receptionist reserves your preferred date and 24-hour time window.') },
    { num: '04', icon: MessageCircle, title: t('babs.step4Title', 'Receive booking & payment details'), desc: t('babs.step4Desc', 'We share your booking reference and payment instructions via WhatsApp or Telegram.') },
    { num: '05', icon: Send, title: t('babs.step5Title', 'Send payment proof'), desc: t('babs.step5Desc', 'Reply in WhatsApp or Telegram with a clear screenshot of your transfer receipt.') },
    { num: '06', icon: CheckCircle2, title: t('babs.step6Title', 'Confirmed after review'), desc: t('babs.step6Desc', 'Our team verifies the payment manually and confirms your reservation.') },
  ];

  const visibleServices = useMemo(() => {
    const active = services.filter((s) => s.active);
    if (category === 'All') return active;
    return active.filter((s) => s.category === category);
  }, [services, category]);

  return (
    <div className="w-full">
      {/* 1. Full-Width Hero */}
      <section className="relative min-h-[68svh] sm:min-h-[84vh] flex items-end pb-10 sm:pb-20 pt-22 sm:pt-28 overflow-hidden bg-[#203D2A]">
        <div className="absolute inset-0 overflow-hidden">
          <AuraImage
            src={SPA_IMAGES.hero}
            alt="Bab's Dreams interior with grass-green walls, natural oak panels, and warm golden LED lighting"
            className="h-full w-full"
            imgClassName="h-full w-full object-cover babs-hero-live"
            loading="eager"
            fetchPriority="high"
            width={1280}
            height={714}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#203D2A]/92 via-[#203D2A]/45 to-[#203D2A]/25" />
        </div>

        <div className="relative z-10 mx-auto max-w-7xl w-full px-4 sm:px-6 text-start">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-2xl"
          >
            <h1 className="font-serif text-[clamp(2.1rem,8.5vw,4.4rem)] font-medium text-[#F5F1E7] leading-[1.08] tracking-tight">
              {t('homepage.heroHeading')}
            </h1>
            <p className="mt-4 sm:mt-5 text-[15px] sm:text-lg text-[#F5F1E7]/88 leading-relaxed max-w-xl font-light">
              {t('homepage.heroSubheading')}
            </p>

            <div className="mt-7 sm:mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              {telHref ? (
                <a
                  href={telHref}
                  aria-label={`Call Bab's Dreams at ${businessProfile.phoneNumber}`}
                  className="w-full sm:w-auto"
                >
                  <AuraButton variant="primary" size="lg" className="w-full sm:w-auto min-h-[48px]">
                    <PhoneCall className="h-4 w-4" />
                    {t('babs.callToBook', 'Call to Book')}
                  </AuraButton>
                </a>
              ) : (
                <Link to="/book#contact" className="w-full sm:w-auto">
                  <AuraButton variant="primary" size="lg" className="w-full sm:w-auto min-h-[48px]">
                    <PhoneCall className="h-4 w-4" />
                    {t('babs.callToBook', 'Call to Book')}
                  </AuraButton>
                </Link>
              )}
              {whatsappUrl ? (
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="w-full sm:w-auto">
                  <AuraButton variant="glass" size="lg" className="w-full sm:w-auto min-h-[48px]">
                    <MessageCircle className="h-4 w-4" />
                    {t('babs.messageUs', 'Message Us')}
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                  </AuraButton>
                </a>
              ) : (
                <Link to="/book#contact" className="w-full sm:w-auto">
                  <AuraButton variant="glass" size="lg" className="w-full sm:w-auto min-h-[48px]">
                    <MessageCircle className="h-4 w-4" />
                    {t('babs.messageUs', 'Message Us')}
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                  </AuraButton>
                </Link>
              )}
            </div>

            <div className="mt-9 inline-flex items-center gap-2 text-xs text-[#F5F1E7]/82">
              <MapPin className="h-3.5 w-3.5 text-[#D5AA55]" />
              <span>{t('common.locationShort')}</span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Introduction Editorial Split */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 py-8 sm:py-16 lg:py-24 text-start">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-14 items-stretch">
          <RevealBlock className="lg:col-span-5 flex flex-col justify-center">
            <p className="text-[10px] sm:text-[11px] font-medium tracking-[0.22em] uppercase text-[#D5AA55]">
              {t('homepage.sanctuaryEyebrow')}
            </p>
            <h2 className="mt-1.5 sm:mt-3 font-serif text-2xl sm:text-5xl font-medium text-[#203D2A] leading-[1.12]">
              {t('homepage.introHeading')}
            </h2>
            <p className="mt-3 sm:mt-6 text-xs sm:text-base text-[#777B73] leading-relaxed">
              {t('homepage.introBody')}
            </p>
            <div className="mt-4 sm:mt-8 flex flex-wrap items-center gap-x-3 sm:gap-x-4 gap-y-1.5 text-[11px] sm:text-xs text-[#292E29]/80 pt-3.5 sm:pt-6 border-t border-[#E8E5DA]">
              <span>{t('homepage.introMeta1')}</span>
              <span aria-hidden="true" className="text-[#D5AA55]">·</span>
              <span>{t('homepage.introMeta2')}</span>
              <span aria-hidden="true" className="text-[#D5AA55]">·</span>
              <span>{t('homepage.introMeta3')}</span>
            </div>
          </RevealBlock>

          <RevealBlock delay={0.1} className="lg:col-span-7">
            <div className="h-full min-h-[190px] sm:min-h-[320px] rounded-2xl sm:rounded-3xl overflow-hidden glass-light p-1.5 sm:p-2">
              <AuraImage
                src={SPA_IMAGES.sanctuaryWide}
                alt="Bab's Dreams tranquil oak wood and stone sanctuary lounge"
                width={1280}
                height={714}
                className="h-full w-full rounded-xl sm:rounded-2xl aspect-[16/9] lg:aspect-auto"
              />
            </div>
          </RevealBlock>
        </div>
      </section>

      {/* 3. Clear 6-Step How to Book Section (Method 1: Phone + WhatsApp/Telegram) */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 py-7 sm:py-12 lg:py-16 text-start">
        <RevealBlock className="flex flex-col md:flex-row md:items-end justify-between gap-2.5 sm:gap-4 mb-5 sm:mb-10">
          <div className="max-w-2xl">
            <p className="text-[10px] sm:text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
              {t('babs.howToBookEyebrow', 'SIMPLE RESERVATIONS')}
            </p>
            <h2 className="mt-1 sm:mt-2 font-serif text-2xl sm:text-5xl font-medium text-[#203D2A] leading-[1.12]">
              {t('babs.howToBookTitle', 'How to Book')}
            </h2>
            <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-[#777B73]">
              {t('babs.howToBookSub', 'No account or online checkout needed — our reception team arranges every booking personally.')}
            </p>
          </div>
          <Link to="/book" className="text-xs font-medium text-[#315B36] hover:text-[#203D2A] inline-flex items-center gap-1.5 shrink-0">
            {t('babs.viewBookingGuide', 'Full booking details')} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </Link>
        </RevealBlock>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-5">
          {bookingSteps.map((step, i) => {
            const Icon = step.icon;
            return (
              <RevealBlock key={step.num} delay={i * 0.04}>
                <SpotlightGlassCard className="p-3.5 sm:p-6 h-full flex flex-col gap-1.5 sm:gap-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] sm:text-xs font-semibold text-[#A8794F] tracking-wider">
                      {step.num}
                    </span>
                    <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#315B36]" />
                  </div>
                  <h3 className="font-serif text-[15px] sm:text-2xl text-[#203D2A] leading-snug">{step.title}</h3>
                  <p className="text-[11px] sm:text-sm text-[#777B73] leading-snug sm:leading-relaxed line-clamp-3 sm:line-clamp-none">{step.desc}</p>
                </SpotlightGlassCard>
              </RevealBlock>
            );
          })}
        </div>
      </section>

      {/* 4. Featured Services */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 py-8 sm:py-16 lg:py-20 text-start">
        <RevealBlock className="flex flex-col md:flex-row md:items-end md:justify-between gap-3.5 sm:gap-5 mb-5 sm:mb-10">
          <div>
            <p className="text-[10px] sm:text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
              {t('homepage.menuEyebrow')}
            </p>
            <h2 className="mt-1 sm:mt-2 font-serif text-2xl sm:text-5xl font-medium text-[#203D2A] leading-[1.12]">
              {t('homepage.menuHeading')}
            </h2>
            <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-[#777B73] max-w-xl">
              {t('homepage.menuSub')}
            </p>
          </div>

          <div className="overflow-x-auto pb-1 no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0">
            <GlassSegmentedControl
              layoutId="home-services-filter"
              value={category}
              onChange={setCategory}
              options={[
                { value: 'All', label: t('homepage.allCount') },
                { value: 'Massage', label: t('services.catMassage') },
                { value: 'Bath & Thermal', label: t('services.catBath') },
                { value: 'Hands & Feet', label: t('services.catHands') },
                { value: 'Grooming', label: t('services.catGrooming') },
              ]}
            />
          </div>
        </RevealBlock>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6">
          {visibleServices.map((service, idx) => (
            <RevealBlock key={service.id} delay={Math.min(idx * 0.04, 0.24)}>
              <ServiceCard service={service} />
            </RevealBlock>
          ))}
        </div>
      </section>

      {/* 5. Wellness Facilities Spotlight */}
      <section className="mt-6 sm:mt-16 bg-[#203D2A] text-[#F5F1E7] py-10 sm:py-20 lg:py-28 relative overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-[2px] led-glow-line" aria-hidden="true" />
        <div className="mx-auto max-w-7xl px-3 sm:px-6 text-start">
          <RevealBlock className="max-w-2xl mb-5 sm:mb-12">
            <p className="text-[10px] sm:text-[11px] font-medium tracking-[0.22em] uppercase text-[#D5AA55]">
              {t('homepage.facilitiesEyebrow')}
            </p>
            <h2 className="mt-1 sm:mt-2 font-serif text-2xl sm:text-5xl font-medium leading-[1.12]">
              {t('homepage.facilitiesHeading')}
            </h2>
            <p className="mt-2 sm:mt-4 text-xs sm:text-base text-[#F5F1E7]/78 leading-relaxed">
              {t('homepage.facilitiesBody')}
            </p>
          </RevealBlock>

          <div className="grid grid-cols-2 lg:grid-cols-12 gap-2.5 sm:gap-6 items-stretch">
            <RevealBlock className="lg:col-span-7">
              <SpotlightGlassCard tone="forest" className="h-full" innerClassName="flex flex-col">
                <AuraImage
                  src={SPA_IMAGES.moroccanBath}
                  alt="Moroccan bath space with golden recessed LED lighting"
                  className="aspect-[4/3] sm:aspect-[16/10] w-full"
                />
                <div className="p-3 sm:p-8 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-serif text-[17px] sm:text-3xl text-[#F5F1E7] leading-snug">{t('homepage.moroccanTitle')}</h3>
                    <p className="mt-1 sm:mt-2 text-[11px] sm:text-sm text-[#F5F1E7]/80 leading-snug sm:leading-relaxed line-clamp-3 sm:line-clamp-none">
                      {t('homepage.moroccanDesc')}
                    </p>
                  </div>
                  <Link
                    to="/services/single-morocco"
                    className="mt-2.5 sm:mt-5 inline-flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-medium text-[#D5AA55] hover:text-[#F5F1E7] transition-colors"
                  >
                    {t('homepage.exploreMoroccan')} <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5 rtl:rotate-180 shrink-0" />
                  </Link>
                </div>
              </SpotlightGlassCard>
            </RevealBlock>

            <RevealBlock delay={0.1} className="lg:col-span-5 flex flex-col gap-2.5 sm:gap-6">
              <SpotlightGlassCard tone="forest" className="flex-1" innerClassName="flex flex-col">
                <AuraImage
                  src={SPA_IMAGES.steamSauna}
                  alt="Cedar sauna and steam room with under-bench golden LED illumination"
                  className="aspect-[4/3] sm:aspect-[16/10] w-full"
                />
                <div className="p-3 sm:p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-serif text-[17px] sm:text-2xl text-[#F5F1E7] leading-snug">{t('homepage.thermalTitle')}</h3>
                    <p className="mt-1 sm:mt-2 text-[11px] sm:text-sm text-[#F5F1E7]/80 leading-snug sm:leading-relaxed line-clamp-3 sm:line-clamp-none">
                      {t('homepage.thermalDesc')}
                    </p>
                  </div>
                  <Link
                    to="/wellness"
                    className="mt-2.5 sm:mt-4 inline-flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-medium text-[#D5AA55] hover:text-[#F5F1E7] transition-colors"
                  >
                    {t('homepage.exploreWellness')} <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5 rtl:rotate-180 shrink-0" />
                  </Link>
                </div>
              </SpotlightGlassCard>
            </RevealBlock>
          </div>
        </div>
      </section>

      {/* 6. Why Choose Bab's Dreams */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 py-8 sm:py-16 lg:py-24 text-start">
        <RevealBlock className="max-w-xl mb-5 sm:mb-12">
          <p className="text-[10px] sm:text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
            {t('homepage.standardEyebrow')}
          </p>
          <h2 className="mt-1 sm:mt-2 font-serif text-2xl sm:text-5xl font-medium text-[#203D2A] leading-[1.12]">
            {t('homepage.standardHeading')}
          </h2>
        </RevealBlock>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5 lg:gap-6">
          {whyPoints.map((item, i) => {
            const Icon = item.icon;
            return (
              <RevealBlock key={item.title} delay={i * 0.06}>
                <SpotlightGlassCard className="p-3.5 sm:p-6 h-full">
                  <Icon className="h-4.5 w-4.5 sm:h-5 sm:w-5 text-[#65A84F]" strokeWidth={1.7} />
                  <h3 className="mt-2.5 sm:mt-5 font-serif text-[16px] sm:text-2xl text-[#203D2A] leading-snug">{item.title}</h3>
                  <p className="mt-1 sm:mt-2 text-[11px] sm:text-sm text-[#777B73] leading-snug sm:leading-relaxed">{item.description}</p>
                </SpotlightGlassCard>
              </RevealBlock>
            );
          })}
        </div>
      </section>

      {/* 7. Asymmetric Atmosphere Gallery */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 py-6 sm:py-12 lg:py-16 text-start">
        <RevealBlock className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-3 mb-4 sm:mb-8">
          <div>
            <p className="text-[10px] sm:text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
              {t('homepage.atmosphereEyebrow')}
            </p>
            <h2 className="mt-1 sm:mt-2 font-serif text-2xl sm:text-4xl font-medium text-[#203D2A]">
              {t('homepage.atmosphereHeading')}
            </h2>
          </div>
          <Link to="/wellness" className="text-xs font-medium text-[#315B36] hover:text-[#203D2A] inline-flex items-center gap-1.5 shrink-0">
            {t('homepage.viewWellnessJourney')} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </Link>
        </RevealBlock>

        <div className="grid grid-cols-2 md:grid-cols-12 gap-2.5 sm:gap-5 items-stretch">
          <RevealBlock className="md:col-span-5">
            <AuraImage
              src={SPA_IMAGES.nails}
              alt="Manicure and pedicure lounge with curved oak counter and golden backlit mirrors"
              className="h-full rounded-xl sm:rounded-2xl aspect-[4/3] md:aspect-auto md:min-h-[280px]"
            />
          </RevealBlock>
          <RevealBlock delay={0.07} className="md:col-span-4">
            <AuraImage
              src={SPA_IMAGES.grooming}
              alt="Men's grooming suite with walnut panels and green leather chairs"
              className="h-full rounded-xl sm:rounded-2xl aspect-[4/3] md:aspect-auto md:min-h-[280px]"
            />
          </RevealBlock>
          <RevealBlock delay={0.14} className="col-span-2 grid grid-cols-2 gap-2.5 sm:gap-5 md:col-span-3 md:flex md:flex-col md:gap-5">
            <AuraImage
              src={SPA_IMAGES.massageRoom}
              alt="Private massage treatment room"
              width={960}
              height={717}
              className="w-full rounded-xl sm:rounded-2xl aspect-[4/3] md:aspect-auto md:flex-1 md:min-h-[160px]"
            />
            <AuraImage
              src={SPA_IMAGES.steamSaunaRoom}
              alt="Warm cedar sauna and glass steam suite"
              width={960}
              height={717}
              className="w-full rounded-xl sm:rounded-2xl aspect-[4/3] md:aspect-auto md:flex-1 md:min-h-[160px]"
            />
          </RevealBlock>
        </div>
      </section>

      {/* 8. Call-to-Book CTA */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 py-7 sm:py-16">
        <RevealBlock>
          <SpotlightGlassCard tone="forest" className="px-4 py-8 sm:px-14 sm:py-20 text-center">
            <p className="text-[10px] sm:text-[11px] font-medium tracking-[0.22em] uppercase text-[#D5AA55]">
              {t('homepage.ctaEyebrow')}
            </p>
            <h2 className="mt-2 sm:mt-3 font-serif text-[1.65rem] sm:text-5xl font-medium text-[#F5F1E7] leading-[1.12]">
              {t('homepage.ctaHeading')}
            </h2>
            <p className="mt-2.5 sm:mt-4 text-xs sm:text-base text-[#F5F1E7]/82 max-w-lg mx-auto leading-relaxed">
              {t('homepage.ctaDesc')}
            </p>
            <div className="mt-5 sm:mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-center gap-2.5 sm:gap-3">
              {telHref ? (
                <a
                  href={telHref}
                  aria-label={`Call Bab's Dreams at ${businessProfile.phoneNumber}`}
                  className="w-full sm:w-auto"
                >
                  <AuraButton variant="primary" size="md" className="w-full sm:w-auto min-h-[44px] sm:px-7 sm:py-3.5 sm:text-base">
                    <PhoneCall className="h-4 w-4" />
                    {t('babs.callToBook', 'Call to Book')}
                  </AuraButton>
                </a>
              ) : (
                <Link to="/book#contact" className="w-full sm:w-auto">
                  <AuraButton variant="primary" size="md" className="w-full sm:w-auto min-h-[44px] sm:px-7 sm:py-3.5 sm:text-base">
                    <PhoneCall className="h-4 w-4" />
                    {t('babs.callToBook', 'Call to Book')}
                  </AuraButton>
                </Link>
              )}
              {whatsappUrl && (
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="w-full sm:w-auto">
                  <AuraButton variant="glass" size="md" className="w-full sm:w-auto min-h-[44px] sm:px-7 sm:py-3.5 sm:text-base">
                    <WhatsAppIcon className="h-4 w-4" />
                    WhatsApp
                  </AuraButton>
                </a>
              )}
              {telegramUrl && (
                <a href={telegramUrl} target="_blank" rel="noopener noreferrer" className="w-full sm:w-auto">
                  <AuraButton variant="glass" size="md" className="w-full sm:w-auto min-h-[44px] sm:px-7 sm:py-3.5 sm:text-base">
                    <TelegramIcon className="h-4 w-4" />
                    Telegram
                  </AuraButton>
                </a>
              )}
            </div>
          </SpotlightGlassCard>
        </RevealBlock>
      </section>

      {/* 9. Location, Contact & 24-Hour Opening Hours */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-10 text-start">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <RevealBlock className="lg:col-span-5">
            <div className="glass-light rounded-2xl p-6 sm:p-8 h-full flex flex-col justify-between">
              <div>
                <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
                  {t('homepage.visitUs')}
                </p>
                <h2 className="mt-2 font-serif text-3xl text-[#203D2A]">Bab&apos;s Dreams</h2>
                <a
                  href={businessProfile.googleMapsUrl || cms.googleMapsUrl || OFFICIAL_MAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-start gap-2 text-sm text-[#292E29] hover:text-[#315B36] transition-colors leading-relaxed group"
                >
                  <MapPin className="h-4 w-4 text-[#D5AA55] shrink-0 mt-1" />
                  <span className="group-hover:underline underline-offset-4">
                    {businessProfile.locationLabel || t('common.locationFull')}
                  </span>
                </a>

                <div className="mt-6 space-y-2 text-sm text-[#777B73]">
                  <p className="ltr-isolate text-start">
                    {telHref ? (
                      <a href={telHref} className="text-[#203D2A] font-medium hover:underline">
                        {businessProfile.phoneNumber}
                      </a>
                    ) : (
                      <span>{businessProfile.phoneNumber}</span>
                    )}
                  </p>
                  {whatsappUrl && (
                    <p className="ltr-isolate text-start">
                      <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="text-[#203D2A] hover:underline">
                        WhatsApp: {businessProfile.whatsappNumber}
                      </a>
                    </p>
                  )}
                  {telegramUrl && (
                    <p className="ltr-isolate text-start">
                      <a href={telegramUrl} target="_blank" rel="noopener noreferrer" className="text-[#203D2A] hover:underline">
                        Telegram: {businessProfile.telegramHandle}
                      </a>
                    </p>
                  )}
                  {emailConfigured && (
                    <p className="ltr-isolate text-start">
                      <a href={`mailto:${businessProfile.email}`} className="text-[#203D2A] hover:underline">
                        {businessProfile.email}
                      </a>
                    </p>
                  )}
                </div>

                {(() => {
                  const isOpen247 =
                    businessProfile.openingHours.length > 0 &&
                    businessProfile.openingHours.every(
                      (oh) => !oh.closed && oh.open === '00:00' && oh.close === '24:00'
                    );
                  return (
                    <div className="mt-6 pt-6 border-t border-[#D5AA55]/45">
                      {isOpen247 ? (
                        <div className="babs-gold-card rounded-2xl px-3.5 py-3 sm:px-4 sm:py-3.5 mb-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3">
                          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                            <span
                              className="h-2.5 w-2.5 rounded-full bg-[#F7E39B] shrink-0 babs-gold-orb"
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#F7E39B]/88">
                                {t('homepage.openNow247Eyebrow', 'Always Welcome')}
                              </p>
                              <p className="font-serif text-lg sm:text-2xl font-bold leading-tight babs-gold-text-animated">
                                {t('homepage.open247Title', '24/7 Service')}
                              </p>
                            </div>
                          </div>
                          <div className="text-start sm:text-end shrink-0 ltr-isolate">
                            <span className="inline-flex items-center rounded-lg border border-[#F7E39B]/55 bg-[#D5AA55]/18 px-2 py-1 text-[11px] sm:text-xs font-extrabold tracking-wide tabular-nums babs-gold-text-animated">
                              00:00–24:00
                            </span>
                            <p className="mt-1 text-[10px] font-medium text-[#F7E39B]/80">
                              {t('homepage.openEveryDay', 'Every Day')}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs font-semibold text-[#203D2A] mb-2">
                          {t('homepage.openingHoursLabel')}
                        </p>
                      )}

                      <div className="babs-gold-hours-list p-3 space-y-1.5 text-xs text-[#292E29]">
                        {businessProfile.openingHours.map((oh) => (
                          <div
                            key={oh.day}
                            className="flex items-center justify-between gap-4 rounded-lg px-2 py-1 transition-colors hover:bg-[#D5AA55]/12"
                          >
                            <span className="font-medium text-[#5C4924]">{oh.day}</span>
                            <span
                              className={`font-sans font-bold tracking-[0.01em] tabular-nums ltr-isolate ${
                                !oh.closed && oh.open === '00:00' && oh.close === '24:00'
                                  ? 'babs-gold-time-text'
                                  : 'text-[#203D2A]'
                              }`}
                            >
                              {oh.closed ? t('common.closed') : formatTimeRange24(oh.open, oh.close)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="mt-7 flex flex-wrap gap-3">
                <a
                  href={businessProfile.googleMapsUrl || OFFICIAL_MAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <AuraButton variant="secondary" size="sm">
                    <GoogleMapsIcon className="h-4 w-4" />
                    {t('common.directions')}
                  </AuraButton>
                </a>
                <Link to="/contact">
                  <AuraButton variant="primary" size="sm">
                    {t('common.contactDetails')}
                  </AuraButton>
                </Link>
              </div>
            </div>
          </RevealBlock>

          <RevealBlock delay={0.1} className="lg:col-span-7">
            <div className="glass-light rounded-2xl p-6 sm:p-8 h-full flex flex-col justify-between min-h-[340px] bg-gradient-to-br from-[#F5F1E7] via-white/80 to-[#E8E5DA]/55">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-medium tracking-[0.2em] uppercase text-[#777B73]">
                    {t('homepage.locationPreview')}
                  </p>
                  <h3 className="mt-1 font-serif text-2xl text-[#203D2A]">
                    {t('homepage.oppositeSapphire')}
                  </h3>
                </div>
                <GoogleMapsIcon className="h-6 w-6 shrink-0" />
              </div>

              <div className="my-5 flex-1">
                <Suspense
                  fallback={
                    <div className="h-full min-h-[220px] rounded-2xl bg-[#E8E5DA]/55 animate-pulse" />
                  }
                >
                  <LazyAuraGoogleMap
                    mapsUrl={businessProfile.googleMapsUrl || OFFICIAL_MAPS_URL}
                    locationLabel={businessProfile.locationLabel || t('common.locationFull')}
                  />
                </Suspense>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#777B73]">
                <a
                  href={businessProfile.googleMapsUrl || OFFICIAL_MAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[11px] ltr-isolate truncate max-w-full sm:max-w-[65%] hover:text-[#315B36] hover:underline underline-offset-2"
                >
                  {businessProfile.googleMapsUrl || OFFICIAL_MAPS_URL}
                </a>
                <span>{t('homepage.parkingNote')}</span>
              </div>
            </div>
          </RevealBlock>
        </div>
      </section>
    </div>
  );
};
