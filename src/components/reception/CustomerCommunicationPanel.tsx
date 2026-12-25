import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  MessageSquare,
  Phone,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { TelegramIcon, WhatsAppIcon } from '@/src/components/common/BrandIcons';
import {
  buildTelegramContactUrl,
  buildWhatsAppClickToChatUrl,
  formatActivePaymentInstructions,
  isRealConfiguredPhone,
  OFFICIAL_MAPS_URL,
} from '@/src/services/business/businessConfig';
import type { BookingRecord, CommunicationChannel } from '@/src/types';

interface CustomerCommunicationPanelProps {
  booking: BookingRecord;
  actorName: string;
  actorRole: string;
  isDark?: boolean;
}

export const CustomerCommunicationPanel: React.FC<CustomerCommunicationPanelProps> = ({
  booking,
  actorName,
  actorRole,
  isDark = false,
}) => {
  const { t } = useTranslation();
  const {
    businessProfile,
    paymentMethods,
    customers,
    recordCommunicationLog,
    pushToast,
  } = useAura();

  const [copiedId, setCopiedId] = useState<'bank' | 'summary' | null>(null);

  const customer = useMemo(
    () => customers.find((c) => c.id === booking.customerId),
    [customers, booking.customerId]
  );

  const formattedInstructions = useMemo(
    () => formatActivePaymentInstructions(paymentMethods),
    [paymentMethods]
  );

  const quickSummary = useMemo(() => {
    const firstName =
      booking.customerFirstName ||
      booking.customerName.replace(/\s*\(Sample\)|\s*\(Demo\)/gi, '').trim();
    const serviceLabel = t(`services.items.${booking.serviceId}.name`, booking.serviceName);
    const mapsUrl = businessProfile.googleMapsUrl || OFFICIAL_MAPS_URL;
    return [
      `Hello ${firstName}, Bab's Dreams Spa update:`,
      `Ref: ${booking.reference}`,
      `Service: ${serviceLabel}`,
      `When: ${booking.date} · ${booking.startTime}–${booking.endTime}`,
      booking.vipTierLabel && booking.vipDiscountPercent
        ? `VIP Perk: ${booking.vipTierLabel} (${booking.vipDiscountPercent}% off)`
        : null,
      `Total: ${booking.priceLabel}`,
      `Location: ${mapsUrl}`,
    ]
      .filter(Boolean)
      .join('\n');
  }, [booking, businessProfile.googleMapsUrl, t]);

  const hasValidGuestPhone = isRealConfiguredPhone(booking.customerPhone);
  const whatsappUrl = buildWhatsAppClickToChatUrl(booking.customerPhone, quickSummary);
  const telegramUrl =
    buildTelegramContactUrl(customer?.telegramHandle) ||
    buildTelegramContactUrl(businessProfile.telegramHandle);

  const copyText = async (
    text: string,
    kind: 'bank' | 'summary',
    channel: CommunicationChannel
  ) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedId(kind);
    window.setTimeout(() => setCopiedId((prev) => (prev === kind ? null : prev)), 2000);
    recordCommunicationLog({
      bookingId: booking.id,
      channel,
      templateKey: 'custom',
      messagePreview: text.slice(0, 180),
      recordedBy: actorName,
      recordedByRole: actorRole,
      deliveryNote: kind === 'bank' ? 'Copied bank details.' : 'Copied booking summary.',
    });
    pushToast(
      kind === 'bank' ? 'Bank details copied' : 'Booking summary copied',
      'Paste directly into WhatsApp, SMS, or Telegram.',
      'success'
    );
  };

  const handleOpenWhatsApp = () => {
    if (!whatsappUrl) return;
    recordCommunicationLog({
      bookingId: booking.id,
      channel: 'whatsapp',
      templateKey: 'custom',
      messagePreview: quickSummary.slice(0, 180),
      recordedBy: actorName,
      recordedByRole: actorRole,
      deliveryNote: 'Opened WhatsApp chat directly.',
    });
  };

  const cardClass = isDark
    ? 'rounded-2xl border border-white/10 bg-[#18241c] p-4 space-y-3'
    : 'rounded-2xl border border-[#E8E5DA] bg-white p-4 space-y-3';
  const headingText = isDark ? 'text-[#F1F5F1]' : 'text-[#203D2A]';
  const subtleBtn = isDark
    ? 'border-white/12 bg-white/5 text-[#E8EFE9] hover:bg-white/10'
    : 'border-[#E8E5DA] bg-[#F5F1E7] text-[#203D2A] hover:bg-[#EAE5D8]';

  return (
    <div className={cardClass}>
      <div className="flex items-center gap-2">
        <MessageSquare className="h-4 w-4 text-[#65A84F]" />
        <h3 className={`text-xs font-semibold uppercase tracking-wider ${headingText}`}>
          Contact Guest
        </h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {hasValidGuestPhone ? (
          <a
            href={`tel:${booking.customerPhone.replace(/\s+/g, '')}`}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${subtleBtn}`}
          >
            <Phone className="h-3.5 w-3.5 text-[#315B36]" />
            Call Guest
          </a>
        ) : (
          <button
            type="button"
            disabled
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium opacity-55 cursor-not-allowed ${subtleBtn}`}
          >
            <Phone className="h-3.5 w-3.5" />
            No phone
          </button>
        )}

        {whatsappUrl ? (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleOpenWhatsApp}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#25A244] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#1E8A39] transition-colors"
          >
            <WhatsAppIcon className="h-3.5 w-3.5" />
            WhatsApp
            <ExternalLink className="h-3 w-3 opacity-80" />
          </a>
        ) : (
          <button
            type="button"
            disabled
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium opacity-55 cursor-not-allowed ${subtleBtn}`}
          >
            <WhatsAppIcon className="h-3.5 w-3.5" />
            WhatsApp unavailable
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void copyText(formattedInstructions, 'bank', 'whatsapp')}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${subtleBtn}`}
        >
          {copiedId === 'bank' ? (
            <Check className="h-3 w-3 text-[#65A84F]" />
          ) : (
            <Copy className="h-3 w-3" />
          )}
          {copiedId === 'bank' ? 'Copied!' : 'Copy Bank Details'}
        </button>

        <button
          type="button"
          onClick={() => void copyText(quickSummary, 'summary', 'telephone')}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${subtleBtn}`}
        >
          {copiedId === 'summary' ? (
            <Check className="h-3 w-3 text-[#65A84F]" />
          ) : (
            <Copy className="h-3 w-3" />
          )}
          {copiedId === 'summary' ? 'Copied!' : 'Copy Summary'}
        </button>

        {telegramUrl && (
          <a
            href={telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => void copyText(quickSummary, 'summary', 'telegram')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#229ED9]/35 bg-[#229ED9]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#1877A6] hover:bg-[#229ED9]/18 transition-colors"
          >
            <TelegramIcon className="h-3 w-3" />
            Telegram
          </a>
        )}
      </div>
    </div>
  );
};
