import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { triggerHaptic } from '@/src/utils/haptics';
import { normalizeSpaImageUrl } from '@/src/services/sampleData';

/**
 * React Bits-inspired smooth blur + rise reveal section respecting reduced motion.
 */
export const RevealBlock: React.FC<{
  children: React.ReactNode;
  delay?: number;
  className?: string;
}> = ({ children, delay = 0, className = '' }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.42, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/**
 * Spotlight Glass Card with soft warm golden LED cursor sheen
 * and iOS morphic translucency.
 * Pass grid/flex layout classes to `innerClassName` so children participate
 * directly in the layout context without being collapsed by the sheen wrapper.
 */
export const SpotlightGlassCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  tone?: 'light' | 'forest';
  onClick?: () => void;
}> = ({ children, className = '', innerClassName = '', tone = 'light', onClick }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top, active: true });
  };

  const base = tone === 'forest' ? 'glass-forest text-[#F5F1E7]' : 'glass-light text-[#292E29]';
  const glow =
    tone === 'forest'
      ? 'rgba(213, 170, 85, 0.22)'
      : 'rgba(101, 168, 79, 0.14)';

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={() => setPos((p) => ({ ...p, active: false }))}
      onClick={onClick}
      className={`relative overflow-hidden rounded-2xl transition-transform duration-300 ${base} ${
        onClick ? 'cursor-pointer tactile-press' : ''
      } ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px transition-opacity duration-300"
        style={{
          opacity: pos.active ? 1 : 0,
          background: `radial-gradient(340px circle at ${pos.x}px ${pos.y}px, ${glow}, transparent 62%)`,
        }}
      />
      <div className={`relative z-10 h-full w-full ${innerClassName}`}>{children}</div>
    </div>
  );
};

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export function GlassSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutId = 'glass-segment',
  className = '',
  tone = 'light',
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  layoutId?: string;
  className?: string;
  tone?: 'light' | 'forest';
}) {
  const wrapperClass =
    tone === 'forest'
      ? 'bg-white/10 border border-white/15'
      : 'bg-[#E8E5DA]/75 border border-white/80';

  const thumbClass =
    tone === 'forest'
      ? 'bg-[#F5F1E7] shadow-md'
      : 'bg-white shadow-[0_2px_10px_rgba(32,61,42,0.1)] border border-[#E8E5DA]';

  return (
    <div
      role="tablist"
      className={`inline-flex items-center gap-0.5 rounded-xl p-1 backdrop-blur-xl ${wrapperClass} ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              triggerHaptic('selection');
              onChange(opt.value);
            }}
            className={`relative px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              active
                ? 'text-[#203D2A]'
                : tone === 'forest'
                ? 'text-[#F5F1E7]/85 hover:text-[#F5F1E7]'
                : 'text-[#777B73] hover:text-[#203D2A]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className={`absolute inset-0 rounded-lg ${thumbClass}`}
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface AuraButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'glass' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const AuraButton: React.FC<AuraButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className = '',
  onClick,
  children,
  ...props
}) => {
  const sizes = {
    sm: 'px-3.5 py-2 text-xs',
    md: 'px-5 py-2.5 text-sm',
    lg: 'px-7 py-3.5 text-sm',
  }[size];

  const variants = {
    primary:
      'bg-[#65A84F] text-white hover:bg-[#315B36] border border-[#65A84F] hover:border-[#315B36] shadow-[0_10px_22px_-12px_rgba(49,91,54,0.65)]',
    secondary:
      'bg-white/88 text-[#203D2A] hover:bg-white border border-[#E8E5DA] backdrop-blur-md shadow-[0_4px_14px_-8px_rgba(32,61,42,0.12)]',
    glass:
      'bg-white/18 text-[#F5F1E7] hover:bg-white/28 border border-[#D5AA55]/45 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]',
    ghost:
      'bg-transparent text-[#292E29] hover:bg-[#65A84F]/10 border border-transparent',
    danger:
      'bg-[#991B1B] text-white hover:bg-[#7F1D1D] border border-[#991B1B]',
  }[variant];

  return (
    <button
      {...props}
      onClick={(e) => {
        if (!props.disabled) triggerHaptic('light');
        onClick?.(e);
      }}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium whitespace-nowrap shrink-0 cursor-pointer tactile-press transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5AA55] focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ${sizes} ${variants} ${className}`}
    >
      {children}
    </button>
  );
};

export interface AuraImageProps {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  fallbackLabel?: string;
  objectFit?: 'cover' | 'contain';
  objectPosition?: string;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
  width?: number;
  height?: number;
}

export const AuraImage: React.FC<AuraImageProps> = ({
  src,
  alt,
  className = '',
  imgClassName = '',
  fallbackLabel,
  objectFit = 'cover',
  objectPosition = 'center center',
  loading = 'lazy',
  fetchPriority = 'auto',
  width,
  height,
}) => {
  const resolvedSrc = normalizeSpaImageUrl(src);
  const imgRef = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [resolvedSrc]);

  if (failed || !resolvedSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#315B36] via-[#203D2A] to-[#A8794F]/80 text-[#F5F1E7]/90 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Sparkles className="h-6 w-6 text-[#D5AA55] mb-2 opacity-90" strokeWidth={1.4} />
        <span className="font-serif text-lg tracking-wide text-center px-4">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#E8E5DA]/70 ${className}`}>
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#E8E5DA] via-[#F5F1E7] to-[#E8E5DA] animate-pulse"
        />
      )}
      <img
        ref={imgRef}
        src={resolvedSrc}
        alt={alt}
        width={width}
        height={height}
        loading={loading}
        decoding={loading === 'eager' ? 'sync' : 'async'}
        fetchPriority={fetchPriority}
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`h-full w-full ${
          objectFit === 'contain' ? 'object-contain' : 'object-cover'
        } transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          loaded ? 'opacity-100' : 'opacity-0'
        } ${imgClassName}`}
        style={{ objectPosition }}
      />
    </div>
  );
};
