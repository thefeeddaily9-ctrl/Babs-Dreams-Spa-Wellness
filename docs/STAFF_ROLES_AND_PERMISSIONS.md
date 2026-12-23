# AURA Spa & Wellness — Staff Roles & Permissions (RBAC)

Mirrors `src/services/auth/permissions.ts`, `/firestore.rules`, and `/functions/src/index.ts`.

---

## 1. Roles Overview (8 Canonical Roles)

| Role Code | Label | Portal Route | Protected |
|---|---|---|---|
| `SUPER_ADMIN` | Super Admin | `/admin` | Yes (`protected: true` — cannot be deactivated/deleted via client rules) |
| `MANAGER` | Manager | `/admin` | No |
| `RECEPTIONIST` | Receptionist | `/reception` | No |
| `MASSAGE_OPERATOR` | Massage Operator | `/staff` | No |
| `WELLNESS_OPERATOR` | Wellness Operator | `/staff` | No |
| `NAIL_TECHNICIAN` | Nail Technician | `/staff` | No |
| `MENS_GROOMING_OPERATOR` | Men's Grooming Operator | `/staff` | No |
| `ACCOUNTANT` | Accountant | `/admin` | No |

---

## 2. Permission Matrix

| Permission | SUPER_ADMIN | MANAGER | RECEPTIONIST | OPERATORS (4) | ACCOUNTANT |
|---|---|---|---|---|---|
| `read_public` | Yes | Yes | Yes | Yes | Yes |
| `manage_own_profile` | Yes | Yes | Yes | Yes | Yes |
| `read_customers` | Yes | Yes | Yes | — | — |
| `create_bookings` | Yes | Yes | Yes | — | — |
| `edit_bookings` | Yes | Yes | Yes | — | — |
| `view_assigned_appointments` | Yes | — | — | Yes | — |
| `update_service_status` | Yes | — | — | Yes | — |
| `view_financials` | Yes | Yes | — | — | Yes |
| `manage_refunds` | Yes | — | — | — | Yes |
| `manage_services` | Yes | Yes | — | — | — |
| `manage_resources` | Yes | Yes | — | — | — |
| `manage_schedules` | Yes | Yes | — | — | — |
| `manage_cms` | Yes | Yes | — | — | — |
| `manage_staff` | Yes | — | — | — | — |
| `invite_staff` | Yes | — | — | — | — |
| `change_roles` | Yes | — | — | — | — |
| `view_audit_logs` | Yes | Yes | — | — | — |
| `manage_settings` | Yes | — | — | — | — |
| `access_reports` | Yes | Yes | — | — | Yes |
| `manage_products` | Yes | — | — | — | — |
| `manage_categories` | Yes | — | — | — | — |
| `manage_inventory` | Yes | Yes | — | — | — |
| `view_orders` | Yes | Yes | Yes | — | Yes |
| `manage_orders` | Yes | Yes | — | — | — |
| `manage_shop_settings` | Yes | — | — | — | — |
| `view_shop_reports` | Yes | Yes | — | — | Yes |

*Note: Operators can read/update only bookings where their `uid` is included in `assignedStaffUids`, and cannot transition out of terminal statuses (`CANCELLED`, `COMPLETED`, `NO_SHOW`), view `payments`/`paymentEvents`/`refunds`, or manage shop catalog/orders/inventory. Managers do not receive `manage_products`, `manage_categories`, or `manage_shop_settings` unless explicitly granted.*

---

## 3. Bootstrap Super Admin Procedure

1. The initial Super Admin email is configured server-side as secret `AURA_BOOTSTRAP_ADMIN_EMAIL` (and matched in `firestore.rules` / `storage.rules` as `thefeeddaily9@gmail.com` with `email_verified == true`).
2. Sign in with the verified Google account matching that email.
3. Once Cloud Functions are deployed on Blaze, invoke `bootstrapSuperAdmin` once to create `staff/{uid}` (`status: ACTIVE`, `role: SUPER_ADMIN`), attach custom claims (`auraRole: 'SUPER_ADMIN'`, `staffStatus: 'ACTIVE'`), and write an immutable `BOOTSTRAP_SUPER_ADMIN` audit entry.
4. Repeat calls preserve the original `createdAt` timestamp. The primary bootstrap account cannot be demoted or suspended via `assignStaffRole` / `setStaffStatus`.

---

## 4. Staff Invitation Lifecycle

1. **Create (`PENDING`):** Super Admin invites `emailNormalized` with target `role`, `department`, `assignedServices`, and `expiresInDays` (1–30). Duplicate active `PENDING` invites for the same email are rejected. Canonical `ROLE_DEFAULT_PERMISSIONS[role]` are populated automatically.
2. **Accept (`ACCEPTED`):** Invited user signs in with verified Google account matching `emailNormalized`. `acceptStaffInvitation` validates state, exact lowercase email, and expiration inside a Firestore transaction, marks the invite `ACCEPTED` (anti-reuse), creates/activates `staff/{uid}`, sets custom claims, and writes an immutable `auditLogs` entry.
3. **Expire (`EXPIRED`):** Invites past `expiresAt` are treated as `EXPIRED` by `staffRepository.ts` and rejected by `acceptStaffInvitation`.
4. **Revoke (`REVOKED`):** Super Admin may revoke only `PENDING` invitations.
5. **Suspend / Deactivate:** `setStaffStatus` updates `staff/{uid}.status`, clears `auraRole` claim, sets `staffStatus`, and revokes refresh tokens. Firestore rules deny access **immediately** because `hasActiveStaffDoc()` reads live `staff/{uid}`.
