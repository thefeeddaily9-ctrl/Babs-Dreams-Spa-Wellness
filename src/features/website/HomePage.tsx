import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass, HeartHandshake, Leaf, MapPin, Shield, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { GoogleMapsIcon } from '@/src/components/common/BrandIcons';
import { AuraGoogleMap, DEFAULT_GOOGLE_MAPS_URL } from '@/src/components/common/AuraGoogleMap';
import {
  AuraButton,
  AuraImage,
  GlassSegmentedControl,
  RevealBlock,
  SpotlightGlassCard,
} from '@/src/components/common/GlassMotion';
import { ServiceCard } from '@/src/components/common/ServiceCard';
import { SPA_IMAGES } from '@/src/services/sampleData';
import { formatTimeRange24 } from '@/src/utils/timeFormat';
import type { ServiceCategory } from '@/src/types';

type FilterOption = 'All' | ServiceCategory;

export const HomePage: React.FC = () => {
  const { services, cms, pushToast } = useAura();
  const { t } = useTranslation();
  const [category, setCategory] = useState<FilterOption>('All');

  const whyPoints = [
    { title: t('homepage.why1Title'), description: t('homepage.why1Desc'), icon: HeartHandshake },
    { title: t('homepage.why2Title'), description: t('homepage.why2Desc'), icon: Leaf },
    { title: t('homepage.why3Title'), description: t('homepage.why3Desc'), icon: Sparkles },
    { title: t('homepage.why4Title'), description: t('homepage.why4Desc'), icon: Shield },
  ];

  const visibleServices = useMemo(() => {
    const active = services.filter((s) => s.active);
    if (category === 'All') return active;
    return active.filter((s) => s.category === category);
  }, [services, category]);

  return (
    <div className="w-full">
      {/* 1. Full-Width Hero — Grass Green + Natural Wood + Golden LED Sanctuary */}
      <section className="relative min-h-[92vh] sm:min-h-[88vh] flex items-end pb-14 sm:pb-20 pt-28 overflow-hidden bg-[#203D2A]">
        <motion.div
          initial={{ scale: 1.04, opacity: 0.9 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-0"
        >
          <AuraImage
            src={SPA_IMAGES.hero}
            alt="AURA Spa & Wellness interior with grass-green walls, natural oak panels, and warm golden LED lighting"
            className="h-full w-full"
            imgClassName="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#203D2A]/90 via-[#203D2A]/40 to-[#203D2A]/24" />
        </motion.div>

        <div className="relative z-10 mx-auto max-w-7xl w-full px-6 text-start">
          <motion.div
            initial={{ opacity: 0, y: 20, filter: 'blur(8px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-2xl"
          >
            <p className="text-[11px] font-medium tracking-[0.26em] uppercase text-[#D5AA55]">
              {t('homepage.heroEyebrow')}
            </p>
            <h1 className="mt-4 font-serif text-[clamp(2.5rem,5.2vw,4.4rem)] font-medium text-[#F5F1E7] leading-[1.08] tracking-tight">
              {t('homepage.heroHeading')}
            </h1>
            <p className="mt-5 text-base sm:text-lg text-[#F5F1E7]/88 leading-relaxed max-w-xl font-light">
              {t('homepage.heroSubheading')}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link to="/services">
                <AuraButton variant="primary" size="lg">
                  {t('homepage.exploreServices')}
                </AuraButton>
              </Link>
              <Link to="/book">
                <AuraButton variant="glass" size="lg">
                  {t('homepage.bookExperience')}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </AuraButton>
              </Link>
            </div>

            <div className="mt-9 inline-flex items-center gap-2 text-xs text-[#F5F1E7]/82">
              <MapPin className="h-3.5 w-3.5 text-[#D5AA55]" />
              <span>{t('common.locationShort')}</span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Introduction Editorial Split */}
      <section className="mx-auto max-w-7xl px-6 py-20 lg:py-28 text-start">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          <RevealBlock className="lg:col-span-5 flex flex-col justify-center">
            <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#D5AA55]">
              {t('homepage.sanctuaryEyebrow')}
            </p>
            <h2 className="mt-3 font-serif text-4xl sm:text-5xl font-medium text-[#203D2A] leading-[1.14]">
              {t('homepage.introHeading')}
            </h2>
            <p className="mt-6 text-base text-[#777B73] leading-relaxed">
              {t('homepage.introBody')}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#292E29]/80 pt-6 border-t border-[#E8E5DA]">
              <span>{t('homepage.introMeta1')}</span>
              <span aria-hidden="true" className="text-[#D5AA55]">·</span>
              <span>{t('homepage.introMeta2')}</span>
              <span aria-hidden="true" className="text-[#D5AA55]">·</span>
              <span>{t('homepage.introMeta3')}</span>
            </div>
          </RevealBlock>

          <RevealBlock delay={0.1} className="lg:col-span-7">
            <div className="h-full min-h-[320px] rounded-3xl overflow-hidden glass-light p-2">
              <AuraImage
                src={SPA_IMAGES.massage}
                alt="Warm walnut wood massage suite with indirect golden LED strip lighting"
                className="h-full w-full rounded-2xl aspect-[16/10] lg:aspect-auto"
              />
            </div>
          </RevealBlock>
        </div>
      </section>

      {/* 3. Featured Services (All 8 Categories) */}
      <section className="mx-auto max-w-7xl px-6 py-14 lg:py-20 text-start">
        <RevealBlock className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-10">
          <div>
            <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
              {t('homepage.menuEyebrow')}
            </p>
            <h2 className="mt-2 font-serif text-4xl sm:text-5xl font-medium text-[#203D2A]">
              {t('homepage.menuHeading')}
            </h2>
            <p className="mt-2 text-sm text-[#777B73] max-w-xl">
              {t('homepage.menuSub')}
            </p>
          </div>

          <div className="overflow-x-auto pb-1">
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {visibleServices.map((service, idx) => (
            <RevealBlock key={service.id} delay={Math.min(idx * 0.04, 0.24)}>
              <ServiceCard service={service} />
            </RevealBlock>
          ))}
        </div>
      </section>

      {/* 4. Wellness Facilities Spotlight (Botanical Green + Golden LED Hairline) */}
      <section className="mt-16 bg-[#203D2A] text-[#F5F1E7] py-20 lg:py-28 relative overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-[2px] led-glow-line" aria-hidden="true" />
        <div className="mx-auto max-w-7xl px-6 text-start">
          <RevealBlock className="max-w-2xl mb-12">
            <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#D5AA55]">
              {t('homepage.facilitiesEyebrow')}
            </p>
            <h2 className="mt-2 font-serif text-4xl sm:text-5xl font-medium leading-tight">
              {t('homepage.facilitiesHeading')}
            </h2>
            <p className="mt-4 text-sm sm:text-base text-[#F5F1E7]/78 leading-relaxed">
              {t('homepage.facilitiesBody')}
            </p>
          </RevealBlock>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <RevealBlock className="lg:col-span-7">
              <SpotlightGlassCard tone="forest" className="h-full" innerClassName="flex flex-col">
                <AuraImage
                  src={SPA_IMAGES.moroccanBath}
                  alt="Moroccan bath space with golden recessed LED lighting"
                  className="aspect-[16/10] w-full"
                />
                <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-serif text-3xl text-[#F5F1E7]">{t('homepage.moroccanTitle')}</h3>
                    <p className="mt-2 text-sm text-[#F5F1E7]/80 leading-relaxed">
                      {t('homepage.moroccanDesc')}
                    </p>
                  </div>
                  <Link
                    to="/services/moroccan-bath"
                    className="mt-5 inline-flex items-center gap-2 text-xs font-medium text-[#D5AA55] hover:text-[#F5F1E7] transition-colors"
                  >
                    {t('homepage.exploreMoroccan')} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                  </Link>
                </div>
              </SpotlightGlassCard>
            </RevealBlock>

            <RevealBlock delay={0.1} className="lg:col-span-5 flex flex-col gap-6">
              <SpotlightGlassCard tone="forest" className="flex-1" innerClassName="flex flex-col">
                <AuraImage
                  src={SPA_IMAGES.steamSauna}
                  alt="Cedar sauna and steam room with under-bench golden LED illumination"
                  className="aspect-[16/10] w-full"
                />
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-serif text-2xl text-[#F5F1E7]">{t('homepage.thermalTitle')}</h3>
                    <p className="mt-2 text-sm text-[#F5F1E7]/80 leading-relaxed">
                      {t('homepage.thermalDesc')}
                    </p>
                  </div>
                  <Link
                    to="/wellness"
                    className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-[#D5AA55] hover:text-[#F5F1E7] transition-colors"
                  >
                    {t('homepage.exploreWellness')} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                  </Link>
                </div>
              </SpotlightGlassCard>
            </RevealBlock>
          </div>
        </div>
      </section>

      {/* 5. Why Choose AURA */}
      <section className="mx-auto max-w-7xl px-6 py-20 lg:py-24 text-start">
        <RevealBlock className="max-w-xl mb-12">
          <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
            {t('homepage.standardEyebrow')}
          </p>
          <h2 className="mt-2 font-serif text-4xl sm:text-5xl font-medium text-[#203D2A]">
            {t('homepage.standardHeading')}
          </h2>
        </RevealBlock>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {whyPoints.map((item, i) => {
            const Icon = item.icon;
            return (
              <RevealBlock key={item.title} delay={i * 0.06}>
                <SpotlightGlassCard className="p-6 h-full">
                  <Icon className="h-5 w-5 text-[#65A84F]" strokeWidth={1.7} />
                  <h3 className="mt-5 font-serif text-2xl text-[#203D2A]">{item.title}</h3>
                  <p className="mt-2 text-sm text-[#777B73] leading-relaxed">{item.description}</p>
                </SpotlightGlassCard>
              </RevealBlock>
            );
          })}
        </div>
      </section>

      {/* 6. Asymmetric Atmosphere Gallery */}
      <section className="mx-auto max-w-7xl px-6 py-10 lg:py-16 text-start">
        <RevealBlock className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
              {t('homepage.atmosphereEyebrow')}
            </p>
            <h2 className="mt-2 font-serif text-4xl font-medium text-[#203D2A]">
              {t('homepage.atmosphereHeading')}
            </h2>
          </div>
          <Link to="/wellness" className="text-xs font-medium text-[#315B36] hover:text-[#203D2A] inline-flex items-center gap-1.5">
            {t('homepage.viewWellnessJourney')} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
          </Link>
        </RevealBlock>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
          <RevealBlock className="md:col-span-5">
            <AuraImage
              src={SPA_IMAGES.nails}
              alt="Manicure and pedicure lounge with curved oak counter and golden backlit mirrors"
              className="h-full min-h-[280px] rounded-2xl aspect-[4/3] md:aspect-auto"
            />
          </RevealBlock>
          <RevealBlock delay={0.07} className="md:col-span-4">
            <AuraImage
              src={SPA_IMAGES.grooming}
              alt="Men's grooming suite with walnut panels and green leather chairs"
              className="h-full min-h-[280px] rounded-2xl aspect-[4/3] md:aspect-auto"
            />
          </RevealBlock>
          <RevealBlock delay={0.14} className="md:col-span-3 flex flex-col gap-5">
            <AuraImage
              src={SPA_IMAGES.massage}
              alt="Private massage treatment room"
              className="flex-1 rounded-2xl min-h-[160px]"
            />
            <AuraImage
              src={SPA_IMAGES.hero}
              alt="AURA reception lobby in oak wood and grass green"
              className="flex-1 rounded-2xl min-h-[160px]"
            />
          </RevealBlock>
        </div>
      </section>

      {/* 7. Booking Call-to-Action */}
      <section className="mx-auto max-w-7xl px-6 py-16">
        <RevealBlock>
          <SpotlightGlassCard tone="forest" className="px-6 py-14 sm:px-14 sm:py-20 text-center">
            <p className="text-[11px] font-medium tracking-[0.24em] uppercase text-[#D5AA55]">
              {t('homepage.ctaEyebrow')}
            </p>
            <h2 className="mt-3 font-serif text-4xl sm:text-5xl font-medium text-[#F5F1E7]">
              {t('homepage.ctaHeading')}
            </h2>
            <p className="mt-4 text-sm sm:text-base text-[#F5F1E7]/82 max-w-lg mx-auto leading-relaxed">
              {t('homepage.ctaDesc')}
            </p>
            <div className="mt-8">
              <Link to="/book">
                <AuraButton variant="primary" size="lg">
                  {t('common.bookAppointment')}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </AuraButton>
              </Link>
            </div>
          </SpotlightGlassCard>
        </RevealBlock>
      </section>

      {/* 8. Location, Contact & 24-Hour Opening Hours */}
      <section className="mx-auto max-w-7xl px-6 py-10 text-start">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <RevealBlock className="lg:col-span-5">
            <div className="glass-light rounded-2xl p-6 sm:p-8 h-full flex flex-col justify-between">
              <div>
                <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
                  {t('homepage.visitUs')}
                </p>
                <h2 className="mt-2 font-serif text-3xl text-[#203D2A]">AURA Spa &amp; Wellness</h2>
                <a
                  href={cms.googleMapsUrl || DEFAULT_GOOGLE_MAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-start gap-2 text-sm text-[#292E29] hover:text-[#315B36] transition-colors leading-relaxed group"
                >
                  <MapPin className="h-4 w-4 text-[#D5AA55] shrink-0 mt-1" />
                  <span className="group-hover:underline underline-offset-4">
                    {cms.locationLabel || t('common.locationFull')}
                  </span>
                </a>

                <div className="mt-6 space-y-2 text-sm text-[#777B73]">
                  <p className="ltr-isolate text-start">{cms.contactPhone}</p>
                  <p className="ltr-isolate text-start">{cms.contactWhatsApp}</p>
                  <p className="ltr-isolate text-start">{cms.contactEmail}</p>
                </div>

                <div className="mt-6 pt-6 border-t border-[#E8E5DA]">
                  <p className="text-xs font-semibold text-[#203D2A] mb-2">
                    {t('homepage.openingHoursLabel')}
                  </p>
                  <div className="space-y-1.5 text-xs text-[#292E29]">
                    {cms.openingHours.map((oh) => (
                      <div key={oh.day} className="flex items-center justify-between gap-4">
                        <span className="text-[#777B73]">{oh.day}</span>
                        <span className="font-mono tabular-nums ltr-isolate">
                          {oh.closed ? t('common.closed') : formatTimeRange24(oh.open, oh.close)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-7 flex flex-wrap gap-3">
                <a
                  href={cms.googleMapsUrl || 'https://maps.app.goo.gl/sBC1epR4XqYZsJGbA'}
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
                <AuraGoogleMap
                  mapsUrl={cms.googleMapsUrl || DEFAULT_GOOGLE_MAPS_URL}
                  locationLabel={cms.locationLabel || t('common.locationFull')}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#777B73]">
                <a
                  href={cms.googleMapsUrl || DEFAULT_GOOGLE_MAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[11px] ltr-isolate truncate max-w-[65%] hover:text-[#315B36] hover:underline underline-offset-2"
                >
                  {cms.googleMapsUrl || DEFAULT_GOOGLE_MAPS_URL}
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
