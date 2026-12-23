import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuraButton, AuraImage, SpotlightGlassCard } from './GlassMotion';
import type { SpaService } from '@/src/types';

export const ServiceCard: React.FC<{ service: SpaService }> = ({ service }) => {
  const { t } = useTranslation();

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

  return (
    <SpotlightGlassCard className="group h-full" innerClassName="flex flex-col">
      <Link to={`/services/${service.id}`} className="block overflow-hidden rounded-t-2xl">
        <AuraImage
          src={service.image}
          alt={localizedName}
          fallbackLabel={localizedName}
          className="aspect-[4/3] w-full"
          imgClassName="group-hover:scale-105"
        />
      </Link>

      <div className="p-5 flex-1 flex flex-col text-start">
        <p className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#A8794F]">
          {t(categoryKey)}
        </p>

        <h3 className="mt-1.5 font-serif text-2xl font-medium text-[#203D2A] leading-snug">
          <Link to={`/services/${service.id}`} className="hover:text-[#315B36] transition-colors">
            {localizedName}
          </Link>
        </h3>

        <p className="mt-2 text-sm text-[#777B73] leading-relaxed flex-1">
          {localizedShort}
        </p>

        <div className="mt-4 pt-4 border-t border-[#E8E5DA]/90 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#292E29]/80">
          <span>{service.isPlaceholder ? t('common.priceTbd') : service.priceLabel}</span>
          <span aria-hidden="true" className="text-[#D5AA55]">
            ·
          </span>
          <span>{service.isPlaceholder ? t('common.durationTbd') : service.durationLabel}</span>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <Link
            to={`/services/${service.id}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#315B36] hover:text-[#203D2A] whitespace-nowrap"
          >
            {t('common.viewDetails')}
            <ArrowUpRight className="h-3.5 w-3.5 rtl:-scale-x-100 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>

          <Link to={`/book?service=${service.id}`}>
            <AuraButton variant="primary" size="sm">
              {t('common.bookNow')}
            </AuraButton>
          </Link>
        </div>
      </div>
    </SpotlightGlassCard>
  );
};
