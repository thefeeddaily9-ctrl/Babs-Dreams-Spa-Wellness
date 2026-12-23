import botanicalSerumImg from '@/src/assets/images/aura_botanical_serum_1798017352643.jpg';
import arganOilImg from '@/src/assets/images/aura_argan_oil_1798017352338.jpg';
import greenClayMaskImg from '@/src/assets/images/aura_green_clay_mask_1798017350885.jpg';
import type { ProductCategoryRecord, ProductRecord } from './types';

export const STARTER_COSMETIC_CATEGORIES: ProductCategoryRecord[] = [
  {
    id: 'skincare',
    name: 'Skincare',
    slug: 'skincare',
    description: 'Botanical facial serums and daily hydration formulas.',
    image: null,
    imageStoragePath: null,
    displayOrder: 0,
    active: true,
    createdAt: '2026-12-01 09:00',
    updatedAt: '2026-12-01 09:00',
  },
  {
    id: 'body-care',
    name: 'Body Care',
    slug: 'body-care',
    description: 'Nourishing body oils crafted for post-bath softness.',
    image: null,
    imageStoragePath: null,
    displayOrder: 1,
    active: true,
    createdAt: '2026-12-01 09:00',
    updatedAt: '2026-12-01 09:00',
  },
  {
    id: 'facial-care',
    name: 'Facial Care',
    slug: 'facial-care',
    description: 'Purifying mineral clay masks and gentle treatments.',
    image: null,
    imageStoragePath: null,
    displayOrder: 2,
    active: true,
    createdAt: '2026-12-01 09:00',
    updatedAt: '2026-12-01 09:00',
  },
];

export const STARTER_COSMETIC_PRODUCTS: ProductRecord[] = [
  {
    id: 'aura-botanical-serum',
    name: 'Botanical Radiance Serum',
    slug: 'botanical-radiance-serum',
    shortDescription: 'Lightweight brightening facial serum with botanical extracts and vitamin E.',
    description:
      'Formulated for daily luminosity and deep moisture retention, this fast-absorbing botanical serum softens fine dryness lines and leaves skin calm, balanced, and glowing after cleansing.',
    categoryId: 'skincare',
    sku: 'AURA-COS-001',
    images: [
      {
        url: botanicalSerumImg,
        storagePath: 'starter/aura_botanical_serum',
        alt: 'AURA Botanical Radiance Serum 30 ml glass dropper bottle',
        isPrimary: true,
      },
    ],
    priceETB: 1850,
    compareAtPriceETB: 2100,
    status: 'PUBLISHED',
    active: true,
    trackInventory: true,
    stockQuantity: 18,
    reservedQuantity: 0,
    lowStockThreshold: 5,
    variants: [],
    cosmeticInformation: {
      netWeightOrVolume: '30 ml',
      skinTypeSuitability: 'All skin types, including dry and combination',
      usageInstructions: 'Apply 2 to 3 drops onto clean, slightly damp skin morning and evening before moisturizer.',
      benefits: 'Supports hydration, smooth texture, and a naturally radiant complexion.',
    },
    createdAt: '2026-12-01 09:00',
    updatedAt: '2026-12-01 09:00',
    publishedAt: '2026-12-01 09:00',
  },
  {
    id: 'aura-argan-body-oil',
    name: 'Moroccan Argan Body Oil',
    slug: 'moroccan-argan-body-oil',
    shortDescription: 'Silky cold-pressed argan body oil for post-bath nourishment and satin sheen.',
    description:
      'Inspired by traditional Moroccan bath care, our cold-pressed argan body oil glides effortlessly over warm skin to replenish moisture without a heavy finish.',
    categoryId: 'body-care',
    sku: 'AURA-COS-002',
    images: [
      {
        url: arganOilImg,
        storagePath: 'starter/aura_argan_oil',
        alt: 'AURA Moroccan Argan Body Oil 100 ml amber glass bottle',
        isPrimary: true,
      },
    ],
    priceETB: 2200,
    compareAtPriceETB: null,
    status: 'PUBLISHED',
    active: true,
    trackInventory: true,
    stockQuantity: 12,
    reservedQuantity: 0,
    lowStockThreshold: 5,
    variants: [],
    cosmeticInformation: {
      netWeightOrVolume: '100 ml',
      skinTypeSuitability: 'Normal to dry skin',
      usageInstructions: 'Warm a small amount between palms and massage gently onto damp skin after showering or bathing.',
      benefits: 'Locks in long-lasting softness and leaves a subtle, comforting finish.',
    },
    createdAt: '2026-12-01 09:00',
    updatedAt: '2026-12-01 09:00',
    publishedAt: '2026-12-01 09:00',
  },
  {
    id: 'aura-green-clay-mask',
    name: 'Green Clay Purifying Mask',
    slug: 'green-clay-purifying-mask',
    shortDescription: 'Mineral-rich botanical green clay mask to refine pores and refresh tired skin.',
    description:
      'A creamy purifying mask crafted with mineral green clay and soothing botanical waters to draw out impurities, balance excess shine, and leave skin visibly refreshed.',
    categoryId: 'facial-care',
    sku: 'AURA-COS-003',
    images: [
      {
        url: greenClayMaskImg,
        storagePath: 'starter/aura_green_clay_mask',
        alt: 'AURA Green Clay Purifying Mask 75 g frosted jar',
        isPrimary: true,
      },
    ],
    priceETB: 1450,
    compareAtPriceETB: null,
    status: 'PUBLISHED',
    active: true,
    trackInventory: true,
    stockQuantity: 15,
    reservedQuantity: 0,
    lowStockThreshold: 5,
    variants: [],
    cosmeticInformation: {
      netWeightOrVolume: '75 g',
      skinTypeSuitability: 'Combination, oily, and normal skin',
      usageInstructions: 'Smooth an even layer onto clean skin avoiding the eye area. Leave for 10 minutes, then rinse with lukewarm water.',
      benefits: 'Clarifies congestion, balances surface oil, and restores a calm matte finish.',
    },
    createdAt: '2026-12-01 09:00',
    updatedAt: '2026-12-01 09:00',
    publishedAt: '2026-12-01 09:00',
  },
];

export const STARTER_PRODUCT_IDS = new Set(STARTER_COSMETIC_PRODUCTS.map((p) => p.id));

export function isStarterProductId(id: string): boolean {
  return STARTER_PRODUCT_IDS.has(id);
}

export function findStarterProductById(id: string): ProductRecord | null {
  return STARTER_COSMETIC_PRODUCTS.find((p) => p.id === id) ?? null;
}
