# Product Management Guide (Phase 2.02)

## Roles & Access
- **Super Admin** (`SUPER_ADMIN`): Full access to products, categories, inventory, orders, shop settings, and reports.
- **Manager** (`MANAGER`): Can manage inventory, view/manage orders, and view shop reports. Cannot edit product definitions or shop settings unless explicitly granted `manage_products` / `manage_shop_settings`.
- **Receptionist** (`RECEPTIONIST`): Read-only `view_orders`.
- **Accountant** (`ACCOUNTANT`): `view_orders` and `view_shop_reports`.
- **Operators**: No shop management permissions by default.

## Creating & Publishing a Product
1. Navigate to `/admin/products` → **New Product**.
2. Enter the **Product Name**, **Category**, **SKU**, **Short Description**, and **Full Description**.
3. Leave optional fields empty if unconfirmed — do **not** invent ingredients, efficacy claims, expiry dates, prices, or stock counts.
4. Upload photography via Firebase Storage (never paste base64/data URLs):
   - Draft product images are stored under `/product-drafts/{productId}/` (private, admin-only).
   - Published product images are stored under `/products/{productId}/` (public read).
5. Add optional **Variants** (size, volume, SKU, per-variant ETB price and stock).
6. Use **Save Draft** to store privately while preparing details.
7. Before switching to **Published**, verify:
   - Non-empty product name
   - Confirmed non-negative `priceETB`
   - Confirmed stock configuration (if `trackInventory` is enabled)
   - Accurate cosmetic information fields (net volume, ingredients, skin type, usage instructions, precautions, manufacturer, batch/expiry)

## Archiving vs Deleting
Client deletes on `products` and `productCategories` are permanently denied by `firestore.rules`. Archive retired products (`status: 'ARCHIVED'`, `active: false`) so historical `orders` snapshots remain valid and auditable.

## Managing Categories
Visit `/admin/product-categories` to create categories, control display order, attach category imagery (`/product-categories/{categoryId}/`), or toggle `active` visibility without breaking existing product references.

## Inventory Updates
Do not overwrite live stock carelessly. Use `/admin/inventory` → **Adjust** (`adjustInventory` Cloud Function on Blaze plan) with an explicit movement type (`INITIAL_STOCK`, `RESTOCK`, `MANUAL_ADJUSTMENT`, `DAMAGED_OR_LOSS`, `RETURN`) and reason so every change records an immutable `inventoryMovements` entry.
