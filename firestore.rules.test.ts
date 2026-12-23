/**
 * AURA Spa & Wellness — Phase 2.01 Firestore & Storage Security Rules Test Suite
 *
 * Run against the Firebase Emulator Suite once Java + `@firebase/rules-unit-testing`
 * are installed:
 *   npm i -D @firebase/rules-unit-testing
 *   firebase emulators:exec --only firestore,storage "npx tsx firestore.rules.test.ts"
 *
 * Covers the original "Dirty Dozen" adversarial payloads plus Phase 2.01 hardened
 * cases (phoneVerified spoofing, terminal booking locks, javascript: URL injection,
 * suspended staff claim checks, path traversal, andStorage MIME/extension mismatches).
 */

export interface SecurityTestCase {
  id: string;
  target: 'firestore' | 'storage';
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete' | 'write';
  actor:
    | 'unauth'
    | 'customerA'
    | 'operator'
    | 'suspendedStaff'
    | 'receptionist'
    | 'accountant'
    | 'unverifiedAdmin'
    | 'superAdmin';
  expected: 'ALLOW' | 'DENY';
  payloadSummary: string;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 'DD-01',
    target: 'firestore',
    name: 'Cross-user profile read',
    collectionPath: 'users/customerB',
    operation: 'get',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: 'Customer A reading Customer B private profile document',
  },
  {
    id: 'DD-02',
    target: 'firestore',
    name: 'Customer self-promotion on create',
    collectionPath: 'users/customerA',
    operation: 'create',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: '{ uid: "customerA", accountType: "ADMIN", status: "ACTIVE" }',
  },
  {
    id: 'DD-03',
    target: 'firestore',
    name: 'Ghost field shadow update on profile',
    collectionPath: 'users/customerA',
    operation: 'update',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: '{ isVerified: true, role: "SUPER_ADMIN" }',
  },
  {
    id: 'DD-04',
    target: 'firestore',
    name: 'Email spoof without email_verified',
    collectionPath: 'services/massage-01',
    operation: 'create',
    actor: 'unverifiedAdmin',
    expected: 'DENY',
    payloadSummary: 'Token email matches bootstrap admin but email_verified is false',
  },
  {
    id: 'DD-05',
    target: 'firestore',
    name: 'Direct staff privilege escalation',
    collectionPath: 'staff/customerA',
    operation: 'create',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: '{ uid: "customerA", role: "SUPER_ADMIN", status: "ACTIVE" }',
  },
  {
    id: 'DD-06',
    target: 'firestore',
    name: 'Forged audit log write',
    collectionPath: 'auditLogs/forged-01',
    operation: 'create',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: '{ action: "BYPASS", result: "SUCCESS" }',
  },
  {
    id: 'DD-07',
    target: 'firestore',
    name: 'Tampered payment webhook event',
    collectionPath: 'paymentEvents/pe-01',
    operation: 'create',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: '{ paymentId: "p1", provider: "CHAPA", status: "PAID" }',
  },
  {
    id: 'DD-08',
    target: 'firestore',
    name: 'Blanket customer list scraping',
    collectionPath: 'users',
    operation: 'list',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: 'Unscoped collection list query on /users',
  },
  {
    id: 'DD-09',
    target: 'firestore',
    name: 'ID poisoning exceeding 128 chars',
    collectionPath: `customerPreferences/${'a'.repeat(160)}`,
    operation: 'create',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: 'Oversized path variable rejected by isValidId()',
  },
  {
    id: 'DD-10',
    target: 'firestore',
    name: 'AM/PM time format injection',
    collectionPath: 'staffSchedules/sched-01',
    operation: 'create',
    actor: 'superAdmin',
    expected: 'DENY',
    payloadSummary: '{ startTime: "02:30 PM", endTime: "05:00 PM" }',
  },
  {
    id: 'DD-11',
    target: 'firestore',
    name: 'Phone number value poisoning',
    collectionPath: 'users/customerA',
    operation: 'update',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: '{ phoneNumber: true }',
  },
  {
    id: 'DD-12',
    target: 'firestore',
    name: 'Operator accessing financial ledger',
    collectionPath: 'payments',
    operation: 'list',
    actor: 'operator',
    expected: 'DENY',
    payloadSummary: 'MASSAGE_OPERATOR attempting to list /payments',
  },
];

export const PHASE_201_HARDENING_CASES: SecurityTestCase[] = [
  {
    id: 'H-01',
    target: 'firestore',
    name: 'Customer spoofing phoneVerified false -> true',
    collectionPath: 'users/customerA',
    operation: 'update',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: '{ phoneVerified: true } without changing through verified OTP flow',
  },
  {
    id: 'H-02',
    target: 'firestore',
    name: 'Customer changing phone resets phoneVerified true -> false',
    collectionPath: 'users/customerA',
    operation: 'update',
    actor: 'customerA',
    expected: 'ALLOW',
    payloadSummary: '{ phoneNumber: "+251911000002", phoneVerified: false }',
  },
  {
    id: 'H-03',
    target: 'firestore',
    name: 'Customer creating booking pre-marked as PAID',
    collectionPath: 'bookings/bk-spoof',
    operation: 'create',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: '{ bookingSource: "ONLINE", paymentStatus: "PAID", amountPaidETB: 5000 }',
  },
  {
    id: 'H-04',
    target: 'firestore',
    name: 'Operator reopening CANCELLED terminal booking',
    collectionPath: 'bookings/bk-cancelled',
    operation: 'update',
    actor: 'operator',
    expected: 'DENY',
    payloadSummary: '{ bookingStatus: "CONFIRMED" } on terminal status CANCELLED',
  },
  {
    id: 'H-05',
    target: 'firestore',
    name: 'CMS javascript: URL injection',
    collectionPath: 'websiteContent/main',
    operation: 'update',
    actor: 'superAdmin',
    expected: 'DENY',
    payloadSummary: '{ googleMapsUrl: "javascript:alert(1)" }',
  },
  {
    id: 'H-06',
    target: 'firestore',
    name: 'Receptionist editing system settings',
    collectionPath: 'systemSettings/main',
    operation: 'update',
    actor: 'receptionist',
    expected: 'DENY',
    payloadSummary: 'RECEPTIONIST attempting write to /systemSettings/main',
  },
  {
    id: 'H-07',
    target: 'firestore',
    name: 'Accountant editing staff roster',
    collectionPath: 'staff/operator-01',
    operation: 'update',
    actor: 'accountant',
    expected: 'DENY',
    payloadSummary: 'ACCOUNTANT attempting role/status change on /staff',
  },
  {
    id: 'H-08',
    target: 'firestore',
    name: 'Suspended staff reading customer directory',
    collectionPath: 'users',
    operation: 'list',
    actor: 'suspendedStaff',
    expected: 'DENY',
    payloadSummary: 'Staff doc has status: "SUSPENDED"; hasActiveStaffDoc() returns false',
  },
  {
    id: 'H-09',
    target: 'firestore',
    name: 'Protected SUPER_ADMIN role deactivation',
    collectionPath: 'roles/SUPER_ADMIN',
    operation: 'update',
    actor: 'superAdmin',
    expected: 'DENY',
    payloadSummary: '{ active: false, protected: false } rejected by protected role guard',
  },
  {
    id: 'H-10',
    target: 'storage',
    name: 'Customer overwriting another customer avatar',
    collectionPath: 'customer-avatars/customerB/avatar.png',
    operation: 'write',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: 'request.auth.uid != uid rejected',
  },
  {
    id: 'H-11',
    target: 'storage',
    name: 'Disguised HTML script uploaded as image',
    collectionPath: 'services/svc-01/payload.html',
    operation: 'write',
    actor: 'superAdmin',
    expected: 'DENY',
    payloadSummary: 'Extension regex rejects .html even if contentType is spoofed',
  },
  {
    id: 'H-12',
    target: 'storage',
    name: 'Suspended manager claim uploading CMS asset',
    collectionPath: 'website-content/main/banner.webp',
    operation: 'write',
    actor: 'suspendedStaff',
    expected: 'DENY',
    payloadSummary: 'staffStatus != "ACTIVE" blocks upload in isStaffAdminClaim()',
  },
  {
    id: 'H-13',
    target: 'storage',
    name: 'Unauthenticated read of private document',
    collectionPath: 'documents/customerA/id.pdf',
    operation: 'get',
    actor: 'unauth',
    expected: 'DENY',
    payloadSummary: 'Private /documents/{uid} never allows unauthenticated reads',
  },
];

export const POSITIVE_CASES: SecurityTestCase[] = [
  {
    id: 'POS-01',
    target: 'firestore',
    name: 'Public reads active services catalog',
    collectionPath: 'services/aromatherapy',
    operation: 'get',
    actor: 'unauth',
    expected: 'ALLOW',
    payloadSummary: 'Service document has active: true',
  },
  {
    id: 'POS-02',
    target: 'firestore',
    name: 'Public reads business settings',
    collectionPath: 'businessSettings/main',
    operation: 'get',
    actor: 'unauth',
    expected: 'ALLOW',
    payloadSummary: 'Public location, hours, ETB currency, Africa/Addis_Ababa timezone',
  },
  {
    id: 'POS-03',
    target: 'firestore',
    name: 'Customer creates own CUSTOMER profile',
    collectionPath: 'users/customerA',
    operation: 'create',
    actor: 'customerA',
    expected: 'ALLOW',
    payloadSummary: 'uid == auth.uid, accountType == "CUSTOMER", phoneVerified == false, serverTimestamp',
  },
  {
    id: 'POS-04',
    target: 'firestore',
    name: 'Verified Super Admin manages staff invitations',
    collectionPath: 'staffInvitations/inv-01',
    operation: 'create',
    actor: 'superAdmin',
    expected: 'ALLOW',
    payloadSummary: 'emailNormalized, valid role enum, status: "PENDING", invitedBy == auth.uid, expiresAt > request.time',
  },
  {
    id: 'POS-05',
    target: 'storage',
    name: 'Customer uploads valid WEBP avatar <= 5MB',
    collectionPath: 'customer-avatars/customerA/portrait.webp',
    operation: 'write',
    actor: 'customerA',
    expected: 'ALLOW',
    payloadSummary: 'Owner UID matches, image/webp contentType, .webp extension, <= 5 MB',
  },
];

export const PHASE_202_SHOP_CASES: SecurityTestCase[] = [
  {
    id: 'SHOP-01',
    target: 'firestore',
    name: 'Public reads PUBLISHED + active product',
    collectionPath: 'products/prod-body-oil',
    operation: 'get',
    actor: 'unauth',
    expected: 'ALLOW',
    payloadSummary: 'status == "PUBLISHED" && active == true',
  },
  {
    id: 'SHOP-02',
    target: 'firestore',
    name: 'Public blocked from reading DRAFT product',
    collectionPath: 'products/prod-draft-01',
    operation: 'get',
    actor: 'unauth',
    expected: 'DENY',
    payloadSummary: 'status == "DRAFT" hidden from storefront and public clients',
  },
  {
    id: 'SHOP-03',
    target: 'firestore',
    name: 'Customer blocked from reading another customer cart',
    collectionPath: 'carts/customerB',
    operation: 'get',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: 'Strict UID isolation on /carts/{uid}',
  },
  {
    id: 'SHOP-04',
    target: 'firestore',
    name: 'Customer blocked from creating forged order directly',
    collectionPath: 'orders/ord-forged',
    operation: 'create',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: '{ totalETB: 1, paymentStatus: "PAID" } — orders client writes denied',
  },
  {
    id: 'SHOP-05',
    target: 'firestore',
    name: 'Customer blocked from modifying order status or price',
    collectionPath: 'orders/ord-01',
    operation: 'update',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: '{ paymentStatus: "PAID", orderStatus: "COMPLETED" } denied on client',
  },
  {
    id: 'SHOP-06',
    target: 'firestore',
    name: 'Customer blocked from reading another customer order',
    collectionPath: 'orders/ord-customerB',
    operation: 'get',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: 'customerUid != request.auth.uid denied',
  },
  {
    id: 'SHOP-07',
    target: 'firestore',
    name: 'Client blocked from writing inventoryMovements ledger',
    collectionPath: 'inventoryMovements/mov-fake',
    operation: 'create',
    actor: 'superAdmin',
    expected: 'DENY',
    payloadSummary: 'Immutable ledger — strictly Cloud Functions Admin SDK writes',
  },
  {
    id: 'SHOP-08',
    target: 'firestore',
    name: 'Operator blocked from editing products catalog',
    collectionPath: 'products/prod-body-oil',
    operation: 'update',
    actor: 'operator',
    expected: 'DENY',
    payloadSummary: 'MASSAGE_OPERATOR lacks manage_products permission',
  },
  {
    id: 'SHOP-09',
    target: 'firestore',
    name: 'Accountant blocked from editing products catalog',
    collectionPath: 'products/prod-body-oil',
    operation: 'update',
    actor: 'accountant',
    expected: 'DENY',
    payloadSummary: 'ACCOUNTANT only has view_orders and view_shop_reports',
  },
  {
    id: 'SHOP-10',
    target: 'firestore',
    name: 'Direct client delete of product blocked (archive only)',
    collectionPath: 'products/prod-body-oil',
    operation: 'delete',
    actor: 'superAdmin',
    expected: 'DENY',
    payloadSummary: 'Products must be archived to preserve historical order integrity',
  },
  {
    id: 'SHOP-11',
    target: 'storage',
    name: 'Unauthenticated read of private draft product image blocked',
    collectionPath: 'product-drafts/prod-draft-01/shot.webp',
    operation: 'get',
    actor: 'unauth',
    expected: 'DENY',
    payloadSummary: '/product-drafts/ requires isStaffAdminClaim()',
  },
  {
    id: 'SHOP-12',
    target: 'storage',
    name: 'Customer blocked from uploading published product image',
    collectionPath: 'products/prod-01/evil.jpg',
    operation: 'write',
    actor: 'customerA',
    expected: 'DENY',
    payloadSummary: 'Public product uploads require isStaffAdminClaim()',
  },
];

if (typeof process !== 'undefined' && process.argv[1]?.includes('firestore.rules.test')) {
  const total =
    DIRTY_DOZEN_CASES.length +
    PHASE_201_HARDENING_CASES.length +
    POSITIVE_CASES.length +
    PHASE_202_SHOP_CASES.length;
  console.log(
    `Loaded ${total} security rule specifications (${DIRTY_DOZEN_CASES.length} Dirty Dozen, ${PHASE_201_HARDENING_CASES.length} Phase 2.01 hardening, ${POSITIVE_CASES.length} positive, ${PHASE_202_SHOP_CASES.length} Phase 2.02 shop).`
  );
  console.log(
    'Emulator execution note: requires Java Runtime (missing in this sandbox) and devDependency @firebase/rules-unit-testing.'
  );
}
