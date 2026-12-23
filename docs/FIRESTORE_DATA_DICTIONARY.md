# AURA Spa & Wellness — Firestore Data Dictionary

**Database ID:** `ai-studio-auraspawellness-ceff485b-3816-4c39-b5e4-35a037541d99`
**Project ID:** `starlit-seeker-bhl8x`
**Timezone:** `Africa/Addis_Ababa` (UTC+03:00) — strict 24-hour `HH:mm`
**Currency:** `ETB` (nullable until officially confirmed — no invented prices/durations/capacities)

---

## Canonical Registry (`src/services/firestore/collections.ts`)

All 27 collections below are protected by default-deny rules in `/firestore.rules`.

### 1. `users/{uid}`
- **Purpose:** Authenticated customer identity & contact profile.
- **Document ID:** Firebase Auth `uid`.
- **Key Fields:** `uid`, `displayName`, `firstName`, `lastName`, `email`, `emailNormalized`, `emailVerified`, `photoURL` (`https?://` or `null`), `phoneNumber`, `phoneNumberNormalized` (E.164), `phoneVerified` (bool), `provider` (`google.com` | `phone`), `providerUserId`, `preferredLanguage` (`en`|`am`|`fr`|`ar`), `accountType` (`CUSTOMER`|`STAFF`|`ADMIN`), `status` (`ACTIVE`|`SUSPENDED`|`DEACTIVATED`), `createdAt`, `updatedAt`, `lastLoginAt`.
- **Access:** Owner (`get`, restricted `update`, `create` as `CUSTOMER` only); `RECEPTIONIST+` (`get`, `list`); `SUPER_ADMIN` (`update`, `delete`).
- **Relationships:** 1:1 `customerPreferences/{uid}`, 1:N `bookings.customerUid`, 1:N `payments.customerUid`.
- **Note:** Owner may reset `phoneVerified: true -> false` ONLY when changing `phoneNumber`; `false -> true` is blocked.

### 2. `customerPreferences/{uid}`
- **Purpose:** Non-sensitive wellness arrival preferences.
- **Document ID:** Firebase Auth `uid`.
- **Key Fields:** `uid`, `quietArrival` (bool), `appointmentReminders` (bool), `warmTowelNote` (string <= 400), `updatedAt`.
- **Access:** Owner only (`get`, `create`, `update`, `delete`). `list` denied.

### 3. `staff/{uid}`
- **Purpose:** Active/invited/suspended staff directory separate from customer accounts.
- **Document ID:** Firebase Auth `uid`.
- **Key Fields:** `uid`, `displayName`, `email`, `emailNormalized`, `photoURL`, `role` (8-role enum), `permissions` (list <= 40), `assignedServices` (list <= 40), `department`, `status` (`INVITED`|`ACTIVE`|`SUSPENDED`|`DEACTIVATED`), `invitationId`, `createdAt`, `updatedAt`, `activatedAt`, `lastActiveAt`.
- **Access:** Owner (`get`); `RECEPTIONIST+` (`get`, `list`); `SUPER_ADMIN` (`create`, `update`, `delete`, ideally via Cloud Functions).

### 4. `staffInvitations/{invitationId}`
- **Purpose:** Pending/accepted/expired/revoked email-locked staff onboarding invitations.
- **Document ID:** Generated ID (Cloud Function or `inv-*` client fallback).
- **Key Fields:** `emailNormalized`, `role`, `permissions`, `assignedServices`, `department`, `status` (`PENDING`|`ACCEPTED`|`EXPIRED`|`REVOKED`), `invitedBy`, `createdAt`, `expiresAt` (`> request.time` on create), `acceptedAt`, `acceptedByUid`.
- **Access:** Invited verified user (`get`/`list` where `emailNormalized == authEmailLower()`); `SUPER_ADMIN` (full management).

### 5. `roles/{roleId}`
- **Purpose:** Configurable RBAC role metadata & permission matrix.
- **Document ID:** Role code (e.g., `SUPER_ADMIN`, `MANAGER`).
- **Key Fields:** `roleId`, `name`, `description`, `permissions` (list <= 40), `active` (bool), `protected` (bool), `updatedAt`.
- **Access:** Any active staff (`get`); `MANAGER+` (`list`); `SUPER_ADMIN` (`create`/`update`/`delete`; `protected == true` roles cannot be deactivated, unprotected, or deleted).

### 6. `services/{serviceId}`
- **Purpose:** Public service catalog (nullable prices/durations until business confirms).
- **Key Fields:** `name`, `slug`, `category`, `description`, `shortDescription`, `imageURL`, `gallery`, `priceETB` (number >= 0 or `null`), `durationMinutes`, `depositPercentage` (0–100 or `null`), `minimumDepositETB`, `requiredResourceTypes`, `assignedStaffRoles`, `onlineBookingEnabled`, `active`, `displayOrder`, `translations` (map), `createdAt`, `updatedAt`.
- **Access:** Public (`get`/`list` where `active == true`); active staff (read all); `MANAGER+` (`create`/`update`); `SUPER_ADMIN` (`delete`).

### 7. `serviceCategories/{categoryId}`
- **Purpose:** Grouping categories for spa & wellness services.
- **Key Fields:** `name`, `slug`, `description`, `displayOrder`, `active`, `updatedAt`.
- **Access:** Public (`get`, `list` where `active == true`); `MANAGER+` (`create`/`update`); `SUPER_ADMIN` (`delete`).

### 8. `resources/{resourceId}`
- **Purpose:** Physical spa rooms, suites, chambers, chairs, and stations.
- **Key Fields:** `name`, `type`, `capacity` (number or `null` until confirmed), `location`, `active`, `description`, `createdAt`, `updatedAt`.
- **Access:** Any active staff (`get`, `list`); `MANAGER+` (`create`/`update`); `SUPER_ADMIN` (`delete`).

### 9. `staffSchedules/{scheduleId}`
- **Purpose:** Daily staff shifts using strict 24-hour `HH:mm`.
- **Key Fields:** `staffUid`, `workingDate` (`YYYY-MM-DD`), `startTime` (`HH:mm`), `endTime` (`HH:mm`), `breaks` (list <= 10), `availabilityStatus` (`AVAILABLE`|`OFF`|`LEAVE`|`SUSPENDED`), `createdAt`, `updatedAt`.
- **Access:** Staff owner (`get`/`list`); `RECEPTIONIST+` (`get`/`list`); `MANAGER+` (`create`/`update`/`delete`).

### 10. `bookings/{bookingId}`
- **Purpose:** Appointment records (schema & rules ready; atomic slot engine deferred to Phase 3).
- **Key Fields:** `bookingReference`, `customerUid`, `customerNameSnapshot`, `customerPhoneSnapshot`, `customerEmailSnapshot`, `serviceIds`, `serviceNameSnapshots`, `bookingDate` (`YYYY-MM-DD`), `startTime` (`HH:mm`), `endTime` (`HH:mm`), `assignedStaffUids`, `resourceIds`, `bookingSource` (`ONLINE`|`PHONE`|`WALK_IN`|`ADMIN`), `bookingStatus`, `paymentStatus`, `priceETB`, `depositRequiredETB`, `amountPaidETB`, `remainingBalanceETB`, `customerNotes`, `internalNotes`, `createdByUid`, `createdAt`, `updatedAt`.
- **Access:** Customer owner, assigned active operator, or `RECEPTIONIST+`. Terminal statuses (`CANCELLED`, `COMPLETED`, `NO_SHOW`) are locked unless `SUPER_ADMIN`. Customers creating `ONLINE` bookings must start as `UNPAID`/`PENDING` with `amountPaidETB == 0`.

### 11. `payments/{paymentId}`
- **Purpose:** Financial payment records (writes deferred to Phase 4 server webhooks).
- **Access:** Customer owner or finance-authorized (`ACCOUNTANT`, `MANAGER`, `SUPER_ADMIN`). Operators denied. Client writes denied.

### 12. `paymentEvents/{eventId}`
- **Purpose:** Raw Chapa/Telebirr webhook logs (server-only writes).
- **Access:** Finance-authorized (`get`/`list`). Client writes denied.

### 13. `refunds/{refundId}`
- **Purpose:** Refund requests and statuses.
- **Access:** Customer owner or finance-authorized (`get`/`list`). Client writes denied.

### 14. `auditLogs/{auditId}`
- **Purpose:** Immutable security & operations audit trail with `requestId` correlation.
- **Key Fields:** `requestId`, `actorUid`, `actorEmail`, `actorRole`, `action`, `targetCollection`, `targetId`, `description`, `before`, `after`, `result` (`SUCCESS`|`DENIED`|`FAILED`), `source`, `timestamp`.
- **Access:** `MANAGER+` (`get`/`list`). Client writes, updates, and deletes **strictly denied**.

### 15. `businessSettings/{settingId}` (canonical doc: `main`)
- **Purpose:** Global business identity & policies (`currency: "ETB"`, `timezone: "Africa/Addis_Ababa"`).
- **Access:** Public `get`; `list` denied; `SUPER_ADMIN` (`create`/`update`); `delete` denied.

### 16. `websiteContent/{contentId}` (canonical doc: `main`)
- **Purpose:** Public homepage/wellness copy, Google Maps link (`https?://`), social links, opening hours, and Storage-backed construction/interior gallery metadata.
- **Access:** Public `get`; `MANAGER+` (`list`/`create`/`update`); `SUPER_ADMIN` (`delete`).

### 17. `promotions/{promotionId}`
- **Purpose:** Promotional offers with active window metadata.
- **Access:** Public (`active == true`); `MANAGER+` (`create`/`update`); `SUPER_ADMIN` (`delete`).

### 18. `notifications/{notificationId}`
- **Purpose:** Recipient-scoped in-app notifications.
- **Access:** Recipient (`get`/`list`, `update` ONLY `read` boolean); `SUPER_ADMIN` (`create`/`delete`).

### 19. `analyticsEvents/{eventId}`
- **Purpose:** Privacy-safe non-PII event intake (`eventName`, `environment`, optional `serviceId`, `language`, `createdAt`).
- **Access:** Public write-only `create` with strict field allowlist; `MANAGER+` (`get`/`list`); `update`/`delete` denied.

### 20. `resourceReservations/{reservationId}`
- **Purpose:** Future Phase 3 atomic slot-locking collection.
- **Access:** `RECEPTIONIST+` (`get`/`list`). Client writes denied.

### 21. `systemSettings/{settingId}`
- **Purpose:** Internal privileged configuration flags.
- **Access:** `SUPER_ADMIN` only.

---

## Phase 2.02 E-Commerce Shop Collections

### 22. `products/{productId}`
- **Purpose:** First-party AURA cosmetics, skincare, and wellness product catalog.
- **Key Fields:** `name`, `slug`, `shortDescription`, `description`, `categoryId`, `sku`, `images` (`https?://` Storage refs only, `<= 12`), `priceETB` (number >= 0 or `null`), `compareAtPriceETB`, `status` (`DRAFT`|`PUBLISHED`|`UNPUBLISHED`|`ARCHIVED`), `active` (bool; must be `false` when `ARCHIVED`), `trackInventory`, `stockQuantity`, `reservedQuantity`, `lowStockThreshold`, `variants` (`<= 20`), `cosmeticInformation`, `createdAt`, `updatedAt`, `createdBy`, `updatedBy`, `publishedAt`.
- **Access:** Public `get`/`list` strictly when `status == 'PUBLISHED' && active == true`; active staff with `manage_products` or `manage_inventory` read all; `manage_products` / `SUPER_ADMIN` write; client `delete` **denied** (archive instead).

### 23. `productCategories/{categoryId}`
- **Purpose:** Shop product categories and display ordering.
- **Key Fields:** `name`, `slug`, `description`, `image` (`https?://` or `null`), `imageStoragePath`, `displayOrder`, `active`, `createdAt`, `updatedAt`.
- **Access:** Public `get`/`list` strictly when `active == true`; `manage_categories` / `SUPER_ADMIN` write; client `delete` **denied**.

### 24. `carts/{uid}`
- **Purpose:** Persistent owner-isolated shopping cart (merged with guest `localStorage` cart on sign-in).
- **Document ID:** Firebase Auth `uid`.
- **Key Fields:** `customerUid` (must equal `uid`), `items` (`<= 50`), `updatedAt`.
- **Access:** Strictly owner `isOwner(uid)` (`get`, `create`, `update`, `delete`); `list` **denied**.

### 25. `orders/{orderId}`
- **Purpose:** Customer product orders with immutable server-calculated snapshots and independent `orderStatus`, `paymentStatus`, and `fulfillmentStatus`.
- **Key Fields:** `orderNumber`, `customerUid`, `customerSnapshot`, `itemsSnapshot`, `subtotalETB`, `deliveryFeeETB`, `discountETB`, `totalETB`, `deliveryMethod` (`COLLECTION`|`DELIVERY`), `deliveryAddressSnapshot`, `collectionLocationSnapshot`, `paymentMethodPreference`, `providerReference`, `customerNotes`, `internalNotes`, `orderStatus`, `paymentStatus`, `fulfillmentStatus`, `inventoryPolicyUsed`, `statusTimeline`, `idempotencyKey`, `reservationExpiresAt`, `createdBy`, `createdAt`, `updatedAt`.
- **Access:** Customer owner or authorized staff (`RECEPTIONIST`, `ACCOUNTANT`, `MANAGER`, `SUPER_ADMIN`, or explicit `view_orders`/`manage_orders`). **All client writes strictly denied** (Cloud Functions `createOrder`, `cancelOrder`, `updateOrderFulfillment`, `releaseExpiredInventoryReservations` only).

### 26. `inventoryMovements/{movementId}`
- **Purpose:** Immutable stock ledger recording every sale deduction, reservation, release, return, restock, loss, or manual adjustment.
- **Key Fields:** `productId`, `productName`, `variantId`, `movementType`, `quantity`, `previousQuantity`, `resultingQuantity`, `reason`, `referenceType` (`ORDER`|`ADMIN`|`SYSTEM`), `referenceId`, `actorUid`, `createdAt`.
- **Access:** `MANAGER`, `SUPER_ADMIN`, or explicit `manage_inventory` (`get`/`list`). **All client writes strictly denied** (Cloud Functions only).

### 27. `shopSettings/{settingId}` (canonical doc: `main`)
- **Purpose:** Global shop configuration (`currency: "ETB"`, collection/delivery toggles, fee, minimum order, reservation expiry, inventory policy, checkout policies).
- **Access:** Public `get`; `list` denied; `SUPER_ADMIN` or explicit `manage_shop_settings` (`create`/`update`); `delete` denied.

