import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  SUPPORTED_LANGUAGES,
  changeAuraLanguage,
  type SupportedLang,
} from '@/src/i18n';
import { triggerHaptic } from '@/src/utils/haptics';

interface LanguageSwitcherProps {
  tone?: 'light' | 'dark' | 'hero';
  variant?: 'dropdown' | 'segmented';
  className?: string;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  tone = 'light',
  variant = 'dropdown',
  className = '',
}) => {
  const { i18n, t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const currentLang = (['en', 'am', 'fr', 'ar'].includes(i18n.language)
    ? i18n.language
    : 'en') as SupportedLang;
  const activeOption =
    SUPPORTED_LANGUAGES.find((l) => l.code === currentLang) ?? SUPPORTED_LANGUAGES[0];

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleSelect = (code: SupportedLang) => {
    triggerHaptic('selection');
    changeAuraLanguage(code);
    setOpen(false);
  };

  if (variant === 'segmented') {
    return (
      <div
        role="group"
        aria-label={t('common.language')}
        className={`inline-flex flex-wrap items-center gap-1 rounded-xl bg-[#E8E5DA]/70 border border-white/80 p-1 backdrop-blur-xl ${className}`}
      >
        {SUPPORTED_LANGUAGES.map((lang) => {
          const isActive = lang.code === currentLang;
          return (
            <button
              key={lang.code}
              type="button"
              onClick={() => handleSelect(lang.code)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all cursor-pointer tactile-press ${
                isActive
                  ? 'bg-[#65A84F] text-white shadow-sm'
                  : 'text-[#292E29]/80 hover:text-[#203D2A] hover:bg-white/60'
              }`}
            >
              {lang.label}
            </button>
          );
        })}
      </div>
    );
  }

  const triggerStyles =
    tone === 'hero'
      ? 'text-[#F5F1E7] bg-white/12 hover:bg-white/20 border-white/25'
      : tone === 'dark'
      ? 'text-[#F5F1E7] bg-white/10 hover:bg-white/18 border-white/20'
      : 'text-[#203D2A] bg-white/75 hover:bg-white border-[#E8E5DA]';

  return (
    <div ref={ref} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => {
          triggerHaptic('light');
          setOpen((v) => !v);
        }}
        aria-label={t('common.language')}
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tactile-press ${triggerStyles}`}
      >
        <Globe className="h-3.5 w-3.5 text-[#D5AA55] shrink-0" />
        <span>{activeOption.shortLabel}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="absolute end-0 mt-2 w-40 rounded-2xl glass-light-strong p-1.5 z-50"
          >
            {SUPPORTED_LANGUAGES.map((lang) => {
              const isActive = lang.code === currentLang;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => handleSelect(lang.code)}
                  dir={lang.dir}
                  className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium text-start transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#65A84F]/15 text-[#203D2A]'
                      : 'text-[#292E29] hover:bg-[#315B36]/8'
                  }`}
                >
                  <span>{lang.label}</span>
                  {isActive && <Check className="h-3.5 w-3.5 text-[#65A84F] shrink-0" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
