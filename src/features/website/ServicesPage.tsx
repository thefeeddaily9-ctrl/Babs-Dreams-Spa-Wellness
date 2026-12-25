import React, { useDeferredValue, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { GlassSegmentedControl, RevealBlock } from '@/src/components/common/GlassMotion';
import { ServiceCard } from '@/src/components/common/ServiceCard';
import { EmptyState, inputClassName } from '@/src/components/common/UiPrimitives';
import type { ServiceCategory } from '@/src/types';

export const ServicesPage: React.FC = () => {
  const { services } = useAura();
  const { t } = useTranslation();
  const [category, setCategory] = useState<'All' | ServiceCategory>('All');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);

  const filtered = useMemo(() => {
    return services.filter((s) => {
      if (!s.active) return false;
      if (category !== 'All' && s.category !== category) return false;
      if (deferredQuery.trim()) {
        const q = deferredQuery.toLowerCase();
        const localName = t(`services.items.${s.id}.name`, s.name).toLowerCase();
        const localShort = t(`services.items.${s.id}.short`, s.shortDescription).toLowerCase();
        return localName.includes(q) || localShort.includes(q) || s.name.toLowerCase().includes(q);
      }
      return true;
    });
  }, [services, category, deferredQuery, t]);

  return (
    <div className="pt-24 sm:pt-32 pb-16 mx-auto max-w-7xl px-4 sm:px-6 text-start">
      <RevealBlock className="max-w-2xl">
        <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-[#A8794F]">
          {t('services.catalogueEyebrow')}
        </p>
        <h1 className="mt-2 font-serif text-3xl sm:text-6xl font-medium text-[#203D2A]">
          {t('services.catalogueHeading')}
        </h1>
        <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[#777B73] leading-relaxed">
          {t('services.catalogueSub')}
        </p>
      </RevealBlock>

      <div className="mt-6 sm:mt-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5 sm:gap-4">
        <div className="overflow-x-auto pb-1 no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
          <GlassSegmentedControl
            layoutId="services-page-filter"
            value={category}
            onChange={setCategory}
            options={[
              { value: 'All', label: t('common.all') },
              { value: 'Massage', label: t('services.catMassage') },
              { value: 'Bath & Thermal', label: t('services.catBath') },
              { value: 'Hands & Feet', label: t('services.catHands') },
              { value: 'Grooming', label: t('services.catGrooming') },
            ]}
          />
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="h-4 w-4 text-[#777B73] absolute start-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('services.searchPlaceholder')}
            aria-label={t('services.searchPlaceholder')}
            className={`${inputClassName} ps-10 min-h-[44px]`}
          />
        </div>
      </div>

      <div className="mt-10">
        {filtered.length === 0 ? (
          <EmptyState
            title={t('services.noMatchTitle')}
            description={t('services.noMatchDesc')}
            actionLabel={t('services.showAll')}
            onAction={() => {
              setQuery('');
              setCategory('All');
            }}
          />
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6">
            {filtered.map((s) => (
              <ServiceCard key={s.id} service={s} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
