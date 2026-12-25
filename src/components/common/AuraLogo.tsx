import React, { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { triggerHaptic } from '@/src/utils/haptics';

interface AuraLogoProps {
  tone?: 'dark' | 'light';
  showDescriptor?: boolean;
  onNavigate?: () => void;
  size?: 'sm' | 'md' | 'lg';
  enableStaffEntry?: boolean;
  className?: string;
  wordmarkClassName?: string;
}

/**
 * Typographic AURA wordmark (never mirrored in RTL).
 * Supports the discreet 5-click interaction to open the staff/admin sign-in screen.
 */
export const AuraLogo: React.FC<AuraLogoProps> = ({
  tone = 'dark',
  showDescriptor = false,
  onNavigate,
  size = 'md',
  enableStaffEntry = true,
  className = '',
  wordmarkClassName,
}) => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const clicksRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!enableStaffEntry) {
      triggerHaptic('light');
      if (onNavigate) onNavigate();
      else navigate('/');
      return;
    }

    e.preventDefault();
    clicksRef.current += 1;
    triggerHaptic(clicksRef.current === 5 ? 'medium' : 'light');

    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }

    if (clicksRef.current >= 5) {
      clicksRef.current = 0;
      navigate('/login?entry=staff');
      return;
    }

    timerRef.current = window.setTimeout(() => {
      if (clicksRef.current === 1) {
        if (onNavigate) onNavigate();
        else navigate('/');
      }
      clicksRef.current = 0;
    }, 360);
  };

  const sizeClass =
    size === 'lg'
      ? 'text-[1.7rem] tracking-[0.06em]'
      : size === 'sm'
      ? 'text-[1.05rem] tracking-[0.05em]'
      : 'text-[1.3rem] tracking-[0.06em]';

  const colorClass = tone === 'light' ? 'text-[#F5F1E7]' : 'text-[#203D2A]';
  const subColorClass = tone === 'light' ? 'text-[#D5AA55]' : 'text-[#315B36]';

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="Bab's Dreams"
      className={`group inline-flex flex-col items-start text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D5AA55] rounded-md whitespace-nowrap shrink-0 cursor-pointer tactile-press ${className}`}
    >
      <span
        dir="ltr"
        className={`font-serif leading-none transition-opacity duration-200 group-hover:opacity-80 ${sizeClass} ${
          wordmarkClassName ?? `font-semibold ${colorClass}`
        }`}
      >
        Bab&apos;s Dreams
      </span>
      {showDescriptor && (
        <span className={`mt-1 text-[0.58rem] font-sans font-medium tracking-[0.18em] uppercase leading-none ${subColorClass}`}>
          {t('common.brandDescriptor')}
        </span>
      )}
    </button>
  );
};
