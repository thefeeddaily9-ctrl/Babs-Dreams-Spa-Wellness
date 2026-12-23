import React, { useEffect, useMemo, useState } from 'react';
import { Download, Plus, Search, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useAuth } from '@/src/hooks/useAuth';
import { callAssignStaffRole } from '@/src/services/auth/functionsClient';
import {
  ALL_STAFF_ROLES,
  DEFAULT_ROLE_DEFINITIONS,
  ROLE_LABELS,
} from '@/src/services/auth/permissions';
import type {
  StaffInvitationRecord,
  StaffProfileRecord,
  StaffRoleCode,
} from '@/src/services/auth/types';
import {
  createStaffInvitationDoc,
  listStaffInvitations,
  listStaffProfiles,
  revokeStaffInvitationDoc,
} from '@/src/services/firestore/staffRepository';
import { getAnalyticsConfigStatus } from '@/src/services/firebase/analytics';
import { getAppCheckStatus } from '@/src/services/firebase/appCheck';
import { AuraButton, GlassSegmentedControl } from '@/src/components/common/GlassMotion';
import { LanguageSwitcher } from '@/src/components/common/LanguageSwitcher';
import { PaymentStatusBadge } from '@/src/components/common/StatusBadge';
import {
  FormField,
  Modal,
  PageHeader,
  SampleDataNotice,
  SummaryCard,
  inputClassName,
} from '@/src/components/common/UiPrimitives';
import type {
  AuditCategory,
  AuditLogEntry,
  ServiceCategory,
  SpaService,
  StaffRole,
} from '@/src/types';

export const AdminServicesPage: React.FC = () => {
  const { services, updateService } = useAura();
  const { t } = useTranslation();
  const [editing, setEditing] = useState<SpaService | null>(null);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('navigation.services')}
        subtitle="Dynamic configuration ready for Phase 2 database records."
      />
      <SampleDataNotice text="Unconfirmed prices, durations, and deposit percentages remain editable placeholders." />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {services.map((s) => (
          <div key={s.id} className="glass-light rounded-2xl p-5 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-wider text-[#777B73]">{s.category}</p>
              <h3 className="font-serif text-2xl text-[#203D2A]">{s.name}</h3>
              <p className="text-xs text-[#777B73]">
                {s.priceLabel} · {s.durationLabel}
              </p>
              <p className="text-[11px] text-[#777B73]">
                {s.active ? 'Active' : 'Inactive'} · Online Booking: {s.onlineBookingEnabled ? 'Enabled' : 'Disabled'}
              </p>
            </div>
            <AuraButton variant="secondary" size="sm" onClick={() => setEditing({ ...s })}>
              {t('common.edit')}
            </AuraButton>
          </div>
        ))}
      </div>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={`${t('common.edit')} ${editing?.name ?? ''}`} subtitle="Changes update the Phase 1 preview immediately.">
        {editing && (
          <div className="space-y-4">
            <FormField label="Service Name">
              <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={inputClassName} />
            </FormField>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Price Label (Placeholder)">
                <input value={editing.priceLabel} onChange={(e) => setEditing({ ...editing, priceLabel: e.target.value })} className={inputClassName} />
              </FormField>
              <FormField label="Duration Label (Placeholder)">
                <input value={editing.durationLabel} onChange={(e) => setEditing({ ...editing, durationLabel: e.target.value })} className={inputClassName} />
              </FormField>
            </div>
            <FormField label={t('services.assignedSpace')}>
              <input value={editing.requiredResourceType} onChange={(e) => setEditing({ ...editing, requiredResourceType: e.target.value })} className={inputClassName} />
            </FormField>
            <div className="flex flex-wrap items-center gap-6 text-xs text-[#292E29]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editing.active} onChange={(e) => setEditing({ ...editing, active: e.target.checked })} className="accent-[#65A84F]" />
                Active in Catalogue
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editing.onlineBookingEnabled} onChange={(e) => setEditing({ ...editing, onlineBookingEnabled: e.target.checked })} className="accent-[#65A84F]" />
                Online Booking Enabled
              </label>
            </div>
            <div className="pt-3 flex justify-end gap-2">
              <AuraButton variant="secondary" size="sm" onClick={() => setEditing(null)}>{t('common.cancel')}</AuraButton>
              <AuraButton
                variant="primary"
                size="sm"
                onClick={() => {
                  updateService(editing);
                  setEditing(null);
                }}
              >
                {t('common.save')}
              </AuraButton>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export const AdminResourcesPage: React.FC = () => {
  const { resources, addResource, toggleResourceStatus } = useAura();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Massage');
  const [capacityLabel, setCapacityLabel] = useState('Quantity to be confirmed');

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('admin.resourcesTitle')}
        subtitle="Configurable rooms, chambers, stations, and chairs — no capacities are invented."
        action={
          <AuraButton variant="primary" size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> {t('admin.addResource')}
          </AuraButton>
        }
      />
      <SampleDataNotice text="Actual room quantities and thermal capacities will be supplied by AURA management prior to Phase 2." />

      <div className="glass-light rounded-2xl overflow-x-auto aura-scrollbar">
        <table className="w-full text-start text-sm min-w-[680px]">
          <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
            <tr>
              <th className="px-4 py-3 text-start">{t('navigation.resources')}</th>
              <th className="px-4 py-3 text-start">Category</th>
              <th className="px-4 py-3 text-start">Quantity / Capacity</th>
              <th className="px-4 py-3 text-start">{t('payments.status')}</th>
              <th className="px-4 py-3 text-end">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E5DA]">
            {resources.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 font-medium text-[#292E29]">{r.name}</td>
                <td className="px-4 py-3 text-xs text-[#777B73]">{r.category}</td>
                <td className="px-4 py-3 text-xs text-[#A8794F]">{r.capacityLabel}</td>
                <td className="px-4 py-3 text-xs">{r.status}</td>
                <td className="px-4 py-3 text-end">
                  <AuraButton variant="ghost" size="sm" onClick={() => toggleResourceStatus(r.id)}>
                    {r.status === 'Active' ? 'Deactivate' : 'Activate'}
                  </AuraButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={t('admin.addResource')}>
        <div className="space-y-4">
          <FormField label="Resource Name" required>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Relaxation Suite" className={inputClassName} />
          </FormField>
          <FormField label="Category">
            <input value={category} onChange={(e) => setCategory(e.target.value)} className={inputClassName} />
          </FormField>
          <FormField label="Capacity Label">
            <input value={capacityLabel} onChange={(e) => setCapacityLabel(e.target.value)} className={inputClassName} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <AuraButton variant="secondary" size="sm" onClick={() => setOpen(false)}>{t('common.cancel')}</AuraButton>
            <AuraButton
              variant="primary"
              size="sm"
              onClick={() => {
                if (!name.trim()) return;
                addResource({
                  name: name.trim(),
                  category,
                  capacityLabel,
                  status: 'Configuration Pending',
                  notes: 'Added in Phase 1 demo.',
                });
                setName('');
                setOpen(false);
              }}
            >
              {t('admin.addResource')}
            </AuraButton>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export const AdminStaffPage: React.FC = () => {
  const { staff, updateStaffMember, pushToast } = useAura();
  const { authReady, isAuthenticated, identity, effectiveRole } = useAuth();
  const { t } = useTranslation();

  const [liveStaff, setLiveStaff] = useState<StaffProfileRecord[]>([]);
  const [liveStaffLoading, setLiveStaffLoading] = useState(false);
  const [updatingRoleUid, setUpdatingRoleUid] = useState<string | null>(null);
  const [invitations, setInvitations] = useState<StaffInvitationRecord[]>([]);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<StaffRoleCode>('RECEPTIONIST');
  const [inviteDept, setInviteDept] = useState('Front Desk');
  const [inviteCategories, setInviteCategories] = useState<ServiceCategory[]>(['Massage']);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const canReadStaff =
    authReady &&
    isAuthenticated &&
    (effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'MANAGER' || effectiveRole === 'RECEPTIONIST');
  const isSuperAdmin = isAuthenticated && effectiveRole === 'SUPER_ADMIN';

  useEffect(() => {
    if (!canReadStaff) {
      setInvitations([]);
      setLiveStaff([]);
      return;
    }
    let active = true;
    setInviteLoading(true);
    setLiveStaffLoading(true);
    void Promise.allSettled([listStaffInvitations(50), listStaffProfiles(100)])
      .then(([invRes, staffRes]) => {
        if (!active) return;
        setInvitations(invRes.status === 'fulfilled' ? invRes.value : []);
        setLiveStaff(staffRes.status === 'fulfilled' ? staffRes.value : []);
      })
      .finally(() => {
        if (active) {
          setInviteLoading(false);
          setLiveStaffLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [canReadStaff]);

  const handleChangeLiveRole = async (member: StaffProfileRecord, nextRole: StaffRoleCode) => {
    if (member.role === nextRole) return;
    if (!isSuperAdmin) {
      pushToast(t('staffMgmt.roleDeniedTitle'), t('staffMgmt.roleDeniedDesc'), 'warning');
      return;
    }
    setUpdatingRoleUid(member.uid);
    try {
      await callAssignStaffRole(member.uid, nextRole);
      setLiveStaff((prev) =>
        prev.map((row) => (row.uid === member.uid ? { ...row, role: nextRole } : row))
      );
      pushToast(
        t('staffMgmt.roleUpdatedTitle'),
        `${member.displayName || member.email} → ${ROLE_LABELS[nextRole]}`,
        'success'
      );
    } catch (err) {
      pushToast(
        t('shopMgmt.cloudFunctionRequiredTitle'),
        err instanceof Error ? err.message : t('staffMgmt.roleFunctionHint'),
        'warning'
      );
    } finally {
      setUpdatingRoleUid(null);
    }
  };

  const handleCreateInvite = async () => {
    setInviteError(null);
    if (!identity) {
      setInviteError('Sign in with your verified Super Admin Google account first.');
      return;
    }
    try {
      const created = await createStaffInvitationDoc({
        email: inviteEmail,
        role: inviteRole,
        department: inviteDept,
        assignedServices: inviteCategories,
        invitedByUid: identity.uid,
      });
      setInvitations((prev) => [created, ...prev]);
      setInviteEmail('');
      setInviteOpen(false);
      pushToast('Invitation created', `Pending invite recorded for ${created.emailNormalized}.`, 'success');
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Unable to create invitation.');
    }
  };

  const handleRevoke = async (invitationId: string) => {
    try {
      await revokeStaffInvitationDoc(invitationId);
      setInvitations((prev) =>
        prev.map((inv) => (inv.id === invitationId ? { ...inv, status: 'REVOKED' } : inv))
      );
      pushToast('Invitation revoked', 'This invitation can no longer be accepted.', 'neutral');
    } catch {
      pushToast('Permission denied', 'Only the verified Super Admin can revoke invitations.', 'warning');
    }
  };

  const toggleCategory = (cat: ServiceCategory) => {
    setInviteCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('admin.staffTitle')}
        subtitle="Manage verified staff invitations, role permissions (RBAC), and team roster."
        action={
          <AuraButton variant="primary" size="sm" onClick={() => setInviteOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> {t('admin.inviteStaff')}
          </AuraButton>
        }
      />

      {/* Live Firestore Invitations Section */}
      <section className="glass-light rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-2xl text-[#203D2A]">Staff Invitations (Firestore)</h2>
            <p className="text-xs text-[#777B73]">
              Invited Google accounts must match the exact normalized email address before expiration.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#315B36] bg-[#65A84F]/12 border border-[#65A84F]/25 rounded-lg px-2.5 py-1">
            <ShieldCheck className="h-3.5 w-3.5" /> Server-verified RBAC
          </span>
        </div>

        {inviteLoading ? (
          <p className="text-xs text-[#777B73] py-4">Loading invitations from Firestore...</p>
        ) : invitations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E8E5DA] p-6 text-center text-xs text-[#777B73]">
            {isAuthenticated
              ? 'No staff invitations created yet. Click "Invite Staff" above to issue your first invitation.'
              : 'Sign in with your authorized Super Admin Google account to view and manage live Firestore invitations.'}
          </div>
        ) : (
          <div className="overflow-x-auto aura-scrollbar">
            <table className="w-full text-start text-sm min-w-[700px]">
              <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
                <tr>
                  <th className="px-3 py-2.5 text-start">Email</th>
                  <th className="px-3 py-2.5 text-start">Role</th>
                  <th className="px-3 py-2.5 text-start">Department</th>
                  <th className="px-3 py-2.5 text-start">Status</th>
                  <th className="px-3 py-2.5 text-start">Expires (24h)</th>
                  <th className="px-3 py-2.5 text-end">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E5DA]">
                {invitations.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-3 py-2.5 text-xs font-medium ltr-isolate">{inv.emailNormalized}</td>
                    <td className="px-3 py-2.5 text-xs">{ROLE_LABELS[inv.role] ?? inv.role}</td>
                    <td className="px-3 py-2.5 text-xs text-[#777B73]">{inv.department || '—'}</td>
                    <td className="px-3 py-2.5 text-xs font-semibold text-[#315B36]">{inv.status}</td>
                    <td className="px-3 py-2.5 font-mono text-xs tabular-nums ltr-isolate">{inv.expiresAt}</td>
                    <td className="px-3 py-2.5 text-end">
                      {inv.status === 'PENDING' && (
                        <AuraButton variant="ghost" size="sm" onClick={() => void handleRevoke(inv.id)}>
                          Revoke
                        </AuraButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Live Firestore Staff Directory with Role Changing */}
      <section className="glass-light rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-2xl text-[#203D2A]">{t('staffMgmt.liveDirectoryTitle')}</h2>
            <p className="text-xs text-[#777B73]">{t('staffMgmt.adminRestrictionNote')}</p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#315B36] bg-[#65A84F]/12 border border-[#65A84F]/25 rounded-lg px-2.5 py-1">
            <ShieldCheck className="h-3.5 w-3.5" /> RBAC
          </span>
        </div>

        {liveStaffLoading ? (
          <p className="text-xs text-[#777B73] py-4">{t('staffMgmt.loading')}</p>
        ) : liveStaff.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E8E5DA] p-5 text-center text-xs text-[#777B73]">
            {canReadStaff ? t('staffMgmt.noLiveStaff') : t('staffMgmt.signInForLiveStaff')}
          </div>
        ) : (
          <div className="overflow-x-auto aura-scrollbar">
            <table className="w-full text-start text-sm min-w-[700px]">
              <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
                <tr>
                  <th className="px-3 py-2.5 text-start">{t('forms.fullName')}</th>
                  <th className="px-3 py-2.5 text-start">{t('staffMgmt.roleLabel')}</th>
                  <th className="px-3 py-2.5 text-start">{t('staffMgmt.departmentLabel')}</th>
                  <th className="px-3 py-2.5 text-start">{t('payments.status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E5DA]">
                {liveStaff.map((member) => (
                  <tr key={member.uid}>
                    <td className="px-3 py-2.5">
                      <p className="text-xs font-medium text-[#292E29]">{member.displayName || '—'}</p>
                      <p className="text-[11px] text-[#777B73] ltr-isolate">{member.email}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      {isSuperAdmin && member.role !== 'SUPER_ADMIN' ? (
                        <select
                          value={member.role}
                          disabled={updatingRoleUid === member.uid}
                          onChange={(e) =>
                            void handleChangeLiveRole(member, e.target.value as StaffRoleCode)
                          }
                          className={`${inputClassName} py-1.5 text-xs max-w-[200px]`}
                          aria-label={`${t('staffMgmt.changeRole')} ${member.displayName || member.email}`}
                        >
                          <option value="RECEPTIONIST">{ROLE_LABELS.RECEPTIONIST}</option>
                          <option value="MANAGER">{ROLE_LABELS.MANAGER}</option>
                          <option value="ACCOUNTANT">{ROLE_LABELS.ACCOUNTANT}</option>
                          <option value="MASSAGE_OPERATOR">{ROLE_LABELS.MASSAGE_OPERATOR}</option>
                          <option value="WELLNESS_OPERATOR">{ROLE_LABELS.WELLNESS_OPERATOR}</option>
                          <option value="NAIL_TECHNICIAN">{ROLE_LABELS.NAIL_TECHNICIAN}</option>
                          <option value="MENS_GROOMING_OPERATOR">{ROLE_LABELS.MENS_GROOMING_OPERATOR}</option>
                        </select>
                      ) : (
                        <span className="text-xs font-medium text-[#203D2A]">
                          {ROLE_LABELS[member.role] ?? member.role}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-[#777B73]">{member.department || '—'}</td>
                    <td className="px-3 py-2.5 text-xs font-semibold text-[#315B36]">{member.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 8-Role RBAC Matrix Summary */}
      <section className="glass-light rounded-2xl p-5 space-y-3">
        <h2 className="font-serif text-2xl text-[#203D2A]">Configured Access Roles</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {DEFAULT_ROLE_DEFINITIONS.map((roleDef) => (
            <div key={roleDef.roleId} className="rounded-xl bg-white/75 border border-[#E8E5DA] p-3.5 space-y-1.5">
              <p className="text-xs font-semibold text-[#203D2A]">{roleDef.name}</p>
              <p className="text-[11px] text-[#777B73] leading-relaxed">{roleDef.description}</p>
              <p className="text-[10px] font-mono text-[#A8794F]">{roleDef.permissions.length} permissions</p>
            </div>
          ))}
        </div>
      </section>

      {/* Existing Preview Staff Roster — Roles editable between Receptionist, Admin, and Service Operator */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#777B73] uppercase tracking-wider">Preview Roster Reference (Isolated Sample)</p>
        <div className="glass-light rounded-2xl overflow-x-auto aura-scrollbar">
          <table className="w-full text-start text-sm min-w-[780px]">
            <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
              <tr>
                <th className="px-4 py-3 text-start">{t('forms.fullName')}</th>
                <th className="px-4 py-3 text-start">{t('staffMgmt.roleLabel')}</th>
                <th className="px-4 py-3 text-start">Categories</th>
                <th className="px-4 py-3 text-start">Shift (24h)</th>
                <th className="px-4 py-3 text-start">{t('payments.status')}</th>
                <th className="px-4 py-3 text-end">Access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E5DA]">
              {staff.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#292E29]">{m.name}</p>
                    <p className="text-[11px] text-[#777B73] ltr-isolate text-start">{m.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    {m.role === 'Super Admin' ? (
                      <span className="text-xs font-semibold text-[#203D2A]">Super Admin</span>
                    ) : (
                      <select
                        value={m.role}
                        onChange={(e) => {
                          const nextRole = e.target.value as StaffRole;
                          updateStaffMember({ ...m, role: nextRole });
                          pushToast(
                            t('staffMgmt.roleUpdatedTitle'),
                            `${m.name} → ${nextRole}`,
                            'success'
                          );
                        }}
                        aria-label={`${t('staffMgmt.changeRole')} ${m.name}`}
                        className={`${inputClassName} py-1.5 text-xs max-w-[170px]`}
                      >
                        <option value="Receptionist">Receptionist</option>
                        <option value="Admin">Admin</option>
                        <option value="Service Operator">Service Operator</option>
                      </select>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#777B73]">{m.serviceCategories.join(', ')}</td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums ltr-isolate text-start">{m.shiftRange}</td>
                  <td className="px-4 py-3 text-xs">{m.status}</td>
                  <td className="px-4 py-3 text-end">
                    <AuraButton
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        updateStaffMember({
                          ...m,
                          status: m.status === 'Suspended' ? 'Active' : 'Suspended',
                        })
                      }
                    >
                      {m.status === 'Suspended' ? 'Reactivate' : 'Suspend'}
                    </AuraButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite Staff Member" subtitle="Creates a PENDING invitation in Firestore staffInvitations.">
        <div className="space-y-4">
          <FormField label="Staff Google Email" required>
            <input
              type="email"
              dir="ltr"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="name@company.com"
              className={inputClassName}
            />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Initial Role">
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as StaffRoleCode)}
                className={inputClassName}
              >
                {ALL_STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Department">
              <input value={inviteDept} onChange={(e) => setInviteDept(e.target.value)} className={inputClassName} />
            </FormField>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#292E29]">Assigned Service Categories</p>
            <div className="flex flex-wrap gap-2">
              {(['Massage', 'Bath & Thermal', 'Hands & Feet', 'Grooming'] as ServiceCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs border cursor-pointer transition-colors ${
                    inviteCategories.includes(cat)
                      ? 'bg-[#65A84F] text-white border-[#65A84F]'
                      : 'bg-white text-[#292E29] border-[#E8E5DA]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
          {inviteError && (
            <p className="text-xs text-[#991B1B] bg-[#991B1B]/10 rounded-xl px-3 py-2">{inviteError}</p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <AuraButton variant="secondary" size="sm" onClick={() => setInviteOpen(false)}>{t('common.cancel')}</AuraButton>
            <AuraButton variant="primary" size="sm" onClick={() => void handleCreateInvite()}>
              Create Invitation
            </AuraButton>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export const AdminPaymentsPage: React.FC = () => {
  const { payments } = useAura();
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('navigation.payments')}
        subtitle="Clearly distinguishes Simulated, Cash Records, Future Chapa, and Future Telebirr."
      />
      <SampleDataNotice text="Mock records only — never treated as verified financial transactions." />
      <div className="glass-light rounded-2xl overflow-x-auto aura-scrollbar">
        <table className="w-full text-start text-sm min-w-[820px]">
          <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
            <tr>
              <th className="px-4 py-3 text-start">{t('payments.reference')}</th>
              <th className="px-4 py-3 text-start">{t('forms.fullName')}</th>
              <th className="px-4 py-3 text-start">Channel Type</th>
              <th className="px-4 py-3 text-start">{t('payments.method')}</th>
              <th className="px-4 py-3 text-start">{t('payments.status')}</th>
              <th className="px-4 py-3 text-start">Reconciliation</th>
              <th className="px-4 py-3 text-start">{t('payments.timestamp')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E5DA]">
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 font-mono text-xs ltr-isolate text-start">{p.reference}</td>
                <td className="px-4 py-3 text-[#292E29]">{p.customerName}</td>
                <td className="px-4 py-3 text-xs font-medium text-[#A8794F]">{p.channelType}</td>
                <td className="px-4 py-3 text-xs">{p.method}</td>
                <td className="px-4 py-3"><PaymentStatusBadge status={p.status} /></td>
                <td className="px-4 py-3 text-xs text-[#777B73]">{p.reconciliationStatus}</td>
                <td className="px-4 py-3 font-mono text-xs tabular-nums ltr-isolate text-start">{p.timestamp}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const AdminRefundsPage: React.FC = () => {
  const { refunds, updateRefundStatus } = useAura();
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('navigation.refunds')}
        subtitle="Sample refund workflow awaiting live gateway integration."
      />
      <div className="space-y-3">
        {refunds.map((rf) => (
          <div key={rf.id} className="glass-light rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <p className="font-mono text-xs text-[#777B73] ltr-isolate text-start">{rf.reference} · {rf.bookingReference} · {rf.requestedAt}</p>
              <p className="font-medium text-[#203D2A]">{rf.customerName} — {rf.amountLabel}</p>
              <p className="text-xs text-[#777B73]">{rf.reason} · {t('payments.status')}: <strong>{rf.status}</strong></p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <AuraButton variant="secondary" size="sm" onClick={() => updateRefundStatus(rf.id, 'Approved (Demo)')}>Approve (Demo)</AuraButton>
              <AuraButton variant="ghost" size="sm" onClick={() => updateRefundStatus(rf.id, 'Declined (Demo)')}>Decline</AuraButton>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const AdminAuditLogsPage: React.FC = () => {
  const { auditLogs, pushToast } = useAura();
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | AuditCategory>('All');
  const [roleFilter, setRoleFilter] = useState<string>('All');
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

  const roles = useMemo(() => {
    const set = new Set<string>(['Customer', 'Receptionist', 'Service Operator', 'Super Admin']);
    auditLogs.forEach((l) => set.add(l.role));
    return ['All', ...Array.from(set)];
  }, [auditLogs]);

  const filtered = useMemo(() => {
    return auditLogs.filter((log) => {
      const cat = log.category ?? 'System';
      if (categoryFilter !== 'All' && cat !== categoryFilter) return false;
      if (roleFilter !== 'All' && log.role !== roleFilter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          log.user.toLowerCase().includes(q) ||
          log.action.toLowerCase().includes(q) ||
          log.target.toLowerCase().includes(q) ||
          (log.details ?? '').toLowerCase().includes(q) ||
          log.role.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [auditLogs, categoryFilter, roleFilter, query]);

  const counts = useMemo(() => {
    const bookings = auditLogs.filter((l) => l.category === 'Booking').length;
    const payments = auditLogs.filter((l) => l.category === 'Payment').length;
    const cmsOrStaff = auditLogs.filter((l) => l.category === 'CMS' || l.category === 'Staff').length;
    return { total: auditLogs.length, bookings, payments, cmsOrStaff };
  }, [auditLogs]);

  const exportCsv = () => {
    const header = ['Timestamp (24h)', 'User', 'Role', 'Category', 'Action', 'Target', 'Details', 'Result'];
    const escape = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map((l) => [
      l.timestamp,
      l.user,
      l.role,
      l.category ?? 'System',
      l.action,
      l.target,
      l.details ?? '',
      l.result,
    ].map(escape).join(','));
    const csv = [header.map(escape).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aura-activity-audit-log.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast('Audit log exported', `${filtered.length} rows downloaded as CSV.`, 'success');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('navigation.auditLogs')}
        subtitle="Full activity log across customers, receptionists, operators, and Super Admin (strict 24-hour timestamps)."
        action={
          <AuraButton variant="secondary" size="sm" onClick={exportCsv}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </AuraButton>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <SummaryCard label="Total Activity" value={counts.total} hint="All recorded events" />
        <SummaryCard label="Bookings Activity" value={counts.bookings} hint="Created & updated" />
        <SummaryCard label="Payment Events" value={counts.payments} hint="Includes policy blocks" />
        <SummaryCard label="Staff & CMS Edits" value={counts.cmsOrStaff} hint="Admin & operator logs" />
      </div>

      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-[#777B73] absolute start-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search user, action, booking ref, or details..."
            className={`${inputClassName} ps-10`}
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className={`${inputClassName} md:w-52`}
        >
          {roles.map((role) => (
            <option key={role} value={role}>
              {role === 'All' ? 'All roles' : role}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto no-scrollbar pb-1">
        <GlassSegmentedControl
          layoutId="audit-category-filter"
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={[
            { value: 'All', label: 'All' },
            { value: 'Booking', label: 'Booking' },
            { value: 'Payment', label: 'Payment' },
            { value: 'Customer', label: 'Customer' },
            { value: 'Staff', label: 'Staff' },
            { value: 'CMS', label: 'CMS' },
            { value: 'System', label: 'System' },
          ]}
        />
      </div>

      <div className="glass-light rounded-2xl overflow-x-auto aura-scrollbar">
        <table className="w-full text-start text-sm min-w-[820px]">
          <thead className="bg-[#F5F1E7] text-[11px] font-semibold uppercase tracking-wider text-[#777B73] border-b border-[#E8E5DA]">
            <tr>
              <th className="px-4 py-3 text-start">{t('payments.timestamp')}</th>
              <th className="px-4 py-3 text-start">User</th>
              <th className="px-4 py-3 text-start">Role</th>
              <th className="px-4 py-3 text-start">Category</th>
              <th className="px-4 py-3 text-start">Action</th>
              <th className="px-4 py-3 text-start">Target</th>
              <th className="px-4 py-3 text-start">Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E5DA]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-xs text-[#777B73]">
                  No activity matches the selected filters.
                </td>
              </tr>
            ) : (
              filtered.map((log) => (
                <tr
                  key={log.id}
                  onClick={() => setSelectedLog(log)}
                  className="hover:bg-white/75 cursor-pointer transition-colors"
                >
                  <td className="px-4 py-3 font-mono text-xs tabular-nums ltr-isolate text-start whitespace-nowrap">
                    {log.timestamp}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-[#292E29]">{log.user}</td>
                  <td className="px-4 py-3 text-xs text-[#777B73]">{log.role}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex rounded-full bg-[#65A84F]/12 text-[#315B36] border border-[#65A84F]/25 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap">
                      {log.category ?? 'System'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#292E29]">{log.action}</td>
                  <td className="px-4 py-3 font-mono text-xs ltr-isolate text-start">{log.target}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap ${
                        log.result === 'Blocked (Demo)'
                          ? 'text-[#991B1B]'
                          : log.result === 'Completed (Demo)'
                          ? 'text-[#315B36]'
                          : 'text-[#A8794F]'
                      }`}
                    >
                      {log.result}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={selectedLog?.action ?? ''}
        subtitle={selectedLog ? `${selectedLog.timestamp} (24H) · ${selectedLog.category ?? 'System'}` : ''}
      >
        {selectedLog && (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-[#777B73]">Actor</span>
              <span className="font-medium text-[#203D2A]">{selectedLog.user}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#777B73]">Role</span>
              <span>{selectedLog.role}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#777B73]">Target</span>
              <span className="font-mono text-xs ltr-isolate">{selectedLog.target}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#777B73]">Result</span>
              <span className="font-medium">{selectedLog.result}</span>
            </div>
            {selectedLog.details && (
              <div className="pt-3 border-t border-[#E8E5DA]">
                <p className="text-xs text-[#777B73] mb-1">Activity Details</p>
                <p className="text-xs text-[#292E29] leading-relaxed bg-[#F5F1E7] rounded-xl p-3">
                  {selectedLog.details}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export const AdminSettingsPage: React.FC = () => {
  const { hapticsOn, toggleHaptics } = useAura();
  const { projectId, firestoreDatabaseId, connectionState, environment } = useAuth();
  const { t } = useTranslation();
  const analyticsStatus = getAnalyticsConfigStatus();
  const appCheckStatus = getAppCheckStatus();

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader
        title={t('admin.settingsTitle')}
        subtitle="Live Firebase Phase 2 diagnostics and global AURA platform settings."
      />
      <div className="glass-light rounded-2xl p-6 divide-y divide-[#E8E5DA] text-sm">
        <div className="py-4 space-y-3">
          <div>
            <p className="font-medium text-[#203D2A]">{t('settings.languageLabel')}</p>
            <p className="text-xs text-[#777B73]">{t('settings.languageHint')}</p>
          </div>
          <LanguageSwitcher variant="segmented" />
        </div>
        <div className="py-4 flex items-center justify-between gap-4">
          <div>
            <p className="font-medium text-[#203D2A]">{t('admin.globalTimeLabel')}</p>
            <p className="text-xs text-[#777B73]">Mandatory 24-hour format (Africa/Addis_Ababa, 00:00–23:59).</p>
          </div>
          <span className="font-mono text-xs font-semibold text-[#315B36] ltr-isolate shrink-0">{t('admin.locked24h')}</span>
        </div>
        <div className="py-4 flex items-center justify-between gap-4">
          <div>
            <p className="font-medium text-[#203D2A]">{t('settings.hapticsLabel')}</p>
            <p className="text-xs text-[#777B73]">{t('settings.hapticsHint')}</p>
          </div>
          <AuraButton variant="secondary" size="sm" onClick={toggleHaptics}>
            {hapticsOn ? t('common.on') : t('common.off')}
          </AuraButton>
        </div>
        <div className="py-4 space-y-2 text-xs">
          <p className="font-medium text-[#203D2A] text-sm">Firebase Backend Status</p>
          <div className="flex justify-between gap-4">
            <span className="text-[#777B73]">Environment</span>
            <span className="font-mono text-[#203D2A]">{environment}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#777B73]">Project ID</span>
            <span className="font-mono text-[#203D2A] ltr-isolate">{projectId || 'Not configured'}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#777B73]">Firestore Database</span>
            <span className="font-mono text-[#203D2A] ltr-isolate truncate max-w-[280px]">{firestoreDatabaseId || '—'}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#777B73]">Firestore Connection</span>
            <span className="font-semibold text-[#315B36] uppercase">{connectionState}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#777B73]">App Check</span>
            <span className="text-[#A8794F]">{appCheckStatus.active ? 'Active' : 'Monitoring key pending'}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#777B73]">Google Analytics (GA4)</span>
            <span className="text-[#A8794F]">{analyticsStatus.configured ? analyticsStatus.measurementId : 'Measurement ID pending'}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#777B73]">Business Currency</span>
            <span className="font-mono text-[#203D2A]">ETB</span>
          </div>
        </div>
      </div>
    </div>
  );
};
