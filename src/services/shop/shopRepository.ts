import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '@/src/services/firebase/config';
import { handleFirestoreError, OperationType } from '@/src/services/firebase/errorHandler';
import { COLLECTIONS } from '@/src/services/firestore/collections';
import { formatAddisDateTime24 } from '@/src/utils/timeFormat';
import {
  DEFAULT_SHOP_SETTINGS,
  type CartItem,
  type InventoryMovementRecord,
  type OrderRecord,
  type ProductCategoryRecord,
  type ProductRecord,
  type ProductStatus,
  type ShopSettingsRecord,
} from './types';
import { slugifyProductText } from './shopValidation';

function isSafeHttpUrl(raw: unknown): boolean {
  return typeof raw === 'string' && /^https?:\/\//i.test(raw.trim());
}

function toProductRecord(id: string, data: Record<string, unknown>): ProductRecord {
  const images = Array.isArray(data.images)
    ? data.images
        .filter((img): img is Record<string, unknown> => Boolean(img && typeof img === 'object'))
        .filter((img) => isSafeHttpUrl(img.url))
        .map((img) => ({
          url: String(img.url),
          storagePath: String(img.storagePath ?? ''),
          alt: String(img.alt ?? data.name ?? ''),
          isPrimary: Boolean(img.isPrimary),
        }))
    : [];

  return {
    id,
    name: String(data.name ?? ''),
    slug: String(data.slug ?? id),
    shortDescription: String(data.shortDescription ?? ''),
    description: String(data.description ?? ''),
    categoryId: String(data.categoryId ?? ''),
    sku: String(data.sku ?? ''),
    images,
    priceETB: typeof data.priceETB === 'number' ? data.priceETB : null,
    compareAtPriceETB: typeof data.compareAtPriceETB === 'number' ? data.compareAtPriceETB : null,
    status: (data.status as ProductStatus) ?? 'DRAFT',
    active: Boolean(data.active),
    trackInventory: data.trackInventory !== false,
    stockQuantity: typeof data.stockQuantity === 'number' ? data.stockQuantity : null,
    reservedQuantity: typeof data.reservedQuantity === 'number' ? data.reservedQuantity : 0,
    lowStockThreshold: typeof data.lowStockThreshold === 'number' ? data.lowStockThreshold : null,
    variants: Array.isArray(data.variants) ? (data.variants as ProductRecord['variants']) : [],
    cosmeticInformation:
      data.cosmeticInformation && typeof data.cosmeticInformation === 'object'
        ? (data.cosmeticInformation as ProductRecord['cosmeticInformation'])
        : {},
    createdAt: formatAddisDateTime24(data.createdAt as { toDate: () => Date } | string | null),
    updatedAt: formatAddisDateTime24(data.updatedAt as { toDate: () => Date } | string | null),
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : undefined,
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
    publishedAt: data.publishedAt
      ? formatAddisDateTime24(data.publishedAt as { toDate: () => Date } | string | null)
      : null,
  };
}

function toCategoryRecord(id: string, data: Record<string, unknown>): ProductCategoryRecord {
  return {
    id,
    name: String(data.name ?? ''),
    slug: String(data.slug ?? id),
    description: String(data.description ?? ''),
    image: isSafeHttpUrl(data.image) ? String(data.image) : null,
    imageStoragePath: typeof data.imageStoragePath === 'string' ? data.imageStoragePath : null,
    displayOrder: typeof data.displayOrder === 'number' ? data.displayOrder : 0,
    active: Boolean(data.active),
    createdAt: formatAddisDateTime24(data.createdAt as { toDate: () => Date } | string | null),
    updatedAt: formatAddisDateTime24(data.updatedAt as { toDate: () => Date } | string | null),
  };
}

function toOrderRecord(id: string, data: Record<string, unknown>): OrderRecord {
  const timelineRaw = Array.isArray(data.statusTimeline) ? data.statusTimeline : [];
  return {
    id,
    orderNumber: String(data.orderNumber ?? id),
    customerUid: String(data.customerUid ?? ''),
    customerSnapshot: (data.customerSnapshot as OrderRecord['customerSnapshot']) ?? {
      uid: '',
      fullName: '',
      email: '',
      phoneNumber: '',
      phoneVerified: false,
    },
    itemsSnapshot: Array.isArray(data.itemsSnapshot)
      ? (data.itemsSnapshot as OrderRecord['itemsSnapshot'])
      : [],
    subtotalETB: typeof data.subtotalETB === 'number' ? data.subtotalETB : 0,
    deliveryFeeETB: typeof data.deliveryFeeETB === 'number' ? data.deliveryFeeETB : 0,
    discountETB: typeof data.discountETB === 'number' ? data.discountETB : 0,
    totalETB: typeof data.totalETB === 'number' ? data.totalETB : 0,
    deliveryMethod: (data.deliveryMethod as OrderRecord['deliveryMethod']) ?? 'COLLECTION',
    deliveryAddressSnapshot:
      (data.deliveryAddressSnapshot as OrderRecord['deliveryAddressSnapshot']) ?? null,
    collectionLocationSnapshot:
      typeof data.collectionLocationSnapshot === 'string' ? data.collectionLocationSnapshot : null,
    paymentMethodPreference:
      (data.paymentMethodPreference as OrderRecord['paymentMethodPreference']) ??
      'PENDING_SELECTION',
    providerReference: typeof data.providerReference === 'string' ? data.providerReference : null,
    customerNotes: typeof data.customerNotes === 'string' ? data.customerNotes : undefined,
    internalNotes: typeof data.internalNotes === 'string' ? data.internalNotes : undefined,
    orderStatus: (data.orderStatus as OrderRecord['orderStatus']) ?? 'PENDING_PAYMENT',
    paymentStatus: (data.paymentStatus as OrderRecord['paymentStatus']) ?? 'UNPAID',
    fulfillmentStatus: (data.fulfillmentStatus as OrderRecord['fulfillmentStatus']) ?? 'UNFULFILLED',
    statusTimeline: timelineRaw
      .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
      .map((t) => ({
        status: String(t.status ?? ''),
        note: String(t.note ?? ''),
        actorRole: String(t.actorRole ?? 'SYSTEM'),
        timestamp: formatAddisDateTime24(t.timestamp as { toDate: () => Date } | string | null),
      })),
    idempotencyKey: String(data.idempotencyKey ?? ''),
    reservationExpiresAt: data.reservationExpiresAt
      ? formatAddisDateTime24(data.reservationExpiresAt as { toDate: () => Date } | string | null)
      : null,
    createdBy: String(data.createdBy ?? ''),
    createdAt: formatAddisDateTime24(data.createdAt as { toDate: () => Date } | string | null),
    updatedAt: formatAddisDateTime24(data.updatedAt as { toDate: () => Date } | string | null),
  };
}

function toMovementRecord(id: string, data: Record<string, unknown>): InventoryMovementRecord {
  return {
    id,
    productId: String(data.productId ?? ''),
    productName: typeof data.productName === 'string' ? data.productName : undefined,
    variantId: typeof data.variantId === 'string' ? data.variantId : null,
    movementType: (data.movementType as InventoryMovementRecord['movementType']) ?? 'MANUAL_ADJUSTMENT',
    quantity: typeof data.quantity === 'number' ? data.quantity : 0,
    previousQuantity: typeof data.previousQuantity === 'number' ? data.previousQuantity : 0,
    resultingQuantity: typeof data.resultingQuantity === 'number' ? data.resultingQuantity : 0,
    reason: String(data.reason ?? ''),
    referenceType: (data.referenceType as InventoryMovementRecord['referenceType']) ?? 'ADMIN',
    referenceId: String(data.referenceId ?? ''),
    actorUid: String(data.actorUid ?? ''),
    createdAt: formatAddisDateTime24(data.createdAt as { toDate: () => Date } | string | null),
  };
}

// ---------------------------------------------------------------------------
// PUBLIC STOREFRONT READS (strictly PUBLISHED + active products only)
// ---------------------------------------------------------------------------

export async function fetchPublishedProducts(maxResults = 80): Promise<ProductRecord[]> {
  if (!db) return [];
  const path = COLLECTIONS.products;
  try {
    const q = query(
      collection(db, COLLECTIONS.products),
      where('status', '==', 'PUBLISHED'),
      where('active', '==', true),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => toProductRecord(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchProductById(productId: string): Promise<ProductRecord | null> {
  if (!db || !productId) return null;
  const path = `${COLLECTIONS.products}/${productId}`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.products, productId));
    if (!snap.exists()) return null;
    return toProductRecord(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchAllProductsAdmin(maxResults = 120): Promise<ProductRecord[]> {
  if (!db) return [];
  const path = COLLECTIONS.products;
  try {
    const q = query(collection(db, COLLECTIONS.products), orderBy('updatedAt', 'desc'), limit(maxResults));
    const snap = await getDocs(q);
    return snap.docs.map((d) => toProductRecord(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProductDirectAdmin(
  productId: string | null,
  input: Omit<ProductRecord, 'id' | 'createdAt' | 'updatedAt' | 'publishedAt'>,
  actorUid: string
): Promise<string> {
  if (!db) throw new Error('Firestore is not initialized.');
  if (!input.name.trim()) throw new Error('Product name is required.');
  if (input.priceETB !== null && (Number.isNaN(input.priceETB) || input.priceETB < 0)) {
    throw new Error('Price in ETB must be empty or a non-negative number.');
  }
  if (input.stockQuantity !== null && (Number.isNaN(input.stockQuantity) || input.stockQuantity < 0)) {
    throw new Error('Stock quantity must be empty or non-negative.');
  }

  // Strip any inline data URLs — product photography must be uploaded to Firebase Storage
  const safeImages = input.images
    .filter((img) => isSafeHttpUrl(img.url) && !img.url.startsWith('data:'))
    .slice(0, 12);

  const id = productId || `prod-${slugifyProductText(input.name) || 'item'}-${Date.now().toString(36)}`;
  const path = `${COLLECTIONS.products}/${id}`;
  const ref = doc(db, COLLECTIONS.products, id);
  const existing = productId ? await getDoc(ref) : null;
  const nowPublished = input.status === 'PUBLISHED' && input.active;

  const payload: Record<string, unknown> = {
    name: input.name.trim().slice(0, 140),
    slug: (slugifyProductText(input.slug || input.name) || id).slice(0, 120),
    shortDescription: input.shortDescription.trim().slice(0, 400),
    description: input.description.trim().slice(0, 4000),
    categoryId: input.categoryId.trim().slice(0, 128),
    sku: input.sku.trim().slice(0, 64),
    images: safeImages,
    priceETB: input.priceETB,
    compareAtPriceETB: input.compareAtPriceETB,
    status: input.status,
    active: input.status === 'ARCHIVED' ? false : Boolean(input.active),
    trackInventory: Boolean(input.trackInventory),
    stockQuantity: input.stockQuantity,
    reservedQuantity: existing?.exists() ? Number(existing.data()?.reservedQuantity ?? 0) : 0,
    lowStockThreshold: input.lowStockThreshold,
    variants: input.variants.slice(0, 20),
    cosmeticInformation: input.cosmeticInformation,
    updatedAt: serverTimestamp(),
    updatedBy: actorUid,
  };

  if (!existing?.exists()) {
    payload.createdAt = serverTimestamp();
    payload.createdBy = actorUid;
  }
  if (nowPublished && (!existing?.exists() || !existing.data()?.publishedAt)) {
    payload.publishedAt = serverTimestamp();
  }

  try {
    if (existing?.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// CATEGORIES
// ---------------------------------------------------------------------------

export async function fetchActiveProductCategories(): Promise<ProductCategoryRecord[]> {
  if (!db) return [];
  const path = COLLECTIONS.productCategories;
  try {
    const q = query(
      collection(db, COLLECTIONS.productCategories),
      where('active', '==', true),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => toCategoryRecord(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.displayOrder - b.displayOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllProductCategoriesAdmin(): Promise<ProductCategoryRecord[]> {
  if (!db) return [];
  const path = COLLECTIONS.productCategories;
  try {
    const snap = await getDocs(query(collection(db, COLLECTIONS.productCategories), limit(60)));
    return snap.docs
      .map((d) => toCategoryRecord(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.displayOrder - b.displayOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProductCategoryDirectAdmin(
  categoryId: string | null,
  input: {
    name: string;
    slug?: string;
    description: string;
    image?: string | null;
    imageStoragePath?: string | null;
    displayOrder: number;
    active: boolean;
  }
): Promise<string> {
  if (!db) throw new Error('Firestore is not initialized.');
  if (!input.name.trim()) throw new Error('Category name is required.');
  const slug = slugifyProductText(input.slug || input.name) || `cat-${Date.now()}`;
  const id = categoryId || slug;
  const path = `${COLLECTIONS.productCategories}/${id}`;
  const ref = doc(db, COLLECTIONS.productCategories, id);
  const existing = categoryId ? await getDoc(ref) : null;

  const payload: Record<string, unknown> = {
    name: input.name.trim().slice(0, 80),
    slug: slug.slice(0, 80),
    description: input.description.trim().slice(0, 400),
    image: input.image && isSafeHttpUrl(input.image) ? input.image.slice(0, 600) : null,
    imageStoragePath: input.imageStoragePath ? input.imageStoragePath.slice(0, 240) : null,
    displayOrder: Number.isFinite(input.displayOrder) ? Math.max(0, input.displayOrder) : 0,
    active: Boolean(input.active),
    updatedAt: serverTimestamp(),
  };
  if (!existing?.exists()) {
    payload.createdAt = serverTimestamp();
  }

  try {
    await setDoc(ref, payload, { merge: true });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// CARTS (strictly UID-isolated)
// ---------------------------------------------------------------------------

export async function fetchCustomerCart(uid: string): Promise<CartItem[]> {
  if (!db || !uid) return [];
  const path = `${COLLECTIONS.carts}/${uid}`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.carts, uid));
    if (!snap.exists()) return [];
    const data = snap.data() as Record<string, unknown>;
    return Array.isArray(data.items) ? (data.items as CartItem[]) : [];
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCustomerCart(uid: string, items: CartItem[]): Promise<void> {
  if (!db || !uid) return;
  const path = `${COLLECTIONS.carts}/${uid}`;
  const sanitized = items.slice(0, 50).map((item) => ({
    productId: item.productId.slice(0, 128),
    variantId: item.variantId ? item.variantId.slice(0, 128) : null,
    quantity: Math.max(1, Math.min(99, Math.floor(item.quantity))),
    addedPriceETB: typeof item.addedPriceETB === 'number' ? item.addedPriceETB : null,
    addedName: item.addedName.slice(0, 140),
    addedImage: item.addedImage && isSafeHttpUrl(item.addedImage) ? item.addedImage.slice(0, 600) : '',
    addedVariantLabel: item.addedVariantLabel ? item.addedVariantLabel.slice(0, 80) : '',
    addedAt: item.addedAt,
  }));

  try {
    await setDoc(doc(db, COLLECTIONS.carts, uid), {
      customerUid: uid,
      items: sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// ORDERS (read-only on client; creation & fulfillment via Cloud Functions!)
// ---------------------------------------------------------------------------

export async function fetchOrdersForCustomer(uid: string, maxResults = 40): Promise<OrderRecord[]> {
  if (!db || !uid) return [];
  const path = COLLECTIONS.orders;
  try {
    const q = query(
      collection(db, COLLECTIONS.orders),
      where('customerUid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => toOrderRecord(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllOrdersAdmin(maxResults = 100): Promise<OrderRecord[]> {
  if (!db) return [];
  const path = COLLECTIONS.orders;
  try {
    const q = query(collection(db, COLLECTIONS.orders), orderBy('createdAt', 'desc'), limit(maxResults));
    const snap = await getDocs(q);
    return snap.docs.map((d) => toOrderRecord(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOrderById(orderId: string): Promise<OrderRecord | null> {
  if (!db || !orderId) return null;
  const path = `${COLLECTIONS.orders}/${orderId}`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.orders, orderId));
    if (!snap.exists()) return null;
    return toOrderRecord(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// ---------------------------------------------------------------------------
// INVENTORY MOVEMENTS (immutable server-written ledger)
// ---------------------------------------------------------------------------

export async function fetchInventoryMovementsAdmin(
  productId?: string,
  maxResults = 100
): Promise<InventoryMovementRecord[]> {
  if (!db) return [];
  const path = COLLECTIONS.inventoryMovements;
  try {
    const q = productId
      ? query(
          collection(db, COLLECTIONS.inventoryMovements),
          where('productId', '==', productId),
          orderBy('createdAt', 'desc'),
          limit(maxResults)
        )
      : query(
          collection(db, COLLECTIONS.inventoryMovements),
          orderBy('createdAt', 'desc'),
          limit(maxResults)
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => toMovementRecord(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------------------------
// SHOP SETTINGS (`shopSettings/main`)
// ---------------------------------------------------------------------------

export async function fetchShopSettingsMain(): Promise<ShopSettingsRecord> {
  if (!db) return { ...DEFAULT_SHOP_SETTINGS };
  const path = `${COLLECTIONS.shopSettings}/main`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.shopSettings, 'main'));
    if (!snap.exists()) return { ...DEFAULT_SHOP_SETTINGS };
    const data = snap.data() as Record<string, unknown>;
    return {
      shopEnabled: data.shopEnabled !== false,
      currency: 'ETB',
      deliveryEnabled: Boolean(data.deliveryEnabled),
      collectionEnabled: data.collectionEnabled !== false,
      deliveryFeeETB: typeof data.deliveryFeeETB === 'number' ? data.deliveryFeeETB : null,
      minimumOrderETB: typeof data.minimumOrderETB === 'number' ? data.minimumOrderETB : null,
      collectionLocation: typeof data.collectionLocation === 'string' ? data.collectionLocation : '',
      cashOnCollectionEnabled: Boolean(data.cashOnCollectionEnabled),
      reservationExpiryMinutes:
        typeof data.reservationExpiryMinutes === 'number' ? data.reservationExpiryMinutes : 30,
      checkoutPolicy: typeof data.checkoutPolicy === 'string' ? data.checkoutPolicy : '',
      inventoryPolicy:
        data.inventoryPolicy === 'RESERVE_THEN_DEDUCT' ? 'RESERVE_THEN_DEDUCT' : 'DEDUCT_ON_ORDER',
      customerPurchasePolicy:
        typeof data.customerPurchasePolicy === 'string' ? data.customerPurchasePolicy : '',
      updatedAt: formatAddisDateTime24(data.updatedAt as { toDate: () => Date } | string | null),
    };
  } catch {
    return { ...DEFAULT_SHOP_SETTINGS };
  }
}

export async function saveShopSettingsMain(
  settings: Omit<ShopSettingsRecord, 'updatedAt'>
): Promise<void> {
  if (!db) throw new Error('Firestore is not initialized.');
  const path = `${COLLECTIONS.shopSettings}/main`;
  try {
    await setDoc(doc(db, COLLECTIONS.shopSettings, 'main'), {
      shopEnabled: Boolean(settings.shopEnabled),
      currency: 'ETB',
      deliveryEnabled: Boolean(settings.deliveryEnabled),
      collectionEnabled: Boolean(settings.collectionEnabled),
      deliveryFeeETB:
        typeof settings.deliveryFeeETB === 'number' && settings.deliveryFeeETB >= 0
          ? settings.deliveryFeeETB
          : null,
      minimumOrderETB:
        typeof settings.minimumOrderETB === 'number' && settings.minimumOrderETB >= 0
          ? settings.minimumOrderETB
          : null,
      collectionLocation: settings.collectionLocation.trim().slice(0, 240),
      cashOnCollectionEnabled: Boolean(settings.cashOnCollectionEnabled),
      reservationExpiryMinutes: Math.min(Math.max(Number(settings.reservationExpiryMinutes) || 30, 5), 1440),
      checkoutPolicy: settings.checkoutPolicy.trim().slice(0, 1500),
      inventoryPolicy: settings.inventoryPolicy,
      customerPurchasePolicy: settings.customerPurchasePolicy.trim().slice(0, 1500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
