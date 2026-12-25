/**
 * Single registry of all AURA Phase 2 Firestore collection paths.
 */
export const COLLECTIONS = {
  users: 'users',
  customerPreferences: 'customerPreferences',
  staff: 'staff',
  staffInvitations: 'staffInvitations',
  roles: 'roles',
  services: 'services',
  serviceCategories: 'serviceCategories',
  resources: 'resources',
  staffSchedules: 'staffSchedules',
  bookings: 'bookings',
  payments: 'payments',
  paymentEvents: 'paymentEvents',
  refunds: 'refunds',
  auditLogs: 'auditLogs',
  businessSettings: 'businessSettings',
  websiteContent: 'websiteContent',
  promotions: 'promotions',
  notifications: 'notifications',
  analyticsEvents: 'analyticsEvents',
  resourceReservations: 'resourceReservations',
  systemSettings: 'systemSettings',
  // Phase 2.02 Commerce collections
  products: 'products',
  productCategories: 'productCategories',
  carts: 'carts',
  orders: 'orders',
  inventoryMovements: 'inventoryMovements',
  shopSettings: 'shopSettings',
  // Phase 1.08 Immutable Financial Ledger
  financialLedger: 'financialLedger',
} as const;
