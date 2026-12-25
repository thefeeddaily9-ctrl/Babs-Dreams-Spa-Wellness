import React, { useMemo, useState } from 'react';
import {
  Check,
  Crown,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useAuth } from '@/src/hooks/useAuth';
import {
  DEFAULT_VIP_TIERS,
  getVipBadgeClasses,
  getVipTierAccentClasses,
  resolveCustomerVipTier,
} from '@/src/services/business/vipMembership';
import type { VipTierConfig, VipTierId } from '@/src/types';

export const AdminVipMembershipPage: React.FC = () => {
  const { customers, vipTiers, updateVipTiers, assignCustomerVipTier } = useAura();
  const { identity, effectiveRole } = useAuth();

  const [draftTiers, setDraftTiers] = useState<VipTierConfig[]>(vipTiers);
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | VipTierId>('all');
  const [dirty, setDirty] = useState(false);

  const actorName = identity?.displayName || 'Administrator';
  const actorRole = effectiveRole || 'Super Admin';

  const patchTier = (id: VipTierId, patch: Partial<VipTierConfig>) => {
    setDraftTiers((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    setDirty(true);
  };

  const handleSaveTiers = () => {
    updateVipTiers(draftTiers);
    setDirty(false);
  };

  const handleResetDefaults = () => {
    setDraftTiers(DEFAULT_VIP_TIERS);
    setDirty(true);
  };

  const resolvedCustomers = useMemo(
    () =>
      customers.map((customer) => ({
        customer,
        membership: resolveCustomerVipTier(customer, vipTiers),
      })),
    [customers, vipTiers]
  );

  const counts = useMemo(() => {
    const map: Record<VipTierId, number> = {
      standard: 0,
      silver: 0,
      gold: 0,
      platinum: 0,
    };
    for (const item of resolvedCustomers) {
      map[item.membership.tier.id] += 1;
    }
    return map;
  }, [resolvedCustomers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resolvedCustomers
      .filter(({ customer, membership }) => {
        if (tierFilter !== 'all' && membership.tier.id !== tierFilter) return false;
        if (!q) return true;
        return (
          customer.fullName.toLowerCase().includes(q) ||
          customer.phone.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const order: Record<VipTierId, number> = {
          platinum: 3,
          gold: 2,
          silver: 1,
          standard: 0,
        };
        return (
          order[b.membership.tier.id] - order[a.membership.tier.id] ||
          b.customer.totalBookings - a.customer.totalBookings
        );
      });
  }, [resolvedCustomers, search, tierFilter]);

  const totalVip = counts.silver + counts.gold + counts.platinum;

  return (
    <div className="space-y-6 text-start">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl text-[#203D2A] flex items-center gap-2.5">
            <Crown className="h-6 w-6 text-[#C99B3B]" />
            VIP Memberships
          </h1>
          <p className="text-xs sm:text-sm text-[#666B63] mt-0.5">
            Set exclusive discount rates and priority booking perks for returning guests.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD8CC] bg-white px-3 py-2 text-xs font-medium text-[#4C5149] hover:bg-[#F5F1E7] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Defaults
          </button>
          <button
            type="button"
            onClick={handleSaveTiers}
            disabled={!dirty}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#203D2A] hover:bg-[#315B36] disabled:opacity-45 disabled:cursor-not-allowed px-4 py-2 text-xs font-semibold text-white cursor-pointer transition-colors"
          >
            {dirty ? <Save className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
            {dirty ? 'Save Tiers' : 'Saved'}
          </button>
        </div>
      </div>

      {/* Simple Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[#E8E5DA] bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#777B73]">
            Total VIP Guests
          </p>
          <p className="font-serif text-3xl text-[#203D2A] mt-1 tabular-nums">{totalVip}</p>
        </div>
        {(['silver', 'gold', 'platinum'] as VipTierId[]).map((tierId) => {
          const tier = draftTiers.find((t) => t.id === tierId);
          return (
            <div key={tierId} className="rounded-2xl border border-[#E8E5DA] bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#777B73]">
                  {tier?.name ?? tierId}
                </p>
                <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${getVipBadgeClasses(tierId)}`}>
                  {tier?.discountPercent ?? 0}% off
                </span>
              </div>
              <p className="font-serif text-3xl text-[#203D2A] mt-1 tabular-nums">
                {counts[tierId]}
              </p>
            </div>
          );
        })}
      </div>

      {/* Editable Tier Rules */}
      <section className="space-y-3">
        <div>
          <h2 className="font-serif text-xl text-[#203D2A]">Tier Rules & Discounts</h2>
          <p className="text-xs text-[#777B73]">
            Guests unlock tiers automatically by visit count, or you can assign a tier manually below.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {draftTiers.map((tier) => {
            const accent = getVipTierAccentClasses(tier.id);
            const isStandard = tier.id === 'standard';
            return (
              <div
                key={tier.id}
                className="rounded-2xl border border-[#E8E5DA] bg-white overflow-hidden flex flex-col"
              >
                <div className={`h-1.5 w-full ${accent.bar}`} />
                <div className="p-4 space-y-3.5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-xl shrink-0 ${accent.chipBg}`}
                      >
                        {isStandard ? (
                          <Star className="h-4 w-4" />
                        ) : (
                          <Crown className="h-4 w-4" />
                        )}
                      </span>
                      <input
                        type="text"
                        value={tier.name}
                        onChange={(e) => patchTier(tier.id, { name: e.target.value })}
                        aria-label={`${tier.id} tier name`}
                        className="font-serif text-lg font-medium text-[#203D2A] bg-transparent border-b border-transparent focus:border-[#D5AA55] focus:outline-none w-full min-w-0"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#777B73]">
                        Min visits
                      </span>
                      <input
                        type="number"
                        min={isStandard ? 0 : 1}
                        max={200}
                        disabled={isStandard}
                        value={tier.minVisits}
                        onChange={(e) =>
                          patchTier(tier.id, {
                            minVisits: Math.max(isStandard ? 0 : 1, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full rounded-xl border border-[#E8E5DA] bg-[#FCFBF7] disabled:opacity-60 px-2.5 py-1.5 text-sm font-semibold text-[#203D2A] tabular-nums focus:border-[#65A84F] focus:outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#777B73]">
                        Discount %
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={tier.discountPercent}
                        onChange={(e) =>
                          patchTier(tier.id, {
                            discountPercent: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full rounded-xl border border-[#E8E5DA] bg-[#FCFBF7] px-2.5 py-1.5 text-sm font-semibold text-[#203D2A] tabular-nums focus:border-[#65A84F] focus:outline-none"
                      />
                    </label>
                  </div>

                  <label className="flex items-center justify-between gap-2 rounded-xl border border-[#E8E5DA] bg-[#FAF8F2] px-3 py-2 cursor-pointer">
                    <span className="text-xs font-medium text-[#203D2A] flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#C99B3B]" />
                      Priority booking
                    </span>
                    <input
                      type="checkbox"
                      checked={tier.priorityBooking}
                      onChange={(e) => patchTier(tier.id, { priorityBooking: e.target.checked })}
                      className="h-4 w-4 accent-[#315B36] cursor-pointer"
                    />
                  </label>

                  <label className="block space-y-1 flex-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#777B73]">
                      Included perks (one per line)
                    </span>
                    <textarea
                      rows={3}
                      value={tier.perks.join('\n')}
                      onChange={(e) =>
                        patchTier(tier.id, {
                          perks: e.target.value.split('\n'),
                        })
                      }
                      className="w-full rounded-xl border border-[#E8E5DA] bg-[#FCFBF7] px-2.5 py-2 text-xs text-[#3C413A] leading-relaxed focus:border-[#65A84F] focus:outline-none resize-none"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Guest Membership Roster */}
      <section className="rounded-2xl border border-[#E8E5DA] bg-white overflow-hidden">
        <div className="p-4 border-b border-[#E8E5DA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl text-[#203D2A]">Guest Membership Roster</h2>
            <p className="text-xs text-[#777B73]">
              Upgrade any frequent guest immediately or leave on automatic visit tracking.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#777B73] absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search guest or phone..."
                className="w-full sm:w-52 rounded-xl border border-[#E8E5DA] bg-[#FCFBF7] ps-8 pe-3 py-1.5 text-xs text-[#203D2A] focus:border-[#65A84F] focus:outline-none"
              />
            </div>
            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as 'all' | VipTierId)}
              aria-label="Filter by VIP tier"
              className="rounded-xl border border-[#E8E5DA] bg-[#FCFBF7] px-3 py-1.5 text-xs font-medium text-[#203D2A] focus:border-[#65A84F] focus:outline-none"
            >
              <option value="all">All tiers ({customers.length})</option>
              {draftTiers.map((tier) => (
                <option key={tier.id} value={tier.id}>
                  {tier.name} ({counts[tier.id]})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="sm:hidden divide-y divide-[#E8E5DA]">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-xs text-[#777B73]">No matching guests found.</p>
          ) : (
            filtered.map(({ customer, membership }) => (
              <div key={customer.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-[#203D2A]">{customer.fullName}</p>
                    <p className="text-xs text-[#777B73] font-mono ltr-isolate">{customer.phone}</p>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold shrink-0 ${getVipBadgeClasses(
                      membership.tier.id
                    )}`}
                  >
                    {membership.tier.name}
                    {membership.tier.discountPercent > 0
                      ? ` · ${membership.tier.discountPercent}%`
                      : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#666B63]">
                  <span>{customer.totalBookings} visits</span>
                  <select
                    value={customer.vipTierOverride ?? 'auto'}
                    onChange={(e) => {
                      const val = e.target.value;
                      assignCustomerVipTier(
                        customer.id,
                        val === 'auto' ? null : (val as VipTierId),
                        actorName,
                        actorRole
                      );
                    }}
                    aria-label={`Assign VIP tier for ${customer.fullName}`}
                    className="rounded-lg border border-[#E8E5DA] bg-[#FCFBF7] px-2.5 py-1 text-xs font-medium text-[#203D2A]"
                  >
                    <option value="auto">Auto (by visits)</option>
                    {vipTiers
                      .filter((t) => t.active)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.discountPercent}% off)
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-[#FAF8F2] text-[#777B73] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3 text-start font-semibold">Guest</th>
                <th className="px-4 py-3 text-start font-semibold">Phone</th>
                <th className="px-4 py-3 text-start font-semibold">Visits</th>
                <th className="px-4 py-3 text-start font-semibold">Current Tier</th>
                <th className="px-4 py-3 text-start font-semibold">Privilege</th>
                <th className="px-4 py-3 text-end font-semibold">Assign Tier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E5DA]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#777B73]">
                    No matching guests found.
                  </td>
                </tr>
              ) : (
                filtered.map(({ customer, membership }) => (
                  <tr key={customer.id} className="hover:bg-[#FCFBF7] transition-colors">
                    <td className="px-4 py-3 font-semibold text-[#203D2A]">
                      {customer.fullName}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#5C615B] ltr-isolate">
                      {customer.phone}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#203D2A] tabular-nums">
                      {customer.totalBookings}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${getVipBadgeClasses(
                            membership.tier.id
                          )}`}
                        >
                          {membership.tier.name}
                        </span>
                        {membership.isManualOverride && (
                          <span className="text-[10px] text-[#777B73]">Manual</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#4C5149]">
                      {membership.tier.discountPercent > 0
                        ? `${membership.tier.discountPercent}% off`
                        : 'Standard rate'}
                      {membership.tier.priorityBooking ? ' · Priority' : ''}
                    </td>
                    <td className="px-4 py-3 text-end">
                      <select
                        value={customer.vipTierOverride ?? 'auto'}
                        onChange={(e) => {
                          const val = e.target.value;
                          assignCustomerVipTier(
                            customer.id,
                            val === 'auto' ? null : (val as VipTierId),
                            actorName,
                            actorRole
                          );
                        }}
                        aria-label={`Assign VIP tier for ${customer.fullName}`}
                        className="rounded-lg border border-[#E8E5DA] bg-[#FCFBF7] px-2.5 py-1.5 text-xs font-medium text-[#203D2A] focus:border-[#65A84F] focus:outline-none cursor-pointer"
                      >
                        <option value="auto">Auto (by visits)</option>
                        {vipTiers
                          .filter((t) => t.active)
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({t.discountPercent}% off)
                            </option>
                          ))}
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
