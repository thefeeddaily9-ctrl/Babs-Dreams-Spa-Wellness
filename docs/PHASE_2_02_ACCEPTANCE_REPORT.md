# Phase 2.02 Acceptance Report — AURA Shop, Orders & Inventory

Status legend:
- **Implemented**: Code/config written in repository.
- **Configured**: Environment/project settings verified locally.
- **Deployed**: Verified pushed live to `starlit-seeker-bhl8x`.
- **Tested**: Verified via automated check in this session (emulator/Blaze tests honestly marked NOT TESTED where sandbox lacks Java/Blaze).

| # | Deliverable | Implemented | Configured | Deployed | Tested | Notes |
|---|---|---|---|---|---|---|
| 1 | Preserved spa booking system & routes | Yes | Yes | N/A | Static + Build | Existing routes, booking flow, portals untouched |
| 2 | 4-language support (`en`, `am`, `fr`, `ar` + RTL) | Yes | Yes | N/A | Parity check | Full `shop.*` & `navigation.*` added across all 4 locales |
| 3 | Strict 24-hour time (`Africa/Addis_Ababa`, `ETB`) | Yes | Yes | N/A | Static check | Uses `formatAddisDateTime24` & `formatEtbPrice` |
| 4 | Shop Firestore schema (6 new collections / 27 total) | Yes | Yes | Rules live | Static check | `products`, `productCategories`, `carts`, `orders`, `inventoryMovements`, `shopSettings` |
| 5 | Hardened `firestore.rules` (all 27 collections) | Yes | Yes | **Yes (`fax.DeployRules`)** | Spec only (Java missing) | Client writes denied on `orders`, `inventoryMovements`; no delete on `products` |
| 6 | Hardened `storage.rules` (`/products`, private `/product-drafts`, `/product-categories`) | Yes | Yes | No (CLI needed) | Spec only (Java missing) | `/product-drafts` strictly admin read/write |
| 7 | Composite `firestore.indexes.json` (commerce queries) | Yes | Yes | No (CLI needed) | JSON valid | 5 new composite indexes added |
| 8 | Shop RBAC permissions (7 new keys across 8 roles) | Yes | Yes | N/A | Unit check | Least-privilege matrix mirrored in `functions/src/index.ts` |
| 9 | Product catalog (`/shop`) with search, category, sort | Yes | Yes | N/A | Build + Lint | Strictly queries `PUBLISHED` + `active == true` |
| 10 | Product detail page (`/shop/:productId`) | Yes | Yes | N/A | Build + Lint | Variants, gallery, cosmetic fields, stock health badge |
| 11 | Persistent Cart (`/cart`, guest + `carts/{uid}` merge) | Yes | Yes | N/A | Build + Lint | Live price/stock revalidation, quantity clamping |
| 12 | Checkout page (`/checkout`) via `createOrder` | Yes | Yes | Function undeployed | Build + Lint | Never fakes payment or completed order if Functions undeployed |
| 13 | Customer Orders history (`/orders` + `/account` link) | Yes | Yes | N/A | Build + Lint | UID-isolated order reads with status timeline |
| 14 | Admin Products CRUD & Preview (`/admin/products*`) | Yes | Yes | N/A | Build + Lint | Draft/public Storage uploads, archive instead of delete |
| 15 | Admin Product Categories (`/admin/product-categories`) | Yes | Yes | N/A | Build + Lint | Create, edit, order, toggle active |
| 16 | Admin Inventory & Ledger (`/admin/inventory`) | Yes | Yes | Function undeployed | Build + Lint | `adjustInventory` modal + immutable movements list |
| 17 | Admin Orders & Fulfillment (`/admin/orders*`) | Yes | Yes | Function undeployed | Build + Lint | Separates Gross Order Value vs Verified Collected Revenue (`PAID`) |
| 18 | Admin Shop Settings (`/admin/shop-settings`) | Yes | Yes | Rules live | Build + Lint | Collection/delivery, fee, min order, inventory policy |
| 19 | 8 Shop Cloud Functions (`functions/src/index.ts`) | Yes | Yes | No (Blaze needed) | `esbuild` syntax check | Transactional, idempotent, audited with `requestId` |
| 20 | Security rules test specs (`firestore.rules.test.ts`) | Yes | Yes | N/A | Loaded (42 specs) | Live emulator execution requires Java + `@firebase/rules-unit-testing` |
| 21 | Shop validation unit tests | Yes | Yes | N/A | `npx tsx` | Covers transitions, pricing, stock clamping, revenue honesty |
| 22 | Phase 2.02 + updated Phase 2.01 documentation | Yes | Yes | N/A | Verified on disk | 6 new docs created; 4 existing docs updated |
