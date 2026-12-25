import { randomUUID } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

/**
 * AURA Spa & Wellness — Phase 2.01 Privileged Cloud Functions (TypeScript)
 *
 * Deployment requires Firebase Blaze plan and server-side configuration:
 *   firebase functions:secrets:set AURA_BOOTSTRAP_ADMIN_EMAIL
 *   firebase deploy --only functions
 *
 * All functions enforce:
 * 1. Explicit Functions region (matches client VITE_FIREBASE_FUNCTIONS_REGION)
 * 2. Verified Firebase Authentication (`request.auth.token.email_verified === true`)
 * 3. Server-side RBAC checks against `staff/{uid}` or `AURA_BOOTSTRAP_ADMIN_EMAIL`
 * 4. Strict input validation & Firestore transactions for multi-document writes
 * 5. Immutable `auditLogs` entries with correlation `requestId` written solely by Admin SDK
 */

const FUNCTIONS_REGION = process.env.AURA_FUNCTIONS_REGION || 'us-central1';
setGlobalOptions({ region: FUNCTIONS_REGION, maxInstances: 10 });

const app = initializeApp();
const DATABASE_ID =
  process.env.AURA_FIRESTORE_DATABASE_ID ||
  'ai-studio-auraspawellness-ceff485b-3816-4c39-b5e4-35a037541d99';
const db = DATABASE_ID === '(default)' ? getFirestore(app) : getFirestore(app, DATABASE_ID);
const adminAuth = getAuth(app);

const VALID_ROLES = new Set([
  'SUPER_ADMIN',
  'MANAGER',
  'RECEPTIONIST',
  'MASSAGE_OPERATOR',
  'WELLNESS_OPERATOR',
  'NAIL_TECHNICIAN',
  'MENS_GROOMING_OPERATOR',
  'ACCOUNTANT',
]);

// Canonical server-side default permissions mirroring src/services/auth/permissions.ts
const ROLE_DEFAULT_PERMISSIONS: Record<string, string[]> = {
  SUPER_ADMIN: [
    'read_public',
    'manage_own_profile',
    'read_customers',
    'create_bookings',
    'edit_bookings',
    'view_assigned_appointments',
    'update_service_status',
    'view_financials',
    'manage_refunds',
    'manage_services',
    'manage_resources',
    'manage_schedules',
    'manage_cms',
    'manage_staff',
    'invite_staff',
    'change_roles',
    'view_audit_logs',
    'manage_settings',
    'access_reports',
    'manage_products',
    'manage_categories',
    'manage_inventory',
    'view_orders',
    'manage_orders',
    'manage_shop_settings',
    'view_shop_reports',
  ],
  MANAGER: [
    'read_public',
    'manage_own_profile',
    'read_customers',
    'create_bookings',
    'edit_bookings',
    'view_financials',
    'manage_services',
    'manage_resources',
    'manage_schedules',
    'manage_cms',
    'view_audit_logs',
    'access_reports',
    'manage_inventory',
    'view_orders',
    'manage_orders',
    'view_shop_reports',
  ],
  RECEPTIONIST: [
    'read_public',
    'manage_own_profile',
    'read_customers',
    'create_bookings',
    'edit_bookings',
    'view_orders',
  ],
  MASSAGE_OPERATOR: [
    'read_public',
    'manage_own_profile',
    'view_assigned_appointments',
    'update_service_status',
  ],
  WELLNESS_OPERATOR: [
    'read_public',
    'manage_own_profile',
    'view_assigned_appointments',
    'update_service_status',
  ],
  NAIL_TECHNICIAN: [
    'read_public',
    'manage_own_profile',
    'view_assigned_appointments',
    'update_service_status',
  ],
  MENS_GROOMING_OPERATOR: [
    'read_public',
    'manage_own_profile',
    'view_assigned_appointments',
    'update_service_status',
  ],
  ACCOUNTANT: [
    'read_public',
    'manage_own_profile',
    'view_financials',
    'manage_refunds',
    'access_reports',
    'view_orders',
    'view_shop_reports',
  ],
};

const ALLOWED_BUSINESS_SETTING_KEYS = new Set([
  'businessName',
  'location',
  'supportedLanguages',
  'openingHours',
  'contactInformation',
  'bookingPolicy',
  'depositPolicy',
  'cancellationPolicy',
]);

function isSafeHttpUrl(val: unknown): boolean {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return true;
  return /^https?:\/\//i.test(trimmed);
}

function sanitizeAuditSnapshot(
  obj: Record<string, unknown> | null | undefined
): Record<string, unknown> | null {
  if (!obj) return null;
  const blocked = new Set(['token', 'password', 'credential', 'secret', 'apiKey']);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (blocked.has(k)) continue;
    out[k] = typeof v === 'string' ? v.slice(0, 240) : v;
  }
  return out;
}

async function writeAuditLog(params: {
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetCollection: string;
  targetId: string;
  description: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  result: 'SUCCESS' | 'DENIED' | 'FAILED';
  source: string;
  requestId?: string;
}) {
  await db.collection('auditLogs').add({
    requestId: params.requestId ?? randomUUID(),
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    actorRole: params.actorRole,
    action: params.action,
    targetCollection: params.targetCollection,
    targetId: params.targetId,
    description: params.description.slice(0, 500),
    before: sanitizeAuditSnapshot(params.before),
    after: sanitizeAuditSnapshot(params.after),
    result: params.result,
    source: params.source,
    timestamp: FieldValue.serverTimestamp(),
  });
}

function requireVerifiedAuth(authContext?: { uid: string; token: Record<string, unknown> }) {
  if (!authContext || authContext.token.email_verified !== true) {
    throw new HttpsError('unauthenticated', 'A verified Google account is required.');
  }
  return {
    uid: authContext.uid,
    email: String(authContext.token.email ?? '').trim().toLowerCase(),
  };
}

async function requireSuperAdmin(
  authContext?: { uid: string; token: Record<string, unknown> },
  requestId?: string
) {
  const actor = requireVerifiedAuth(authContext);
  const bootstrapEmail = (process.env.AURA_BOOTSTRAP_ADMIN_EMAIL ?? '').trim().toLowerCase();
  if (bootstrapEmail && actor.email === bootstrapEmail) {
    return { ...actor, role: 'SUPER_ADMIN' };
  }
  const staffSnap = await db.collection('staff').doc(actor.uid).get();
  const data = staffSnap.data();
  if (!staffSnap.exists || data?.status !== 'ACTIVE' || data?.role !== 'SUPER_ADMIN') {
    await writeAuditLog({
      requestId,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: String(data?.role ?? 'CUSTOMER'),
      action: 'UNAUTHORIZED_ADMIN_ATTEMPT',
      targetCollection: 'staff',
      targetId: actor.uid,
      description: 'Denied privileged admin operation.',
      result: 'DENIED',
      source: 'cloud-functions',
    });
    throw new HttpsError('permission-denied', 'Super Admin authorization required.');
  }
  return { ...actor, role: 'SUPER_ADMIN' };
}

async function requireStaffPermission(
  authContext: { uid: string; token: Record<string, unknown> } | undefined,
  permission: string,
  requestId: string
) {
  const actor = requireVerifiedAuth(authContext);
  const bootstrapEmail = (process.env.AURA_BOOTSTRAP_ADMIN_EMAIL ?? '').trim().toLowerCase();
  if (bootstrapEmail && actor.email === bootstrapEmail) {
    return { ...actor, role: 'SUPER_ADMIN' };
  }
  const staffSnap = await db.collection('staff').doc(actor.uid).get();
  const data = staffSnap.data();
  const role = String(data?.role ?? 'CUSTOMER');
  const perms: string[] = Array.isArray(data?.permissions)
    ? data.permissions.map((p: unknown) => String(p))
    : (ROLE_DEFAULT_PERMISSIONS[role] ?? []);
  const allowed =
    staffSnap.exists &&
    data?.status === 'ACTIVE' &&
    (role === 'SUPER_ADMIN' || perms.includes(permission));
  if (!allowed) {
    await writeAuditLog({
      requestId,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: role,
      action: `UNAUTHORIZED_${permission.toUpperCase()}_ATTEMPT`,
      targetCollection: 'staff',
      targetId: actor.uid,
      description: `Denied operation requiring ${permission}.`,
      result: 'DENIED',
      source: 'cloud-functions',
    });
    throw new HttpsError('permission-denied', `Permission "${permission}" is required.`);
  }
  return { ...actor, role };
}

/**
 * 1. Controlled initial Super Admin bootstrap using server env AURA_BOOTSTRAP_ADMIN_EMAIL.
 *    Preserves original `createdAt` on repeat calls.
 */
export const bootstrapSuperAdmin = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = requireVerifiedAuth(request.auth);
  const configured = (process.env.AURA_BOOTSTRAP_ADMIN_EMAIL ?? '').trim().toLowerCase();
  if (!configured) {
    throw new HttpsError(
      'failed-precondition',
      'AURA_BOOTSTRAP_ADMIN_EMAIL is not configured on the server.'
    );
  }
  if (actor.email !== configured) {
    throw new HttpsError(
      'permission-denied',
      'Authenticated email does not match bootstrap administrator.'
    );
  }

  const staffRef = db.collection('staff').doc(actor.uid);
  await db.runTransaction(async (tx) => {
    const existing = await tx.get(staffRef);
    const payload: Record<string, unknown> = {
      uid: actor.uid,
      email: actor.email,
      emailNormalized: actor.email,
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      department: 'Executive',
      assignedServices: existing.exists ? (existing.data()?.assignedServices ?? []) : [],
      permissions: ROLE_DEFAULT_PERMISSIONS.SUPER_ADMIN,
      activatedAt: existing.exists ? (existing.data()?.activatedAt ?? FieldValue.serverTimestamp()) : FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (!existing.exists || !existing.data()?.createdAt) {
      payload.createdAt = FieldValue.serverTimestamp();
    }
    tx.set(staffRef, payload, { merge: true });
  });

  await adminAuth.setCustomUserClaims(actor.uid, {
    auraRole: 'SUPER_ADMIN',
    staffStatus: 'ACTIVE',
  });
  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: 'SUPER_ADMIN',
    action: 'BOOTSTRAP_SUPER_ADMIN',
    targetCollection: 'staff',
    targetId: actor.uid,
    description: 'Initial Super Admin bootstrapped from server environment.',
    result: 'SUCCESS',
    source: 'bootstrapSuperAdmin',
  });
  return { ok: true, role: 'SUPER_ADMIN' };
});

/**
 * 2. Create staff invitation (Super Admin only). Populates canonical role permissions.
 */
export const createStaffInvitation = onCall(async (request) => {
  const requestId = randomUUID();
  const admin = await requireSuperAdmin(request.auth, requestId);
  const emailNormalized = String(request.data?.email ?? '').trim().toLowerCase();
  const role = String(request.data?.role ?? '');
  const department = String(request.data?.department ?? '').trim().slice(0, 80);
  const assignedServices = Array.isArray(request.data?.assignedServices)
    ? request.data.assignedServices
        .filter((item: unknown): item is string => typeof item === 'string')
        .map((s) => s.slice(0, 64))
        .slice(0, 20)
    : [];
  const expiresInDays = Math.min(Math.max(Number(request.data?.expiresInDays ?? 7) || 7, 1), 30);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalized) || emailNormalized.length > 200) {
    throw new HttpsError('invalid-argument', 'Valid email address is required.');
  }
  if (!VALID_ROLES.has(role)) {
    throw new HttpsError('invalid-argument', 'Invalid staff role.');
  }

  const dup = await db
    .collection('staffInvitations')
    .where('emailNormalized', '==', emailNormalized)
    .where('status', '==', 'PENDING')
    .limit(5)
    .get();
  const nowMs = Date.now();
  const activeDup = dup.docs.find((d) => {
    const exp = d.data().expiresAt;
    return !exp || typeof exp.toMillis !== 'function' || exp.toMillis() > nowMs;
  });
  if (activeDup) {
    throw new HttpsError(
      'already-exists',
      'An active pending invitation already exists for this email.'
    );
  }

  const permissions = ROLE_DEFAULT_PERMISSIONS[role] ?? [];
  const expiresAt = Timestamp.fromMillis(nowMs + expiresInDays * 86400 * 1000);
  const ref = db.collection('staffInvitations').doc();
  await ref.set({
    emailNormalized,
    role,
    permissions,
    assignedServices,
    department,
    status: 'PENDING',
    invitedBy: admin.uid,
    createdAt: FieldValue.serverTimestamp(),
    expiresAt,
  });

  await writeAuditLog({
    requestId,
    actorUid: admin.uid,
    actorEmail: admin.email,
    actorRole: admin.role,
    action: 'CREATE_STAFF_INVITATION',
    targetCollection: 'staffInvitations',
    targetId: ref.id,
    description: `Invited ${emailNormalized} as ${role}.`,
    after: { emailNormalized, role, department, status: 'PENDING', permissionsCount: permissions.length },
    result: 'SUCCESS',
    source: 'createStaffInvitation',
  });
  return { ok: true, invitationId: ref.id };
});

/**
 * 3. Accept staff invitation atomically via transaction (email match + expiry + anti-reuse).
 */
export const acceptStaffInvitation = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = requireVerifiedAuth(request.auth);
  const invitationId = String(request.data?.invitationId ?? '').trim();
  if (!invitationId || !/^[a-zA-Z0-9_-]{1,128}$/.test(invitationId)) {
    throw new HttpsError('invalid-argument', 'Valid invitation ID is required.');
  }

  const invRef = db.collection('staffInvitations').doc(invitationId);
  const staffRef = db.collection('staff').doc(actor.uid);

  const assignedRole = await db.runTransaction(async (tx) => {
    const snap = await tx.get(invRef);
    const existingStaff = await tx.get(staffRef);
    if (!snap.exists) {
      throw new HttpsError('not-found', 'Invitation not found.');
    }
    const inv = snap.data()!;
    if (inv.status !== 'PENDING') {
      throw new HttpsError('failed-precondition', `Invitation is ${inv.status} and cannot be reused.`);
    }
    if (String(inv.emailNormalized).toLowerCase() !== actor.email) {
      throw new HttpsError(
        'permission-denied',
        'Signed-in Google email does not match the invitation.'
      );
    }
    if (inv.expiresAt && typeof inv.expiresAt.toMillis === 'function' && inv.expiresAt.toMillis() < Date.now()) {
      tx.update(invRef, { status: 'EXPIRED' });
      throw new HttpsError('deadline-exceeded', 'This invitation has expired.');
    }
    const role = String(inv.role ?? '');
    if (!VALID_ROLES.has(role)) {
      throw new HttpsError('failed-precondition', 'Invitation contains an invalid role.');
    }

    const permissions =
      Array.isArray(inv.permissions) && inv.permissions.length > 0
        ? inv.permissions
        : (ROLE_DEFAULT_PERMISSIONS[role] ?? []);

    tx.update(invRef, {
      status: 'ACCEPTED',
      acceptedAt: FieldValue.serverTimestamp(),
      acceptedByUid: actor.uid,
    });

    const staffPayload: Record<string, unknown> = {
      uid: actor.uid,
      email: actor.email,
      emailNormalized: actor.email,
      role,
      permissions,
      assignedServices: Array.isArray(inv.assignedServices) ? inv.assignedServices : [],
      department: typeof inv.department === 'string' ? inv.department.slice(0, 80) : '',
      status: 'ACTIVE',
      invitationId,
      updatedAt: FieldValue.serverTimestamp(),
      activatedAt: FieldValue.serverTimestamp(),
    };
    if (!existingStaff.exists || !existingStaff.data()?.createdAt) {
      staffPayload.createdAt = FieldValue.serverTimestamp();
    }
    tx.set(staffRef, staffPayload, { merge: true });
    return role;
  });

  await adminAuth.setCustomUserClaims(actor.uid, {
    auraRole: assignedRole,
    staffStatus: 'ACTIVE',
  });
  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: assignedRole,
    action: 'ACCEPT_STAFF_INVITATION',
    targetCollection: 'staffInvitations',
    targetId: invitationId,
    description: `Activated staff profile for ${actor.email} (${assignedRole}).`,
    after: { role: assignedRole, status: 'ACTIVE' },
    result: 'SUCCESS',
    source: 'acceptStaffInvitation',
  });
  return { ok: true, role: assignedRole };
});

/**
 * 4. Revoke pending invitation atomically (verifies existence and PENDING state).
 */
export const revokeStaffInvitation = onCall(async (request) => {
  const requestId = randomUUID();
  const admin = await requireSuperAdmin(request.auth, requestId);
  const invitationId = String(request.data?.invitationId ?? '').trim();
  if (!invitationId || !/^[a-zA-Z0-9_-]{1,128}$/.test(invitationId)) {
    throw new HttpsError('invalid-argument', 'Valid invitation ID is required.');
  }

  const ref = db.collection('staffInvitations').doc(invitationId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      throw new HttpsError('not-found', 'Invitation not found.');
    }
    if (snap.data()?.status !== 'PENDING') {
      throw new HttpsError(
        'failed-precondition',
        `Only PENDING invitations can be revoked (current: ${snap.data()?.status}).`
      );
    }
    tx.update(ref, { status: 'REVOKED' });
  });

  await writeAuditLog({
    requestId,
    actorUid: admin.uid,
    actorEmail: admin.email,
    actorRole: admin.role,
    action: 'REVOKE_STAFF_INVITATION',
    targetCollection: 'staffInvitations',
    targetId: invitationId,
    description: `Revoked staff invitation ${invitationId}.`,
    before: { status: 'PENDING' },
    after: { status: 'REVOKED' },
    result: 'SUCCESS',
    source: 'revokeStaffInvitation',
  });
  return { ok: true };
});

/**
 * 5. Assign staff role + canonical permissions + refresh/revoke stale tokens.
 */
export const assignStaffRole = onCall(async (request) => {
  const requestId = randomUUID();
  const admin = await requireSuperAdmin(request.auth, requestId);
  const targetUid = String(request.data?.uid ?? '').trim();
  const newRole = String(request.data?.role ?? '');
  if (!targetUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid) || !VALID_ROLES.has(newRole)) {
    throw new HttpsError('invalid-argument', 'Valid uid and role are required.');
  }

  const ref = db.collection('staff').doc(targetUid);
  const prevRoleResult = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      throw new HttpsError('not-found', 'Staff profile does not exist.');
    }
    const data = snap.data()!;
    const bootstrapEmail = (process.env.AURA_BOOTSTRAP_ADMIN_EMAIL ?? '').trim().toLowerCase();
    if (bootstrapEmail && String(data.emailNormalized).toLowerCase() === bootstrapEmail && newRole !== 'SUPER_ADMIN') {
      throw new HttpsError(
        'failed-precondition',
        'Cannot demote the primary bootstrap Super Admin account.'
      );
    }
    const permissions = ROLE_DEFAULT_PERMISSIONS[newRole] ?? [];
    tx.update(ref, {
      role: newRole,
      permissions,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { role: String(data.role ?? 'UNKNOWN'), status: String(data.status ?? 'ACTIVE') };
  });

  await adminAuth.setCustomUserClaims(targetUid, {
    auraRole: prevRoleResult.status === 'ACTIVE' ? newRole : null,
    staffStatus: prevRoleResult.status,
  });
  await adminAuth.revokeRefreshTokens(targetUid);

  await writeAuditLog({
    requestId,
    actorUid: admin.uid,
    actorEmail: admin.email,
    actorRole: admin.role,
    action: 'ASSIGN_STAFF_ROLE',
    targetCollection: 'staff',
    targetId: targetUid,
    description: `Changed role from ${prevRoleResult.role} to ${newRole}.`,
    before: { role: prevRoleResult.role },
    after: { role: newRole },
    result: 'SUCCESS',
    source: 'assignStaffRole',
  });
  return { ok: true, role: newRole };
});

/**
 * 6. Suspend / reactivate / deactivate staff access with token revocation.
 */
export const setStaffStatus = onCall(async (request) => {
  const requestId = randomUUID();
  const admin = await requireSuperAdmin(request.auth, requestId);
  const targetUid = String(request.data?.uid ?? '').trim();
  const status = String(request.data?.status ?? '');
  if (
    !targetUid ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid) ||
    !['ACTIVE', 'SUSPENDED', 'DEACTIVATED'].includes(status)
  ) {
    throw new HttpsError('invalid-argument', 'Valid uid and status are required.');
  }

  const ref = db.collection('staff').doc(targetUid);
  const prev = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      throw new HttpsError('not-found', 'Staff profile does not exist.');
    }
    const data = snap.data()!;
    const bootstrapEmail = (process.env.AURA_BOOTSTRAP_ADMIN_EMAIL ?? '').trim().toLowerCase();
    if (bootstrapEmail && String(data.emailNormalized).toLowerCase() === bootstrapEmail && status !== 'ACTIVE') {
      throw new HttpsError(
        'failed-precondition',
        'Cannot suspend or deactivate the primary bootstrap Super Admin account.'
      );
    }
    tx.update(ref, { status, updatedAt: FieldValue.serverTimestamp() });
    return { status: String(data.status ?? 'UNKNOWN'), role: String(data.role ?? '') };
  });

  await adminAuth.setCustomUserClaims(targetUid, {
    auraRole: status === 'ACTIVE' ? prev.role : null,
    staffStatus: status,
  });
  if (status !== 'ACTIVE') {
    await adminAuth.revokeRefreshTokens(targetUid);
  }

  await writeAuditLog({
    requestId,
    actorUid: admin.uid,
    actorEmail: admin.email,
    actorRole: admin.role,
    action: `SET_STAFF_STATUS_${status}`,
    targetCollection: 'staff',
    targetId: targetUid,
    description: `Staff status changed from ${prev.status} to ${status}.`,
    before: { status: prev.status },
    after: { status },
    result: 'SUCCESS',
    source: 'setStaffStatus',
  });
  return { ok: true, status };
});

/**
 * 7. Protected business settings update with strict allowlist & immutable audit trail.
 */
export const updateProtectedBusinessSettings = onCall(async (request) => {
  const requestId = randomUUID();
  const admin = await requireSuperAdmin(request.auth, requestId);
  const rawPatch = (request.data?.settings ?? {}) as Record<string, unknown>;

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawPatch)) {
    if (!ALLOWED_BUSINESS_SETTING_KEYS.has(key)) continue;
    if (key === 'contactInformation' && value && typeof value === 'object') {
      const contact = value as Record<string, unknown>;
      if ('googleMapsUrl' in contact && !isSafeHttpUrl(contact.googleMapsUrl)) {
        throw new HttpsError('invalid-argument', 'googleMapsUrl must use http:// or https://.');
      }
      sanitized[key] = value;
      continue;
    }
    if (key === 'openingHours' && Array.isArray(value)) {
      sanitized[key] = value.slice(0, 7);
      continue;
    }
    sanitized[key] = value;
  }

  const ref = db.collection('businessSettings').doc('main');
  const prevSnap = await ref.get();
  await ref.set(
    {
      ...sanitized,
      currency: 'ETB',
      timezone: 'Africa/Addis_Ababa',
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  await writeAuditLog({
    requestId,
    actorUid: admin.uid,
    actorEmail: admin.email,
    actorRole: admin.role,
    action: 'UPDATE_BUSINESS_SETTINGS',
    targetCollection: 'businessSettings',
    targetId: 'main',
    description: 'Updated businessSettings/main.',
    before: prevSnap.exists ? { updatedKeys: Object.keys(sanitized) } : null,
    after: { updatedKeys: Object.keys(sanitized), currency: 'ETB', timezone: 'Africa/Addis_Ababa' },
    result: 'SUCCESS',
    source: 'updateProtectedBusinessSettings',
  });
  return { ok: true };
});

// ===========================================================================
// PHASE 2.02 — E-COMMERCE SHOP, ORDERS & INVENTORY CLOUD FUNCTIONS
// ===========================================================================

const ALLOWED_ORDER_TRANSITIONS: Record<string, string[]> = {
  PENDING_PAYMENT: ['PAYMENT_PENDING_VERIFICATION', 'CONFIRMED', 'CANCELLED'],
  PAYMENT_PENDING_VERIFICATION: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'READY_FOR_COLLECTION', 'OUT_FOR_DELIVERY', 'CANCELLED', 'REFUND_PENDING'],
  PROCESSING: ['READY_FOR_COLLECTION', 'OUT_FOR_DELIVERY', 'CANCELLED', 'REFUND_PENDING'],
  READY_FOR_COLLECTION: ['COMPLETED', 'CANCELLED', 'REFUND_PENDING'],
  OUT_FOR_DELIVERY: ['COMPLETED', 'CANCELLED', 'REFUND_PENDING'],
  COMPLETED: ['REFUND_PENDING'],
  CANCELLED: ['REFUND_PENDING', 'REFUNDED'],
  REFUND_PENDING: ['REFUNDED', 'CANCELLED'],
  REFUNDED: [],
};

function slugifyServer(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function generateOrderNumber(): string {
  const now = new Date();
  const y = String(now.getUTCFullYear()).slice(-2);
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase();
  return `AURA-${y}${m}${d}-${rand}`;
}

/**
 * 8. Create order atomically with idempotency, server-side price/stock validation,
 *    NEVER trusting client prices/totals/paymentStatus, and writing immutable inventoryMovements.
 */
export const createOrder = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = requireVerifiedAuth(request.auth);
  const data = (request.data ?? {}) as Record<string, unknown>;

  const idempotencyKey = String(data.idempotencyKey ?? '').trim();
  if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    throw new HttpsError('invalid-argument', 'A valid idempotencyKey is required.');
  }

  const rawItems = Array.isArray(data.items) ? data.items : [];
  if (rawItems.length === 0 || rawItems.length > 50) {
    throw new HttpsError('invalid-argument', 'Order must include between 1 and 50 items.');
  }

  const deliveryMethod = String(data.deliveryMethod ?? 'COLLECTION');
  if (!['COLLECTION', 'DELIVERY'].includes(deliveryMethod)) {
    throw new HttpsError('invalid-argument', 'Invalid delivery method.');
  }

  const paymentMethodPreference = String(data.paymentMethodPreference ?? 'PENDING_SELECTION');
  if (
    !['CHAPA', 'TELEBIRR', 'CASH_ON_COLLECTION', 'PENDING_SELECTION'].includes(
      paymentMethodPreference
    )
  ) {
    throw new HttpsError('invalid-argument', 'Invalid payment method preference.');
  }

  const customerRaw = (data.customer ?? {}) as Record<string, unknown>;
  const fullName = String(customerRaw.fullName ?? '').trim().slice(0, 120);
  const email = String(customerRaw.email ?? actor.email).trim().toLowerCase().slice(0, 200);
  const phoneNumber = String(customerRaw.phoneNumber ?? '').trim().slice(0, 32);
  if (!fullName || !phoneNumber) {
    throw new HttpsError('invalid-argument', 'Customer name and phone number are required.');
  }

  const customerNotes = String(data.customerNotes ?? '').trim().slice(0, 600);
  const deliveryAddressRaw =
    deliveryMethod === 'DELIVERY' && data.deliveryAddress && typeof data.deliveryAddress === 'object'
      ? (data.deliveryAddress as Record<string, unknown>)
      : null;

  if (deliveryMethod === 'DELIVERY' && (!deliveryAddressRaw || !String(deliveryAddressRaw.city ?? '').trim() || !String(deliveryAddressRaw.areaOrStreet ?? '').trim())) {
    throw new HttpsError('invalid-argument', 'Delivery address requires city and area/street.');
  }

  // Idempotency check before entering transaction
  const existingOrderSnap = await db
    .collection('orders')
    .where('customerUid', '==', actor.uid)
    .where('idempotencyKey', '==', idempotencyKey)
    .limit(1)
    .get();
  if (!existingOrderSnap.empty) {
    const docSnap = existingOrderSnap.docs[0];
    const ord = docSnap.data();
    return {
      ok: true,
      orderId: docSnap.id,
      orderNumber: String(ord.orderNumber ?? docSnap.id),
      subtotalETB: Number(ord.subtotalETB ?? 0),
      deliveryFeeETB: Number(ord.deliveryFeeETB ?? 0),
      totalETB: Number(ord.totalETB ?? 0),
      orderStatus: String(ord.orderStatus ?? 'PENDING_PAYMENT'),
      paymentStatus: String(ord.paymentStatus ?? 'UNPAID'),
    };
  }

  const result = await db.runTransaction(async (tx) => {
    const settingsSnap = await tx.get(db.collection('shopSettings').doc('main'));
    const settings = settingsSnap.exists ? settingsSnap.data()! : {};
    if (settings.shopEnabled === false) {
      throw new HttpsError('failed-precondition', 'The AURA shop is currently paused.');
    }
    if (deliveryMethod === 'DELIVERY' && settings.deliveryEnabled !== true) {
      throw new HttpsError('failed-precondition', 'Delivery is currently disabled.');
    }
    if (deliveryMethod === 'COLLECTION' && settings.collectionEnabled === false) {
      throw new HttpsError('failed-precondition', 'Spa collection is currently disabled.');
    }
    if (
      paymentMethodPreference === 'CASH_ON_COLLECTION' &&
      (deliveryMethod !== 'COLLECTION' || settings.cashOnCollectionEnabled !== true)
    ) {
      throw new HttpsError(
        'failed-precondition',
        'Cash on collection is not enabled for this order.'
      );
    }

    const userSnap = await tx.get(db.collection('users').doc(actor.uid));
    const userPhoneVerified = userSnap.exists ? Boolean(userSnap.data()?.phoneVerified) : false;

    const inventoryPolicy =
      settings.inventoryPolicy === 'RESERVE_THEN_DEDUCT' ? 'RESERVE_THEN_DEDUCT' : 'DEDUCT_ON_ORDER';
    const reservationExpiryMinutes = Math.min(
      Math.max(Number(settings.reservationExpiryMinutes ?? 30) || 30, 5),
      1440
    );

    const productReads = new Map<string, FirebaseFirestore.DocumentSnapshot>();
    for (const rawItem of rawItems) {
      const item = (rawItem ?? {}) as Record<string, unknown>;
      const productId = String(item.productId ?? '').trim();
      if (!productId || !/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) {
        throw new HttpsError('invalid-argument', 'Invalid productId in order.');
      }
      if (!productReads.has(productId)) {
        productReads.set(productId, await tx.get(db.collection('products').doc(productId)));
      }
    }

    const itemsSnapshot: Record<string, unknown>[] = [];
    let subtotalETB = 0;
    const stockMutations: Array<{
      productId: string;
      productName: string;
      variantId: string | null;
      nextProductData: Record<string, unknown>;
      movement: Record<string, unknown>;
    }> = [];

    const workingProductData = new Map<string, Record<string, unknown>>();
    for (const [pid, snap] of productReads.entries()) {
      if (!snap.exists) {
        throw new HttpsError('not-found', `Product ${pid} was not found.`);
      }
      const pData = { ...(snap.data() as Record<string, unknown>) };
      if (pData.status !== 'PUBLISHED' || pData.active !== true) {
        throw new HttpsError(
          'failed-precondition',
          `Product "${String(pData.name ?? pid)}" is no longer available for purchase.`
        );
      }
      workingProductData.set(pid, pData);
    }

    const orderRef = db.collection('orders').doc();
    const orderNumber = generateOrderNumber();

    for (const rawItem of rawItems) {
      const item = (rawItem ?? {}) as Record<string, unknown>;
      const productId = String(item.productId ?? '').trim();
      const variantId = item.variantId ? String(item.variantId).trim() : null;
      const quantity = Math.floor(Number(item.quantity ?? 0));
      if (!Number.isFinite(quantity) || quantity < 1 || quantity > 99) {
        throw new HttpsError('invalid-argument', 'Order item quantity must be between 1 and 99.');
      }

      const pData = workingProductData.get(productId)!;
      const variants = Array.isArray(pData.variants)
        ? (pData.variants as Array<Record<string, unknown>>)
        : [];
      let variant: Record<string, unknown> | null = null;
      if (variantId) {
        variant = variants.find((v) => String(v.id) === variantId && v.active === true) ?? null;
        if (!variant) {
          throw new HttpsError(
            'failed-precondition',
            `Selected variant for "${String(pData.name)}" is no longer available.`
          );
        }
      }

      const unitPriceRaw =
        variant && typeof variant.priceETB === 'number' ? variant.priceETB : pData.priceETB;
      if (typeof unitPriceRaw !== 'number' || unitPriceRaw < 0) {
        throw new HttpsError(
          'failed-precondition',
          `Product "${String(pData.name)}" does not have a confirmed price yet.`
        );
      }

      const trackInventory = pData.trackInventory !== false;
      if (trackInventory) {
        if (variant && typeof variant.stockQuantity === 'number') {
          const prevQty = variant.stockQuantity;
          if (prevQty < quantity) {
            throw new HttpsError(
              'failed-precondition',
              `Insufficient stock for "${String(pData.name)}" (${String(variant.label ?? variantId)}).`
            );
          }
          const resultingQty = prevQty - quantity;
          variant.stockQuantity = resultingQty;
          stockMutations.push({
            productId,
            productName: String(pData.name ?? ''),
            variantId,
            nextProductData: { variants },
            movement: {
              productId,
              productName: String(pData.name ?? ''),
              variantId,
              movementType:
                inventoryPolicy === 'RESERVE_THEN_DEDUCT' ? 'SALE_RESERVATION' : 'SALE_DEDUCTION',
              quantity: -quantity,
              previousQuantity: prevQty,
              resultingQuantity: resultingQty,
              reason: `Order ${orderNumber}`,
              referenceType: 'ORDER',
              referenceId: orderRef.id,
              actorUid: actor.uid,
              createdAt: FieldValue.serverTimestamp(),
            },
          });
        } else {
          const currentStock = typeof pData.stockQuantity === 'number' ? pData.stockQuantity : null;
          const currentReserved =
            typeof pData.reservedQuantity === 'number' ? pData.reservedQuantity : 0;
          if (currentStock === null) {
            throw new HttpsError(
              'failed-precondition',
              `Stock quantity is not yet configured for "${String(pData.name)}".`
            );
          }
          const available = Math.max(0, currentStock - currentReserved);
          if (available < quantity) {
            throw new HttpsError(
              'failed-precondition',
              `Insufficient available stock for "${String(pData.name)}" (${available} available).`
            );
          }
          if (inventoryPolicy === 'RESERVE_THEN_DEDUCT') {
            pData.reservedQuantity = currentReserved + quantity;
            stockMutations.push({
              productId,
              productName: String(pData.name ?? ''),
              variantId: null,
              nextProductData: { reservedQuantity: pData.reservedQuantity },
              movement: {
                productId,
                productName: String(pData.name ?? ''),
                variantId: null,
                movementType: 'SALE_RESERVATION',
                quantity: -quantity,
                previousQuantity: available,
                resultingQuantity: available - quantity,
                reason: `Reserved for order ${orderNumber}`,
                referenceType: 'ORDER',
                referenceId: orderRef.id,
                actorUid: actor.uid,
                createdAt: FieldValue.serverTimestamp(),
              },
            });
          } else {
            const resultingStock = currentStock - quantity;
            pData.stockQuantity = resultingStock;
            stockMutations.push({
              productId,
              productName: String(pData.name ?? ''),
              variantId: null,
              nextProductData: { stockQuantity: resultingStock },
              movement: {
                productId,
                productName: String(pData.name ?? ''),
                variantId: null,
                movementType: 'SALE_DEDUCTION',
                quantity: -quantity,
                previousQuantity: currentStock,
                resultingQuantity: resultingStock,
                reason: `Deducted for order ${orderNumber}`,
                referenceType: 'ORDER',
                referenceId: orderRef.id,
                actorUid: actor.uid,
                createdAt: FieldValue.serverTimestamp(),
              },
            });
          }
        }
      }

      const lineTotalETB = Math.round(unitPriceRaw * quantity * 100) / 100;
      subtotalETB += lineTotalETB;
      const images = Array.isArray(pData.images) ? (pData.images as Array<Record<string, unknown>>) : [];
      const firstImage =
        images.length > 0 && isSafeHttpUrl(images[0]?.url) ? String(images[0].url) : null;

      itemsSnapshot.push({
        productId,
        variantId,
        name: String(pData.name ?? ''),
        sku: String((variant?.sku ?? pData.sku) ?? ''),
        variantLabel: variant ? String(variant.label ?? '') : null,
        image: firstImage,
        unitPriceETB: unitPriceRaw,
        quantity,
        lineTotalETB,
      });
    }

    subtotalETB = Math.round(subtotalETB * 100) / 100;
    const minOrder = typeof settings.minimumOrderETB === 'number' ? settings.minimumOrderETB : null;
    if (minOrder !== null && subtotalETB < minOrder) {
      throw new HttpsError(
        'failed-precondition',
        `Minimum order subtotal is ${minOrder.toLocaleString()} ETB.`
      );
    }

    const deliveryFeeETB =
      deliveryMethod === 'DELIVERY' && typeof settings.deliveryFeeETB === 'number'
        ? Math.max(0, settings.deliveryFeeETB)
        : 0;
    const discountETB = 0;
    const totalETB = Math.round((subtotalETB + deliveryFeeETB - discountETB) * 100) / 100;
    const reservationExpiresAt =
      inventoryPolicy === 'RESERVE_THEN_DEDUCT'
        ? Timestamp.fromMillis(Date.now() + reservationExpiryMinutes * 60 * 1000)
        : null;

    // Apply product stock mutations & immutable movement records
    for (const m of stockMutations) {
      tx.update(db.collection('products').doc(m.productId), {
        ...m.nextProductData,
        updatedAt: FieldValue.serverTimestamp(),
      });
      tx.set(db.collection('inventoryMovements').doc(), m.movement);
    }

    const orderDoc = {
      orderNumber,
      customerUid: actor.uid,
      customerSnapshot: {
        uid: actor.uid,
        fullName,
        email,
        phoneNumber,
        phoneVerified: userPhoneVerified,
      },
      itemsSnapshot,
      subtotalETB,
      deliveryFeeETB,
      discountETB,
      totalETB,
      deliveryMethod,
      deliveryAddressSnapshot: deliveryAddressRaw
        ? {
            city: String(deliveryAddressRaw.city ?? '').trim().slice(0, 80),
            subCity: String(deliveryAddressRaw.subCity ?? '').trim().slice(0, 80),
            areaOrStreet: String(deliveryAddressRaw.areaOrStreet ?? '').trim().slice(0, 200),
            landmark: String(deliveryAddressRaw.landmark ?? '').trim().slice(0, 160),
            recipientPhone: String(deliveryAddressRaw.recipientPhone ?? phoneNumber)
              .trim()
              .slice(0, 32),
          }
        : null,
      collectionLocationSnapshot:
        deliveryMethod === 'COLLECTION'
          ? String(settings.collectionLocation ?? 'Bole Atlas, in front of Sapphire Hotel, Addis Ababa').slice(0, 240)
          : null,
      paymentMethodPreference,
      providerReference: null,
      customerNotes,
      internalNotes: '',
      // Online payments are strictly Phase 4 (Chapa / Telebirr) — NEVER mark PAID here
      orderStatus: 'PENDING_PAYMENT',
      paymentStatus: 'UNPAID',
      fulfillmentStatus: 'UNFULFILLED',
      inventoryPolicyUsed: inventoryPolicy,
      statusTimeline: [
        {
          status: 'PENDING_PAYMENT',
          note: 'Order created and awaiting payment setup or confirmation.',
          actorRole: 'CUSTOMER',
          timestamp: Timestamp.now(),
        },
      ],
      idempotencyKey,
      reservationExpiresAt,
      createdBy: actor.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    tx.set(orderRef, orderDoc);
    // Clear server-synced cart atomically
    tx.set(
      db.collection('carts').doc(actor.uid),
      {
        customerUid: actor.uid,
        items: [],
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    return {
      orderId: orderRef.id,
      orderNumber,
      subtotalETB,
      deliveryFeeETB,
      totalETB,
      orderStatus: 'PENDING_PAYMENT',
      paymentStatus: 'UNPAID',
    };
  });

  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: 'CUSTOMER',
    action: 'CREATE_ORDER',
    targetCollection: 'orders',
    targetId: result.orderId,
    description: `Created order ${result.orderNumber} (${result.totalETB} ETB, UNPAID).`,
    after: {
      orderNumber: result.orderNumber,
      totalETB: result.totalETB,
      orderStatus: result.orderStatus,
      paymentStatus: result.paymentStatus,
    },
    result: 'SUCCESS',
    source: 'createOrder',
  });

  return { ok: true, ...result };
});

/**
 * 9. Cancel order & atomically restore reserved or deducted stock.
 */
export const cancelOrder = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = requireVerifiedAuth(request.auth);
  const orderId = String(request.data?.orderId ?? '').trim();
  const reason = String(request.data?.reason ?? 'Cancelled').trim().slice(0, 300);
  if (!orderId || !/^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) {
    throw new HttpsError('invalid-argument', 'Valid orderId is required.');
  }

  const bootstrapEmail = (process.env.AURA_BOOTSTRAP_ADMIN_EMAIL ?? '').trim().toLowerCase();
  const staffSnap = await db.collection('staff').doc(actor.uid).get();
  const staffData = staffSnap.data();
  const staffRole =
    bootstrapEmail && actor.email === bootstrapEmail
      ? 'SUPER_ADMIN'
      : staffSnap.exists && staffData?.status === 'ACTIVE'
        ? String(staffData?.role ?? 'CUSTOMER')
        : 'CUSTOMER';
  const staffPerms: string[] = Array.isArray(staffData?.permissions)
    ? staffData.permissions.map((p: unknown) => String(p))
    : (ROLE_DEFAULT_PERMISSIONS[staffRole] ?? []);
  const isStaffManager = staffRole === 'SUPER_ADMIN' || staffPerms.includes('manage_orders');

  const outcome = await db.runTransaction(async (tx) => {
    const orderRef = db.collection('orders').doc(orderId);
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists) {
      throw new HttpsError('not-found', 'Order not found.');
    }
    const order = orderSnap.data()!;
    const isOwner = order.customerUid === actor.uid;
    if (!isStaffManager && !(isOwner && order.orderStatus === 'PENDING_PAYMENT' && order.paymentStatus === 'UNPAID')) {
      throw new HttpsError('permission-denied', 'You cannot cancel this order.');
    }
    if (['CANCELLED', 'REFUNDED'].includes(String(order.orderStatus))) {
      throw new HttpsError('failed-precondition', `Order is already ${order.orderStatus}.`);
    }

    const items = Array.isArray(order.itemsSnapshot)
      ? (order.itemsSnapshot as Array<Record<string, unknown>>)
      : [];
    const policy =
      order.inventoryPolicyUsed === 'RESERVE_THEN_DEDUCT' ? 'RESERVE_THEN_DEDUCT' : 'DEDUCT_ON_ORDER';

    const productMap = new Map<string, Record<string, unknown>>();
    for (const item of items) {
      const pid = String(item.productId ?? '');
      if (!pid || productMap.has(pid)) continue;
      const pSnap = await tx.get(db.collection('products').doc(pid));
      if (pSnap.exists) productMap.set(pid, { ...(pSnap.data() as Record<string, unknown>) });
    }

    for (const item of items) {
      const pid = String(item.productId ?? '');
      const variantId = item.variantId ? String(item.variantId) : null;
      const qty = Number(item.quantity ?? 0);
      const pData = productMap.get(pid);
      if (!pData || pData.trackInventory === false || qty <= 0) continue;

      if (variantId && Array.isArray(pData.variants)) {
        const v = (pData.variants as Array<Record<string, unknown>>).find(
          (itemV) => String(itemV.id) === variantId
        );
        if (v && typeof v.stockQuantity === 'number') {
          const prevQty = v.stockQuantity;
          const nextQty = prevQty + qty;
          v.stockQuantity = nextQty;
          tx.set(db.collection('inventoryMovements').doc(), {
            productId: pid,
            productName: String(pData.name ?? ''),
            variantId,
            movementType: 'CANCELLATION_RETURN',
            quantity: qty,
            previousQuantity: prevQty,
            resultingQuantity: nextQty,
            reason: `Cancelled order ${String(order.orderNumber ?? orderId)}: ${reason}`,
            referenceType: 'ORDER',
            referenceId: orderId,
            actorUid: actor.uid,
            createdAt: FieldValue.serverTimestamp(),
          });
        }
      } else if (policy === 'RESERVE_THEN_DEDUCT') {
        const prevReserved = typeof pData.reservedQuantity === 'number' ? pData.reservedQuantity : 0;
        const nextReserved = Math.max(0, prevReserved - qty);
        const totalStock = typeof pData.stockQuantity === 'number' ? pData.stockQuantity : 0;
        pData.reservedQuantity = nextReserved;
        tx.set(db.collection('inventoryMovements').doc(), {
          productId: pid,
          productName: String(pData.name ?? ''),
          variantId: null,
          movementType: 'RESERVATION_RELEASE',
          quantity: qty,
          previousQuantity: Math.max(0, totalStock - prevReserved),
          resultingQuantity: Math.max(0, totalStock - nextReserved),
          reason: `Released reservation for cancelled order ${String(order.orderNumber ?? orderId)}`,
          referenceType: 'ORDER',
          referenceId: orderId,
          actorUid: actor.uid,
          createdAt: FieldValue.serverTimestamp(),
        });
      } else if (typeof pData.stockQuantity === 'number') {
        const prevStock = pData.stockQuantity;
        const nextStock = prevStock + qty;
        pData.stockQuantity = nextStock;
        tx.set(db.collection('inventoryMovements').doc(), {
          productId: pid,
          productName: String(pData.name ?? ''),
          variantId: null,
          movementType: 'CANCELLATION_RETURN',
          quantity: qty,
          previousQuantity: prevStock,
          resultingQuantity: nextStock,
          reason: `Cancelled order ${String(order.orderNumber ?? orderId)}: ${reason}`,
          referenceType: 'ORDER',
          referenceId: orderId,
          actorUid: actor.uid,
          createdAt: FieldValue.serverTimestamp(),
        });
      }
    }

    for (const [pid, pData] of productMap.entries()) {
      tx.update(db.collection('products').doc(pid), {
        stockQuantity: pData.stockQuantity ?? null,
        reservedQuantity: pData.reservedQuantity ?? 0,
        variants: pData.variants ?? [],
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    const timeline = Array.isArray(order.statusTimeline) ? [...order.statusTimeline] : [];
    timeline.push({
      status: 'CANCELLED',
      note: reason,
      actorRole: isStaffManager ? staffRole : 'CUSTOMER',
      timestamp: Timestamp.now(),
    });

    tx.update(orderRef, {
      orderStatus: 'CANCELLED',
      fulfillmentStatus: 'CANCELLED',
      statusTimeline: timeline,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { prevStatus: String(order.orderStatus ?? ''), orderNumber: String(order.orderNumber ?? orderId) };
  });

  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: isStaffManager ? staffRole : 'CUSTOMER',
    action: 'CANCEL_ORDER',
    targetCollection: 'orders',
    targetId: orderId,
    description: `Cancelled order ${outcome.orderNumber}: ${reason}`,
    before: { orderStatus: outcome.prevStatus },
    after: { orderStatus: 'CANCELLED' },
    result: 'SUCCESS',
    source: 'cancelOrder',
  });
  return { ok: true, orderStatus: 'CANCELLED' };
});

/**
 * 10. Update order fulfillment & lifecycle status (never modifies paymentStatus to PAID from UI).
 */
export const updateOrderFulfillment = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = await requireStaffPermission(request.auth, 'manage_orders', requestId);
  const data = (request.data ?? {}) as Record<string, unknown>;
  const orderId = String(data.orderId ?? '').trim();
  if (!orderId || !/^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) {
    throw new HttpsError('invalid-argument', 'Valid orderId is required.');
  }

  const nextOrderStatus = data.orderStatus ? String(data.orderStatus) : undefined;
  const nextFulfillmentStatus = data.fulfillmentStatus ? String(data.fulfillmentStatus) : undefined;
  const internalNotes =
    typeof data.internalNotes === 'string' ? data.internalNotes.slice(0, 1000) : undefined;
  const note = String(data.note ?? 'Fulfillment updated').trim().slice(0, 300);

  const validFulfillment = new Set([
    'UNFULFILLED',
    'PREPARING',
    'READY_FOR_COLLECTION',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'COLLECTED',
    'CANCELLED',
  ]);
  if (nextFulfillmentStatus && !validFulfillment.has(nextFulfillmentStatus)) {
    throw new HttpsError('invalid-argument', 'Invalid fulfillment status.');
  }

  const prev = await db.runTransaction(async (tx) => {
    const orderRef = db.collection('orders').doc(orderId);
    const snap = await tx.get(orderRef);
    if (!snap.exists) {
      throw new HttpsError('not-found', 'Order not found.');
    }
    const current = snap.data()!;
    const currentStatus = String(current.orderStatus ?? 'PENDING_PAYMENT');
    if (nextOrderStatus && nextOrderStatus !== currentStatus) {
      const allowed = ALLOWED_ORDER_TRANSITIONS[currentStatus] ?? [];
      if (!allowed.includes(nextOrderStatus)) {
        throw new HttpsError(
          'failed-precondition',
          `Cannot transition order from ${currentStatus} to ${nextOrderStatus}.`
        );
      }
    }

    const patch: Record<string, unknown> = {
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (nextOrderStatus) patch.orderStatus = nextOrderStatus;
    if (nextFulfillmentStatus) patch.fulfillmentStatus = nextFulfillmentStatus;
    if (internalNotes !== undefined) patch.internalNotes = internalNotes;

    const timeline = Array.isArray(current.statusTimeline) ? [...current.statusTimeline] : [];
    timeline.push({
      status: nextOrderStatus ?? nextFulfillmentStatus ?? currentStatus,
      note,
      actorRole: actor.role,
      timestamp: Timestamp.now(),
    });
    patch.statusTimeline = timeline;
    tx.update(orderRef, patch);

    return {
      orderStatus: currentStatus,
      fulfillmentStatus: String(current.fulfillmentStatus ?? 'UNFULFILLED'),
      orderNumber: String(current.orderNumber ?? orderId),
    };
  });

  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'UPDATE_ORDER_FULFILLMENT',
    targetCollection: 'orders',
    targetId: orderId,
    description: `Updated fulfillment for order ${prev.orderNumber}.`,
    before: { orderStatus: prev.orderStatus, fulfillmentStatus: prev.fulfillmentStatus },
    after: {
      orderStatus: nextOrderStatus ?? prev.orderStatus,
      fulfillmentStatus: nextFulfillmentStatus ?? prev.fulfillmentStatus,
    },
    result: 'SUCCESS',
    source: 'updateOrderFulfillment',
  });
  return { ok: true };
});

/**
 * 11. Adjust product or variant inventory atomically with immutable movement record.
 */
export const adjustInventory = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = await requireStaffPermission(request.auth, 'manage_inventory', requestId);
  const data = (request.data ?? {}) as Record<string, unknown>;
  const productId = String(data.productId ?? '').trim();
  const variantId = data.variantId ? String(data.variantId).trim() : null;
  const movementType = String(data.movementType ?? 'MANUAL_ADJUSTMENT');
  const quantityDelta = Math.trunc(Number(data.quantityDelta ?? 0));
  const reason = String(data.reason ?? '').trim().slice(0, 300);

  const allowedTypes = new Set([
    'INITIAL_STOCK',
    'RESTOCK',
    'MANUAL_ADJUSTMENT',
    'DAMAGED_OR_LOSS',
    'RETURN',
  ]);
  if (!productId || !/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) {
    throw new HttpsError('invalid-argument', 'Valid productId is required.');
  }
  if (!allowedTypes.has(movementType)) {
    throw new HttpsError('invalid-argument', 'Invalid inventory movementType.');
  }
  if (!Number.isFinite(quantityDelta) || quantityDelta === 0) {
    throw new HttpsError('invalid-argument', 'quantityDelta must be a non-zero integer.');
  }
  if (!reason) {
    throw new HttpsError('invalid-argument', 'A reason is required for inventory adjustments.');
  }

  const outcome = await db.runTransaction(async (tx) => {
    const ref = db.collection('products').doc(productId);
    const snap = await tx.get(ref);
    if (!snap.exists) {
      throw new HttpsError('not-found', 'Product not found.');
    }
    const pData = snap.data()!;
    let previousQuantity = 0;
    let resultingQuantity = 0;

    if (variantId && Array.isArray(pData.variants)) {
      const variants = [...(pData.variants as Array<Record<string, unknown>>)];
      const idx = variants.findIndex((v) => String(v.id) === variantId);
      if (idx === -1) {
        throw new HttpsError('not-found', 'Variant not found.');
      }
      previousQuantity = typeof variants[idx].stockQuantity === 'number' ? Number(variants[idx].stockQuantity) : 0;
      resultingQuantity = previousQuantity + quantityDelta;
      if (resultingQuantity < 0) {
        throw new HttpsError('failed-precondition', 'Stock quantity cannot become negative.');
      }
      variants[idx] = { ...variants[idx], stockQuantity: resultingQuantity };
      tx.update(ref, { variants, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    } else {
      previousQuantity = typeof pData.stockQuantity === 'number' ? Number(pData.stockQuantity) : 0;
      resultingQuantity = previousQuantity + quantityDelta;
      if (resultingQuantity < 0) {
        throw new HttpsError('failed-precondition', 'Stock quantity cannot become negative.');
      }
      tx.update(ref, {
        stockQuantity: resultingQuantity,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: actor.uid,
      });
    }

    tx.set(db.collection('inventoryMovements').doc(), {
      productId,
      productName: String(pData.name ?? ''),
      variantId,
      movementType,
      quantity: quantityDelta,
      previousQuantity,
      resultingQuantity,
      reason,
      referenceType: 'ADMIN',
      referenceId: actor.uid,
      actorUid: actor.uid,
      createdAt: FieldValue.serverTimestamp(),
    });
    return { previousQuantity, resultingQuantity, name: String(pData.name ?? productId) };
  });

  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'ADJUST_INVENTORY',
    targetCollection: 'products',
    targetId: productId,
    description: `${movementType} (${quantityDelta >= 0 ? '+' : ''}${quantityDelta}) on ${outcome.name}: ${reason}`,
    before: { stockQuantity: outcome.previousQuantity },
    after: { stockQuantity: outcome.resultingQuantity },
    result: 'SUCCESS',
    source: 'adjustInventory',
  });
  return { ok: true, previousQuantity: outcome.previousQuantity, resultingQuantity: outcome.resultingQuantity };
});

/**
 * 12. Publish a product after verifying required name and confirmed price.
 */
export const publishProduct = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = await requireStaffPermission(request.auth, 'manage_products', requestId);
  const productId = String(request.data?.productId ?? '').trim();
  if (!productId || !/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) {
    throw new HttpsError('invalid-argument', 'Valid productId is required.');
  }

  const ref = db.collection('products').doc(productId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Product not found.');
  const data = snap.data()!;
  if (data.status === 'ARCHIVED') {
    throw new HttpsError('failed-precondition', 'Archived products cannot be directly published.');
  }
  if (!String(data.name ?? '').trim()) {
    throw new HttpsError('failed-precondition', 'Product name is required before publishing.');
  }
  if (typeof data.priceETB !== 'number' || data.priceETB < 0) {
    throw new HttpsError(
      'failed-precondition',
      'Set a confirmed ETB price before publishing this product.'
    );
  }

  await ref.update({
    status: 'PUBLISHED',
    active: true,
    publishedAt: data.publishedAt ?? FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: actor.uid,
  });

  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'PUBLISH_PRODUCT',
    targetCollection: 'products',
    targetId: productId,
    description: `Published product "${String(data.name)}".`,
    before: { status: data.status, active: data.active },
    after: { status: 'PUBLISHED', active: true },
    result: 'SUCCESS',
    source: 'publishProduct',
  });
  return { ok: true, status: 'PUBLISHED' };
});

/**
 * 13. Update product metadata safely (never deletes historical referenced products).
 */
export const updateProduct = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = await requireStaffPermission(request.auth, 'manage_products', requestId);
  const productId = String(request.data?.productId ?? '').trim();
  const rawPatch = (request.data?.patch ?? {}) as Record<string, unknown>;
  if (!productId || !/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) {
    throw new HttpsError('invalid-argument', 'Valid productId is required.');
  }

  const allowedKeys = new Set([
    'name',
    'slug',
    'shortDescription',
    'description',
    'categoryId',
    'sku',
    'images',
    'priceETB',
    'compareAtPriceETB',
    'status',
    'active',
    'trackInventory',
    'lowStockThreshold',
    'variants',
    'cosmeticInformation',
  ]);
  const patch: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: actor.uid,
  };
  for (const [k, v] of Object.entries(rawPatch)) {
    if (!allowedKeys.has(k)) continue;
    if (k === 'priceETB' || k === 'compareAtPriceETB' || k === 'lowStockThreshold') {
      if (v !== null && (typeof v !== 'number' || v < 0)) {
        throw new HttpsError('invalid-argument', `${k} must be null or a non-negative number.`);
      }
    }
    if (k === 'status' && !['DRAFT', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED'].includes(String(v))) {
      throw new HttpsError('invalid-argument', 'Invalid product status.');
    }
    patch[k] = v;
  }
  if (patch.status === 'ARCHIVED') {
    patch.active = false;
  }

  const ref = db.collection('products').doc(productId);
  const existing = await ref.get();
  if (!existing.exists) throw new HttpsError('not-found', 'Product not found.');
  await ref.update(patch);

  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'UPDATE_PRODUCT',
    targetCollection: 'products',
    targetId: productId,
    description: `Updated product ${productId}.`,
    after: { updatedKeys: Object.keys(patch) },
    result: 'SUCCESS',
    source: 'updateProduct',
  });
  return { ok: true, productId };
});

/**
 * 14. Manage product categories (create, update, toggle active).
 */
export const manageProductCategory = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = await requireStaffPermission(request.auth, 'manage_categories', requestId);
  const action = String(request.data?.action ?? '');
  const category = (request.data?.category ?? {}) as Record<string, unknown>;
  const categoryIdRaw = String(request.data?.categoryId ?? '').trim();

  if (!['create', 'update', 'toggle'].includes(action)) {
    throw new HttpsError('invalid-argument', 'Action must be create, update, or toggle.');
  }

  const name = String(category.name ?? '').trim().slice(0, 80);
  if (action === 'create' && !name) {
    throw new HttpsError('invalid-argument', 'Category name is required.');
  }
  const slug = slugifyServer(String(category.slug ?? name)) || `cat-${Date.now()}`;
  const categoryId = action === 'create' ? slug : categoryIdRaw;
  if (!categoryId || !/^[a-zA-Z0-9_-]{1,128}$/.test(categoryId)) {
    throw new HttpsError('invalid-argument', 'Valid categoryId is required.');
  }

  const ref = db.collection('productCategories').doc(categoryId);
  if (action === 'toggle') {
    const snap = await ref.get();
    if (!snap.exists) throw new HttpsError('not-found', 'Category not found.');
    const nextActive = !Boolean(snap.data()?.active);
    await ref.update({ active: nextActive, updatedAt: FieldValue.serverTimestamp() });
    await writeAuditLog({
      requestId,
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TOGGLE_PRODUCT_CATEGORY',
      targetCollection: 'productCategories',
      targetId: categoryId,
      description: `Set category ${categoryId} active=${nextActive}.`,
      after: { active: nextActive },
      result: 'SUCCESS',
      source: 'manageProductCategory',
    });
    return { ok: true, categoryId };
  }

  const image = category.image && isSafeHttpUrl(category.image) ? String(category.image).slice(0, 600) : null;
  const payload: Record<string, unknown> = {
    name,
    slug,
    description: String(category.description ?? '').trim().slice(0, 400),
    image,
    imageStoragePath:
      typeof category.imageStoragePath === 'string' ? category.imageStoragePath.slice(0, 240) : null,
    displayOrder: Math.max(0, Number(category.displayOrder ?? 0) || 0),
    active: category.active !== false,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (action === 'create') {
    payload.createdAt = FieldValue.serverTimestamp();
  }
  await ref.set(payload, { merge: true });

  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: action === 'create' ? 'CREATE_PRODUCT_CATEGORY' : 'UPDATE_PRODUCT_CATEGORY',
    targetCollection: 'productCategories',
    targetId: categoryId,
    description: `${action === 'create' ? 'Created' : 'Updated'} product category "${name}".`,
    after: { name, active: payload.active },
    result: 'SUCCESS',
    source: 'manageProductCategory',
  });
  return { ok: true, categoryId };
});

/**
 * 15. Release expired inventory reservations back into available stock.
 */
export const releaseExpiredInventoryReservations = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = await requireStaffPermission(request.auth, 'manage_inventory', requestId);
  const now = Timestamp.now();

  const expiredSnap = await db
    .collection('orders')
    .where('orderStatus', '==', 'PENDING_PAYMENT')
    .where('reservationExpiresAt', '<=', now)
    .limit(25)
    .get();

  let releasedOrders = 0;
  for (const docSnap of expiredSnap.docs) {
    await db.runTransaction(async (tx) => {
      const freshSnap = await tx.get(docSnap.ref);
      if (!freshSnap.exists) return;
      const order = freshSnap.data()!;
      if (order.orderStatus !== 'PENDING_PAYMENT' || order.inventoryPolicyUsed !== 'RESERVE_THEN_DEDUCT') {
        return;
      }
      const items = Array.isArray(order.itemsSnapshot)
        ? (order.itemsSnapshot as Array<Record<string, unknown>>)
        : [];
      for (const item of items) {
        const pid = String(item.productId ?? '');
        const qty = Number(item.quantity ?? 0);
        if (!pid || qty <= 0) continue;
        const pRef = db.collection('products').doc(pid);
        const pSnap = await tx.get(pRef);
        if (!pSnap.exists) continue;
        const pData = pSnap.data()!;
        const prevReserved = typeof pData.reservedQuantity === 'number' ? pData.reservedQuantity : 0;
        const nextReserved = Math.max(0, prevReserved - qty);
        const totalStock = typeof pData.stockQuantity === 'number' ? pData.stockQuantity : 0;
        tx.update(pRef, {
          reservedQuantity: nextReserved,
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.set(db.collection('inventoryMovements').doc(), {
          productId: pid,
          productName: String(pData.name ?? ''),
          variantId: item.variantId ? String(item.variantId) : null,
          movementType: 'RESERVATION_RELEASE',
          quantity: qty,
          previousQuantity: Math.max(0, totalStock - prevReserved),
          resultingQuantity: Math.max(0, totalStock - nextReserved),
          reason: `Expired reservation for order ${String(order.orderNumber ?? docSnap.id)}`,
          referenceType: 'SYSTEM',
          referenceId: docSnap.id,
          actorUid: actor.uid,
          createdAt: FieldValue.serverTimestamp(),
        });
      }
      const timeline = Array.isArray(order.statusTimeline) ? [...order.statusTimeline] : [];
      timeline.push({
        status: 'CANCELLED',
        note: 'Reservation expired before payment completion.',
        actorRole: 'SYSTEM',
        timestamp: Timestamp.now(),
      });
      tx.update(docSnap.ref, {
        orderStatus: 'CANCELLED',
        fulfillmentStatus: 'CANCELLED',
        statusTimeline: timeline,
        updatedAt: FieldValue.serverTimestamp(),
      });
      releasedOrders += 1;
    });
  }

  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'RELEASE_EXPIRED_RESERVATIONS',
    targetCollection: 'orders',
    targetId: 'batch',
    description: `Released ${releasedOrders} expired inventory reservations.`,
    after: { releasedOrders },
    result: 'SUCCESS',
    source: 'releaseExpiredInventoryReservations',
  });
  return { ok: true, releasedOrders };
});

// ===========================================================================
// PHASE 1.04 — MULTI-PERSON (GROUP) BOOKING CLOUD FUNCTION
// ===========================================================================

function parseHmToMin(hhmm: string): number {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!m) return -1;
  return Number(m[1]) * 60 + Number(m[2]);
}

function minToHm(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(total)));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

function windowsOverlap(a0: string, a1: string, b0: string, b1: string): boolean {
  const s0 = parseHmToMin(a0);
  const e0 = parseHmToMin(a1);
  const s1 = parseHmToMin(b0);
  const e1 = parseHmToMin(b1);
  if (s0 < 0 || e0 < 0 || s1 < 0 || e1 < 0) return false;
  return s0 < e1 && s1 < e0;
}

/**
 * 16. Create single or multi-person (group) spa booking atomically.
 *     Validates idempotency, email verification, participant limits, service prices/deposits
 *     server-side (never trusting client totals or payment status), and rejects the entire group
 *     if ANY participant lacks non-overlapping capacity.
 */
export const createGroupBooking = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = requireVerifiedAuth(request.auth);
  const data = (request.data ?? {}) as Record<string, unknown>;

  const idempotencyKey = String(data.idempotencyKey ?? '').trim();
  if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    throw new HttpsError('invalid-argument', 'A valid idempotencyKey is required.');
  }

  const bookingDate = String(data.bookingDate ?? '').trim();
  const startTime = String(data.startTime ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate) || parseHmToMin(startTime) < 0) {
    throw new HttpsError('invalid-argument', 'Valid bookingDate (YYYY-MM-DD) and 24-hour startTime (HH:mm) are required.');
  }

  const bookingAudience = String(data.bookingAudience ?? 'JUST_ME');
  if (!['JUST_ME', 'ME_AND_ANOTHER', 'OTHER_PEOPLE'].includes(bookingAudience)) {
    throw new HttpsError('invalid-argument', 'Invalid bookingAudience.');
  }

  const rawParticipants = Array.isArray(data.participants) ? data.participants : [];
  if (rawParticipants.length < 1 || rawParticipants.length > 6) {
    throw new HttpsError('invalid-argument', 'Group bookings support between 1 and 6 participants.');
  }

  const organizerName = String(data.customerNameSnapshot ?? '').trim().slice(0, 120);
  const organizerPhone = String(data.customerPhoneSnapshot ?? '').trim().slice(0, 32);
  const organizerEmail = String(data.customerEmailSnapshot ?? actor.email).trim().toLowerCase().slice(0, 200);
  const customerNotes = String(data.customerNotes ?? '').trim().slice(0, 500);
  if (!organizerName || !organizerPhone) {
    throw new HttpsError('invalid-argument', 'Organizer name and phone number are required.');
  }

  // Idempotency replay protection
  const existingSnap = await db
    .collection('bookings')
    .where('customerUid', '==', actor.uid)
    .where('idempotencyKey', '==', idempotencyKey)
    .limit(1)
    .get();
  if (!existingSnap.empty) {
    const docSnap = existingSnap.docs[0];
    const b = docSnap.data();
    return {
      ok: true,
      bookingId: docSnap.id,
      bookingReference: String(b.bookingReference ?? docSnap.id),
      bookingStatus: String(b.bookingStatus ?? 'PENDING_PAYMENT'),
      paymentStatus: String(b.paymentStatus ?? 'UNPAID'),
      priceETB: b.priceETB ?? null,
      depositRequiredETB: b.depositRequiredETB ?? null,
    };
  }

  const outcome = await db.runTransaction(async (tx) => {
    const serviceCache = new Map<string, Record<string, unknown>>();
    for (const rawP of rawParticipants) {
      const p = (rawP ?? {}) as Record<string, unknown>;
      const sid = String(p.serviceId ?? '').trim();
      if (!sid || !/^[a-zA-Z0-9_-]{1,128}$/.test(sid)) {
        throw new HttpsError('invalid-argument', 'Each participant requires a valid serviceId.');
      }
      if (!serviceCache.has(sid)) {
        const sSnap = await tx.get(db.collection('services').doc(sid));
        if (!sSnap.exists || sSnap.data()?.active !== true || sSnap.data()?.onlineBookingEnabled === false) {
          throw new HttpsError('failed-precondition', `Service "${sid}" is not currently bookable online.`);
        }
        serviceCache.set(sid, sSnap.data() as Record<string, unknown>);
      }
    }

    // Fetch existing bookings on the same date to check overlaps atomically
    const sameDaySnap = await tx.get(
      db.collection('bookings').where('bookingDate', '==', bookingDate)
    );
    const activeSameDay = sameDaySnap.docs
      .map((d) => d.data())
      .filter((b) => !['CANCELLED', 'COMPLETED', 'NO_SHOW'].includes(String(b.bookingStatus ?? '')));

    const activeResSnap = await tx.get(
      db.collection('resources').where('active', '==', true)
    );
    const activeResources = activeResSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }));

    const activeStaffSnap = await tx.get(
      db.collection('staff').where('status', '==', 'ACTIVE')
    );
    const activeOperators = activeStaffSnap.docs
      .map((d) => ({ uid: d.id, ...(d.data() as Record<string, unknown>) }))
      .filter((s) =>
        ['MASSAGE_OPERATOR', 'WELLNESS_OPERATOR', 'NAIL_TECHNICIAN', 'MENS_GROOMING_OPERATOR'].includes(
          String(s.role ?? '')
        )
      );

    const occupiedStaff = new Set<string>();
    const occupiedRes = new Set<string>();
    const startMin = parseHmToMin(startTime);
    let maxEndTime = minToHm(startMin + 60);

    const participantsOut: Record<string, unknown>[] = [];
    const assignedStaffUids: string[] = [];
    const assignedResourceIds: string[] = [];
    const serviceIds: string[] = [];
    const serviceNameSnapshots: string[] = [];

    let allPricesKnown = true;
    let allDepositsKnown = true;
    let totalPrice = 0;
    let totalDeposit = 0;

    for (let i = 0; i < rawParticipants.length; i++) {
      const rawP = (rawParticipants[i] ?? {}) as Record<string, unknown>;
      const fullName = String(rawP.fullName ?? '').trim().slice(0, 120);
      if (!fullName) {
        throw new HttpsError('invalid-argument', `Participant ${i + 1} full name is required.`);
      }
      const phone = rawP.phone ? String(rawP.phone).trim().slice(0, 32) : null;
      const serviceId = String(rawP.serviceId ?? '').trim();
      const svc = serviceCache.get(serviceId)!;
      const svcName = String(svc.name ?? serviceId);
      const duration = typeof svc.durationMinutes === 'number' && svc.durationMinutes > 0 ? svc.durationMinutes : 60;
      const endTime = minToHm(startMin + duration);
      if (parseHmToMin(endTime) > parseHmToMin(maxEndTime)) {
        maxEndTime = endTime;
      }

      const priceETB = typeof svc.priceETB === 'number' && svc.priceETB >= 0 ? svc.priceETB : null;
      let depositETB: number | null = null;
      if (priceETB !== null) {
        totalPrice += priceETB;
        if (typeof svc.minimumDepositETB === 'number' && svc.minimumDepositETB >= 0) {
          depositETB = Math.min(priceETB, svc.minimumDepositETB);
          totalDeposit += depositETB;
        } else if (typeof svc.depositPercentage === 'number' && svc.depositPercentage >= 0) {
          depositETB = Math.round(priceETB * (svc.depositPercentage / 100) * 100) / 100;
          totalDeposit += depositETB;
        } else {
          allDepositsKnown = false;
        }
      } else {
        allPricesKnown = false;
        allDepositsKnown = false;
      }

      // Check operator availability
      const opMatch = activeOperators.find((op) => {
        if (occupiedStaff.has(op.uid)) return false;
        const assignedSvcs = Array.isArray(op.assignedServices) ? op.assignedServices.map(String) : [];
        if (assignedSvcs.length > 0 && !assignedSvcs.includes(serviceId)) return false;
        const conflict = activeSameDay.some(
          (b) =>
            Array.isArray(b.assignedStaffUids) &&
            b.assignedStaffUids.includes(op.uid) &&
            windowsOverlap(startTime, endTime, String(b.startTime ?? ''), String(b.endTime ?? ''))
        );
        return !conflict;
      });

      if (!opMatch) {
        throw new HttpsError(
          'failed-precondition',
          `Insufficient operator availability for ${svcName} at ${startTime}.`
        );
      }

      // Check physical resource availability
      const requiredTypes = Array.isArray(svc.requiredResourceTypes)
        ? svc.requiredResourceTypes.map((r) => String(r).toLowerCase())
        : [];
      const matchingRes = activeResources.filter((r) =>
        requiredTypes.length === 0 ? true : requiredTypes.includes(String(r.type ?? '').toLowerCase())
      );

      let chosenResId: string | null = null;
      for (const r of matchingRes) {
        const cap = Math.max(1, Number(r.capacity ?? 1) || 1);
        for (let slotIdx = 1; slotIdx <= cap; slotIdx++) {
          const rid = `${r.id}#${slotIdx}`;
          if (occupiedRes.has(rid)) continue;
          const conflict = activeSameDay.some(
            (b) =>
              Array.isArray(b.resourceIds) &&
              b.resourceIds.includes(rid) &&
              windowsOverlap(startTime, endTime, String(b.startTime ?? ''), String(b.endTime ?? ''))
          );
          if (!conflict) {
            chosenResId = rid;
            break;
          }
        }
        if (chosenResId) break;
      }

      if (!chosenResId) {
        throw new HttpsError(
          'failed-precondition',
          `Insufficient room/station capacity for ${svcName} at ${startTime}.`
        );
      }

      occupiedStaff.add(opMatch.uid);
      occupiedRes.add(chosenResId);
      assignedStaffUids.push(opMatch.uid);
      assignedResourceIds.push(chosenResId);
      serviceIds.push(serviceId);
      serviceNameSnapshots.push(svcName);

      participantsOut.push({
        participantId: `p-${i + 1}`,
        fullName,
        phone,
        serviceId,
        serviceNameSnapshot: svcName,
        priceETB,
        depositRequiredETB: depositETB,
        durationMinutes: duration,
        assignedOperatorId: opMatch.uid,
        assignedOperatorName: String(opMatch.displayName ?? 'Assigned Specialist'),
        assignedResourceIds: [chosenResId],
        participantStatus: 'PENDING',
      });
    }

    const bookingRef = db.collection('bookings').doc();
    const reference = `AURA-BK-${randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
    const priceFinal = allPricesKnown ? Math.round(totalPrice * 100) / 100 : null;
    const depositFinal = allDepositsKnown ? Math.round(totalDeposit * 100) / 100 : null;

    tx.set(bookingRef, {
      bookingReference: reference,
      customerUid: actor.uid,
      customerNameSnapshot: organizerName,
      customerPhoneSnapshot: organizerPhone,
      customerEmailSnapshot: organizerEmail,
      serviceIds,
      serviceNameSnapshots,
      bookingDate,
      startTime,
      endTime: maxEndTime,
      assignedStaffUids,
      resourceIds: assignedResourceIds,
      bookingSource: 'ONLINE',
      bookingStatus: 'PENDING_PAYMENT',
      paymentStatus: 'UNPAID',
      priceETB: priceFinal,
      depositRequiredETB: depositFinal,
      amountPaidETB: 0,
      remainingBalanceETB: priceFinal,
      customerNotes,
      internalNotes: '',
      isGroupBooking: participantsOut.length > 1,
      bookingAudience,
      participantCount: participantsOut.length,
      participants: participantsOut,
      idempotencyKey,
      createdByUid: actor.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    // Reserve resource locks atomically in resourceReservations
    for (const rid of assignedResourceIds) {
      const lockId = `${bookingDate}_${startTime.replace(':', '')}_${rid.replace('#', '_')}`;
      tx.set(db.collection('resourceReservations').doc(lockId), {
        bookingId: bookingRef.id,
        bookingReference: reference,
        resourceId: rid,
        bookingDate,
        startTime,
        endTime: maxEndTime,
        status: 'HELD',
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    return {
      bookingId: bookingRef.id,
      bookingReference: reference,
      priceETB: priceFinal,
      depositRequiredETB: depositFinal,
      participantCount: participantsOut.length,
    };
  });

  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: 'CUSTOMER',
    action: 'CREATE_GROUP_BOOKING',
    targetCollection: 'bookings',
    targetId: outcome.bookingId,
    description: `Created booking ${outcome.bookingReference} for ${outcome.participantCount} guest(s) on ${bookingDate} at ${startTime}.`,
    after: {
      bookingReference: outcome.bookingReference,
      participantCount: outcome.participantCount,
      bookingStatus: 'PENDING_PAYMENT',
      paymentStatus: 'UNPAID',
    },
    result: 'SUCCESS',
    source: 'createGroupBooking',
  });

  return {
    ok: true,
    ...outcome,
    bookingStatus: 'PENDING_PAYMENT',
    paymentStatus: 'UNPAID',
  };
});

// ---------------------------------------------------------------------------
// PHASE 1.08 — PAYMENT-FIRST BOOKING, IMMUTABLE LEDGER & ATOMIC RESCHEDULE
// ---------------------------------------------------------------------------

/**
 * 17. Records a manually verified payment atomically in the immutable `financialLedger`
 *     collection using exact integer ETB minor units (1 ETB = 100 santim).
 *     Prevents duplicate postings via `idempotencyKey` and duplicate `externalReference`.
 */
export const recordVerifiedPaymentAndLedger = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = await requireStaffPermission(request.auth, 'edit_bookings', requestId);
  const payload = (request.data ?? {}) as Record<string, unknown>;

  const bookingId = String(payload.bookingId ?? '').trim();
  const idempotencyKey = String(payload.idempotencyKey ?? '').trim().slice(0, 128);
  const paymentChannel = String(payload.paymentChannel ?? '').trim().slice(0, 80);
  const externalReference = String(payload.externalReference ?? '').trim().slice(0, 120);
  const description = String(payload.description ?? '').trim().slice(0, 400);
  const amountMinorRaw = payload.amountMinor;

  if (!bookingId || !/^[a-zA-Z0-9_-]{1,128}$/.test(bookingId)) {
    throw new HttpsError('invalid-argument', 'Valid bookingId is required.');
  }
  if (!idempotencyKey || idempotencyKey.length < 8) {
    throw new HttpsError('invalid-argument', 'Valid idempotencyKey is required.');
  }
  if (typeof amountMinorRaw !== 'number' || !Number.isInteger(amountMinorRaw) || amountMinorRaw <= 0) {
    throw new HttpsError('invalid-argument', 'amountMinor must be a positive integer (ETB santim).');
  }
  if (!paymentChannel) {
    throw new HttpsError('invalid-argument', 'paymentChannel is required.');
  }

  const amountMinor = amountMinorRaw;

  const outcome = await db.runTransaction(async (tx) => {
    const idemSnap = await tx.get(
      db.collection('financialLedger').where('idempotencyKey', '==', idempotencyKey).limit(1)
    );
    if (!idemSnap.empty) {
      const existing = idemSnap.docs[0];
      return { duplicate: true, entryId: existing.id, transactionReference: String(existing.data().transactionReference ?? '') };
    }

    if (externalReference.length >= 3) {
      const dupRefSnap = await tx.get(
        db
          .collection('financialLedger')
          .where('externalReference', '==', externalReference)
          .where('status', '==', 'POSTED')
          .limit(1)
      );
      if (!dupRefSnap.empty) {
        throw new HttpsError(
          'already-exists',
          `Duplicate transaction reference "${externalReference}" already exists on ledger entry ${dupRefSnap.docs[0].id}.`
        );
      }
    }

    const bkRef = db.collection('bookings').doc(bookingId);
    const bkSnap = await tx.get(bkRef);
    if (!bkSnap.exists) {
      throw new HttpsError('not-found', 'Booking not found.');
    }
    const bk = bkSnap.data() ?? {};

    const ledgerRef = db.collection('financialLedger').doc();
    const txReference = `LDG-${randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
    const prevPaidMinor =
      typeof bk.verifiedPaidMinor === 'number' && Number.isInteger(bk.verifiedPaidMinor)
        ? bk.verifiedPaidMinor
        : typeof bk.amountPaidETB === 'number'
        ? Math.round(bk.amountPaidETB * 100)
        : 0;
    const nextPaidMinor = prevPaidMinor + amountMinor;
    const totalMinor =
      typeof bk.totalAmountMinor === 'number' && Number.isInteger(bk.totalAmountMinor)
        ? bk.totalAmountMinor
        : typeof bk.priceETB === 'number'
        ? Math.round(bk.priceETB * 100)
        : null;
    const nextRemainingMinor = totalMinor !== null ? Math.max(0, totalMinor - nextPaidMinor) : null;
    const nextPayStatus = totalMinor !== null && totalMinor > 0 && nextPaidMinor >= totalMinor ? 'PAID' : 'PARTIALLY_PAID';

    tx.set(ledgerRef, {
      transactionReference: txReference,
      type: 'PAYMENT_RECEIVED',
      amountMinor,
      amount: amountMinor / 100,
      currency: 'ETB',
      bookingId,
      bookingReference: String(bk.bookingReference ?? ''),
      customerId: String(bk.customerUid ?? ''),
      paymentChannel,
      externalReference: externalReference || null,
      description: description || `Verified payment for ${String(bk.bookingReference ?? bookingId)}`,
      status: 'POSTED',
      recordedBy: actor.uid,
      verifiedBy: actor.uid,
      idempotencyKey,
      createdAt: FieldValue.serverTimestamp(),
      verifiedAt: FieldValue.serverTimestamp(),
    });

    tx.update(bkRef, {
      verifiedPaidMinor: nextPaidMinor,
      amountPaidETB: nextPaidMinor / 100,
      remainingBalanceETB: nextRemainingMinor !== null ? nextRemainingMinor / 100 : null,
      paymentStatus: nextPayStatus,
      financialPaymentState: nextPayStatus === 'PAID' ? 'PAID' : 'PARTIALLY_PAID',
      updatedAt: FieldValue.serverTimestamp(),
    });

    return {
      duplicate: false,
      entryId: ledgerRef.id,
      transactionReference: txReference,
      verifiedPaidMinor: nextPaidMinor,
      remainingMinor: nextRemainingMinor,
      paymentStatus: nextPayStatus,
    };
  });

  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: outcome.duplicate ? 'RECORD_PAYMENT_IDEMPOTENT_REPLAY' : 'RECORD_VERIFIED_PAYMENT',
    targetCollection: 'financialLedger',
    targetId: outcome.entryId,
    description: `Posted ETB ${(amountMinor / 100).toFixed(2)} via ${paymentChannel} for booking ${bookingId}.`,
    after: outcome as Record<string, unknown>,
    result: 'SUCCESS',
    source: 'recordVerifiedPaymentAndLedger',
  });

  return { ok: true, ...outcome };
});

/**
 * 18. Appends an immutable `REVERSAL` or `ADJUSTMENT` entry to `financialLedger`
 *     without deleting or altering the original transaction history.
 *     Restricted to `SUPER_ADMIN` / `ACCOUNTANT` / `view_financials`.
 */
export const createLedgerReversalOrAdjustment = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = await requireStaffPermission(request.auth, 'manage_refunds', requestId);
  const payload = (request.data ?? {}) as Record<string, unknown>;

  const type = String(payload.type ?? '').trim();
  const relatedEntryId = payload.relatedEntryId ? String(payload.relatedEntryId).trim() : null;
  const amountMinor = payload.amountMinor;
  const reason = String(payload.reason ?? '').trim().slice(0, 400);
  const description = String(payload.description ?? '').trim().slice(0, 400);

  if (type !== 'REVERSAL' && type !== 'ADJUSTMENT' && type !== 'REFUND_ISSUED' && type !== 'EXPENSE_RECORDED') {
    throw new HttpsError('invalid-argument', 'Invalid ledger entry type.');
  }
  if (typeof amountMinor !== 'number' || !Number.isInteger(amountMinor) || amountMinor === 0) {
    throw new HttpsError('invalid-argument', 'amountMinor must be a non-zero integer.');
  }
  if (!reason || reason.length < 4) {
    throw new HttpsError('invalid-argument', 'An audit reason is required (min 4 characters).');
  }

  const result = await db.runTransaction(async (tx) => {
    let relatedData: FirebaseFirestore.DocumentData | null = null;
    if (relatedEntryId) {
      const relRef = db.collection('financialLedger').doc(relatedEntryId);
      const relSnap = await tx.get(relRef);
      if (!relSnap.exists) {
        throw new HttpsError('not-found', 'Related ledger entry not found.');
      }
      relatedData = relSnap.data() ?? null;
      if (type === 'REVERSAL') {
        tx.update(relRef, { status: 'REVERSED' });
      }
    }

    const newRef = db.collection('financialLedger').doc();
    const txRef = `LDG-${randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
    const signedMinor =
      type === 'REFUND_ISSUED' || type === 'EXPENSE_RECORDED' ? -Math.abs(amountMinor) : amountMinor;

    tx.set(newRef, {
      transactionReference: txRef,
      type,
      amountMinor: signedMinor,
      amount: signedMinor / 100,
      currency: 'ETB',
      bookingId: relatedData?.bookingId ?? (payload.bookingId ? String(payload.bookingId) : null),
      bookingReference: relatedData?.bookingReference ?? (payload.bookingReference ? String(payload.bookingReference) : null),
      customerId: relatedData?.customerId ?? null,
      paymentChannel: relatedData?.paymentChannel ?? (payload.paymentChannel ? String(payload.paymentChannel) : null),
      description: description || `${type}: ${reason}`,
      status: 'POSTED',
      recordedBy: actor.uid,
      verifiedBy: actor.uid,
      relatedEntryId,
      reason,
      createdAt: FieldValue.serverTimestamp(),
      verifiedAt: FieldValue.serverTimestamp(),
    });

    return { entryId: newRef.id, transactionReference: txRef, signedMinor };
  });

  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: `LEDGER_${type}`,
    targetCollection: 'financialLedger',
    targetId: result.entryId,
    description: `${type} (${reason}) referencing ${relatedEntryId ?? 'none'}.`,
    after: result,
    result: 'SUCCESS',
    source: 'createLedgerReversalOrAdjustment',
  });

  return { ok: true, ...result };
});

/**
 * 19. Atomically confirms a payment-pending booking ONLY after checking that verified
 *     payment exists and the requested service capacity slot is still free.
 */
export const confirmPaymentFirstBooking = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = await requireStaffPermission(request.auth, 'edit_bookings', requestId);
  const payload = (request.data ?? {}) as Record<string, unknown>;
  const bookingId = String(payload.bookingId ?? '').trim();

  if (!bookingId || !/^[a-zA-Z0-9_-]{1,128}$/.test(bookingId)) {
    throw new HttpsError('invalid-argument', 'Valid bookingId is required.');
  }

  const outcome = await db.runTransaction(async (tx) => {
    const bkRef = db.collection('bookings').doc(bookingId);
    const bkSnap = await tx.get(bkRef);
    if (!bkSnap.exists) {
      throw new HttpsError('not-found', 'Booking not found.');
    }
    const bk = bkSnap.data() ?? {};
    const verifiedPaidMinor = typeof bk.verifiedPaidMinor === 'number' ? bk.verifiedPaidMinor : 0;
    if (verifiedPaidMinor <= 0) {
      throw new HttpsError(
        'failed-precondition',
        'Cannot confirm appointment before at least one verified payment is recorded.'
      );
    }

    const bookingDate = String(bk.bookingDate ?? '');
    const startTime = String(bk.startTime ?? '');
    const endTime = String(bk.endTime ?? '');
    const sameDaySnap = await tx.get(
      db.collection('bookings').where('bookingDate', '==', bookingDate)
    );
    const activeOthers = sameDaySnap.docs
      .filter((d) => d.id !== bookingId)
      .map((d) => d.data())
      .filter((d) => ['CONFIRMED', 'CHECKED_IN', 'IN_SERVICE'].includes(String(d.bookingStatus ?? '')));

    const unitIds: string[] = Array.isArray(bk.assignedUnitIds) ? bk.assignedUnitIds.map(String) : [];
    for (const uid of unitIds) {
      const clash = activeOthers.some(
        (o) =>
          Array.isArray(o.assignedUnitIds) &&
          o.assignedUnitIds.includes(uid) &&
          windowsOverlap(startTime, endTime, String(o.startTime ?? ''), String(o.endTime ?? ''))
      );
      if (clash) {
        throw new HttpsError(
          'failed-precondition',
          `Assigned unit ${uid} is no longer available at ${startTime}. Arrange an alternative slot without losing the recorded payment.`
        );
      }
    }

    tx.update(bkRef, {
      bookingStatus: 'CONFIRMED',
      requestStatus: 'CONFIRMED',
      confirmedAt: new Date().toISOString(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return { bookingId, bookingReference: String(bk.bookingReference ?? '') };
  });

  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'CONFIRM_PAYMENT_FIRST_BOOKING',
    targetCollection: 'bookings',
    targetId: bookingId,
    description: `Confirmed ${outcome.bookingReference} after payment verification and capacity recheck.`,
    result: 'SUCCESS',
    source: 'confirmPaymentFirstBooking',
  });

  return { ok: true, ...outcome };
});

/**
 * 20. Atomically reschedules a booking to a new date/24H interval while preserving
 *     all verified payment records and recording full audit history.
 */
export const rescheduleBookingAtomic = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = await requireStaffPermission(request.auth, 'edit_bookings', requestId);
  const payload = (request.data ?? {}) as Record<string, unknown>;

  const bookingId = String(payload.bookingId ?? '').trim();
  const nextDate = String(payload.nextDate ?? '').trim();
  const nextStartTime = String(payload.nextStartTime ?? '').trim();
  const nextEndTime = String(payload.nextEndTime ?? '').trim();
  const nextEndDateRaw = payload.nextEndDate ? String(payload.nextEndDate).trim() : '';
  const nextEndDate = /^\d{4}-\d{2}-\d{2}$/.test(nextEndDateRaw) ? nextEndDateRaw : null;
  const reason = String(payload.reason ?? '').trim().slice(0, 300);

  if (!bookingId || !/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
    throw new HttpsError('invalid-argument', 'Valid bookingId and YYYY-MM-DD nextDate are required.');
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(nextStartTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(nextEndTime)) {
    throw new HttpsError('invalid-argument', 'Strict 24-hour HH:mm times are required.');
  }

  const outcome = await db.runTransaction(async (tx) => {
    const bkRef = db.collection('bookings').doc(bookingId);
    const bkSnap = await tx.get(bkRef);
    if (!bkSnap.exists) {
      throw new HttpsError('not-found', 'Booking not found.');
    }
    const bk = bkSnap.data() ?? {};
    const prevDate = String(bk.bookingDate ?? '');
    const prevStart = String(bk.startTime ?? '');
    const prevEnd = String(bk.endTime ?? '');

    const sameDaySnap = await tx.get(
      db.collection('bookings').where('bookingDate', '==', nextDate)
    );
    const unitIds: string[] = Array.isArray(bk.assignedUnitIds) ? bk.assignedUnitIds.map(String) : [];
    const activeOthers = sameDaySnap.docs
      .filter((d) => d.id !== bookingId)
      .map((d) => d.data())
      .filter((d) => ['CONFIRMED', 'CHECKED_IN', 'IN_SERVICE'].includes(String(d.bookingStatus ?? '')));

    for (const uid of unitIds) {
      const clash = activeOthers.some(
        (o) =>
          Array.isArray(o.assignedUnitIds) &&
          o.assignedUnitIds.includes(uid) &&
          windowsOverlap(nextStartTime, nextEndTime, String(o.startTime ?? ''), String(o.endTime ?? ''))
      );
      if (clash) {
        throw new HttpsError('failed-precondition', `Unit ${uid} has a conflicting appointment at ${nextStartTime}.`);
      }
    }

    const prevHistory = Array.isArray(bk.rescheduleHistory) ? bk.rescheduleHistory.slice(0, 29) : [];
    const entry = {
      id: `rsch-${Date.now()}`,
      fromDate: prevDate,
      fromStartTime: prevStart,
      fromEndTime: prevEnd,
      toDate: nextDate,
      toStartTime: nextStartTime,
      toEndTime: nextEndTime,
      toEndDate: nextEndDate ?? undefined,
      reason: reason || undefined,
      actor: actor.uid,
      role: actor.role,
      at: new Date().toISOString(),
    };

    tx.update(bkRef, {
      bookingDate: nextDate,
      endDate: nextEndDate,
      startTime: nextStartTime,
      endTime: nextEndTime,
      rescheduleHistory: [entry, ...prevHistory],
      updatedAt: FieldValue.serverTimestamp(),
    });

    return {
      bookingId,
      bookingReference: String(bk.bookingReference ?? ''),
      from: `${prevDate} ${prevStart}–${prevEnd}`,
      to: `${nextDate} ${nextStartTime}–${nextEndTime}${nextEndDate ? ` (+1d ${nextEndDate})` : ''}`,
    };
  });

  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'RESCHEDULE_BOOKING_ATOMIC',
    targetCollection: 'bookings',
    targetId: bookingId,
    description: `Moved ${outcome.bookingReference} from ${outcome.from} to ${outcome.to}. Verified payments preserved.`,
    result: 'SUCCESS',
    source: 'rescheduleBookingAtomic',
  });

  return { ok: true, ...outcome };
});

/**
 * 21. Phase 3 Canonical Operator-Free Atomic Capacity Booking Callable.
 *     - Supports 24/7 operation & overnight intervals crossing midnight.
 *     - Enforces service capacity limits inside a Firestore transaction (prevents double-booking).
 *     - Recalculates totals exclusively from configured Firestore `services` prices in integer santim.
 *     - Supports idempotencyKey replay protection.
 *     - Always saves telephone bookings as PAYMENT_PENDING (never confirmed without verified payment).
 */
export const createCapacityBookingAtomic = onCall(async (request) => {
  const requestId = randomUUID();
  const actor = await requireStaffPermission(request.auth, 'create_bookings', requestId);
  const payload = (request.data ?? {}) as Record<string, unknown>;

  const idempotencyKey = String(payload.idempotencyKey ?? '').trim().slice(0, 128);
  const bookingSourceRaw = String(payload.bookingSource ?? 'TELEPHONE').toUpperCase();
  const bookingSource = bookingSourceRaw === 'WALK_IN' ? 'WALK_IN' : 'TELEPHONE';
  const customerName = String(payload.customerName ?? '').trim().slice(0, 120);
  const customerPhone = String(payload.customerPhone ?? '').trim().slice(0, 32);
  const alternativePhone = payload.alternativePhone ? String(payload.alternativePhone).trim().slice(0, 32) : '';
  const bookingDate = String(payload.bookingDate ?? '').trim();
  const startTime = String(payload.startTime ?? '').trim();
  const notes = String(payload.notes ?? '').trim().slice(0, 600);
  const rawParticipants = Array.isArray(payload.participants) ? payload.participants : [];

  if (!idempotencyKey || idempotencyKey.length < 8) {
    throw new HttpsError('invalid-argument', 'A valid idempotencyKey is required.');
  }
  if (!customerName || customerPhone.length < 7) {
    throw new HttpsError('invalid-argument', 'Customer name and valid phone number are required.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
    throw new HttpsError('invalid-argument', 'Valid YYYY-MM-DD date and strict 24H HH:mm startTime are required.');
  }
  if (rawParticipants.length < 1 || rawParticipants.length > 12) {
    throw new HttpsError('invalid-argument', 'Booking must contain between 1 and 12 participants.');
  }

  const outcome = await db.runTransaction(async (tx) => {
    // Idempotency replay protection
    const existingSnap = await tx.get(
      db.collection('bookings').where('idempotencyKey', '==', idempotencyKey).limit(1)
    );
    if (!existingSnap.empty) {
      const docSnap = existingSnap.docs[0];
      return {
        duplicate: true,
        bookingId: docSnap.id,
        bookingReference: String(docSnap.data().bookingReference ?? ''),
        bookingStatus: String(docSnap.data().bookingStatus ?? 'PAYMENT_PENDING'),
      };
    }

    const svcCache = new Map<string, FirebaseFirestore.DocumentData>();
    const capCache = new Map<string, number>();

    let maxDurationMin = 60;
    let allPriced = true;
    let totalMinor = 0;

    const preparedItems: Array<{
      participantId: string;
      fullName: string;
      phone?: string;
      serviceId: string;
      serviceName: string;
      durationMinutes: number;
      priceETB: number | null;
    }> = [];

    for (let i = 0; i < rawParticipants.length; i++) {
      const raw = (rawParticipants[i] ?? {}) as Record<string, unknown>;
      const serviceId = String(raw.serviceId ?? '').trim();
      if (!serviceId || !/^[a-zA-Z0-9_-]{1,128}$/.test(serviceId)) {
        throw new HttpsError('invalid-argument', `Invalid serviceId for participant ${i + 1}.`);
      }
      if (!svcCache.has(serviceId)) {
        const sSnap = await tx.get(db.collection('services').doc(serviceId));
        if (!sSnap.exists || sSnap.data()?.active === false) {
          throw new HttpsError('failed-precondition', `Service "${serviceId}" is unavailable.`);
        }
        svcCache.set(serviceId, sSnap.data() ?? {});
      }
      if (!capCache.has(serviceId)) {
        const cSnap = await tx.get(db.collection('serviceCapacities').doc(serviceId));
        const configured = cSnap.exists ? Number(cSnap.data()?.activeUnits ?? 1) : 1;
        capCache.set(serviceId, Math.max(1, Number.isFinite(configured) ? Math.floor(configured) : 1));
      }

      const svc = svcCache.get(serviceId)!;
      const duration =
        typeof svc.durationMinutes === 'number' && svc.durationMinutes > 0
          ? Math.floor(svc.durationMinutes)
          : 60;
      const priceETB = typeof svc.priceETB === 'number' && svc.priceETB >= 0 ? svc.priceETB : null;
      if (priceETB !== null) {
        totalMinor += Math.round(priceETB * 100);
      } else {
        allPriced = false;
      }
      if (duration > maxDurationMin) maxDurationMin = duration;

      preparedItems.push({
        participantId: `p-${i + 1}`,
        fullName: String(raw.fullName ?? (i === 0 ? customerName : `Guest ${i + 1}`)).trim().slice(0, 120),
        phone: raw.phone ? String(raw.phone).trim().slice(0, 32) : undefined,
        serviceId,
        serviceName: String(svc.name ?? serviceId),
        durationMinutes: duration,
        priceETB,
      });
    }

    const [sh, sm] = startTime.split(':').map(Number);
    const endTotal = sh * 60 + sm + maxDurationMin;
    const wrapsMidnight = endTotal >= 1440;
    const endDateObj = new Date(`${bookingDate}T00:00:00Z`);
    if (wrapsMidnight) endDateObj.setUTCDate(endDateObj.getUTCDate() + 1);
    const endDate = endDateObj.toISOString().slice(0, 10);
    const endMod = endTotal % 1440;
    const endTime = `${String(Math.floor(endMod / 60)).padStart(2, '0')}:${String(endMod % 60).padStart(2, '0')}`;

    // Query same-day active bookings inside the transaction to prevent race conditions
    const daySnap = await tx.get(
      db.collection('bookings').where('bookingDate', '==', bookingDate)
    );
    const occupiedUnits = new Set<string>();
    for (const docSnap of daySnap.docs) {
      const b = docSnap.data();
      const status = String(b.bookingStatus ?? '').toUpperCase();
      if (!['CONFIRMED', 'CHECKED_IN', 'IN_SERVICE'].includes(status)) continue;
      if (windowsOverlap(startTime, endTime, String(b.startTime ?? ''), String(b.endTime ?? ''))) {
        const units = Array.isArray(b.assignedUnitIds) ? b.assignedUnitIds.map(String) : [];
        units.forEach((u) => occupiedUnits.add(u));
      }
    }

    const assignedUnitIds: string[] = [];
    const participantsOut = preparedItems.map((item) => {
      const maxCap = capCache.get(item.serviceId) ?? 1;
      let chosenUnit: string | null = null;
      for (let slot = 1; slot <= maxCap; slot++) {
        const candidate = `${item.serviceId}#${slot}`;
        if (!occupiedUnits.has(candidate)) {
          chosenUnit = candidate;
          occupiedUnits.add(candidate);
          break;
        }
      }
      if (!chosenUnit) {
        throw new HttpsError(
          'failed-precondition',
          `No available capacity for "${item.serviceName}" on ${bookingDate} at ${startTime}. Choose another time.`
        );
      }
      assignedUnitIds.push(chosenUnit);
      return {
        ...item,
        assignedOperatorId: null,
        assignedOperatorName: null,
        assignedResourceIds: [chosenUnit],
        capacityUnitId: chosenUnit,
        participantStatus: 'PENDING',
      };
    });

    const bookingRef = db.collection('bookings').doc();
    const reference = `BAB-${randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
    const totalAmountMinor = allPriced ? totalMinor : null;
    const totalETB = totalAmountMinor !== null ? totalAmountMinor / 100 : null;

    tx.set(bookingRef, {
      bookingReference: reference,
      customerUid: actor.uid,
      customerNameSnapshot: customerName,
      customerPhoneSnapshot: customerPhone,
      alternativePhone: alternativePhone || null,
      serviceIds: Array.from(new Set(preparedItems.map((p) => p.serviceId))),
      serviceNameSnapshots: Array.from(new Set(preparedItems.map((p) => p.serviceName))),
      bookingDate,
      endDate: wrapsMidnight ? endDate : null,
      startTime,
      endTime,
      assignedStaffUids: [],
      resourceIds: assignedUnitIds,
      assignedUnitIds,
      capacityUnitLabel: assignedUnitIds.join(', '),
      bookingSource,
      bookingStatus: 'PAYMENT_PENDING',
      requestStatus: 'PAYMENT_PENDING',
      financialPaymentState: 'NOT_PAID',
      paymentStatus: 'PENDING',
      totalAmountMinor,
      verifiedPaidMinor: 0,
      priceETB: totalETB,
      amountPaidETB: 0,
      remainingBalanceETB: totalETB,
      customerNotes: notes,
      internalNotes: '',
      isGroupBooking: participantsOut.length > 1,
      bookingAudience: participantsOut.length > 1 ? 'ME_AND_ANOTHER' : 'JUST_ME',
      participantCount: participantsOut.length,
      participants: participantsOut,
      idempotencyKey,
      createdByUid: actor.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return {
      duplicate: false,
      bookingId: bookingRef.id,
      bookingReference: reference,
      bookingStatus: 'PAYMENT_PENDING',
      assignedUnitIds,
      totalAmountMinor,
    };
  });

  await writeAuditLog({
    requestId,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: outcome.duplicate ? 'CREATE_CAPACITY_BOOKING_REPLAY' : 'CREATE_CAPACITY_BOOKING_ATOMIC',
    targetCollection: 'bookings',
    targetId: outcome.bookingId,
    description: `${bookingSource} capacity request ${outcome.bookingReference} (${rawParticipants.length} guest(s)) for ${bookingDate} ${startTime}.`,
    result: 'SUCCESS',
    source: 'createCapacityBookingAtomic',
  });

  return { ok: true, ...outcome };
});


