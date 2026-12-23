import type {
  CartItem,
  OrderRecord,
  OrderStatus,
  ProductRecord,
  ShopSettingsRecord,
} from './types';

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ['PAYMENT_PENDING_VERIFICATION', 'CONFIRMED', 'CANCELLED'],
  PAYMENT_PENDING_VERIFICATION: ['CONFIRMED', 'CANCELLED', 'REFUND_PENDING'],
  CONFIRMED: ['PROCESSING', 'READY_FOR_COLLECTION', 'OUT_FOR_DELIVERY', 'CANCELLED', 'REFUND_PENDING'],
  PROCESSING: ['READY_FOR_COLLECTION', 'OUT_FOR_DELIVERY', 'COMPLETED', 'CANCELLED', 'REFUND_PENDING'],
  READY_FOR_COLLECTION: ['COMPLETED', 'CANCELLED', 'REFUND_PENDING'],
  OUT_FOR_DELIVERY: ['COMPLETED', 'CANCELLED', 'REFUND_PENDING'],
  COMPLETED: ['REFUND_PENDING'],
  CANCELLED: ['REFUND_PENDING', 'REFUNDED'],
  REFUND_PENDING: ['REFUNDED'],
  REFUNDED: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return ALLOWED_ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return status === 'COMPLETED' || status === 'CANCELLED' || status === 'REFUNDED';
}

export function slugifyProductText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

export function formatEtbPrice(amount: number | null | undefined, fallback = 'Price to be confirmed'): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
    return fallback;
  }
  return `ETB ${amount.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getAvailableStock(
  product: Pick<ProductRecord, 'trackInventory' | 'stockQuantity' | 'reservedQuantity' | 'variants'>,
  variantId?: string | null
): number | null {
  if (!product.trackInventory) return null; // untracked -> unlimited until configured
  if (variantId) {
    const variant = product.variants.find((v) => v.id === variantId);
    if (!variant) return 0;
    if (typeof variant.stockQuantity !== 'number') return null;
    return Math.max(0, variant.stockQuantity);
  }
  if (typeof product.stockQuantity !== 'number') return null;
  return Math.max(0, product.stockQuantity - (product.reservedQuantity ?? 0));
}

export function getUnitPriceETB(
  product: Pick<ProductRecord, 'priceETB' | 'variants'>,
  variantId?: string | null
): number | null {
  if (variantId) {
    const variant = product.variants.find((v) => v.id === variantId);
    if (variant && typeof variant.priceETB === 'number') return variant.priceETB;
  }
  return typeof product.priceETB === 'number' ? product.priceETB : null;
}

export type StockHealth = 'UNTRACKED' | 'OUT_OF_STOCK' | 'LOW_STOCK' | 'IN_STOCK';

export function getStockHealth(
  product: Pick<ProductRecord, 'trackInventory' | 'stockQuantity' | 'reservedQuantity' | 'lowStockThreshold' | 'variants'>,
  variantId?: string | null
): StockHealth {
  const available = getAvailableStock(product, variantId);
  if (available === null) return 'UNTRACKED';
  if (available <= 0) return 'OUT_OF_STOCK';
  const threshold = typeof product.lowStockThreshold === 'number' ? product.lowStockThreshold : 5;
  if (available <= threshold) return 'LOW_STOCK';
  return 'IN_STOCK';
}

export interface CartRevalidationIssue {
  productId: string;
  variantId?: string | null;
  code: 'UNAVAILABLE' | 'PRICE_CHANGED' | 'OUT_OF_STOCK' | 'QTY_EXCEEDS_STOCK' | 'PRICE_UNCONFIRMED';
  message: string;
  latestPriceETB?: number | null;
  availableStock?: number | null;
}

export function revalidateCartItems(
  items: CartItem[],
  productsById: Map<string, ProductRecord>
): { issues: CartRevalidationIssue[]; subtotalETB: number; hasPriceUnconfirmed: boolean } {
  const issues: CartRevalidationIssue[] = [];
  let subtotalETB = 0;
  let hasPriceUnconfirmed = false;

  for (const item of items) {
    const product = productsById.get(item.productId);
    if (!product || product.status !== 'PUBLISHED' || !product.active) {
      issues.push({
        productId: item.productId,
        variantId: item.variantId,
        code: 'UNAVAILABLE',
        message: `${item.addedName} is no longer available for purchase.`,
      });
      continue;
    }

    const latestPrice = getUnitPriceETB(product, item.variantId);
    if (latestPrice === null) {
      hasPriceUnconfirmed = true;
      issues.push({
        productId: item.productId,
        variantId: item.variantId,
        code: 'PRICE_UNCONFIRMED',
        message: `${product.name} does not yet have a confirmed price in ETB.`,
        latestPriceETB: null,
      });
    } else {
      subtotalETB += latestPrice * item.quantity;
      if (item.addedPriceETB !== null && item.addedPriceETB !== latestPrice) {
        issues.push({
          productId: item.productId,
          variantId: item.variantId,
          code: 'PRICE_CHANGED',
          message: `Price updated for ${product.name}: ${formatEtbPrice(item.addedPriceETB)} → ${formatEtbPrice(latestPrice)}.`,
          latestPriceETB: latestPrice,
        });
      }
    }

    const available = getAvailableStock(product, item.variantId);
    if (available !== null) {
      if (available <= 0) {
        issues.push({
          productId: item.productId,
          variantId: item.variantId,
          code: 'OUT_OF_STOCK',
          message: `${product.name} is currently out of stock.`,
          availableStock: 0,
        });
      } else if (item.quantity > available) {
        issues.push({
          productId: item.productId,
          variantId: item.variantId,
          code: 'QTY_EXCEEDS_STOCK',
          message: `Only ${available} unit(s) of ${product.name} currently available.`,
          availableStock: available,
        });
      }
    }
  }

  return { issues, subtotalETB, hasPriceUnconfirmed };
}

export function calculateDeliveryFeeETB(
  method: 'COLLECTION' | 'DELIVERY',
  settings: Pick<ShopSettingsRecord, 'deliveryEnabled' | 'deliveryFeeETB'>
): number | null {
  if (method === 'COLLECTION') return 0;
  if (!settings.deliveryEnabled) return null;
  if (typeof settings.deliveryFeeETB !== 'number' || settings.deliveryFeeETB < 0) return null;
  return settings.deliveryFeeETB;
}

export function computeShopReportMetrics(orders: OrderRecord[], products: ProductRecord[]) {
  let grossOrderValueETB = 0;
  let verifiedCollectedRevenueETB = 0;
  const statusBreakdown: Record<string, number> = {};
  const productUnits = new Map<string, { productId: string; name: string; units: number; revenueETB: number }>();

  for (const order of orders) {
    statusBreakdown[order.orderStatus] = (statusBreakdown[order.orderStatus] ?? 0) + 1;
    if (order.orderStatus !== 'CANCELLED' && order.orderStatus !== 'REFUNDED') {
      grossOrderValueETB += order.totalETB;
    }
    // Never count pending orders as revenue — strictly PAID orders only!
    if (order.paymentStatus === 'PAID') {
      verifiedCollectedRevenueETB += order.totalETB;
    }
    if (order.orderStatus !== 'CANCELLED' && order.orderStatus !== 'REFUNDED') {
      for (const item of order.itemsSnapshot) {
        const cur = productUnits.get(item.productId) ?? {
          productId: item.productId,
          name: item.name,
          units: 0,
          revenueETB: 0,
        };
        cur.units += item.quantity;
        if (order.paymentStatus === 'PAID') {
          cur.revenueETB += item.lineTotalETB;
        }
        productUnits.set(item.productId, cur);
      }
    }
  }

  const lowStockProducts = products.filter((p) => {
    const h = getStockHealth(p);
    return h === 'LOW_STOCK' || h === 'OUT_OF_STOCK';
  });

  const bestSellingProducts = Array.from(productUnits.values())
    .sort((a, b) => b.units - a.units)
    .slice(0, 10);

  return {
    totalOrders: orders.length,
    grossOrderValueETB,
    verifiedCollectedRevenueETB,
    statusBreakdown,
    lowStockProducts,
    bestSellingProducts,
  };
}
