import React from 'react';
import { WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';

/**
 * Slim global offline indicator. Never hides silently behind cached private data.
 */
export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { t } = useTranslation();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-4 inset-x-3 sm:inset-x-auto sm:start-1/2 sm:ltr:-translate-x-1/2 sm:rtl:translate-x-1/2 z-50 flex items-center gap-2 rounded-2xl border border-[#D5AA55]/70 bg-[#203D2A] text-[#F5F1E7] px-4 py-2.5 text-xs font-medium shadow-xl max-w-md mx-auto"
    >
      <WifiOff className="h-4 w-4 text-[#D5AA55] shrink-0" />
      <span>
        {t(
          'offline.banner',
          'You are offline. Live bookings, payments, and availability require a connection.'
        )}
      </span>
    </div>
  );
};
