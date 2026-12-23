export type ProductStatus = 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED';

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAYMENT_PENDING_VERIFICATION'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'READY_FOR_COLLECTION'
  | 'OUT_FOR_DELIVERY'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REFUND_PENDING'
  | 'REFUNDED';

export type OrderPaymentStatus =
  | 'UNPAID'
  | 'PENDING'
  | 'PENDING_VERIFICATION'
  | 'PAID'
  | 'FAILED'
  | 'REFUND_PENDING'
  | 'REFUNDED';

export type FulfillmentStatus =
  | 'UNFULFILLED'
  | 'PREPARING'
  | 'READY_FOR_COLLECTION'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'COLLECTED'
  | 'CANCELLED';

export type DeliveryMethod = 'COLLECTION' | 'DELIVERY';

export type InventoryMovementType =
  | 'INITIAL_STOCK'
  | 'RESTOCK'
  | 'SALE_RESERVATION'
  | 'SALE_DEDUCTION'
  | 'RESERVATION_RELEASE'
  | 'CANCELLATION_RETURN'
  | 'MANUAL_ADJUSTMENT'
  | 'DAMAGED_OR_LOSS'
  | 'RETURN';

export interface ProductVariant {
  id: string;
  label: string;
  sku: string;
  priceETB: number | null;
  compareAtPriceETB?: number | null;
  stockQuantity: number | null;
  sizeOrVolume?: string;
  active: boolean;
}

export interface CosmeticInformation {
  netWeightOrVolume?: string;
  ingredients?: string;
  skinTypeSuitability?: string;
  usageInstructions?: string;
  benefits?: string;
  precautions?: string;
  manufacturerInfo?: string;
  batchOrExpiry?: string;
  attributes?: Record<string, string>;
}

export interface ProductImage {
  url: string;
  storagePath: string;
  alt: string;
  isPrimary?: boolean;
}

export interface ProductRecord {
  id: string;
  name: string;
  slug: string;
  shortDescription: string;
  description: string;
  categoryId: string;
  sku: string;
  images: ProductImage[];
  priceETB: number | null;
  compareAtPriceETB: number | null;
  status: ProductStatus;
  active: boolean;
  trackInventory: boolean;
  stockQuantity: number | null;
  reservedQuantity: number;
  lowStockThreshold: number | null;
  variants: ProductVariant[];
  cosmeticInformation: CosmeticInformation;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  updatedBy?: string;
  publishedAt?: string | null;
}

export interface ProductCategoryRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  image?: string | null;
  imageStoragePath?: string | null;
  displayOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  productId: string;
  variantId?: string | null;
  quantity: number;
  // Snapshot at add time solely for showing change warnings before checkout
  addedPriceETB: number | null;
  addedName: string;
  addedImage?: string;
  addedVariantLabel?: string;
  addedAt: string;
}

export interface CartRecord {
  customerUid: string;
  items: CartItem[];
  updatedAt: string;
}

export interface OrderItemSnapshot {
  productId: string;
  variantId?: string | null;
  name: string;
  sku: string;
  variantLabel?: string | null;
  image?: string | null;
  unitPriceETB: number;
  quantity: number;
  lineTotalETB: number;
}

export interface OrderTimelineEntry {
  status: string;
  note: string;
  actorRole: string;
  timestamp: string;
}

export interface DeliveryAddressSnapshot {
  city: string;
  subCity?: string;
  areaOrStreet: string;
  landmark?: string;
  recipientPhone?: string;
}

export interface OrderCustomerSnapshot {
  uid: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  phoneVerified: boolean;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  customerUid: string;
  customerSnapshot: OrderCustomerSnapshot;
  itemsSnapshot: OrderItemSnapshot[];
  subtotalETB: number;
  deliveryFeeETB: number;
  discountETB: number;
  totalETB: number;
  deliveryMethod: DeliveryMethod;
  deliveryAddressSnapshot: DeliveryAddressSnapshot | null;
  collectionLocationSnapshot?: string | null;
  paymentMethodPreference: 'CHAPA' | 'TELEBIRR' | 'CASH_ON_COLLECTION' | 'PENDING_SELECTION';
  providerReference?: string | null;
  customerNotes?: string;
  internalNotes?: string;
  orderStatus: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  statusTimeline: OrderTimelineEntry[];
  idempotencyKey: string;
  reservationExpiresAt?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryMovementRecord {
  id: string;
  productId: string;
  productName?: string;
  variantId?: string | null;
  movementType: InventoryMovementType;
  quantity: number;
  previousQuantity: number;
  resultingQuantity: number;
  reason: string;
  referenceType: 'ORDER' | 'ADMIN' | 'SYSTEM';
  referenceId: string;
  actorUid: string;
  createdAt: string;
}

export interface ShopSettingsRecord {
  shopEnabled: boolean;
  currency: 'ETB';
  deliveryEnabled: boolean;
  collectionEnabled: boolean;
  deliveryFeeETB: number | null;
  minimumOrderETB: number | null;
  collectionLocation: string;
  cashOnCollectionEnabled: boolean;
  reservationExpiryMinutes: number;
  checkoutPolicy: string;
  inventoryPolicy: 'RESERVE_THEN_DEDUCT' | 'DEDUCT_ON_ORDER';
  customerPurchasePolicy: string;
  updatedAt: string;
}

export const DEFAULT_SHOP_SETTINGS: ShopSettingsRecord = {
  shopEnabled: true,
  currency: 'ETB',
  deliveryEnabled: false,
  collectionEnabled: true,
  deliveryFeeETB: null,
  minimumOrderETB: null,
  collectionLocation: '',
  cashOnCollectionEnabled: false,
  reservationExpiryMinutes: 30,
  checkoutPolicy: '',
  inventoryPolicy: 'DEDUCT_ON_ORDER',
  customerPurchasePolicy: '',
  updatedAt: '',
};
