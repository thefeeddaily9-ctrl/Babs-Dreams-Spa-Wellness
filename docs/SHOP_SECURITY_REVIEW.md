# Shop Security Review (Phase 2.02)

## Threat Model & Controls

| Threat | Mitigation | Enforcement Layer |
| :--- | :--- | :--- |
| Public exposure of draft products | Storefront queries filter `status == 'PUBLISHED' && active == true` and Firestore rule denies public `get`/`list` otherwise | `firestore.rules` + `shopRepository.ts` |
| Public exposure of draft product images | Draft uploads route to `/product-drafts/{productId}/` with `allow read: if isStaffAdminClaim()` | `storage.rules` + `AdminProductsAndCategories.tsx` |
| Price/total tampering on checkout | `createOrder` ignores client totals and recomputes unit price, variant price, subtotal, delivery fee, and total from Firestore inside a transaction | Cloud Functions (`functions/src/index.ts`) |
| Fake `PAID` orders | `orders` denies **all** direct client writes (`create, update, delete: if false`); `createOrder` always initializes `UNPAID` / `PENDING_PAYMENT` | `firestore.rules` + `createOrder` |
| Cross-customer cart/order snooping | `carts/{uid}` allows `get/create/update/delete` only for `isOwner(uid)` (`list: if false`); `orders` allows owner or authorized staff only | `firestore.rules` |
| Tampering with stock history | `inventoryMovements` denies **all** direct client writes; written exclusively by Admin SDK inside stock transactions | `firestore.rules` + Cloud Functions |
| Unauthorized catalog or settings edits | Requires `SUPER_ADMIN` or explicit active staff permission (`manage_products`, `manage_categories`, `manage_shop_settings`) | `firestore.rules` + `requireStaffPermission` |
| Historical data loss via product deletion | `allow delete: if false` on `products`, `productCategories`, `orders`, `inventoryMovements`, `shopSettings` | `firestore.rules` |
| Duplicate checkout submission | `idempotencyKey` checked per `customerUid` before creating a new order | `createOrder` |
| Negative stock / overselling | All stock deductions/adjustments execute inside Firestore transactions rejecting resulting quantity `< 0` | `createOrder`, `adjustInventory` |
| Inline `data:` URL / `javascript:` injection | Client strips `data:` URLs on save; `isSafeHttpUrl()` validates `http(s)://` in rules & repositories | `firestore.rules` + `shopRepository.ts` |
| Malicious Storage file uploads | `isImageUpload(10, fileName)` enforces `<= 10 MB`, image MIME allowlist, image extension allowlist, and blocks `..` traversal | `storage.rules` |

## Test Specifications
`firestore.rules.test.ts` now defines **42 specifications** (12 Dirty Dozen + 13 Phase 2.01 hardening + 5 positive + **12 Phase 2.02 shop cases** `SHOP-01`..`SHOP-12`).

## Known Sandbox Limitations (Honest Status)
- **Emulator execution:** Java Runtime and `@firebase/rules-unit-testing` are not installed in this container, so rules are verified statically and deployed live for Firestore, while automated emulator execution must be run locally:
  ```bash
  npm i -D @firebase/rules-unit-testing
  firebase emulators:exec --only firestore,storage "npx tsx firestore.rules.test.ts"
  ```
- **Cloud Functions / Blaze tier:** The 8 Phase 2.02 Cloud Functions are implemented and syntax-checked locally (`esbuild`), **not deployed** until Firebase Blaze billing is enabled and `firebase deploy --only functions` is executed.
- **Storage rules & composite indexes:** Updated in `/storage.rules` and `/firestore.indexes.json` and **not yet deployed** from CLI in this sandbox (requires authenticated `firebase deploy --only storage,firestore:indexes`).
