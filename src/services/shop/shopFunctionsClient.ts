import { httpsCallable } from 'firebase/functions';
import { functionsClient } from '@/src/services/firebase/config';
import type {
  DeliveryAddressSnapshot,
  DeliveryMethod,
  FulfillmentStatus,
  InventoryMovementType,
  OrderPaymentStatus,
  OrderStatus,
  ProductCategoryRecord,
  ProductRecord,
} from './types';

/**
 * Typed client bindings for privileged Phase 2.02 Shop Cloud Functions (Blaze plan).
 * Never fakes order creation, payment confirmation, or stock adjustments when undeployed.
 */

export interface CreateOrderPayload {
  idempotencyKey: string;
  items: Array<{
    productId: string;
    variantId?: string | null;
    quantity: number;
  }>;
  customer: {
    fullName: string;
    email: string;
    phoneNumber: string;
  };
  deliveryMethod: DeliveryMethod;
  deliveryAddress?: DeliveryAddressSnapshot | null;
  paymentMethodPreference: 'CHAPA' | 'TELEBIRR' | 'CASH_ON_COLLECTION' | 'PENDING_SELECTION';
  customerNotes?: string;
}

export interface CreateOrderResponse {
  ok: boolean;
  orderId: string;
  orderNumber: string;
  subtotalETB: number;
  deliveryFeeETB: number;
  totalETB: number;
  orderStatus: OrderStatus;
  paymentStatus: OrderPaymentStatus;
}

export function callCreateOrder(payload: CreateOrderPayload) {
  if (!functionsClient) throw new Error('Firebase Functions is not initialized.');
  return httpsCallable<CreateOrderPayload, CreateOrderResponse>(
    functionsClient,
    'createOrder'
  )(payload);
}

export function callCancelOrder(orderId: string, reason: string) {
  if (!functionsClient) throw new Error('Firebase Functions is not initialized.');
  return httpsCallable<{ orderId: string; reason: string }, { ok: boolean; orderStatus: OrderStatus }>(
    functionsClient,
    'cancelOrder'
  )({ orderId, reason });
}

export function callUpdateOrderFulfillment(payload: {
  orderId: string;
  orderStatus?: OrderStatus;
  fulfillmentStatus?: FulfillmentStatus;
  internalNotes?: string;
  note?: string;
}) {
  if (!functionsClient) throw new Error('Firebase Functions is not initialized.');
  return httpsCallable<typeof payload, { ok: boolean }>(
    functionsClient,
    'updateOrderFulfillment'
  )(payload);
}

export function callAdjustInventory(payload: {
  productId: string;
  variantId?: string | null;
  movementType: InventoryMovementType;
  quantityDelta: number;
  reason: string;
}) {
  if (!functionsClient) throw new Error('Firebase Functions is not initialized.');
  return httpsCallable<
    typeof payload,
    { ok: boolean; previousQuantity: number; resultingQuantity: number }
  >(functionsClient, 'adjustInventory')(payload);
}

export function callPublishProduct(productId: string) {
  if (!functionsClient) throw new Error('Firebase Functions is not initialized.');
  return httpsCallable<{ productId: string }, { ok: boolean; status: string }>(
    functionsClient,
    'publishProduct'
  )({ productId });
}

export function callUpdateProduct(payload: {
  productId: string;
  patch: Partial<Omit<ProductRecord, 'id' | 'createdAt' | 'updatedAt'>>;
}) {
  if (!functionsClient) throw new Error('Firebase Functions is not initialized.');
  return httpsCallable<typeof payload, { ok: boolean; productId: string }>(
    functionsClient,
    'updateProduct'
  )(payload);
}

export function callManageProductCategory(payload: {
  action: 'create' | 'update' | 'toggle';
  categoryId?: string;
  category?: Partial<Omit<ProductCategoryRecord, 'id' | 'createdAt' | 'updatedAt'>>;
}) {
  if (!functionsClient) throw new Error('Firebase Functions is not initialized.');
  return httpsCallable<typeof payload, { ok: boolean; categoryId: string }>(
    functionsClient,
    'manageProductCategory'
  )(payload);
}

export function callReleaseExpiredInventoryReservations() {
  if (!functionsClient) throw new Error('Firebase Functions is not initialized.');
  return httpsCallable<Record<string, never>, { ok: boolean; releasedOrders: number }>(
    functionsClient,
    'releaseExpiredInventoryReservations'
  )({});
}
