import React from 'react';
import { useTranslation } from 'react-i18next';
import type {
  FulfillmentStatus,
  OrderPaymentStatus,
  OrderStatus,
  ProductStatus,
} from '@/src/services/shop/types';
import type { StockHealth } from '@/src/services/shop/shopValidation';

const PRODUCT_STATUS_STYLES: Record<ProductStatus, string> = {
  DRAFT: 'bg-[#ECE9E1] text-[#5C615B] border-[#D7D4C9]',
  PUBLISHED: 'bg-[#65A84F]/16 text-[#203D2A] border-[#65A84F]/38',
  UNPUBLISHED: 'bg-[#D5AA55]/18 text-[#74551B] border-[#D5AA55]/45',
  ARCHIVED: 'bg-[#F5E8E8] text-[#7D2A2A] border-[#E3C6C6]',
};

const STOCK_STYLES: Record<StockHealth, string> = {
  IN_STOCK: 'bg-[#65A84F]/15 text-[#203D2A] border-[#65A84F]/35',
  LOW_STOCK: 'bg-[#D5AA55]/20 text-[#6F5019] border-[#D5AA55]/48',
  OUT_OF_STOCK: 'bg-[#F5E8E8] text-[#7D2A2A] border-[#E3C6C6]',
  UNTRACKED: 'bg-[#ECE9E1] text-[#5C615B] border-[#D7D4C9]',
};

const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'bg-[#D5AA55]/20 text-[#6F5019] border-[#D5AA55]/45',
  PAYMENT_PENDING_VERIFICATION: 'bg-[#D5AA55]/25 text-[#6F5019] border-[#D5AA55]/55',
  CONFIRMED: 'bg-[#65A84F]/16 text-[#203D2A] border-[#65A84F]/38',
  PROCESSING: 'bg-[#315B36]/14 text-[#203D2A] border-[#315B36]/30',
  READY_FOR_COLLECTION: 'bg-[#65A84F]/22 text-[#203D2A] border-[#65A84F]/45',
  OUT_FOR_DELIVERY: 'bg-[#315B36] text-[#F5F1E7] border-[#203D2A]',
  COMPLETED: 'bg-[#65A84F]/22 text-[#203D2A] border-[#65A84F]/45',
  CANCELLED: 'bg-[#F5E8E8] text-[#7D2A2A] border-[#E3C6C6]',
  REFUND_PENDING: 'bg-[#F3ECE0] text-[#70502D] border-[#DFCFAF]',
  REFUNDED: 'bg-[#EDE7DB] text-[#5F452B] border-[#D3C3AB]',
};

const PAYMENT_STATUS_STYLES: Record<OrderPaymentStatus, string> = {
  UNPAID: 'bg-[#ECE9E1] text-[#5C615B] border-[#D7D4C9]',
  PENDING: 'bg-[#D5AA55]/20 text-[#6F5019] border-[#D5AA55]/45',
  PENDING_VERIFICATION: 'bg-[#D5AA55]/26 text-[#6F5019] border-[#D5AA55]/55',
  PAID: 'bg-[#65A84F]/20 text-[#203D2A] border-[#65A84F]/42',
  FAILED: 'bg-[#F5E8E8] text-[#7D2A2A] border-[#E3C6C6]',
  REFUND_PENDING: 'bg-[#F3ECE0] text-[#70502D] border-[#DFCFAF]',
  REFUNDED: 'bg-[#EDE7DB] text-[#5F452B] border-[#D3C3AB]',
};

const FULFILLMENT_STYLES: Record<FulfillmentStatus, string> = {
  UNFULFILLED: 'bg-[#ECE9E1] text-[#5C615B] border-[#D7D4C9]',
  PREPARING: 'bg-[#315B36]/14 text-[#203D2A] border-[#315B36]/30',
  READY_FOR_COLLECTION: 'bg-[#65A84F]/20 text-[#203D2A] border-[#65A84F]/42',
  OUT_FOR_DELIVERY: 'bg-[#315B36] text-[#F5F1E7] border-[#203D2A]',
  DELIVERED: 'bg-[#65A84F]/22 text-[#203D2A] border-[#65A84F]/45',
  COLLECTED: 'bg-[#65A84F]/22 text-[#203D2A] border-[#65A84F]/45',
  CANCELLED: 'bg-[#F5E8E8] text-[#7D2A2A] border-[#E3C6C6]',
};

export const ProductStatusBadge: React.FC<{ status: ProductStatus }> = ({ status }) => {
  const { t } = useTranslation();
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${PRODUCT_STATUS_STYLES[status]}`}>
      {t(`shop.productStatus.${status}`, status)}
    </span>
  );
};

export const StockStatusBadge: React.FC<{ health: StockHealth; available?: number | null }> = ({
  health,
  available,
}) => {
  const { t } = useTranslation();
  const label =
    health === 'OUT_OF_STOCK'
      ? t('shop.outOfStock')
      : health === 'LOW_STOCK'
      ? t('shop.lowStockCount', { count: available ?? 0 })
      : health === 'IN_STOCK'
      ? t('shop.inStock')
      : t('shop.availabilityUnset');
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${STOCK_STYLES[health]}`}>
      {label}
    </span>
  );
};

export const OrderStatusBadge: React.FC<{ status: OrderStatus }> = ({ status }) => {
  const { t } = useTranslation();
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${ORDER_STATUS_STYLES[status]}`}>
      {t(`shop.orderStatus.${status}`, status.replace(/_/g, ' '))}
    </span>
  );
};

export const OrderPaymentStatusBadge: React.FC<{ status: OrderPaymentStatus }> = ({ status }) => {
  const { t } = useTranslation();
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${PAYMENT_STATUS_STYLES[status]}`}>
      {t(`shop.paymentStatus.${status}`, status.replace(/_/g, ' '))}
    </span>
  );
};

export const FulfillmentStatusBadge: React.FC<{ status: FulfillmentStatus }> = ({ status }) => {
  const { t } = useTranslation();
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${FULFILLMENT_STYLES[status]}`}>
      {t(`shop.fulfillmentStatus.${status}`, status.replace(/_/g, ' '))}
    </span>
  );
};
