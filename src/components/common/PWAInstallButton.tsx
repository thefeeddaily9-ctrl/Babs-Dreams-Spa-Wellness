import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { usePWAInstall } from '@/src/hooks/usePWAInstall';

interface PWAInstallButtonProps {
  className?: string;
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className = '',
  compact = false,
}) => {
  const { t } = useTranslation();
  const { canInstallPrompt, isInstalled, isIosSafari, promptInstall } = usePWAInstall();
  const [showIosGuide, setShowIosSafariGuide] = useState(false);

  if (isInstalled || (!canInstallPrompt && !isIosSafari)) {
    return null;
  }

  const handleClick = async () => {
    if (canInstallPrompt) {
      await promptInstall();
    } else if (isIosSafari) {
      setShowIosSafariGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#D5AA55]/55 bg-[#FBF6E8] text-[#203D2A] hover:bg-[#F3E9CE] transition-colors font-semibold cursor-pointer min-h-[44px] ${
          compact ? 'px-3 text-xs' : 'px-4 text-sm w-full'
        } ${className}`}
      >
        <Download className="h-4 w-4 text-[#9E701C] shrink-0" />
        <span className="truncate">{t('pwa.installApp', "Install Bab's Dreams App")}</span>
      </button>

      {showIosGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('pwa.iosTitle', 'Install on iPhone / iPad')}
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#203D2A]/45 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#F5F1E7] border border-[#E0DACB] p-6 text-start shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-serif text-2xl font-medium text-[#203D2A]">
                  {t('pwa.iosTitle', 'Install on iPhone / iPad')}
                </h3>
                <p className="text-xs text-[#777B73] mt-1">
                  {t('pwa.iosSubtitle', "Add Bab's Dreams to your home screen for fast access.")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIosSafariGuide(false)}
                aria-label={t('common.close', 'Close')}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#777B73] hover:bg-[#E8E5DA] cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="space-y-2.5 text-sm text-[#292E29]">
              <li className="flex items-start gap-2.5">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#203D2A] text-[#F5F1E7] text-xs font-semibold shrink-0 tabular-nums">
                  1
                </span>
                <span className="inline-flex items-center gap-1 flex-wrap">
                  {t('pwa.iosStep1', 'Tap the Share button in Safari')}
                  <Share className="h-4 w-4 text-[#315B36]" />
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#203D2A] text-[#F5F1E7] text-xs font-semibold shrink-0 tabular-nums">
                  2
                </span>
                <span>{t('pwa.iosStep2', 'Scroll down and choose "Add to Home Screen".')}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#203D2A] text-[#F5F1E7] text-xs font-semibold shrink-0 tabular-nums">
                  3
                </span>
                <span>{t('pwa.iosStep3', 'Tap "Add" to launch in full screen.')}</span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIosSafariGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#203D2A] text-[#F5F1E7] text-sm font-semibold cursor-pointer"
            >
              {t('common.gotIt', 'Got it')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
