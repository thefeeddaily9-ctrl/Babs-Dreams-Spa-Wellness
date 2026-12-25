import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { buildTelHref, isRealConfiguredPhone } from '@/src/services/business/businessConfig';
import { AuraButton, AuraImage, SpotlightGlassCard } from './GlassMotion';
import type { SpaService } from '@/src/types';

export const ServiceCard: React.FC<{ service: SpaService }> = ({ service }) => {
  const { t } = useTranslation();
  const { businessProfile } = useAura();

  const categoryKey =
    service.category === 'Massage'
      ? 'services.catMassage'
      : service.category === 'Bath & Thermal'
      ? 'services.catBath'
      : service.category === 'Hands & Feet'
      ? 'services.catHands'
      : 'services.catGrooming';

  const localizedName = t(`services.items.${service.id}.name`, service.name);
  const localizedShort = t(`services.items.${service.id}.short`, service.shortDescription);
  const telHref = isRealConfiguredPhone(businessProfile.phoneNumber)
    ? buildTelHref(businessProfile.phoneNumber)
    : null;

  return (
    <SpotlightGlassCard className="group h-full" innerClassName="flex flex-col">
      <Link to={`/services/${service.id}`} className="block overflow-hidden rounded-t-2xl">
        <AuraImage
          src={service.image}
          alt={localizedName}
          fallbackLabel={localizedName}
          className="aspect-[4/3] w-full"
          width={960}
          height={717}
          imgClassName="group-hover:scale-105"
        />
      </Link>

      <div className="p-2.5 sm:p-5 flex-1 flex flex-col text-start">
        <p className="text-[9px] sm:text-[11px] font-medium tracking-[0.08em] sm:tracking-[0.12em] uppercase text-[#A8794F] truncate">
          {t(categoryKey)}
        </p>

        <h3 className="mt-1 sm:mt-1.5 font-serif text-[14.5px] sm:text-2xl font-medium text-[#203D2A] leading-tight sm:leading-snug line-clamp-2">
          <Link to={`/services/${service.id}`} className="hover:text-[#315B36] transition-colors">
            {localizedName}
          </Link>
        </h3>

        <p className="hidden sm:block mt-2 text-sm text-[#777B73] leading-relaxed flex-1">
          {localizedShort}
        </p>

        <div className="mt-auto pt-2 sm:pt-4 sm:mt-4 border-t border-[#E8E5DA]/90 flex flex-wrap items-center gap-x-1.5 sm:gap-x-2 gap-y-0.5 text-[10.5px] sm:text-xs text-[#292E29]/80">
          <span className="tabular-nums ltr-isolate">
            {service.priceAmount !== null
              ? `ETB ${service.priceAmount.toLocaleString()}`
              : t('common.priceTbd')}
          </span>
          <span aria-hidden="true" className="text-[#D5AA55]">
            ·
          </span>
          <span className="tabular-nums ltr-isolate">
            {service.durationMinutes !== null
              ? `${service.durationMinutes} min`
              : t('common.durationTbd')}
          </span>
        </div>

        <div className="mt-2 sm:mt-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-1.5 sm:gap-2">
          <Link
            to={`/services/${service.id}`}
            className="hidden sm:inline-flex min-h-[44px] items-center gap-1 text-xs font-medium text-[#315B36] hover:text-[#203D2A] whitespace-nowrap"
          >
            {t('common.viewDetails')}
            <ArrowUpRight className="h-3.5 w-3.5 rtl:-scale-x-100 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>

          {telHref ? (
            <a
              href={telHref}
              aria-label={`Call Bab's Dreams at ${businessProfile.phoneNumber} to book ${localizedName}`}
              className="w-full sm:w-auto"
            >
              <AuraButton variant="primary" size="sm" className="w-full sm:w-auto min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-4 py-1.5 text-[11px] sm:text-xs">
                {t('babs.callToBook', 'Call to Book')}
              </AuraButton>
            </a>
          ) : (
            <Link to={`/book?service=${service.id}#contact`} className="w-full sm:w-auto">
              <AuraButton variant="primary" size="sm" className="w-full sm:w-auto min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-4 py-1.5 text-[11px] sm:text-xs">
                {t('babs.callToBook', 'Call to Book')}
              </AuraButton>
            </Link>
          )}
        </div>
      </div>
    </SpotlightGlassCard>
  );
};
