# Shop Deployment Checklist (Phase 2.02)

Run these steps against Firebase project `starlit-seeker-bhl8x` / database `ai-studio-auraspawellness-ceff485b-3816-4c39-b5e4-35a037541d99`.

## Already Deployed from AI Studio
- [x] **Hardened Firestore Rules (27 collections)** deployed via `fax.DeployRules` (`firestore.rules`).

## Remaining Operator Actions (CLI / Firebase Console)
- [ ] **Deploy Storage Rules** (adds `/products`, private `/product-drafts`, `/product-categories`):
  ```bash
  firebase deploy --only storage
  ```
- [ ] **Deploy Composite Firestore Indexes** (adds `products`, `productCategories`, `orders`, `inventoryMovements` indexes):
  ```bash
  firebase deploy --only firestore:indexes
  ```
- [ ] **Upgrade Project to Blaze Plan** (required for Cloud Functions deployment).
- [ ] **Configure Server Secret** (if not already set):
  ```bash
  firebase functions:secrets:set AURA_BOOTSTRAP_ADMIN_EMAIL
  ```
- [ ] **Deploy All 15 Cloud Functions** (7 Phase 2.01 + 8 Phase 2.02):
  ```bash
  firebase deploy --only functions
  ```
- [ ] **Configure Initial Shop Settings** at `/admin/shop-settings`:
  - Enable/pause shop
  - Confirm collection location (`Bole Atlas, in front of Sapphire Hotel, Addis Ababa`)
  - Enable delivery and set confirmed `deliveryFeeETB` & `minimumOrderETB` only when business fees are finalized
  - Choose `inventoryPolicy` (`DEDUCT_ON_ORDER` or `RESERVE_THEN_DEDUCT`)
  - Decide `cashOnCollectionEnabled`
- [ ] **Onboard Real Categories & Products** at `/admin/product-categories` and `/admin/products/new` (real photos, verified ETB prices, confirmed stock quantities — no placeholders).
- [ ] **Run Local Security Rules Emulator Suite** (Java + `@firebase/rules-unit-testing`):
  ```bash
  npm i -D @firebase/rules-unit-testing
  firebase emulators:exec --only firestore,storage "npx tsx firestore.rules.test.ts"
  ```
- [ ] **Phase 4 (Future):** Integrate server-verified Chapa and Telebirr payment initiation and webhooks.
