import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { AuraButton, AuraImage, RevealBlock } from '@/src/components/common/GlassMotion';
import { ServiceCard } from '@/src/components/common/ServiceCard';
import { EmptyState } from '@/src/components/common/UiPrimitives';
import {
  buildTelHref,
  buildWhatsAppClickToChatUrl,
  isRealConfiguredPhone,
} from '@/src/services/business/businessConfig';

export const ServiceDetailPage: React.FC = () => {
  const { serviceId } = useParams<{ serviceId: string }>();
  const { services, businessProfile } = useAura();
  const { t } = useTranslation();

  const service = services.find((s) => s.id === serviceId);

  if (!service) {
    return (
      <div className="pt-32 pb-20 mx-auto max-w-4xl px-6">
        <EmptyState
          title={t('services.noMatchTitle')}
          description={t('services.noMatchDesc')}
          actionLabel={t('services.backToServices')}
          onAction={() => window.history.back()}
        />
      </div>
    );
  }

  const localizedName = t(`services.items.${service.id}.name`, service.name);
  const related = services.filter((s) => s.id !== service.id && s.active).slice(0, 3);
  const telHref = isRealConfiguredPhone(businessProfile.phoneNumber)
    ? buildTelHref(businessProfile.phoneNumber)
    : null;
  const whatsappUrl = buildWhatsAppClickToChatUrl(
    businessProfile.whatsappNumber,
    `Hello Bab's Dreams, I would like to book: ${service.name}.`
  );

  return (
    <div className="pt-22 sm:pt-32 pb-14 sm:pb-16 mx-auto max-w-7xl px-4 sm:px-6 text-start">
      <Link
        to="/services"
        className="inline-flex items-center gap-2 text-xs font-medium text-[#777B73] hover:text-[#315B36] transition-colors mb-8"
      >
        <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
        {t('services.backToServices')}
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        <RevealBlock className="lg:col-span-7">
          <div className="glass-light rounded-3xl p-2">
            <AuraImage
              src={service.image}
              alt={localizedName}
              loading="eager"
              fetchPriority="high"
              width={960}
              height={717}
              className="aspect-[4/3] w-full rounded-2xl"
            />
          </div>

          <div className="mt-10 space-y-10">
            <section>
              <h2 className="font-serif text-3xl text-[#203D2A]">{t('services.overview')}</h2>
              <p className="mt-3 text-base text-[#292E29]/85 leading-relaxed">{service.description}</p>
            </section>

            <section className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-6 border-t border-[#E8E5DA]">
              <div>
                <h3 className="font-serif text-2xl text-[#203D2A]">{t('services.highlights')}</h3>
                <ul className="mt-4 space-y-3">
                  {service.benefits.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-[#292E29]/85">
                      <Check className="h-4 w-4 text-[#D5AA55] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="font-serif text-2xl text-[#203D2A]">{t('services.whatToExpect')}</h3>
                <ul className="mt-4 space-y-3">
                  {service.whatToExpect.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-[#292E29]/85">
                      <Check className="h-4 w-4 text-[#65A84F] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section className="pt-6 border-t border-[#E8E5DA]">
              <h3 className="font-serif text-2xl text-[#203D2A]">{t('services.preparation')}</h3>
              <ul className="mt-3 space-y-2 text-sm text-[#777B73]">
                {service.preparation.map((item) => (
                  <li key={item}>· {item}</li>
                ))}
              </ul>
            </section>
          </div>
        </RevealBlock>

        <RevealBlock delay={0.08} className="lg:col-span-5 lg:sticky lg:top-28">
          <div className="glass-light-strong rounded-3xl p-6 sm:p-8 space-y-6">
            <div>
              <p className="text-[11px] font-medium tracking-[0.2em] uppercase text-[#A8794F]">
                {service.category}
              </p>
              <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-medium text-[#203D2A]">
                {localizedName}
              </h1>
              <p className="mt-3 text-sm text-[#777B73] leading-relaxed">
                {t(`services.items.${service.id}.short`, service.intro)}
              </p>
            </div>

            <div className="divide-y divide-[#E8E5DA] border-y border-[#E8E5DA] text-sm">
              <div className="py-3.5 flex items-center justify-between gap-4">
                <span className="text-[#777B73]">{t('services.startingPrice')}</span>
                <span className="font-medium text-[#203D2A] tabular-nums ltr-isolate">
                  {service.priceAmount !== null
                    ? `ETB ${service.priceAmount.toLocaleString()}`
                    : t('common.priceTbd')}
                </span>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <span className="text-[#777B73]">{t('services.duration')}</span>
                <span className="font-medium text-[#203D2A] tabular-nums ltr-isolate">
                  {service.durationMinutes !== null
                    ? `${service.durationMinutes} min`
                    : t('common.durationTbd')}
                </span>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <span className="text-[#777B73]">{t('services.depositReq')}</span>
                <span className="font-medium text-[#203D2A] tabular-nums ltr-isolate">
                  {service.minimumDeposit !== null
                    ? `ETB ${service.minimumDeposit.toLocaleString()}`
                    : service.depositPercentage !== null
                    ? `${service.depositPercentage}%`
                    : t('common.depositTbd')}
                </span>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <span className="text-[#777B73]">{t('services.assignedSpace')}</span>
                <span className="text-xs text-[#292E29]">{service.requiredResourceType}</span>
              </div>
            </div>

            <p className="text-[11px] text-[#777B73] leading-relaxed">
              {t('babs.serviceBookNote', 'Bookings are arranged by phone with our reception team, who will share confirmation and manual payment details via WhatsApp or Telegram.')}
            </p>

            <div className="space-y-2.5">
              {telHref ? (
                <a
                  href={telHref}
                  aria-label={`Call Bab's Dreams at ${businessProfile.phoneNumber}`}
                  className="block"
                >
                  <AuraButton variant="primary" size="lg" className="w-full">
                    {t('babs.callToBook', 'Call to Book')}
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                  </AuraButton>
                </a>
              ) : (
                <Link to={`/book?service=${service.id}#contact`} className="block">
                  <AuraButton variant="primary" size="lg" className="w-full">
                    {t('babs.callToBook', 'Call to Book')}
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                  </AuraButton>
                </Link>
              )}
              {whatsappUrl && (
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="block">
                  <AuraButton variant="secondary" size="md" className="w-full">
                    {t('babs.messageUs', 'Message Us')} (WhatsApp)
                  </AuraButton>
                </a>
              )}
            </div>
          </div>
        </RevealBlock>
      </div>

      <section className="mt-20 pt-12 border-t border-[#E8E5DA]">
        <h2 className="font-serif text-3xl text-[#203D2A] mb-8">{t('services.relatedHeading')}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {related.map((item) => (
            <ServiceCard key={item.id} service={item} />
          ))}
        </div>
      </section>
    </div>
  );
};
