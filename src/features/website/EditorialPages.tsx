import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, BadgeCheck, Camera, LogOut, Mail, MapPin, Phone, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useCustomerIdentity } from '@/src/hooks/useCustomerIdentity';
import { CustomerAvatar } from '@/src/components/customer/CustomerAvatar';
import { WellnessImageFrame } from '@/src/components/wellness/WellnessImageFrame';
import { AuraButton, AuraImage, RevealBlock, SpotlightGlassCard } from '@/src/components/common/GlassMotion';
import {
  FacebookIcon,
  GoogleIcon,
  GoogleMapsIcon,
  InstagramIcon,
  TikTokIcon,
  WhatsAppIcon,
} from '@/src/components/common/BrandIcons';
import { FormField, inputClassName } from '@/src/components/common/UiPrimitives';
import { SPA_IMAGES } from '@/src/services/sampleData';
import { formatTimeRange24 } from '@/src/utils/timeFormat';

export const WellnessPage: React.FC = () => {
  const { t } = useTranslation();
  const { cms } = useAura();
  const publishedCenterPhotos = cms.centerPhotos.filter((p) => p.visible);

  const featuredSpaces = [
    {
      title: t('homepage.moroccanTitle'),
      eyebrow: t('services.catBath'),
      text: t('homepage.moroccanDesc'),
      image: SPA_IMAGES.moroccanBath,
      objectPosition: 'center center',
      link: '/services/moroccan-bath',
    },
    {
      title: t('homepage.thermalTitle'),
      eyebrow: t('services.catBath'),
      text: t('homepage.thermalDesc'),
      image: SPA_IMAGES.steamSauna,
      objectPosition: 'center center',
      link: '/services/sauna',
    },
    {
      title: t('services.items.single-massage.name'),
      eyebrow: t('services.catMassage'),
      text: t('services.items.single-massage.short'),
      image: SPA_IMAGES.massage,
      objectPosition: 'center center',
      link: '/services/single-massage',
    },
  ];

  const gallerySpaces = [
    { src: SPA_IMAGES.moroccanBath, caption: t('wellness.captionBath') },
    { src: SPA_IMAGES.steamSauna, caption: t('wellness.captionSauna') },
    { src: SPA_IMAGES.massage, caption: t('wellness.captionMassage') },
    { src: SPA_IMAGES.nails, caption: t('wellness.captionNails') },
    { src: SPA_IMAGES.grooming, caption: t('wellness.captionGrooming') },
  ];

  return (
    <div className="pt-28 sm:pt-32 pb-20 lg:pb-24 mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 xl:px-16 space-y-16 lg:space-y-24 text-start">
      {/* Editorial Intro + Full-Width Hero Frame (16:9 native 1376x768) */}
      <div className="space-y-8 lg:space-y-10">
        <RevealBlock className="max-w-3xl">
          <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
            {t('homepage.facilitiesEyebrow')}
          </p>
          <h1 className="mt-2 font-serif text-4xl sm:text-5xl lg:text-6xl font-medium text-[#203D2A] leading-[1.08]">
            {t('homepage.facilitiesHeading')}
          </h1>
          <p className="mt-4 text-base sm:text-lg text-[#777B73] leading-relaxed max-w-2xl">
            {t('homepage.facilitiesBody')}
          </p>
        </RevealBlock>

        <RevealBlock delay={0.05}>
          <WellnessImageFrame
            src={SPA_IMAGES.hero}
            alt={t('homepage.facilitiesHeading')}
            caption={t('wellness.heroCaption')}
            variant="hero"
            priority
            width={1376}
            height={768}
            objectPosition="center 45%"
          />
        </RevealBlock>
      </div>

      {/* Alternating Asymmetric Editorial Sections — grid passed via innerClassName so lg:col-span-* work directly */}
      <div className="space-y-10 lg:space-y-14">
        {featuredSpaces.map((block, i) => (
          <RevealBlock key={block.title} delay={i * 0.05}>
            <SpotlightGlassCard
              className="overflow-hidden"
              innerClassName="grid grid-cols-1 lg:grid-cols-12 items-stretch"
            >
              <div className={`lg:col-span-7 min-w-0 ${i % 2 === 1 ? 'lg:order-2' : 'lg:order-1'}`}>
                <WellnessImageFrame
                  src={block.image}
                  alt={block.title}
                  variant="editorial"
                  objectPosition={block.objectPosition}
                  width={1200}
                  height={896}
                />
              </div>
              <div
                className={`lg:col-span-5 min-w-0 p-7 sm:p-10 xl:p-12 flex flex-col justify-center ${
                  i % 2 === 1 ? 'lg:order-1' : 'lg:order-2'
                }`}
              >
                <p className="text-[11px] font-medium tracking-[0.2em] uppercase text-[#A8794F]">
                  {block.eyebrow}
                </p>
                <h2 className="mt-2 font-serif text-3xl sm:text-4xl text-[#203D2A] leading-tight">
                  {block.title}
                </h2>
                <p className="mt-4 text-sm sm:text-base text-[#777B73] leading-relaxed">
                  {block.text}
                </p>
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Link to={block.link}>
                    <AuraButton variant="secondary" size="sm">
                      {t('common.viewDetails')} <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                    </AuraButton>
                  </Link>
                  <Link to="/book">
                    <AuraButton variant="primary" size="sm">
                      {t('common.bookNow')}
                    </AuraButton>
                  </Link>
                </div>
              </div>
            </SpotlightGlassCard>
          </RevealBlock>
        ))}
      </div>

      {/* Responsive Interior Gallery (native 4:3 proportions preserved across 1280px–2560px) */}
      <section className="space-y-8 pt-4">
        <RevealBlock className="max-w-2xl">
          <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
            {t('wellness.galleryEyebrow')}
          </p>
          <h2 className="mt-2 font-serif text-3xl sm:text-4xl lg:text-5xl font-medium text-[#203D2A]">
            {t('wellness.galleryHeading')}
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#777B73] leading-relaxed">
            {t('wellness.gallerySub')}
          </p>
        </RevealBlock>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {gallerySpaces.map((item, idx) => (
            <RevealBlock
              key={item.caption}
              delay={idx * 0.04}
              className={idx === 0 ? 'sm:col-span-2 lg:col-span-2' : ''}
            >
              <WellnessImageFrame
                src={item.src}
                alt={item.caption}
                caption={item.caption}
                variant="gallery"
                width={1200}
                height={896}
                className={idx === 0 ? 'h-full' : ''}
              />
            </RevealBlock>
          ))}
        </div>
      </section>

      {/* Real Center & Construction Progress Gallery (Managed in Super Admin CMS) */}
      <section className="space-y-8 pt-6 border-t border-[#E8E5DA]">
        <RevealBlock className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
              Real Space Updates
            </p>
            <h2 className="mt-2 font-serif text-3xl sm:text-4xl font-medium text-[#203D2A]">
              Center Construction &amp; Real Photos
            </h2>
            <p className="mt-2 text-sm text-[#777B73] leading-relaxed">
              {cms.constructionNote}
            </p>
          </div>
          <a
            href={cms.googleMapsUrl || 'https://maps.app.goo.gl/sBC1epR4XqYZsJGbA'}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0"
          >
            <AuraButton variant="secondary" size="sm">
              <GoogleMapsIcon className="h-4 w-4" />
              Open in Google Maps
            </AuraButton>
          </a>
        </RevealBlock>

        {publishedCenterPhotos.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {publishedCenterPhotos.map((photo) => (
              <div
                key={photo.id}
                className="glass-light rounded-2xl overflow-hidden flex flex-col"
              >
                <WellnessImageFrame
                  src={photo.src}
                  alt={photo.caption}
                  variant="card"
                  width={1200}
                  height={896}
                />
                <div className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#203D2A]">{photo.caption}</p>
                    <p className="text-[11px] font-mono text-[#777B73] ltr-isolate mt-0.5">
                      {photo.uploadedAt}
                    </p>
                  </div>
                  <span className="shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#D5AA55]/20 text-[#6B4F19] border border-[#D5AA55]/40">
                    {photo.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="glass-light rounded-3xl border border-dashed border-[#D5AA55]/55 p-8 sm:p-12 text-center flex flex-col items-center justify-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-[#D5AA55]/16 flex items-center justify-center text-[#A8794F]">
              <Camera className="h-6 w-6" />
            </div>
            <p className="font-serif text-2xl text-[#203D2A]">Real Center Photos Coming Soon</p>
            <p className="text-xs sm:text-sm text-[#777B73] max-w-lg leading-relaxed">
              The images above reflect our planned interior direction. Real site progress and finished room photos will appear automatically in this gallery as soon as they are published by AURA management.
            </p>
          </div>
        )}
      </section>
    </div>
  );
};

export const AboutPage: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div className="pt-28 sm:pt-32 pb-16 mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 xl:px-16 space-y-16 text-start">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <RevealBlock className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
            {t('navigation.about')}
          </p>
          <h1 className="mt-2 font-serif text-4xl sm:text-6xl font-medium text-[#203D2A]">
            {t('homepage.introHeading')}
          </h1>
          <p className="mt-5 text-base text-[#777B73] leading-relaxed">
            {t('homepage.introBody')}
          </p>
          <p className="mt-4 text-sm text-[#777B73] leading-relaxed">
            {t('common.locationFull')}
          </p>
          <div className="mt-8">
            <Link to="/book">
              <AuraButton variant="primary" size="lg">
                {t('homepage.bookExperience')}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </AuraButton>
            </Link>
          </div>
        </RevealBlock>
        <RevealBlock delay={0.08} className="lg:col-span-6">
          <div className="glass-light rounded-3xl p-2 h-full">
            <AuraImage
              src={SPA_IMAGES.hero}
              alt="AURA Spa sanctuary"
              loading="eager"
              fetchPriority="high"
              width={1376}
              height={768}
              className="aspect-[16/10] lg:h-full lg:min-h-[380px] rounded-2xl w-full"
            />
          </div>
        </RevealBlock>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        {[
          { title: t('homepage.why1Title'), body: t('homepage.why1Desc') },
          { title: t('homepage.why2Title'), body: t('homepage.why2Desc') },
          { title: t('homepage.why4Title'), body: t('homepage.why4Desc') },
        ].map((pillar) => (
          <SpotlightGlassCard key={pillar.title} className="p-7">
            <h2 className="font-serif text-2xl text-[#203D2A]">{pillar.title}</h2>
            <p className="mt-2.5 text-sm text-[#777B73] leading-relaxed">{pillar.body}</p>
          </SpotlightGlassCard>
        ))}
      </div>
    </div>
  );
};

export const ContactPage: React.FC = () => {
  const { cms, pushToast } = useAura();
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string; message?: string }>({});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = t('validation.requiredName');
    if (!email.trim() || !email.includes('@')) next.email = t('validation.requiredEmail');
    if (message.trim().length < 8) next.message = t('validation.requiredMessage');
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    pushToast(t('notifications.enquirySaved'), t('notifications.enquiryDesc'), 'success');
    setName('');
    setEmail('');
    setMessage('');
  };

  return (
    <div className="pt-28 sm:pt-32 pb-16 mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 xl:px-16 text-start">
      <RevealBlock className="max-w-2xl mb-12">
        <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
          {t('navigation.contact')}
        </p>
        <h1 className="mt-2 font-serif text-4xl sm:text-6xl font-medium text-[#203D2A]">
          {t('homepage.visitUs')}
        </h1>
        <p className="mt-3 text-base text-[#777B73]">
          {t('common.locationFull')}
        </p>
      </RevealBlock>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <RevealBlock className="lg:col-span-5 space-y-6">
          <div className="glass-light rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3 text-sm">
              <MapPin className="h-4 w-4 text-[#D5AA55] shrink-0 mt-1" />
              <p className="text-[#292E29]">{t('common.locationFull')}</p>
            </div>
            <div className="flex items-center gap-3 text-sm text-[#777B73]">
              <Phone className="h-4 w-4 text-[#D5AA55] shrink-0" />
              <span className="ltr-isolate">{cms.contactPhone}</span>
            </div>
            <div className="flex items-center gap-3 text-sm text-[#777B73]">
              <Mail className="h-4 w-4 text-[#D5AA55] shrink-0" />
              <span className="ltr-isolate">{cms.contactEmail}</span>
            </div>

            <div className="pt-5 border-t border-[#E8E5DA]">
              <p className="text-xs font-semibold text-[#203D2A] mb-2">
                {t('homepage.openingHoursLabel')}
              </p>
              <div className="space-y-1.5 text-xs">
                {cms.openingHours.map((h) => (
                  <div key={h.day} className="flex justify-between gap-4">
                    <span className="text-[#777B73]">{h.day}</span>
                    <span className="font-mono tabular-nums text-[#292E29] ltr-isolate">
                      {h.closed ? t('common.closed') : formatTimeRange24(h.open, h.close)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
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
              {cms.socialLinks.instagram && (
                <a href={cms.socialLinks.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="p-2 rounded-xl bg-white/80 border border-[#E8E5DA] hover:bg-white transition-colors">
                  <InstagramIcon className="h-4 w-4" />
                </a>
              )}
              {cms.socialLinks.tiktok && (
                <a href={cms.socialLinks.tiktok} target="_blank" rel="noopener noreferrer" aria-label="TikTok" className="p-2 rounded-xl bg-white/80 border border-[#E8E5DA] hover:bg-white transition-colors">
                  <TikTokIcon className="h-4 w-4" />
                </a>
              )}
              {cms.socialLinks.facebook && (
                <a href={cms.socialLinks.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="p-2 rounded-xl bg-white/80 border border-[#E8E5DA] hover:bg-white transition-colors">
                  <FacebookIcon className="h-4 w-4" />
                </a>
              )}
              {cms.socialLinks.whatsapp && (
                <a href={cms.socialLinks.whatsapp} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="p-2 rounded-xl bg-white/80 border border-[#E8E5DA] hover:bg-white transition-colors">
                  <WhatsAppIcon className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>
        </RevealBlock>

        <RevealBlock delay={0.08} className="lg:col-span-7">
          <form onSubmit={handleSubmit} className="glass-light-strong rounded-2xl p-6 sm:p-8 space-y-5" noValidate>
            <h2 className="font-serif text-3xl text-[#203D2A]">{t('forms.sendEnquiry')}</h2>
            <FormField label={t('forms.fullName')} required error={errors.name}>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClassName}
              />
            </FormField>
            <FormField label={t('forms.email')} required error={errors.email}>
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClassName}
              />
            </FormField>
            <FormField label={t('forms.message')} required error={errors.message}>
              <textarea
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className={inputClassName}
              />
            </FormField>
            <AuraButton type="submit" variant="primary" size="md">
              {t('forms.sendEnquiry')}
            </AuraButton>
          </form>
        </RevealBlock>
      </div>
    </div>
  );
};

export const LoginPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const isStaffEntry = searchParams.get('entry') === 'staff';
  const navigate = useNavigate();
  const { pushToast } = useAura();
  const { t } = useTranslation();
  const {
    isAuthenticated,
    isConfigured,
    profile,
    setupChecklist,
    errorCode,
    signInWithGoogle,
    signOut,
  } = useCustomerIdentity();
  const [submitting, setSubmitting] = useState(false);

  const errorMessage =
    errorCode === 'popup_closed'
      ? t('auth.errorPopupClosed')
      : errorCode === 'popup_blocked'
      ? t('auth.errorPopupBlocked')
      : errorCode === 'network_error'
      ? t('auth.errorNetwork')
      : errorCode === 'unauthorized_domain'
      ? 'This domain must be added to Authorized Domains in Firebase Authentication.'
      : errorCode === 'provider_disabled'
      ? 'Enable Google Sign-In in Firebase Console → Authentication → Sign-in method.'
      : errorCode === 'account_conflict'
      ? 'An account already exists with this email using a different sign-in provider.'
      : errorCode === 'provider_error' || errorCode === 'profile_sync_error'
      ? t('auth.errorGeneric')
      : null;

  const handleGoogleLogin = async () => {
    setSubmitting(true);
    const ok = await signInWithGoogle();
    setSubmitting(false);
    if (ok) {
      navigate(isStaffEntry ? '/admin' : '/account');
    } else if (!isConfigured) {
      pushToast(t('auth.configRequiredTitle'), t('auth.configRequiredBody'), 'warning');
    }
  };

  return (
    <div className="min-h-[82vh] pt-28 pb-16 px-6 flex items-center justify-center">
      <RevealBlock className="w-full max-w-lg">
        <div className="glass-light-strong rounded-3xl p-7 sm:p-9 space-y-6 text-start relative overflow-hidden">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[2px] led-glow-line" />

          <div className="text-center">
            <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
              {isStaffEntry ? t('navigation.superAdmin') : t('customer.portalTitle')}
            </p>
            <h1 className="mt-2 font-serif text-4xl font-medium text-[#203D2A]">
              {t('navigation.signIn')}
            </h1>
            <p className="mt-2 text-sm text-[#777B73]">
              {isConfigured ? t('auth.providerGoogle') : t('auth.configRequiredTitle')}
            </p>
          </div>

          {isAuthenticated && profile ? (
            <div className="rounded-2xl bg-white/85 border border-[#65A84F]/35 p-5 space-y-4">
              <div className="flex items-center gap-3.5">
                <CustomerAvatar name={profile.displayName} photoURL={profile.photoURL} size="lg" ring />
                <div className="min-w-0">
                  <p className="font-semibold text-[#203D2A] truncate">{profile.displayName}</p>
                  <p className="text-xs text-[#777B73] ltr-isolate truncate">{profile.email}</p>
                  <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#315B36]">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    {t('auth.providerGoogle')}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/account" className="flex-1">
                  <AuraButton variant="primary" size="md" className="w-full">
                    {t('navigation.customerPortal')}
                  </AuraButton>
                </Link>
                <AuraButton
                  variant="secondary"
                  size="md"
                  onClick={async () => {
                    await signOut();
                    pushToast(t('auth.signedOutTitle'), t('auth.signedOutDesc'), 'neutral');
                  }}
                >
                  <LogOut className="h-4 w-4" />
                  {t('auth.signOut')}
                </AuraButton>
              </div>
            </div>
          ) : (
            <>
              {!isConfigured && (
                <div className="rounded-2xl bg-[#D5AA55]/14 border border-[#D5AA55]/45 p-4 space-y-2.5 text-xs text-[#5E4514]">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="h-4 w-4 text-[#A8794F] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-semibold text-[#203D2A]">{t('auth.configRequiredTitle')}</p>
                      <p className="leading-relaxed text-[#5E4514]">{t('auth.configRequiredBody')}</p>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-[#D5AA55]/30">
                    <p className="font-semibold text-[11px] uppercase tracking-wider text-[#6B4F19] mb-1.5">
                      {t('auth.checklistHeading')}
                    </p>
                    <ul className="space-y-1 list-disc ps-4 text-[11px] leading-relaxed">
                      {setupChecklist.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {errorMessage && (
                <div className="rounded-xl bg-[#991B1B]/10 border border-[#991B1B]/25 px-4 py-3 flex items-start gap-2 text-xs text-[#7F1D1D]">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <AuraButton
                variant={isConfigured ? 'primary' : 'secondary'}
                size="lg"
                disabled={submitting}
                className="w-full"
                onClick={handleGoogleLogin}
              >
                <GoogleIcon className="h-4 w-4" />
                {submitting ? 'Connecting to Google...' : t('auth.signInGoogle')}
              </AuraButton>
            </>
          )}

          {/* Separated Development Preview Portal Switcher */}
          <div className="pt-4 border-t border-[#E8E5DA] text-center space-y-3">
            <p className="text-[11px] uppercase tracking-wider text-[#777B73]">
              {t('auth.devPreviewDivider')}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/account"><AuraButton variant="ghost" size="sm">{t('navigation.customerPortal')}</AuraButton></Link>
              <Link to="/reception"><AuraButton variant="ghost" size="sm">{t('navigation.receptionist')}</AuraButton></Link>
              <Link to="/staff"><AuraButton variant="ghost" size="sm">{t('navigation.serviceOperator')}</AuraButton></Link>
              <Link to="/admin"><AuraButton variant="ghost" size="sm">{t('navigation.superAdmin')}</AuraButton></Link>
            </div>
          </div>
        </div>
      </RevealBlock>
    </div>
  );
};
