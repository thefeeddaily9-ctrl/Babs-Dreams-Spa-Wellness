import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  MessageCircle,
  PhoneCall,
  Send,
  Sparkles,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { AuraButton, RevealBlock, SpotlightGlassCard } from '@/src/components/common/GlassMotion';
import { GoogleMapsIcon, TelegramIcon, WhatsAppIcon } from '@/src/components/common/BrandIcons';
import {
  buildTelHref,
  buildTelegramContactUrl,
  buildWhatsAppClickToChatUrl,
  OFFICIAL_MAPS_URL,
} from '@/src/services/business/businessConfig';
import { formatTimeRange24 } from '@/src/utils/timeFormat';

export const BookingPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { services, businessProfile } = useAura();
  const { t } = useTranslation();

  const selectedServiceId = searchParams.get('service') || '';
  const selectedService = useMemo(
    () => services.find((s) => s.id === selectedServiceId) ?? null,
    [services, selectedServiceId]
  );

  const telHref = businessProfile.phoneNumberConfigured
    ? buildTelHref(businessProfile.phoneNumber)
    : null;
  const enquiryText = selectedService
    ? `Hello Bab's Dreams, I would like to book: ${selectedService.name}.`
    : "Hello Bab's Dreams, I would like to enquire about booking an appointment.";
  const whatsappUrl = buildWhatsAppClickToChatUrl(businessProfile.whatsappNumber, enquiryText);
  const telegramUrl = buildTelegramContactUrl(businessProfile.telegramHandle);
  const hasAnyLiveContact = Boolean(telHref || whatsappUrl || telegramUrl);

  const steps = [
    {
      num: '01',
      icon: Sparkles,
      title: t('babs.step1Title', 'Choose your service'),
      desc: t('babs.step1Desc', 'Browse our calm menu of massage, bath, thermal, nail, and grooming treatments.'),
    },
    {
      num: '02',
      icon: PhoneCall,
      title: t('babs.step2Title', 'Call reception'),
      desc: t('babs.step2Desc', 'Speak directly with our team to check live availability for individuals or groups.'),
    },
    {
      num: '03',
      icon: CalendarCheck,
      title: t('babs.step3Title', 'Arrange your appointment'),
      desc: t('babs.step3Desc', 'Our receptionist reserves your preferred date and 24-hour time window.'),
    },
    {
      num: '04',
      icon: MessageCircle,
      title: t('babs.step4Title', 'Receive booking & payment details'),
      desc: t('babs.step4Desc', 'We share your booking reference and payment instructions via WhatsApp or Telegram.'),
    },
    {
      num: '05',
      icon: Send,
      title: t('babs.step5Title', 'Send payment proof'),
      desc: t('babs.step5Desc', 'Reply in WhatsApp or Telegram with a clear screenshot of your transfer receipt.'),
    },
    {
      num: '06',
      icon: CheckCircle2,
      title: t('babs.step6Title', 'Confirmed after review'),
      desc: t('babs.step6Desc', 'Our team verifies the payment manually and confirms your reservation.'),
    },
  ];

  return (
    <div className="pt-22 sm:pt-32 pb-16 sm:pb-20 mx-auto max-w-5xl px-4 sm:px-6 text-start space-y-8 sm:space-y-10">
      <div>
        <Link
          to="/services"
          className="inline-flex items-center gap-2 min-h-[44px] text-xs font-medium text-[#777B73] hover:text-[#315B36] mb-3 sm:mb-5"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t('services.backToServices')}
        </Link>

        <RevealBlock className="space-y-2 max-w-2xl">
          <p className="text-[11px] font-medium tracking-[0.24em] uppercase text-[#A8794F]">
            {t('babs.howToBookEyebrow', 'SIMPLE RESERVATIONS')}
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-medium text-[#203D2A]">
            {t('babs.howToBookTitle', 'How to Book')}
          </h1>
          <p className="text-sm sm:text-base text-[#777B73] leading-relaxed">
            {t('babs.howToBookSub', 'No account or online checkout needed — our reception team arranges every booking personally.')}
          </p>
        </RevealBlock>
      </div>

      {/* Selected Service Context */}
      {selectedService && (
        <div className="glass-light rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#65A84F]/35">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#A8794F]">
              {t('babs.selectedServiceLabel', 'Service you are enquiring about')}
            </p>
            <p className="font-serif text-2xl text-[#203D2A] mt-0.5">
              {t(`services.items.${selectedService.id}.name`, selectedService.name)}
            </p>
            <p className="text-xs text-[#777B73] mt-1 tabular-nums ltr-isolate">
              {selectedService.priceAmount !== null
                ? `ETB ${selectedService.priceAmount.toLocaleString()}`
                : t('common.priceTbd')}
              {' · '}
              {selectedService.durationMinutes !== null
                ? `${selectedService.durationMinutes} min`
                : t('common.durationTbd')}
            </p>
          </div>
          <Link to={`/services/${selectedService.id}`}>
            <AuraButton variant="secondary" size="sm">
              {t('common.viewDetails')}
            </AuraButton>
          </Link>
        </div>
      )}

      {/* 6-Step Visual Guide */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
        {steps.map((step, i) => {
          const Icon = step.icon;
          return (
            <RevealBlock key={step.num} delay={i * 0.04}>
              <SpotlightGlassCard className="p-3.5 sm:p-5 h-full flex flex-col gap-1.5 sm:gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] sm:text-xs font-semibold text-[#A8794F]">
                    {step.num}
                  </span>
                  <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#315B36]" />
                </div>
                <h2 className="font-serif text-[15px] sm:text-xl text-[#203D2A] leading-snug">{step.title}</h2>
                <p className="text-[11px] sm:text-xs text-[#777B73] leading-snug sm:leading-relaxed">{step.desc}</p>
              </SpotlightGlassCard>
            </RevealBlock>
          );
        })}
      </div>

      {/* Contact Reception Section */}
      <section
        id="contact"
        className="glass-light-strong rounded-3xl p-5 sm:p-8 space-y-5 sm:space-y-6 scroll-mt-24"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E8E5DA]">
          <div>
            <h2 className="font-serif text-2xl sm:text-3xl text-[#203D2A]">
              {t('babs.contactReceptionTitle', "Contact Bab's Dreams Reception")}
            </h2>
            <p className="text-xs sm:text-sm text-[#777B73] mt-1">
              {businessProfile.bookingLeadTimeNote}
            </p>
          </div>
        </div>

        {!hasAnyLiveContact && (
          <div className="rounded-2xl bg-[#D5AA55]/14 border border-[#D5AA55]/45 p-4 flex items-start gap-3 text-xs text-[#5E4514]">
            <Info className="h-4 w-4 text-[#A8794F] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-[#203D2A]">
                {t('babs.contactConfigPendingTitle', 'Phone and messaging contacts are being configured')}
              </p>
              <p className="leading-relaxed">
                {t('babs.contactConfigPendingDesc', 'Direct call, WhatsApp, and Telegram buttons will activate automatically as soon as the business owner saves verified contact details in Admin settings.')}
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Phone */}
          <div className="rounded-2xl bg-white/85 border border-[#E8E5DA] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#203D2A]">
                <PhoneCall className="h-4 w-4 text-[#315B36]" />
                <span>{t('babs.channelPhone', 'Telephone')}</span>
              </div>
              <p className="text-xs text-[#777B73] ltr-isolate">
                {businessProfile.phoneNumber}
              </p>
            </div>
            {telHref ? (
              <a href={telHref} className="block">
                <AuraButton variant="primary" size="sm" className="w-full">
                  {t('babs.callToBook', 'Call to Book')}
                </AuraButton>
              </a>
            ) : (
              <span className="text-[11px] font-medium text-[#A8794F]">
                {t('babs.awaitingConfig', 'Configuration pending')}
              </span>
            )}
          </div>

          {/* WhatsApp */}
          <div className="rounded-2xl bg-white/85 border border-[#E8E5DA] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#203D2A]">
                <WhatsAppIcon className="h-4 w-4" />
                <span>WhatsApp</span>
              </div>
              <p className="text-xs text-[#777B73] ltr-isolate">
                {businessProfile.whatsappNumber}
              </p>
            </div>
            {whatsappUrl ? (
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="block">
                <AuraButton variant="secondary" size="sm" className="w-full">
                  {t('babs.openWhatsApp', 'Message on WhatsApp')}
                </AuraButton>
              </a>
            ) : (
              <span className="text-[11px] font-medium text-[#A8794F]">
                {t('babs.awaitingConfig', 'Configuration pending')}
              </span>
            )}
          </div>

          {/* Telegram */}
          <div className="rounded-2xl bg-white/85 border border-[#E8E5DA] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#203D2A]">
                <TelegramIcon className="h-4 w-4" />
                <span>Telegram</span>
              </div>
              <p className="text-xs text-[#777B73] ltr-isolate">
                {businessProfile.telegramHandle}
              </p>
            </div>
            {telegramUrl ? (
              <a href={telegramUrl} target="_blank" rel="noopener noreferrer" className="block">
                <AuraButton variant="secondary" size="sm" className="w-full">
                  {t('babs.openTelegram', 'Message on Telegram')}
                </AuraButton>
              </a>
            ) : (
              <span className="text-[11px] font-medium text-[#A8794F]">
                {t('babs.awaitingConfig', 'Configuration pending')}
              </span>
            )}
          </div>
        </div>

        {/* Hours, Deposit Policy & Location */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-[#E8E5DA]">
          <div className="space-y-2.5">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#203D2A]">
              <Clock className="h-3.5 w-3.5 text-[#D5AA55]" />
              {t('homepage.openingHoursLabel')} (24H)
            </p>
            <div className="space-y-1 text-xs">
              {businessProfile.openingHours.map((oh) => (
                <div key={oh.day} className="flex justify-between gap-4">
                  <span className="text-[#777B73]">{oh.day}</span>
                  <span className="font-sans font-medium tracking-[0.01em] tabular-nums ltr-isolate text-[#203D2A]">
                    {oh.closed ? t('common.closed') : formatTimeRange24(oh.open, oh.close)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 text-xs text-[#5C615B] leading-relaxed">
            <p className="font-semibold text-[#203D2A]">
              {t('babs.depositPolicyHeading', 'Deposit & Verification Policy')}
            </p>
            <p>{businessProfile.depositPolicyNote}</p>
            <p>{businessProfile.cancellationPolicyNote}</p>
            <div className="pt-2 flex items-start gap-2 text-[#203D2A]">
              <MapPin className="h-4 w-4 text-[#D5AA55] shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p>{businessProfile.locationLabel}</p>
                <a
                  href={businessProfile.googleMapsUrl || OFFICIAL_MAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-[#315B36] hover:underline"
                >
                  <GoogleMapsIcon className="h-3.5 w-3.5" />
                  <span>{t('common.directions')}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
