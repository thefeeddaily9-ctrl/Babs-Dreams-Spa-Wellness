import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, BadgeCheck, Camera, LogOut, Mail, MapPin, Phone, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useAuth } from '@/src/hooks/useAuth';
import { getFirebaseAuthSetupChecklist } from '@/src/services/GoogleAuthService';
import {
  buildTelHref,
  buildTelegramContactUrl,
  buildWhatsAppClickToChatUrl,
  isRealConfiguredEmail,
  OFFICIAL_MAPS_URL,
} from '@/src/services/business/businessConfig';
import { CustomerAvatar } from '@/src/components/customer/CustomerAvatar';
import { WellnessImageFrame } from '@/src/components/wellness/WellnessImageFrame';
import { AuraButton, AuraImage, RevealBlock, SpotlightGlassCard } from '@/src/components/common/GlassMotion';
import {
  FacebookIcon,
  GoogleIcon,
  GoogleMapsIcon,
  InstagramIcon,
  TelegramIcon,
  TikTokIcon,
  WhatsAppIcon,
} from '@/src/components/common/BrandIcons';
import { FormField, inputClassName } from '@/src/components/common/UiPrimitives';
import { SPA_IMAGES } from '@/src/services/sampleData';
import { formatTimeRange24 } from '@/src/utils/timeFormat';

export const WellnessPage: React.FC = () => {
  const { t } = useTranslation();
  const { cms, businessProfile } = useAura();
  const publishedCenterPhotos = cms.centerPhotos.filter((p) => p.visible);

  const featuredSpaces = [
    {
      title: t('homepage.moroccanTitle'),
      eyebrow: t('services.catBath'),
      text: t('homepage.moroccanDesc'),
      image: SPA_IMAGES.moroccanBath,
      objectPosition: 'center center',
      link: '/services/single-morocco',
    },
    {
      title: t('services.items.couple-morocco.name'),
      eyebrow: t('services.catBath'),
      text: t('services.items.couple-morocco.short'),
      image: SPA_IMAGES.steamSauna,
      objectPosition: 'center center',
      link: '/services/couple-morocco',
    },
    {
      title: t('services.items.single-body-massage.name'),
      eyebrow: t('services.catMassage'),
      text: t('services.items.single-body-massage.short'),
      image: SPA_IMAGES.massageRoom,
      objectPosition: 'center center',
      link: '/services/single-body-massage',
    },
  ];

  const gallerySpaces = [
    { src: SPA_IMAGES.moroccanBathRoom, caption: t('wellness.captionBath') },
    { src: SPA_IMAGES.steamSaunaRoom, caption: t('wellness.captionSauna') },
    { src: SPA_IMAGES.massage, caption: t('wellness.captionMassage') },
    { src: SPA_IMAGES.nailLounge, caption: t('wellness.captionNails') },
    { src: SPA_IMAGES.groomingSuite, caption: t('wellness.captionGrooming') },
  ];

  return (
    <div className="pt-22 sm:pt-32 pb-16 sm:pb-20 lg:pb-24 mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 xl:px-16 space-y-12 sm:space-y-16 lg:space-y-24 text-start">
      {/* Editorial Intro + Full-Width Hero Frame (16:9 native 1376x768) */}
      <div className="space-y-6 sm:space-y-8 lg:space-y-10">
        <RevealBlock className="max-w-3xl">
          <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
            {t('homepage.facilitiesEyebrow')}
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-5xl lg:text-6xl font-medium text-[#203D2A] leading-[1.08]">
            {t('homepage.facilitiesHeading')}
          </h1>
          <p className="mt-3 sm:mt-4 text-sm sm:text-lg text-[#777B73] leading-relaxed max-w-2xl">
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
                className={`lg:col-span-5 min-w-0 p-5 sm:p-10 xl:p-12 flex flex-col justify-center ${
                  i % 2 === 1 ? 'lg:order-1' : 'lg:order-2'
                }`}
              >
                <p className="text-[11px] font-medium tracking-[0.2em] uppercase text-[#A8794F]">
                  {block.eyebrow}
                </p>
                <h2 className="mt-2 font-serif text-2xl sm:text-4xl text-[#203D2A] leading-tight">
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
                  {(() => {
                    const waLink = buildWhatsAppClickToChatUrl(
                      businessProfile.whatsappNumber,
                      `Hello Bab's Dreams, I would like to book: ${block.title}.`
                    );
                    return waLink ? (
                      <a href={waLink} target="_blank" rel="noopener noreferrer">
                        <AuraButton variant="primary" size="sm">
                          {t('common.bookNow')}
                        </AuraButton>
                      </a>
                    ) : (
                      <Link to="/book#contact">
                        <AuraButton variant="primary" size="sm">
                          {t('common.bookNow')}
                        </AuraButton>
                      </Link>
                    );
                  })()}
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

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-6">
          {gallerySpaces.map((item, idx) => (
            <RevealBlock
              key={item.caption}
              delay={idx * 0.04}
              className={idx === 0 ? 'col-span-2 lg:col-span-2' : ''}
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
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-6">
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
              The images above reflect our planned interior direction. Real site progress and finished room photos will appear automatically in this gallery as soon as they are published by Bab's Dreams management.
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
    <div className="pt-22 sm:pt-32 pb-16 mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 xl:px-16 space-y-12 sm:space-y-16 text-start">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 items-stretch">
        <RevealBlock className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
            {t('navigation.about')}
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-5xl lg:text-6xl font-medium text-[#203D2A]">
            {t('homepage.introHeading')}
          </h1>
          <p className="mt-4 sm:mt-5 text-sm sm:text-base text-[#777B73] leading-relaxed">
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
              alt="Bab's Dreams sanctuary"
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
  const { cms, businessProfile, pushToast } = useAura();
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string; message?: string }>({});

  const telHref = buildTelHref(businessProfile.phoneNumber);
  const waHref = buildWhatsAppClickToChatUrl(businessProfile.whatsappNumber);
  const tgHref = buildTelegramContactUrl(businessProfile.telegramHandle);
  const hasRealEmail = isRealConfiguredEmail(businessProfile.email);
  const mapsUrl = businessProfile.googleMapsUrl || cms.googleMapsUrl || OFFICIAL_MAPS_URL;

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
    <div className="pt-22 sm:pt-32 pb-16 mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 xl:px-16 text-start">
      <RevealBlock className="max-w-2xl mb-8 sm:mb-12">
        <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
          {t('navigation.contact')}
        </p>
        <h1 className="mt-2 font-serif text-3xl sm:text-5xl lg:text-6xl font-medium text-[#203D2A]">
          {t('homepage.visitUs')}
        </h1>
        <p className="mt-3 text-sm sm:text-base text-[#777B73]">
          {businessProfile.locationLabel || t('common.locationFull')}
        </p>
      </RevealBlock>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <RevealBlock className="lg:col-span-5 space-y-6">
          <div className="glass-light rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3 text-sm">
              <MapPin className="h-4 w-4 text-[#D5AA55] shrink-0 mt-1" />
              <p className="text-[#292E29]">{businessProfile.locationLabel || t('common.locationFull')}</p>
            </div>
            <div className="flex items-center gap-3 text-sm text-[#777B73]">
              <Phone className="h-4 w-4 text-[#D5AA55] shrink-0" />
              {telHref ? (
                <a href={telHref} className="ltr-isolate text-[#203D2A] font-medium hover:underline">
                  {businessProfile.phoneNumber}
                </a>
              ) : (
                <span className="text-[#777B73]">{t('babs.phonePendingConfig', 'Phone number to be confirmed')}</span>
              )}
            </div>
            <div className="flex items-center gap-3 text-sm text-[#777B73]">
              <Mail className="h-4 w-4 text-[#D5AA55] shrink-0" />
              {hasRealEmail ? (
                <a href={`mailto:${businessProfile.email}`} className="ltr-isolate text-[#203D2A] font-medium hover:underline">
                  {businessProfile.email}
                </a>
              ) : (
                <span className="text-[#777B73]">{t('babs.emailPendingConfig', 'Email address to be confirmed')}</span>
              )}
            </div>

            {!telHref && !waHref && !tgHref && (
              <div className="rounded-xl bg-[#D5AA55]/12 border border-[#D5AA55]/35 px-3.5 py-2.5 text-xs text-[#6B4F19]">
                {t(
                  'babs.contactConfigNotice',
                  'Reception phone, WhatsApp, and Telegram links will appear here once configured by management.'
                )}
              </div>
            )}

            <div className="pt-5 border-t border-[#E8E5DA]">
              <p className="text-xs font-semibold text-[#203D2A] mb-2">
                {t('homepage.openingHoursLabel')}
              </p>
              <div className="space-y-1.5 text-xs">
                {businessProfile.openingHours.map((h) => (
                  <div key={h.day} className="flex justify-between gap-4">
                    <span className="text-[#777B73]">{h.day}</span>
                    <span className="font-sans font-medium tracking-[0.01em] tabular-nums text-[#203D2A] ltr-isolate">
                      {h.closed ? t('common.closed') : formatTimeRange24(h.open, h.close)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <AuraButton variant="secondary" size="sm">
                  <GoogleMapsIcon className="h-4 w-4" />
                  {t('common.directions')}
                </AuraButton>
              </a>
              {waHref && (
                <a href={waHref} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="h-11 w-11 inline-flex items-center justify-center rounded-xl bg-white/80 border border-[#E8E5DA] hover:bg-white transition-colors">
                  <WhatsAppIcon className="h-4.5 w-4.5" />
                </a>
              )}
              {tgHref && (
                <a href={tgHref} target="_blank" rel="noopener noreferrer" aria-label="Telegram" className="h-11 w-11 inline-flex items-center justify-center rounded-xl bg-white/80 border border-[#E8E5DA] hover:bg-white transition-colors">
                  <TelegramIcon className="h-4.5 w-4.5" />
                </a>
              )}
              {cms.socialLinks.instagram && (
                <a href={cms.socialLinks.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="h-11 w-11 inline-flex items-center justify-center rounded-xl bg-white/80 border border-[#E8E5DA] hover:bg-white transition-colors">
                  <InstagramIcon className="h-4.5 w-4.5" />
                </a>
              )}
              {cms.socialLinks.tiktok && (
                <a href={cms.socialLinks.tiktok} target="_blank" rel="noopener noreferrer" aria-label="TikTok" className="h-11 w-11 inline-flex items-center justify-center rounded-xl bg-white/80 border border-[#E8E5DA] hover:bg-white transition-colors">
                  <TikTokIcon className="h-4.5 w-4.5" />
                </a>
              )}
              {cms.socialLinks.facebook && (
                <a href={cms.socialLinks.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="h-11 w-11 inline-flex items-center justify-center rounded-xl bg-white/80 border border-[#E8E5DA] hover:bg-white transition-colors">
                  <FacebookIcon className="h-4.5 w-4.5" />
                </a>
              )}
            </div>
          </div>
        </RevealBlock>

        <RevealBlock delay={0.08} className="lg:col-span-7">
          <form onSubmit={handleSubmit} className="glass-light-strong rounded-2xl p-6 sm:p-8 space-y-5" noValidate>
            <h2 className="font-serif text-3xl text-[#203D2A]">{t('forms.sendEnquiry')}</h2>
            <p className="text-xs text-[#777B73]">
              {t('babs.enquiryHelper', 'This form submits a preview enquiry only. For fastest booking confirmation, please call reception during opening hours.')}
            </p>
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
  const navigate = useNavigate();
  const { pushToast } = useAura();
  const { t } = useTranslation();
  const {
    isAuthenticated,
    isConfigured,
    identity,
    profile,
    effectiveRole,
    errorCode,
    signInWithGoogle,
    signOut,
  } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const setupChecklist = getFirebaseAuthSetupChecklist();

  const resolveStaffDestination = (role: string | null) => {
    if (role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'MANAGER' || role === 'ACCOUNTANT') {
      return '/admin';
    }
    return '/reception';
  };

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
      navigate(resolveStaffDestination(effectiveRole));
    } else if (!isConfigured) {
      pushToast(t('auth.configRequiredTitle'), t('auth.configRequiredBody'), 'warning');
    }
  };

  const displayName = identity?.displayName || profile?.displayName || 'Staff Member';
  const displayEmail = identity?.email || profile?.email || '';
  const displayPhoto = identity?.photoURL || profile?.photoURL || null;

  return (
    <div className="min-h-[82vh] pt-22 sm:pt-28 pb-16 px-4 sm:px-6 flex items-center justify-center">
      <RevealBlock className="w-full max-w-lg">
        <div className="glass-light-strong rounded-3xl p-5 sm:p-9 space-y-6 text-start relative overflow-hidden">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[2px] led-glow-line" />

          <div className="text-center">
            <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
              {t('babs.staffAccessEyebrow', "Bab's Dreams · Internal Team")}
            </p>
            <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-medium text-[#203D2A]">
              {t('babs.staffSignInTitle', 'Staff & Admin Sign-In')}
            </h1>
            <p className="mt-2 text-sm text-[#777B73]">
              {t(
                'babs.staffSignInSub',
                'Authorized receptionists and administrators only. Guests do not need an account to book.'
              )}
            </p>
          </div>

          {isAuthenticated ? (
            <div className="rounded-2xl bg-white/85 border border-[#65A84F]/35 p-5 space-y-4">
              <div className="flex items-center gap-3.5">
                <CustomerAvatar name={displayName} photoURL={displayPhoto} size="lg" ring />
                <div className="min-w-0">
                  <p className="font-semibold text-[#203D2A] truncate">{displayName}</p>
                  {displayEmail && (
                    <p className="text-xs text-[#777B73] ltr-isolate truncate">{displayEmail}</p>
                  )}
                  <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#315B36]">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    {effectiveRole || t('auth.providerGoogle')}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to={resolveStaffDestination(effectiveRole)} className="flex-1">
                  <AuraButton variant="primary" size="md" className="w-full">
                    {t('babs.openDashboard', 'Open Workspace')}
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

          {/* Discreet Demo Preview Links — Staff & Admin only */}
          <div className="pt-4 border-t border-[#E8E5DA] text-center space-y-3">
            <p className="text-[11px] uppercase tracking-wider text-[#777B73]">
              {t('auth.devPreviewDivider')}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/reception"><AuraButton variant="ghost" size="sm">{t('navigation.receptionist')}</AuraButton></Link>
              <Link to="/admin"><AuraButton variant="ghost" size="sm">{t('navigation.superAdmin')}</AuraButton></Link>
            </div>
          </div>
        </div>
      </RevealBlock>
    </div>
  );
};
