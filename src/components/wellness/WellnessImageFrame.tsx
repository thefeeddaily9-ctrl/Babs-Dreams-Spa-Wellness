import React from 'react';
import { AuraImage } from '@/src/components/common/GlassMotion';

export type WellnessFrameVariant = 'hero' | 'editorial' | 'gallery' | 'card';

interface WellnessImageFrameProps {
  src: string;
  alt: string;
  variant: WellnessFrameVariant;
  caption?: string;
  objectPosition?: string;
  className?: string;
  priority?: boolean;
  width?: number;
  height?: number;
}

const VARIANT_CLASSES: Record<WellnessFrameVariant, { wrapper: string; aspect: string }> = {
  hero: {
    wrapper: 'rounded-3xl overflow-hidden border border-white/75 shadow-[0_24px_60px_-24px_rgba(32,61,42,0.28)]',
    // Matches the 1376x768 (1.79) hero image without stretching or over-cropping on 1280px–2560px monitors
    aspect: 'aspect-[16/9] max-h-[600px] w-full',
  },
  editorial: {
    wrapper: 'rounded-none lg:rounded-none overflow-hidden w-full h-full',
    // Matches the 1200x896 (1.34) facility assets naturally while keeping balanced height beside editorial copy
    aspect: 'aspect-[4/3] lg:aspect-auto lg:h-full lg:min-h-[380px] xl:min-h-[430px] w-full',
  },
  gallery: {
    wrapper: 'rounded-2xl overflow-hidden border border-[#E8E5DA] bg-white/60 shadow-[0_14px_34px_-18px_rgba(32,61,42,0.16)] group',
    aspect: 'aspect-[4/3] w-full',
  },
  card: {
    wrapper: 'rounded-t-2xl overflow-hidden',
    aspect: 'aspect-[4/3] w-full',
  },
};

export const WellnessImageFrame: React.FC<WellnessImageFrameProps> = ({
  src,
  alt,
  variant,
  caption,
  objectPosition = 'center center',
  className = '',
  priority = false,
  width,
  height,
}) => {
  const styles = VARIANT_CLASSES[variant];
  const naturalW = width ?? (variant === 'hero' ? 1376 : 1200);
  const naturalH = height ?? (variant === 'hero' ? 768 : 896);

  return (
    <figure className={`relative ${styles.wrapper} ${className}`}>
      <AuraImage
        src={src}
        alt={alt}
        width={naturalW}
        height={naturalH}
        objectPosition={objectPosition}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        className={styles.aspect}
        imgClassName={variant === 'gallery' || variant === 'card' ? 'group-hover:scale-105' : ''}
      />
      {caption && (
        <figcaption className="absolute inset-x-0 bottom-0 px-4 py-3 bg-gradient-to-t from-[#203D2A]/82 via-[#203D2A]/40 to-transparent text-start">
          <span className="text-xs font-medium text-[#F5F1E7] tracking-wide">{caption}</span>
        </figcaption>
      )}
    </figure>
  );
};
