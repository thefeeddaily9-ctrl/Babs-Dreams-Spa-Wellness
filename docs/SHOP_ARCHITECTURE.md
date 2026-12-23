# AURA Spa & Wellness — Shop Architecture (Phase 2.02)

## Overview
Phase 2.02 extends the existing Phase 1.01/1.02/2/2.01 React + TypeScript + Vite + Firebase application with a first-party cosmetics, skincare, and wellness e-commerce system. All spa booking routes, portals, languages (`en`, `am`, `fr`, `ar` + RTL), `Africa/Addis_Ababa` timezone, strict 24-hour time formatting, and grass-green / botanical-green / natural wood / golden LED design tokens remain intact.

## Firebase Identifiers
- **Project ID:** `starlit-seeker-bhl8x`
- **Named Firestore Database:** `ai-studio-auraspawellness-ceff485b-3816-4c39-b5e4-35a037541d99`
- **Storage Bucket:** `starlit-seeker-bhl8x.firebasestorage.app`
- **Primary Currency:** `ETB` (Ethiopian Birr)

## Routes
### Customer Routes
- `/shop` — Published product catalog with category filtering, search, and sorting
- `/shop/:productId` — Product detail view with gallery, variants, cosmetic metadata, and stock badge
- `/cart` — Persistent cart (guest `localStorage` `aura_guest_cart_v1` merged into Firestore `carts/{uid}` on Google sign-in) with live price/stock revalidation
- `/checkout` — Order submission form calling privileged `createOrder` Cloud Function (never writes directly to `orders`)
- `/orders` — Authenticated customer order history and status timeline (also linked from `/account`)

### Admin Routes (RBAC-protected)
- `/admin/products` — Product table with status/search filters and archive workflow
- `/admin/products/new` — Create draft or publish product with Storage upload
- `/admin/products/:productId` — Edit product, variants, cosmetic details, preview modal, and archive
- `/admin/product-categories` — Create, edit, and toggle active product categories
- `/admin/inventory` — Stock levels, low-stock badges, manual adjustment modal (`adjustInventory`), and immutable movement ledger
- `/admin/orders` — Order queue with honest separation between **Gross Order Value** and **Verified Collected Revenue** (`PAID` only)
- `/admin/orders/:orderId` — Order details, timeline, internal notes, and fulfillment updates (`updateOrderFulfillment` / `cancelOrder`)
- `/admin/shop-settings` — Shop toggle, collection/delivery options, delivery fee, minimum order, inventory policy, and checkout policies

## Firestore Collections (6 Added / 27 Total)
1. `products` — Public read strictly when `status == 'PUBLISHED' && active == true`; no client delete (archive instead)
2. `productCategories` — Public read strictly when `active == true`; no client delete
3. `carts` — Owner-isolated (`carts/{uid}`); capped at 50 items
4. `orders` — Read-only on client (owner or authorized staff); **all writes Cloud Functions only**
5. `inventoryMovements` — Immutable ledger; **all writes Cloud Functions only**
6. `shopSettings` — Public `get` on `shopSettings/main`; admin-only write

## Firebase Storage Paths
- `/products/{productId}/{fileName}` — Public read, admin-only image write/delete (`<= 10 MB`)
- `/product-drafts/{productId}/{fileName}` — **Private**: strictly admin-only read/write/delete (`<= 10 MB`)
- `/product-categories/{categoryId}/{fileName}` — Public read, admin-only image write/delete (`<= 10 MB`)

## Source Modules
- `src/services/shop/types.ts`
- `src/services/shop/shopValidation.ts`
- `src/services/shop/shopRepository.ts`
- `src/services/shop/shopFunctionsClient.ts`
- `src/app/providers/CartProvider.tsx`
- `src/components/shop/ShopStatusBadges.tsx`
- `src/features/shop/ShopStorefrontPages.tsx`
- `src/features/shop/ShopCheckoutAndOrdersPages.tsx`
- `src/features/admin/AdminProductsAndCategories.tsx`
- `src/features/admin/AdminInventoryAndOrders.tsx`
