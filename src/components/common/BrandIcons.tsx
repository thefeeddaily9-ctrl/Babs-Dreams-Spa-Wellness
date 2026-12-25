import React from 'react';

interface IconProps {
  className?: string;
}

/** Official-style 4-color Google "G" mark for Sign in with Google buttons */
export const GoogleIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3.01h3.88c2.27-2.09 3.58-5.17 3.58-8.84Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.11A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.29 14.29A7.18 7.18 0 0 1 4.91 12c0-.8.14-1.57.38-2.29V6.6H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.4l4.01-3.11Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.28 6.6l4.01 3.11C6.23 6.87 8.88 4.76 12 4.76Z"
    />
  </svg>
);

/** Official-style Google Maps multicolored pin logo */
export const GoogleMapsIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
    <path fill="#1A73E8" d="M12 2a7 7 0 0 0-7 7c0 1.65.57 3.16 1.52 4.36l5.48 7.14 5.48-7.14A6.97 6.97 0 0 0 19 9a7 7 0 0 0-7-7Z" opacity="0" />
    <path fill="#EA4335" d="M12 2a7 7 0 0 0-5.4 2.55L10.3 7.65a2.6 2.6 0 0 1 3.4-.02l3.7-3.09A6.98 6.98 0 0 0 12 2Z" />
    <path fill="#4285F4" d="M17.4 4.54 13.7 7.63a2.6 2.6 0 0 1 .4 2.98l3.84 3.22A6.97 6.97 0 0 0 19 9c0-1.69-.6-3.24-1.6-4.46Z" />
    <path fill="#FBBC05" d="M6.6 4.55A6.96 6.96 0 0 0 5 9c0 1.4.41 2.7 1.12 3.8l4.15-3.48a2.6 2.6 0 0 1 .03-1.67L6.6 4.55Z" />
    <path fill="#34A853" d="M14.1 10.61a2.6 2.6 0 0 1-3.83-.29L6.12 13.8C7.72 16.22 10.94 19.6 12 22c1.06-2.4 4.34-5.84 5.94-8.17l-3.84-3.22Z" />
    <circle cx="12" cy="9" r="2.1" fill="#FFFFFF" />
  </svg>
);

/** Instagram mark */
export const InstagramIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
    <defs>
      <linearGradient id="aura-ig-grad" x1="0%" y1="100%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#FD5949" />
        <stop offset="50%" stopColor="#D6249F" />
        <stop offset="100%" stopColor="#285AEB" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#aura-ig-grad)" />
    <rect x="5.6" y="5.6" width="12.8" height="12.8" rx="3.8" fill="none" stroke="#FFFFFF" strokeWidth="1.6" />
    <circle cx="12" cy="12" r="3.1" fill="none" stroke="#FFFFFF" strokeWidth="1.6" />
    <circle cx="16.1" cy="7.9" r="0.95" fill="#FFFFFF" />
  </svg>
);

/** TikTok mark */
export const TikTokIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
    <rect x="2" y="2" width="20" height="20" rx="6" fill="#111111" />
    <path
      fill="#25F4EE"
      d="M15.6 6.2c.65.9 1.62 1.48 2.75 1.56v2.1a4.96 4.96 0 0 1-2.7-.82v3.78a4.28 4.28 0 1 1-3.7-4.24v2.16a2.14 2.14 0 1 0 1.52 2.05V5.7h2.13v.5Z"
      transform="translate(-0.45 -0.35)"
    />
    <path
      fill="#FE2C55"
      d="M15.6 6.2c.65.9 1.62 1.48 2.75 1.56v2.1a4.96 4.96 0 0 1-2.7-.82v3.78a4.28 4.28 0 1 1-3.7-4.24v2.16a2.14 2.14 0 1 0 1.52 2.05V5.7h2.13v.5Z"
      transform="translate(0.45 0.35)"
    />
    <path
      fill="#FFFFFF"
      d="M15.6 6.2c.65.9 1.62 1.48 2.75 1.56v2.1a4.96 4.96 0 0 1-2.7-.82v3.78a4.28 4.28 0 1 1-3.7-4.24v2.16a2.14 2.14 0 1 0 1.52 2.05V5.7h2.13v.5Z"
    />
  </svg>
);

/** Facebook mark */
export const FacebookIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
    <rect x="2" y="2" width="20" height="20" rx="6" fill="#1877F2" />
    <path
      fill="#FFFFFF"
      d="M13.5 19.5v-6.4h2.15l.32-2.5H13.5V9c0-.72.2-1.22 1.24-1.22h1.32V5.55a17.6 17.6 0 0 0-1.93-.1c-1.91 0-3.22 1.17-3.22 3.3v1.85H8.75v2.5h2.16v6.4h2.59Z"
    />
  </svg>
);

/** WhatsApp mark */
export const WhatsAppIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="#25D366" />
    <path
      fill="#FFFFFF"
      d="M16.65 14.32c-.25-.12-1.48-.73-1.71-.82-.23-.08-.4-.12-.57.13-.17.25-.65.81-.8.98-.15.17-.29.19-.54.07-.25-.13-1.06-.39-2.01-1.24a7.5 7.5 0 0 1-1.39-1.73c-.15-.25-.02-.38.11-.51.11-.11.25-.29.37-.44.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.12-.57-1.36-.78-1.87-.2-.49-.41-.42-.57-.43h-.48a.93.93 0 0 0-.67.32 2.83 2.83 0 0 0-.88 2.1c0 1.24.9 2.44 1.03 2.61.12.17 1.77 2.71 4.29 3.8.6.26 1.07.41 1.43.53.6.19 1.15.16 1.58.1.48-.07 1.48-.6 1.69-1.19.21-.59.21-1.09.15-1.19-.06-.1-.23-.17-.48-.29Z"
    />
  </svg>
);

/** Telegram mark */
export const TelegramIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="#229ED9" />
    <path
      fill="#FFFFFF"
      d="M17.1 7.2 5.9 11.5c-.76.3-.75.73-.14.92l2.88.9 1.1 3.38c.13.36.07.5.44.5.28 0 .4-.13.56-.28l1.36-1.32 2.83 2.09c.52.29.9.14 1.03-.48l1.85-8.74c.19-.76-.29-1.1-.81-.87Zm-1.95 2.08-4.53 4.09-.18 1.94-.85-2.72 5.56-3.31Z"
    />
  </svg>
);

/** Chapa badge mark */
export const ChapaBadgeIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
    <rect x="2" y="2" width="20" height="20" rx="6" fill="#0F2E1A" />
    <path
      fill="none"
      stroke="#7DC242"
      strokeWidth="2.4"
      strokeLinecap="round"
      d="M15.8 8.3a5.5 5.5 0 1 0 0 7.4"
    />
    <circle cx="15.9" cy="12" r="1.4" fill="#D5AA55" />
  </svg>
);

/** Telebirr badge mark */
export const TelebirrBadgeIcon: React.FC<IconProps> = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
    <rect x="2" y="2" width="20" height="20" rx="6" fill="#00A6E0" />
    <path
      fill="#FFFFFF"
      d="M8.5 7.5h7v2.1h-2.4v6.9h-2.2V9.6H8.5V7.5Z"
    />
    <circle cx="16.5" cy="16.3" r="1.4" fill="#8DC63F" />
  </svg>
);
