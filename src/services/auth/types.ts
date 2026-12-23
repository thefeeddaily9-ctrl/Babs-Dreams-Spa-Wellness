import type { ServiceCategory } from '@/src/types';

export type StaffRoleCode =
  | 'SUPER_ADMIN'
  | 'MANAGER'
  | 'RECEPTIONIST'
  | 'MASSAGE_OPERATOR'
  | 'WELLNESS_OPERATOR'
  | 'NAIL_TECHNICIAN'
  | 'MENS_GROOMING_OPERATOR'
  | 'ACCOUNTANT';

export type StaffAccountStatus = 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED';

export type PermissionKey =
  | 'read_public'
  | 'manage_own_profile'
  | 'read_customers'
  | 'create_bookings'
  | 'edit_bookings'
  | 'view_assigned_appointments'
  | 'update_service_status'
  | 'view_financials'
  | 'manage_refunds'
  | 'manage_services'
  | 'manage_resources'
  | 'manage_schedules'
  | 'manage_cms'
  | 'manage_staff'
  | 'invite_staff'
  | 'change_roles'
  | 'view_audit_logs'
  | 'manage_settings'
  | 'access_reports'
  | 'manage_products'
  | 'manage_categories'
  | 'manage_inventory'
  | 'view_orders'
  | 'manage_orders'
  | 'manage_shop_settings'
  | 'view_shop_reports';

export interface StaffProfileRecord {
  uid: string;
  displayName: string;
  email: string;
  emailNormalized: string;
  photoURL: string | null;
  role: StaffRoleCode;
  permissions: PermissionKey[];
  assignedServices: ServiceCategory[];
  department: string;
  status: StaffAccountStatus;
  invitationId: string | null;
  createdAt: string;
  updatedAt: string;
  activatedAt: string | null;
  lastActiveAt: string | null;
}

export interface StaffInvitationRecord {
  id: string;
  emailNormalized: string;
  role: StaffRoleCode;
  permissions: PermissionKey[];
  assignedServices: ServiceCategory[];
  department: string;
  status: InvitationStatus;
  invitedBy: string;
  createdAt: string;
  expiresAt: string;
  acceptedAt: string | null;
  acceptedByUid: string | null;
}

export interface RoleDefinitionRecord {
  roleId: StaffRoleCode;
  name: string;
  description: string;
  permissions: PermissionKey[];
  active: boolean;
  protected: boolean;
}
