import React from 'react';
import { useTranslation } from 'react-i18next';
import type { BookingStatus, PaymentStatus } from '@/src/types';

const BOOKING_STYLES: Record<BookingStatus, string> = {
  Draft: 'bg-[#E8E5DA]/75 text-[#4E534C] border-[#D8D4C7]',
  'Awaiting Deposit': 'bg-[#D5AA55]/18 text-[#74551B] border-[#D5AA55]/45',
  Confirmed: 'bg-[#65A84F]/14 text-[#203D2A] border-[#65A84F]/35',
  'Checked In': 'bg-[#315B36]/14 text-[#203D2A] border-[#315B36]/30',
  'In Service': 'bg-[#315B36] text-[#F5F1E7] border-[#203D2A]',
  Completed: 'bg-[#65A84F]/20 text-[#203D2A] border-[#65A84F]/40',
  Cancelled: 'bg-[#F5E8E8] text-[#7D2A2A] border-[#E3C6C6]',
  'No-show': 'bg-[#EFECE3] text-[#605950] border-[#D6CFC0]',
  Expired: 'bg-[#EAE8E1] text-[#6B6D67] border-[#D2CFC5]',
};

const PAYMENT_STYLES: Record<PaymentStatus, string> = {
  'Not Started': 'bg-[#ECE9E1] text-[#5C615B] border-[#D7D4C9]',
  Initiated: 'bg-[#D5AA55]/14 text-[#73541C] border-[#D5AA55]/35',
  Pending: 'bg-[#D5AA55]/22 text-[#6F5019] border-[#D5AA55]/48',
  'Partially Paid': 'bg-[#65A84F]/12 text-[#203D2A] border-[#65A84F]/30',
  Paid: 'bg-[#65A84F]/20 text-[#203D2A] border-[#65A84F]/42',
  Failed: 'bg-[#F5E8E8] text-[#7D2A2A] border-[#E3C6C6]',
  Refunded: 'bg-[#EDE7DB] text-[#5F452B] border-[#D3C3AB]',
  'Partially Refunded': 'bg-[#F3ECE0] text-[#70502D] border-[#DFCFAF]',
  'Reconciliation Required': 'bg-[#F6EBE0] text-[#8B4316] border-[#E2C2A4]',
};

export const BookingStatusBadge: React.FC<{ status: BookingStatus; className?: string }> = ({
  status,
  className = '',
}) => {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-medium tracking-wide whitespace-nowrap shrink-0 ${BOOKING_STYLES[status]} ${className}`}
    >
      {t(`statuses.${status}`, status)}
    </span>
  );
};

export const PaymentStatusBadge: React.FC<{ status: PaymentStatus; className?: string }> = ({
  status,
  className = '',
}) => {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-medium tracking-wide whitespace-nowrap shrink-0 ${PAYMENT_STYLES[status]} ${className}`}
    >
      {t(`statuses.${status}`, status)}
    </span>
  );
};
