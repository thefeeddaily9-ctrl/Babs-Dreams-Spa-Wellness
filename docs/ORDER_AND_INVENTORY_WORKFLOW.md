# Order & Inventory Workflow (Phase 2.02)

## Order Lifecycle
Orders strictly separate **three independent state machines**:

1. **`orderStatus`**:
   - `PENDING_PAYMENT` → `PAYMENT_PENDING_VERIFICATION` / `CONFIRMED` / `CANCELLED`
   - `PAYMENT_PENDING_VERIFICATION` → `CONFIRMED` / `CANCELLED`
   - `CONFIRMED` → `PROCESSING` / `READY_FOR_COLLECTION` / `OUT_FOR_DELIVERY` / `CANCELLED` / `REFUND_PENDING`
   - `PROCESSING` → `READY_FOR_COLLECTION` / `OUT_FOR_DELIVERY` / `CANCELLED` / `REFUND_PENDING`
   - `READY_FOR_COLLECTION` / `OUT_FOR_DELIVERY` → `COMPLETED` / `CANCELLED` / `REFUND_PENDING`
   - `COMPLETED` → `REFUND_PENDING`
   - `REFUND_PENDING` → `REFUNDED` / `CANCELLED`
   - `REFUNDED` is terminal.

2. **`paymentStatus`**:
   - Online payment gateways (**Chapa**, **Telebirr**) are **NOT live yet** (prepared for Phase 4).
   - Every order created by `createOrder` starts strictly as `PENDING_PAYMENT` + `UNPAID`.
   - Frontend staff UI cannot arbitrarily flip online orders to `PAID`.

3. **`fulfillmentStatus`**:
   - `UNFULFILLED`, `PREPARING`, `READY_FOR_COLLECTION`, `OUT_FOR_DELIVERY`, `DELIVERED`, `COLLECTED`, `CANCELLED`.

## Server-Side Order Creation (`createOrder`)
- Requires verified Firebase Authentication (`email_verified === true`).
- Enforces **idempotency** via `idempotencyKey` scoped to `customerUid`.
- Reads `shopSettings/main` to enforce `shopEnabled`, `deliveryEnabled`, `collectionEnabled`, `cashOnCollectionEnabled`, and `minimumOrderETB`.
- Re-reads every product & variant inside a Firestore transaction:
  - Rejects unpublished/inactive/missing products and variants.
  - Ignores any client-supplied prices or totals; recalculates `subtotalETB`, `deliveryFeeETB`, and `totalETB` strictly server-side.
  - Checks available stock (`stockQuantity - reservedQuantity` for non-variant products).
  - Applies configured `inventoryPolicy`:
    - `DEDUCT_ON_ORDER`: deducts `stockQuantity` immediately and logs `SALE_DEDUCTION`.
    - `RESERVE_THEN_DEDUCT`: increments `reservedQuantity`, sets `reservationExpiresAt`, and logs `SALE_RESERVATION`.
- Clears `carts/{uid}` atomically inside the same transaction.
- Writes an immutable `auditLogs` record with correlation `requestId`.

## Cancellation & Reservation Expiry
- `cancelOrder` permits cancellation by the order owner **only** while `PENDING_PAYMENT` + `UNPAID`, or by staff with `manage_orders`. Restores deducted stock (`CANCELLATION_RETURN`) or releases reserved stock (`RESERVATION_RELEASE`) atomically inside a transaction.
- `releaseExpiredInventoryReservations` releases stale `RESERVE_THEN_DEDUCT` reservations back to available stock with `inventoryMovements` audit entries.

## Honest Financial Reporting
- **Gross Order Value** sums all non-cancelled order totals placed.
- **Verified Collected Revenue** sums **only** orders with `paymentStatus === 'PAID'`.
- Pending/unpaid orders are **never** presented as collected revenue.
