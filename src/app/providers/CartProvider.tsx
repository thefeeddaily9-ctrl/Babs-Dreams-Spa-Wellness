import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/src/hooks/useAuth';
import { trackAuraEvent } from '@/src/services/firebase/analytics';
import {
  fetchCustomerCart,
  fetchPublishedProducts,
  saveCustomerCart,
} from '@/src/services/shop/shopRepository';
import {
  getAvailableStock,
  getUnitPriceETB,
  revalidateCartItems,
  type CartRevalidationIssue,
} from '@/src/services/shop/shopValidation';
import { STARTER_COSMETIC_PRODUCTS } from '@/src/services/shop/starterCosmetics';
import type { CartItem, ProductRecord } from '@/src/services/shop/types';

const GUEST_CART_KEY = 'aura_guest_cart_v1';

function readGuestCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [];
  }
}

function writeGuestCart(items: CartItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

interface CartContextValue {
  items: CartItem[];
  loading: boolean;
  syncError: string | null;
  itemCount: number;
  subtotalETB: number;
  hasPriceUnconfirmed: boolean;
  revalidationIssues: CartRevalidationIssue[];
  addItem: (
    product: ProductRecord,
    quantity?: number,
    variantId?: string | null
  ) => { ok: boolean; error?: string };
  updateQuantity: (productId: string, variantId: string | null | undefined, quantity: number) => void;
  removeItem: (productId: string, variantId?: string | null) => void;
  clearCart: () => Promise<void>;
  refreshValidation: () => Promise<void>;
  acknowledgePriceUpdates: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, identity, authReady } = useAuth();
  const [items, setItems] = useState<CartItem[]>([]);
  const [productsMap, setProductsMap] = useState<Map<string, ProductRecord>>(new Map());
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);

  const persist = useCallback(
    async (next: CartItem[]) => {
      setSyncError(null);
      if (isAuthenticated && identity?.uid) {
        try {
          await saveCustomerCart(identity.uid, next);
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Unable to sync cart to account.');
        }
      } else {
        writeGuestCart(next);
      }
    },
    [isAuthenticated, identity?.uid]
  );

  const refreshValidation = useCallback(async () => {
    try {
      const live = await fetchPublishedProducts(100);
      const map = new Map<string, ProductRecord>();
      const source = live.length > 0 ? live : STARTER_COSMETIC_PRODUCTS;
      for (const p of source) map.set(p.id, p);
      setProductsMap(map);
    } catch {
      const map = new Map<string, ProductRecord>();
      for (const p of STARTER_COSMETIC_PRODUCTS) map.set(p.id, p);
      setProductsMap(map);
    }
  }, []);

  // Load UID-scoped Firestore cart on auth change, merging any guest items cleanly once.
  useEffect(() => {
    if (!authReady) return;
    let active = true;
    setLoading(true);
    setSyncError(null);

    void (async () => {
      if (isAuthenticated && identity?.uid) {
        try {
          const remote = await fetchCustomerCart(identity.uid);
          const guest = readGuestCart();
          let merged = [...remote];
          if (guest.length > 0) {
            for (const gItem of guest) {
              const idx = merged.findIndex(
                (r) => r.productId === gItem.productId && (r.variantId ?? null) === (gItem.variantId ?? null)
              );
              if (idx >= 0) {
                merged[idx] = { ...merged[idx], quantity: Math.min(99, merged[idx].quantity + gItem.quantity) };
              } else {
                merged.push(gItem);
              }
            }
            writeGuestCart([]);
            await saveCustomerCart(identity.uid, merged);
          }
          if (active) setItems(merged);
        } catch (err) {
          if (active) {
            setSyncError(err instanceof Error ? err.message : 'Unable to load saved cart.');
          }
        }
      } else {
        if (active) setItems(readGuestCart());
      }
      await refreshValidation();
      if (active) setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [authReady, isAuthenticated, identity?.uid, refreshValidation]);

  const { issues: revalidationIssues, subtotalETB, hasPriceUnconfirmed } = useMemo(
    () => revalidateCartItems(items, productsMap),
    [items, productsMap]
  );

  const itemCount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const addItem = useCallback(
    (product: ProductRecord, quantity = 1, variantId: string | null = null) => {
      if (product.status !== 'PUBLISHED' || !product.active) {
        return { ok: false, error: 'This product is not currently available.' };
      }
      const qtyToAdd = Math.max(1, Math.floor(quantity));
      const available = getAvailableStock(product, variantId);
      const existing = items.find(
        (i) => i.productId === product.id && (i.variantId ?? null) === (variantId ?? null)
      );
      const nextQty = (existing?.quantity ?? 0) + qtyToAdd;
      if (available !== null && nextQty > available) {
        return {
          ok: false,
          error:
            available <= 0
              ? 'This product is currently out of stock.'
              : `Only ${available} unit(s) available in stock.`,
        };
      }

      const variant = variantId ? product.variants.find((v) => v.id === variantId) : undefined;
      const unitPrice = getUnitPriceETB(product, variantId);
      const primaryImage = product.images.find((i) => i.isPrimary)?.url ?? product.images[0]?.url ?? '';

      const next: CartItem[] = existing
        ? items.map((i) =>
            i.productId === product.id && (i.variantId ?? null) === (variantId ?? null)
              ? { ...i, quantity: Math.min(99, nextQty), addedPriceETB: unitPrice }
              : i
          )
        : [
            ...items,
            {
              productId: product.id,
              variantId: variantId ?? null,
              quantity: Math.min(99, qtyToAdd),
              addedPriceETB: unitPrice,
              addedName: product.name,
              addedImage: primaryImage,
              addedVariantLabel: variant?.label ?? '',
              addedAt: new Date().toISOString(),
            },
          ];

      setProductsMap((prev) => {
        const copy = new Map(prev);
        copy.set(product.id, product);
        return copy;
      });
      setItems(next);
      void persist(next);
      trackAuraEvent('add_to_cart', {
        product_id: product.id,
        quantity: qtyToAdd,
      });
      return { ok: true };
    },
    [items, persist]
  );

  const updateQuantity = useCallback(
    (productId: string, variantId: string | null | undefined, quantity: number) => {
      const normalizedVariant = variantId ?? null;
      if (quantity <= 0) {
        const next = items.filter(
          (i) => !(i.productId === productId && (i.variantId ?? null) === normalizedVariant)
        );
        setItems(next);
        void persist(next);
        trackAuraEvent('remove_from_cart', { product_id: productId });
        return;
      }

      const product = productsMap.get(productId);
      const available = product ? getAvailableStock(product, normalizedVariant) : null;
      const clamped = available !== null ? Math.min(quantity, Math.max(1, available)) : Math.min(99, quantity);

      const next = items.map((i) =>
        i.productId === productId && (i.variantId ?? null) === normalizedVariant
          ? { ...i, quantity: clamped }
          : i
      );
      setItems(next);
      void persist(next);
    },
    [items, persist, productsMap]
  );

  const removeItem = useCallback(
    (productId: string, variantId: string | null = null) => {
      const next = items.filter(
        (i) => !(i.productId === productId && (i.variantId ?? null) === (variantId ?? null))
      );
      setItems(next);
      void persist(next);
      trackAuraEvent('remove_from_cart', { product_id: productId });
    },
    [items, persist]
  );

  const clearCart = useCallback(async () => {
    setItems([]);
    await persist([]);
  }, [persist]);

  const acknowledgePriceUpdates = useCallback(() => {
    const next = items.map((item) => {
      const product = productsMap.get(item.productId);
      if (!product) return item;
      return { ...item, addedPriceETB: getUnitPriceETB(product, item.variantId) };
    });
    setItems(next);
    void persist(next);
  }, [items, persist, productsMap]);

  return (
    <CartContext.Provider
      value={{
        items,
        loading,
        syncError,
        itemCount,
        subtotalETB,
        hasPriceUnconfirmed,
        revalidationIssues,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        refreshValidation,
        acknowledgePriceUpdates,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
