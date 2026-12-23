import type { PermissionKey, RoleDefinitionRecord, StaffRoleCode } from './types';

export const ALL_STAFF_ROLES: StaffRoleCode[] = [
  'SUPER_ADMIN',
  'MANAGER',
  'RECEPTIONIST',
  'MASSAGE_OPERATOR',
  'WELLNESS_OPERATOR',
  'NAIL_TECHNICIAN',
  'MENS_GROOMING_OPERATOR',
  'ACCOUNTANT',
];

export const ROLE_LABELS: Record<StaffRoleCode, string> = {
  SUPER_ADMIN: 'Super Admin',
  MANAGER: 'Admin',
  RECEPTIONIST: 'Receptionist',
  MASSAGE_OPERATOR: 'Massage Operator',
  WELLNESS_OPERATOR: 'Wellness Operator',
  NAIL_TECHNICIAN: 'Nail Technician',
  MENS_GROOMING_OPERATOR: "Men's Grooming Operator",
  ACCOUNTANT: 'Accountant',
};

export const ROLE_DEFAULT_PERMISSIONS: Record<StaffRoleCode, PermissionKey[]> = {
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
  MASSAGE_OPERATOR: ['read_public', 'manage_own_profile', 'view_assigned_appointments', 'update_service_status'],
  WELLNESS_OPERATOR: ['read_public', 'manage_own_profile', 'view_assigned_appointments', 'update_service_status'],
  NAIL_TECHNICIAN: ['read_public', 'manage_own_profile', 'view_assigned_appointments', 'update_service_status'],
  MENS_GROOMING_OPERATOR: ['read_public', 'manage_own_profile', 'view_assigned_appointments', 'update_service_status'],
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

export const DEFAULT_ROLE_DEFINITIONS: RoleDefinitionRecord[] = ALL_STAFF_ROLES.map((roleId) => ({
  roleId,
  name: ROLE_LABELS[roleId],
  description:
    roleId === 'SUPER_ADMIN'
      ? 'Full platform governance, protected staff role management, audit access, and system settings.'
      : roleId === 'MANAGER'
      ? 'Daily operations, bookings, services, resources, and shop orders. Overview and Analytics are hidden.'
      : roleId === 'RECEPTIONIST'
      ? 'Front-desk scheduling, walk-ins, customer check-in, and operational directory.'
      : roleId === 'ACCOUNTANT'
      ? 'Authorized financial ledger, refunds review, and reconciliation reports.'
      : 'Assigned service schedule and treatment status updates only (no business-wide financials).',
  permissions: ROLE_DEFAULT_PERMISSIONS[roleId],
  active: true,
  protected: roleId === 'SUPER_ADMIN',
}));

export function hasPermission(
  role: StaffRoleCode | null | undefined,
  permission: PermissionKey,
  explicitPermissions?: PermissionKey[]
): boolean {
  if (!role) return false;
  if (role === 'SUPER_ADMIN') return true;
  if (explicitPermissions && explicitPermissions.length > 0) {
    return explicitPermissions.includes(permission);
  }
  return ROLE_DEFAULT_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function getHomeRouteForRole(role: StaffRoleCode | null | undefined): string {
  if (!role) return '/account';
  if (role === 'SUPER_ADMIN') return '/admin';
  if (role === 'MANAGER' || role === 'ACCOUNTANT') return '/admin/bookings';
  if (role === 'RECEPTIONIST') return '/reception';
  return '/staff';
}
