import type { CustomerRecord, VipTierConfig, VipTierId } from '@/src/types';

export const VIP_TIER_ORDER: VipTierId[] = ['standard', 'silver', 'gold', 'platinum'];

export const DEFAULT_VIP_TIERS: VipTierConfig[] = [
  {
    id: 'standard',
    name: 'Guest',
    minVisits: 0,
    discountPercent: 0,
    priorityBooking: false,
    perks: ['24/7 booking access', 'SMS & WhatsApp reminders'],
    active: true,
  },
  {
    id: 'silver',
    name: 'Silver VIP',
    minVisits: 3,
    discountPercent: 10,
    priorityBooking: true,
    perks: ['10% off every service', 'Priority time-slot booking', 'Complimentary herbal tea'],
    active: true,
  },
  {
    id: 'gold',
    name: 'Gold VIP',
    minVisits: 7,
    discountPercent: 15,
    priorityBooking: true,
    perks: ['15% off every service', 'Priority suite access', 'Free 30-min extension (when free)'],
    active: true,
  },
  {
    id: 'platinum',
    name: 'Platinum VIP',
    minVisits: 12,
    discountPercent: 20,
    priorityBooking: true,
    perks: ['20% off every service', 'Highest priority 24/7 booking', 'Complimentary steam & sauna lounge'],
    active: true,
  },
];

export interface ResolvedVipMembership {
  tier: VipTierConfig;
  isManualOverride: boolean;
  hasDiscount: boolean;
  isVip: boolean;
}

export function normalizeVipTiers(input: unknown): VipTierConfig[] {
  if (!Array.isArray(input) || input.length === 0) return DEFAULT_VIP_TIERS;
  const byId = new Map<string, Partial<VipTierConfig>>();
  for (const item of input) {
    if (item && typeof item === 'object' && 'id' in item) {
      byId.set(String((item as VipTierConfig).id), item as Partial<VipTierConfig>);
    }
  }
  return DEFAULT_VIP_TIERS.map((def) => {
    const raw = byId.get(def.id);
    if (!raw) return def;
    const discount =
      typeof raw.discountPercent === 'number' && Number.isFinite(raw.discountPercent)
        ? Math.max(0, Math.min(50, Math.round(raw.discountPercent)))
        : def.discountPercent;
    const minVisits =
      def.id === 'standard'
        ? 0
        : typeof raw.minVisits === 'number' && Number.isFinite(raw.minVisits)
        ? Math.max(1, Math.round(raw.minVisits))
        : def.minVisits;
    return {
      id: def.id,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : def.name,
      minVisits,
      discountPercent: discount,
      priorityBooking:
        def.id === 'standard'
          ? Boolean(raw.priorityBooking ?? false)
          : typeof raw.priorityBooking === 'boolean'
          ? raw.priorityBooking
          : def.priorityBooking,
      perks:
        Array.isArray(raw.perks) && raw.perks.length > 0
          ? raw.perks.map((p) => String(p).trim()).filter(Boolean)
          : def.perks,
      active: def.id === 'standard' ? true : typeof raw.active === 'boolean' ? raw.active : def.active,
    };
  });
}

export function resolveCustomerVipTier(
  customer: Pick<CustomerRecord, 'totalBookings' | 'vipTierOverride'> | null | undefined,
  tiers: VipTierConfig[]
): ResolvedVipMembership {
  const safeTiers = tiers.length > 0 ? tiers : DEFAULT_VIP_TIERS;
  const standardTier = safeTiers.find((t) => t.id === 'standard') ?? DEFAULT_VIP_TIERS[0];

  if (!customer) {
    return { tier: standardTier, isManualOverride: false, hasDiscount: false, isVip: false };
  }

  if (customer.vipTierOverride) {
    const override = safeTiers.find((t) => t.id === customer.vipTierOverride && t.active);
    if (override) {
      return {
        tier: override,
        isManualOverride: true,
        hasDiscount: override.discountPercent > 0,
        isVip: override.id !== 'standard',
      };
    }
  }

  // Auto-qualify by highest active tier whose minVisits <= totalBookings
  const eligible = safeTiers
    .filter((t) => t.active && t.minVisits <= (customer.totalBookings ?? 0))
    .sort((a, b) => b.minVisits - a.minVisits || b.discountPercent - a.discountPercent);

  const chosen = eligible[0] ?? standardTier;
  return {
    tier: chosen,
    isManualOverride: false,
    hasDiscount: chosen.discountPercent > 0,
    isVip: chosen.id !== 'standard',
  };
}

export function applyVipDiscountToMinor(
  subtotalMinor: number,
  discountPercent: number
): { discountMinor: number; finalMinor: number } {
  if (!Number.isFinite(subtotalMinor) || subtotalMinor <= 0 || discountPercent <= 0) {
    return { discountMinor: 0, finalMinor: Math.max(0, Math.round(subtotalMinor || 0)) };
  }
  const clamped = Math.max(0, Math.min(50, discountPercent));
  const discountMinor = Math.round((subtotalMinor * clamped) / 100);
  return {
    discountMinor,
    finalMinor: Math.max(0, Math.round(subtotalMinor) - discountMinor),
  };
}

export function getVipBadgeClasses(tierId: VipTierId): string {
  switch (tierId) {
    case 'platinum':
      return 'bg-[#1F2D24] text-[#F7E39B] border border-[#D5AA55]/70';
    case 'gold':
      return 'bg-[#FEF3D9] text-[#7A530B] border border-[#D5AA55]/70';
    case 'silver':
      return 'bg-[#EEF1F4] text-[#3B4854] border border-[#C6CFD8]';
    default:
      return 'bg-[#F5F1E7] text-[#5C615B] border border-[#E8E5DA]';
  }
}

export function getVipTierAccentClasses(tierId: VipTierId): {
  bar: string;
  chipBg: string;
  text: string;
} {
  switch (tierId) {
    case 'platinum':
      return {
        bar: 'bg-gradient-to-r from-[#203D2A] via-[#D5AA55] to-[#203D2A]',
        chipBg: 'bg-[#203D2A] text-[#F7E39B]',
        text: 'text-[#203D2A]',
      };
    case 'gold':
      return {
        bar: 'bg-[#D5AA55]',
        chipBg: 'bg-[#FEF3D9] text-[#7A530B]',
        text: 'text-[#7A530B]',
      };
    case 'silver':
      return {
        bar: 'bg-[#7F90A1]',
        chipBg: 'bg-[#EEF1F4] text-[#3B4854]',
        text: 'text-[#3B4854]',
      };
    default:
      return {
        bar: 'bg-[#D8D2C5]',
        chipBg: 'bg-[#F5F1E7] text-[#5C615B]',
        text: 'text-[#5C615B]',
      };
  }
}

export function getNextVipTier(
  totalBookings: number,
  tiers: VipTierConfig[]
): { tier: VipTierConfig; visitsRemaining: number } | null {
  const next = tiers
    .filter((t) => t.active && t.id !== 'standard' && t.minVisits > totalBookings)
    .sort((a, b) => a.minVisits - b.minVisits)[0];
  if (!next) return null;
  return { tier: next, visitsRemaining: next.minVisits - totalBookings };
}
