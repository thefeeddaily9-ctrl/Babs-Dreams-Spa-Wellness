import React, { useEffect, useState } from 'react';

export type CustomerAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface CustomerAvatarProps {
  name?: string | null;
  photoURL?: string | null;
  size?: CustomerAvatarSize;
  ring?: boolean;
  className?: string;
  alt?: string;
}

const SIZE_MAP: Record<CustomerAvatarSize, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-10 w-10 text-xs',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 sm:h-24 sm:w-24 text-2xl',
};

function computeInitials(name?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

/**
 * Displays the real authenticated Google profile photo when available,
 * resetting cleanly on URL changes and falling back to initials if missing or broken.
 * Never mirrored in Arabic RTL.
 */
export const CustomerAvatar: React.FC<CustomerAvatarProps> = ({
  name,
  photoURL,
  size = 'md',
  ring = false,
  className = '',
  alt,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [photoURL]);

  const showPhoto = Boolean(photoURL && photoURL.trim().length > 0 && !failed);
  const ringClass = ring
    ? 'ring-2 ring-[#D5AA55]/60 ring-offset-2 ring-offset-[#F5F1E7]'
    : '';

  return (
    <span
      className={`relative inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 select-none ${
        showPhoto ? 'bg-[#E8E5DA]' : 'bg-gradient-to-br from-[#65A84F] via-[#315B36] to-[#203D2A] text-[#F5F1E7] font-medium'
      } ${SIZE_MAP[size]} ${ringClass} ${className}`}
    >
      {showPhoto ? (
        <img
          src={photoURL as string}
          alt={alt ?? (name ? `${name}` : 'Customer profile photo')}
          referrerPolicy="no-referrer"
          loading="eager"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-center"
        />
      ) : (
        <span aria-hidden="true">{computeInitials(name)}</span>
      )}
    </span>
  );
};
