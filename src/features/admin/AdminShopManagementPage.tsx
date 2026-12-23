import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ChevronDown,
  Edit3,
  History,
  Package,
  PackageCheck,
  PackageOpen,
  PackagePlus,
  PackageX,
  Plus,
  Search,
  Settings2,
  Tags,
  Trash2,
  Upload,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { AuraButton, AuraImage } from '@/src/components/common/GlassMotion';
import {
  EmptyState,
  FormField,
  LoadingSkeleton,
  PageHeader,
  inputClassName,
} from '@/src/components/common/UiPrimitives';
import {
  GlassFilterPanel,
  GlassMetricCard,
  GlassModal,
  GlassSurface,
} from '@/src/components/glass/GlassSystem';
import { AuraInsightMeter } from '@/src/components/insights/AuraInsightMeter';
import { ProductStatusBadge, StockStatusBadge } from '@/src/components/shop/ShopStatusBadges';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useAuth } from '@/src/hooks/useAuth';
import { callAdjustInventory } from '@/src/services/shop/shopFunctionsClient';
import {
  fetchAllProductCategoriesAdmin,
  fetchAllProductsAdmin,
  fetchInventoryMovementsAdmin,
  fetchShopSettingsMain,
  saveProductCategoryDirectAdmin,
  saveProductDirectAdmin,
  saveShopSettingsMain,
} from '@/src/services/shop/shopRepository';
import {
  formatEtbPrice,
  getAvailableStock,
  getStockHealth,
  type StockHealth,
} from '@/src/services/shop/shopValidation';
import {
  STARTER_COSMETIC_CATEGORIES,
  STARTER_COSMETIC_PRODUCTS,
  isStarterProductId,
} from '@/src/services/shop/starterCosmetics';
import { uploadAuraAsset } from '@/src/services/storage/storageService';
import {
  DEFAULT_SHOP_SETTINGS,
  type InventoryMovementRecord,
  type InventoryMovementType,
  type ProductCategoryRecord,
  type ProductImage,
  type ProductRecord,
  type ProductStatus,
  type ShopSettingsRecord,
} from '@/src/services/shop/types';

type StockAdjustKind =
  | 'STOCK_RECEIVED'
  | 'STOCK_CORRECTION'
  | 'DAMAGED_GOODS'
  | 'EXPIRED_GOODS'
  | 'RETURNED_STOCK'
  | 'MANUAL_ADJUSTMENT';

const ADJUST_KIND_META: Record<
  StockAdjustKind,
  { movementType: InventoryMovementType; sign: 1 | -1 | 0 }
> = {
  STOCK_RECEIVED: { movementType: 'RESTOCK', sign: 1 },
  RETURNED_STOCK: { movementType: 'RETURN', sign: 1 },
  DAMAGED_GOODS: { movementType: 'DAMAGED_OR_LOSS', sign: -1 },
  EXPIRED_GOODS: { movementType: 'DAMAGED_OR_LOSS', sign: -1 },
  STOCK_CORRECTION: { movementType: 'MANUAL_ADJUSTMENT', sign: 0 },
  MANUAL_ADJUSTMENT: { movementType: 'MANUAL_ADJUSTMENT', sign: 0 },
};

interface ProductFormState {
  id: string | null;
  name: string;
  shortDescription: string;
  description: string;
  categoryId: string;
  sku: string;
  priceETB: string;
  compareAtPriceETB: string;
  trackInventory: boolean;
  stockQuantity: string;
  lowStockThreshold: string;
  active: boolean;
  onlineVisible: boolean;
  images: ProductImage[];
  netWeightOrVolume: string;
  ingredients: string;
  skinTypeSuitability: string;
  usageInstructions: string;
  benefits: string;
  precautions: string;
  manufacturerInfo: string;
  batchOrExpiry: string;
}

function emptyProductForm(defaultCategoryId = ''): ProductFormState {
  return {
    id: null,
    name: '',
    shortDescription: '',
    description: '',
    categoryId: defaultCategoryId,
    sku: '',
    priceETB: '',
    compareAtPriceETB: '',
    trackInventory: true,
    stockQuantity: '',
    lowStockThreshold: '5',
    active: true,
    onlineVisible: true,
    images: [],
    netWeightOrVolume: '',
    ingredients: '',
    skinTypeSuitability: '',
    usageInstructions: '',
    benefits: '',
    precautions: '',
    manufacturerInfo: '',
    batchOrExpiry: '',
  };
}

function productToForm(p: ProductRecord): ProductFormState {
  return {
    id: p.id,
    name: p.name,
    shortDescription: p.shortDescription,
    description: p.description,
    categoryId: p.categoryId,
    sku: p.sku,
    priceETB: p.priceETB !== null ? String(p.priceETB) : '',
    compareAtPriceETB: p.compareAtPriceETB !== null ? String(p.compareAtPriceETB) : '',
    trackInventory: p.trackInventory,
    stockQuantity: p.stockQuantity !== null ? String(p.stockQuantity) : '',
    lowStockThreshold: p.lowStockThreshold !== null ? String(p.lowStockThreshold) : '',
    active: p.active,
    onlineVisible: p.status === 'PUBLISHED',
    images: p.images,
    netWeightOrVolume: p.cosmeticInformation.netWeightOrVolume ?? '',
    ingredients: p.cosmeticInformation.ingredients ?? '',
    skinTypeSuitability: p.cosmeticInformation.skinTypeSuitability ?? '',
    usageInstructions: p.cosmeticInformation.usageInstructions ?? '',
    benefits: p.cosmeticInformation.benefits ?? '',
    precautions: p.cosmeticInformation.precautions ?? '',
    manufacturerInfo: p.cosmeticInformation.manufacturerInfo ?? '',
    batchOrExpiry: p.cosmeticInformation.batchOrExpiry ?? '',
  };
}

export const AdminShopManagementPage: React.FC = () => {
  const { t } = useTranslation();
  const { pushToast } = useAura();
  const { authReady, isAuthenticated, identity, effectiveRole, can } = useAuth();

  // RBAC permissions (in preview mode where !isAuthenticated, UI structure stays inspectable; writes still need real auth/rules)
  const allowProducts = !isAuthenticated || effectiveRole === 'SUPER_ADMIN' || can('manage_products');
  const allowInventory = !isAuthenticated || effectiveRole === 'SUPER_ADMIN' || can('manage_inventory');
  const allowCategories = !isAuthenticated || effectiveRole === 'SUPER_ADMIN' || can('manage_categories');
  const allowSettings = !isAuthenticated || effectiveRole === 'SUPER_ADMIN' || can('manage_shop_settings');

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<ProductCategoryRecord[]>([]);
  const [shopSettings, setShopSettings] = useState<Omit<ShopSettingsRecord, 'updatedAt'>>(DEFAULT_SHOP_SETTINGS);
  const [settingsUpdatedAt, setSettingsUpdatedAt] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [stockFilter, setStockFilter] = useState<'ALL' | StockHealth>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE' | 'DRAFT' | 'ARCHIVED'>('ALL');

  // Product modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [form, setForm] = useState<ProductFormState>(() => emptyProductForm());
  const [showAdditional, setShowAdditional] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [quickCatName, setQuickCatName] = useState('');
  const [creatingQuickCat, setCreatingQuickCat] = useState(false);
  const draftIdRef = useRef(`draft-${Date.now().toString(36)}`);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Stock adjustment modal
  const [stockTarget, setStockTarget] = useState<ProductRecord | null>(null);
  const [adjustKind, setAdjustKind] = useState<StockAdjustKind>('STOCK_RECEIVED');
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [confirmingStock, setConfirmingStock] = useState(false);
  const [submittingStock, setSubmittingStock] = useState(false);

  // History modal
  const [historyTarget, setHistoryTarget] = useState<ProductRecord | null>(null);
  const [historyRows, setHistoryRows] = useState<InventoryMovementRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Categories modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [editingCat, setEditingCat] = useState<ProductCategoryRecord | null>(null);
  const [savingCat, setSavingCat] = useState(false);

  // Expandable shop settings section
  const [settingsExpanded, setSettingsExpanded] = useState(false);
  const [confirmSaveSettings, setConfirmSaveSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const canReadAllProducts =
        isAuthenticated &&
        Boolean(effectiveRole) &&
        (effectiveRole === 'SUPER_ADMIN' || can('manage_products') || can('manage_inventory'));
      const canReadAllCategories =
        isAuthenticated &&
        Boolean(effectiveRole) &&
        (effectiveRole === 'SUPER_ADMIN' || can('manage_categories') || can('manage_products'));

      const [prods, cats, settings] = await Promise.all([
        canReadAllProducts ? fetchAllProductsAdmin(200) : Promise.resolve([]),
        canReadAllCategories ? fetchAllProductCategoriesAdmin() : Promise.resolve([]),
        fetchShopSettingsMain(),
      ]);
      setProducts(prods.length > 0 ? prods : STARTER_COSMETIC_PRODUCTS);
      setCategories(cats.length > 0 ? cats : STARTER_COSMETIC_CATEGORIES);
      const { updatedAt, ...rest } = settings;
      setShopSettings(rest);
      setSettingsUpdatedAt(updatedAt);
    } catch (err) {
      setProducts(STARTER_COSMETIC_PRODUCTS);
      setCategories(STARTER_COSMETIC_CATEGORIES);
      setLoadError(null);
      pushToast(
        t('shop.loadError'),
        err instanceof Error ? err.message : t('shopMgmt.starterCatalogNotice'),
        'warning'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authReady) return;
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, isAuthenticated, effectiveRole]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, ProductCategoryRecord>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const productCountByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      if (p.categoryId) counts.set(p.categoryId, (counts.get(p.categoryId) ?? 0) + 1);
    }
    return counts;
  }, [products]);

  const metrics = useMemo(() => {
    let activeCount = 0;
    let inStockCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let untrackedCount = 0;
    let totalUnits = 0;

    for (const p of products) {
      if (p.active && p.status !== 'ARCHIVED') activeCount += 1;
      const health = getStockHealth(p);
      const avail = getAvailableStock(p);
      if (avail !== null) totalUnits += avail;
      if (health === 'IN_STOCK') inStockCount += 1;
      else if (health === 'LOW_STOCK') lowStockCount += 1;
      else if (health === 'OUT_OF_STOCK') outOfStockCount += 1;
      else untrackedCount += 1;
    }

    return {
      totalProducts: products.length,
      activeCount,
      inStockCount,
      lowStockCount,
      outOfStockCount,
      untrackedCount,
      totalUnits,
    };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'ALL' && p.categoryId !== categoryFilter) return false;
      if (stockFilter !== 'ALL' && getStockHealth(p) !== stockFilter) return false;
      if (statusFilter === 'ACTIVE' && !(p.active && p.status === 'PUBLISHED')) return false;
      if (statusFilter === 'INACTIVE' && p.active) return false;
      if (statusFilter === 'DRAFT' && p.status !== 'DRAFT') return false;
      if (statusFilter === 'ARCHIVED' && p.status !== 'ARCHIVED') return false;
      if (!term) return true;
      const catName = categoryMap.get(p.categoryId)?.name.toLowerCase() ?? '';
      return (
        p.name.toLowerCase().includes(term) ||
        p.sku.toLowerCase().includes(term) ||
        p.shortDescription.toLowerCase().includes(term) ||
        catName.includes(term)
      );
    });
  }, [products, search, categoryFilter, stockFilter, statusFilter, categoryMap]);

  // --- Handlers: Product Add/Edit ---
  const openAddProduct = () => {
    draftIdRef.current = `draft-${Date.now().toString(36)}`;
    const firstActiveCat = categories.find((c) => c.active)?.id ?? '';
    setForm(emptyProductForm(firstActiveCat));
    setShowAdditional(false);
    setQuickCatName('');
    setProductModalOpen(true);
  };

  const openEditProduct = (p: ProductRecord) => {
    setForm(productToForm(p));
    setShowAdditional(false);
    setQuickCatName('');
    setProductModalOpen(true);
  };

  const handleImageUpload = async (file: File) => {
    setUploadingImage(true);
    setUploadProgress(0);
    try {
      const folder = form.id ? 'products' : 'product-drafts';
      const ownerOrItemId = form.id ?? draftIdRef.current;
      const res = await uploadAuraAsset({
        folder,
        ownerOrItemId,
        file,
        maxMb: 10,
        onProgress: setUploadProgress,
      });
      const isPrimary = form.images.length === 0;
      setForm((prev) => ({
        ...prev,
        images: [
          ...prev.images,
          { url: res.downloadURL, storagePath: res.storagePath, alt: prev.name || file.name, isPrimary },
        ],
      }));
      pushToast(t('shopMgmt.imageUploaded'), file.name, 'success');
    } catch (err) {
      pushToast(
        t('shopMgmt.uploadFailed'),
        err instanceof Error ? err.message : t('shopMgmt.storageUnavailableHint'),
        'error'
      );
    } finally {
      setUploadingImage(false);
      setUploadProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleQuickCreateCategory = async () => {
    if (!quickCatName.trim()) return;
    setCreatingQuickCat(true);
    try {
      const id = await saveProductCategoryDirectAdmin(null, {
        name: quickCatName.trim(),
        description: '',
        displayOrder: categories.length,
        active: true,
      });
      const updatedCats = await fetchAllProductCategoriesAdmin();
      setCategories(updatedCats);
      setForm((prev) => ({ ...prev, categoryId: id }));
      setQuickCatName('');
      pushToast(t('shopMgmt.categorySaved'), quickCatName.trim(), 'success');
    } catch (err) {
      pushToast(t('shopMgmt.saveFailed'), err instanceof Error ? err.message : '', 'error');
    } finally {
      setCreatingQuickCat(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      pushToast(t('shopMgmt.validationError'), t('shopMgmt.nameRequired'), 'warning');
      return;
    }
    const priceVal = form.priceETB.trim() === '' ? null : Number(form.priceETB);
    if (priceVal !== null && (!Number.isFinite(priceVal) || priceVal < 0)) {
      pushToast(t('shopMgmt.validationError'), t('shopMgmt.priceInvalid'), 'warning');
      return;
    }
    const compareVal =
      form.compareAtPriceETB.trim() === '' ? null : Number(form.compareAtPriceETB);
    if (compareVal !== null && (!Number.isFinite(compareVal) || compareVal < 0)) {
      pushToast(t('shopMgmt.validationError'), t('shopMgmt.priceInvalid'), 'warning');
      return;
    }
    const stockVal = form.stockQuantity.trim() === '' ? null : Number(form.stockQuantity);
    if (stockVal !== null && (!Number.isInteger(stockVal) || stockVal < 0)) {
      pushToast(t('shopMgmt.validationError'), t('shopMgmt.stockInvalid'), 'warning');
      return;
    }
    const lowVal = form.lowStockThreshold.trim() === '' ? null : Number(form.lowStockThreshold);
    if (lowVal !== null && (!Number.isInteger(lowVal) || lowVal < 0)) {
      pushToast(t('shopMgmt.validationError'), t('shopMgmt.thresholdInvalid'), 'warning');
      return;
    }

    const status: ProductStatus = !form.active
      ? 'UNPUBLISHED'
      : form.onlineVisible
      ? 'PUBLISHED'
      : 'DRAFT';

    if (status === 'PUBLISHED' && priceVal === null) {
      pushToast(t('shopMgmt.validationError'), t('shopMgmt.publishNeedsPrice'), 'warning');
      return;
    }

    setSavingProduct(true);
    try {
      const existing = form.id ? products.find((p) => p.id === form.id) : null;
      await saveProductDirectAdmin(
        form.id,
        {
          name: form.name.trim(),
          slug: existing?.slug ?? '',
          shortDescription: form.shortDescription.trim(),
          description: form.description.trim(),
          categoryId: form.categoryId,
          sku: form.sku.trim(),
          images: form.images,
          priceETB: priceVal,
          compareAtPriceETB: compareVal,
          status,
          active: form.active,
          trackInventory: form.trackInventory,
          stockQuantity: stockVal,
          reservedQuantity: existing?.reservedQuantity ?? 0,
          lowStockThreshold: lowVal,
          variants: existing?.variants ?? [],
          cosmeticInformation: {
            netWeightOrVolume: form.netWeightOrVolume.trim() || undefined,
            ingredients: form.ingredients.trim() || undefined,
            skinTypeSuitability: form.skinTypeSuitability.trim() || undefined,
            usageInstructions: form.usageInstructions.trim() || undefined,
            benefits: form.benefits.trim() || undefined,
            precautions: form.precautions.trim() || undefined,
            manufacturerInfo: form.manufacturerInfo.trim() || undefined,
            batchOrExpiry: form.batchOrExpiry.trim() || undefined,
          },
        },
        identity?.uid ?? 'admin'
      );
      pushToast(t('shopMgmt.productSaved'), form.name.trim(), 'success');
      setProductModalOpen(false);
      void loadAll();
    } catch (err) {
      pushToast(
        t('shopMgmt.saveFailed'),
        err instanceof Error ? err.message : t('shopMgmt.authRequiredHint'),
        'error'
      );
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleProductActive = async (p: ProductRecord) => {
    try {
      const nextActive = !p.active;
      const nextStatus: ProductStatus = nextActive
        ? p.priceETB !== null
          ? 'PUBLISHED'
          : 'DRAFT'
        : 'UNPUBLISHED';
      await saveProductDirectAdmin(
        p.id,
        {
          name: p.name,
          slug: p.slug,
          shortDescription: p.shortDescription,
          description: p.description,
          categoryId: p.categoryId,
          sku: p.sku,
          images: p.images,
          priceETB: p.priceETB,
          compareAtPriceETB: p.compareAtPriceETB,
          status: nextStatus,
          active: nextActive,
          trackInventory: p.trackInventory,
          stockQuantity: p.stockQuantity,
          reservedQuantity: p.reservedQuantity,
          lowStockThreshold: p.lowStockThreshold,
          variants: p.variants,
          cosmeticInformation: p.cosmeticInformation,
        },
        identity?.uid ?? 'admin'
      );
      pushToast(t('shopMgmt.productUpdated'), p.name, 'success');
      void loadAll();
    } catch (err) {
      pushToast(t('shopMgmt.saveFailed'), err instanceof Error ? err.message : '', 'error');
    }
  };

  const handleArchiveProduct = async (p: ProductRecord) => {
    try {
      await saveProductDirectAdmin(
        p.id,
        {
          name: p.name,
          slug: p.slug,
          shortDescription: p.shortDescription,
          description: p.description,
          categoryId: p.categoryId,
          sku: p.sku,
          images: p.images,
          priceETB: p.priceETB,
          compareAtPriceETB: p.compareAtPriceETB,
          status: 'ARCHIVED',
          active: false,
          trackInventory: p.trackInventory,
          stockQuantity: p.stockQuantity,
          reservedQuantity: p.reservedQuantity,
          lowStockThreshold: p.lowStockThreshold,
          variants: p.variants,
          cosmeticInformation: p.cosmeticInformation,
        },
        identity?.uid ?? 'admin'
      );
      pushToast(t('shopMgmt.productArchived'), p.name, 'success');
      void loadAll();
    } catch (err) {
      pushToast(t('shopMgmt.saveFailed'), err instanceof Error ? err.message : '', 'error');
    }
  };

  // --- Handlers: Stock Adjustment ---
  const openStockModal = (p: ProductRecord) => {
    setStockTarget(p);
    setAdjustKind('STOCK_RECEIVED');
    setAdjustQty('');
    setAdjustReason('');
    setConfirmingStock(false);
  };

  const computedDelta = useMemo(() => {
    const raw = Number(adjustQty);
    if (!Number.isFinite(raw) || !Number.isInteger(raw) || raw === 0) return null;
    const sign = ADJUST_KIND_META[adjustKind].sign;
    if (sign === 1) return Math.abs(raw);
    if (sign === -1) return -Math.abs(raw);
    return raw;
  }, [adjustQty, adjustKind]);

  const currentStockNum = stockTarget?.stockQuantity ?? 0;
  const projectedNewStock =
    computedDelta !== null ? currentStockNum + computedDelta : currentStockNum;

  const handleProceedStockConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (computedDelta === null) {
      pushToast(t('shopMgmt.validationError'), t('shopMgmt.qtyInvalid'), 'warning');
      return;
    }
    if (projectedNewStock < 0) {
      pushToast(t('shopMgmt.validationError'), t('shopMgmt.negativeStockBlocked'), 'warning');
      return;
    }
    if (!adjustReason.trim()) {
      pushToast(t('shopMgmt.validationError'), t('shopMgmt.reasonRequired'), 'warning');
      return;
    }
    setConfirmingStock(true);
  };

  const handleSubmitStockAdjustment = async () => {
    if (!stockTarget || computedDelta === null) return;
    setSubmittingStock(true);
    try {
      const kindLabel = t(`shopMgmt.adjustTypes.${adjustKind}`);
      await callAdjustInventory({
        productId: stockTarget.id,
        movementType: ADJUST_KIND_META[adjustKind].movementType,
        quantityDelta: computedDelta,
        reason: `[${kindLabel}] ${adjustReason.trim()}`,
      });
      pushToast(t('shopMgmt.stockAdjusted'), stockTarget.name, 'success');
      setStockTarget(null);
      setConfirmingStock(false);
      void loadAll();
    } catch (err) {
      pushToast(
        t('shopMgmt.cloudFunctionRequiredTitle'),
        err instanceof Error ? err.message : t('shopMgmt.cloudFunctionRequiredDesc'),
        'warning'
      );
      setConfirmingStock(false);
    } finally {
      setSubmittingStock(false);
    }
  };

  // --- Handlers: Stock Movement History ---
  const openHistoryModal = async (p: ProductRecord) => {
    setHistoryTarget(p);
    setHistoryLoading(true);
    setHistoryError(null);
    setHistoryRows([]);
    try {
      const rows = await fetchInventoryMovementsAdmin(p.id, 60);
      setHistoryRows(rows);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : t('shop.loadError'));
    } finally {
      setHistoryLoading(false);
    }
  };

  // --- Handlers: Category Management ---
  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) {
      pushToast(t('shopMgmt.validationError'), t('shopMgmt.categoryNameRequired'), 'warning');
      return;
    }
    setSavingCat(true);
    try {
      await saveProductCategoryDirectAdmin(editingCat?.id ?? null, {
        name: newCatName.trim(),
        description: newCatDesc.trim(),
        displayOrder: editingCat?.displayOrder ?? categories.length,
        active: editingCat ? editingCat.active : true,
      });
      pushToast(t('shopMgmt.categorySaved'), newCatName.trim(), 'success');
      setNewCatName('');
      setNewCatDesc('');
      setEditingCat(null);
      const updated = await fetchAllProductCategoriesAdmin();
      setCategories(updated);
    } catch (err) {
      pushToast(t('shopMgmt.saveFailed'), err instanceof Error ? err.message : '', 'error');
    } finally {
      setSavingCat(false);
    }
  };

  const handleToggleCategory = async (cat: ProductCategoryRecord) => {
    try {
      await saveProductCategoryDirectAdmin(cat.id, {
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        image: cat.image,
        imageStoragePath: cat.imageStoragePath,
        displayOrder: cat.displayOrder,
        active: !cat.active,
      });
      pushToast(t('shopMgmt.categoryUpdated'), cat.name, 'success');
      const updated = await fetchAllProductCategoriesAdmin();
      setCategories(updated);
    } catch (err) {
      pushToast(t('shopMgmt.saveFailed'), err instanceof Error ? err.message : '', 'error');
    }
  };

  // --- Handlers: Shop Settings ---
  const handleSaveShopSettings = async () => {
    if (
      shopSettings.deliveryFeeETB !== null &&
      (!Number.isFinite(shopSettings.deliveryFeeETB) || shopSettings.deliveryFeeETB < 0)
    ) {
      pushToast(t('shopMgmt.validationError'), t('shopMgmt.priceInvalid'), 'warning');
      return;
    }
    setSavingSettings(true);
    try {
      await saveShopSettingsMain(shopSettings);
      pushToast(t('shopMgmt.settingsSaved'), 'shopSettings/main', 'success');
      setConfirmSaveSettings(false);
      void loadAll();
    } catch (err) {
      pushToast(t('shopMgmt.saveFailed'), err instanceof Error ? err.message : '', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('navigation.shopManagement')}
        subtitle={t('shopMgmt.subtitle')}
        action={
          <div className="flex items-center gap-2 flex-wrap">
            {allowCategories && (
              <AuraButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditingCat(null);
                  setNewCatName('');
                  setNewCatDesc('');
                  setCatModalOpen(true);
                }}
              >
                <Tags className="h-3.5 w-3.5" />
                <span>{t('shopMgmt.manageCategories')}</span>
              </AuraButton>
            )}
            {allowProducts && (
              <AuraButton variant="primary" size="sm" onClick={openAddProduct}>
                <Plus className="h-4 w-4" />
                <span>{t('shopMgmt.addProduct')}</span>
              </AuraButton>
            )}
          </div>
        }
      />

      {/* Subtle notice when showing starter cosmetic catalog */}
      {products.length > 0 && products.every((p) => isStarterProductId(p.id)) && (
        <div className="rounded-2xl bg-[#D5AA55]/14 border border-[#D5AA55]/40 px-4 py-3 text-xs text-[#6B4F19] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>{t('shopMgmt.starterCatalogNotice')}</span>
          {isAuthenticated && allowProducts && (
            <AuraButton
              variant="secondary"
              size="sm"
              onClick={async () => {
                try {
                  for (const cat of STARTER_COSMETIC_CATEGORIES) {
                    await saveProductCategoryDirectAdmin(cat.id, {
                      name: cat.name,
                      slug: cat.slug,
                      description: cat.description,
                      displayOrder: cat.displayOrder,
                      active: true,
                    });
                  }
                  for (const p of STARTER_COSMETIC_PRODUCTS) {
                    await saveProductDirectAdmin(
                      p.id,
                      {
                        name: p.name,
                        slug: p.slug,
                        shortDescription: p.shortDescription,
                        description: p.description,
                        categoryId: p.categoryId,
                        sku: p.sku,
                        images: [],
                        priceETB: p.priceETB,
                        compareAtPriceETB: p.compareAtPriceETB,
                        status: 'PUBLISHED',
                        active: true,
                        trackInventory: p.trackInventory,
                        stockQuantity: p.stockQuantity,
                        reservedQuantity: 0,
                        lowStockThreshold: p.lowStockThreshold,
                        variants: [],
                        cosmeticInformation: p.cosmeticInformation,
                      },
                      identity?.uid ?? 'admin'
                    );
                  }
                  pushToast(t('shopMgmt.starterSeeded'), t('shopMgmt.starterSeededDesc'), 'success');
                  void loadAll();
                } catch (err) {
                  pushToast(t('shopMgmt.saveFailed'), err instanceof Error ? err.message : '', 'error');
                }
              }}
            >
              {t('shopMgmt.saveStarterToDb')}
            </AuraButton>
          )}
        </div>
      )}

      {/* Compact Summary KPIs + Stock Health Meter */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-8 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <GlassMetricCard
            label={t('shopMgmt.totalProducts')}
            value={metrics.totalProducts}
            icon={Package}
            onClick={() => {
              setStockFilter('ALL');
              setStatusFilter('ALL');
            }}
          />
          <GlassMetricCard
            label={t('shopMgmt.activeProducts')}
            value={metrics.activeCount}
            icon={PackageCheck}
            tone="positive"
            onClick={() => setStatusFilter('ACTIVE')}
          />
          <GlassMetricCard
            label={t('shopMgmt.lowStock')}
            value={metrics.lowStockCount}
            icon={PackageOpen}
            tone={metrics.lowStockCount > 0 ? 'warning' : 'neutral'}
            onClick={() => setStockFilter('LOW_STOCK')}
          />
          <GlassMetricCard
            label={t('shopMgmt.outOfStock')}
            value={metrics.outOfStockCount}
            icon={PackageX}
            tone={metrics.outOfStockCount > 0 ? 'warning' : 'neutral'}
            onClick={() => setStockFilter('OUT_OF_STOCK')}
          />
          <GlassMetricCard
            label={t('shopMgmt.totalUnits')}
            value={metrics.totalUnits}
            icon={PackagePlus}
            className="col-span-2 sm:col-span-1"
          />
        </div>

        <div className="xl:col-span-4">
          <AuraInsightMeter
            title={t('shopMgmt.stockHealthTitle')}
            subtitle={t('shopMgmt.stockHealthSub')}
            size="sm"
            capacity={metrics.totalProducts > 0 ? metrics.totalProducts : null}
            centerLabel={t('shopMgmt.productsLabel')}
            remainingLabel={t('shopMgmt.untrackedLabel')}
            unconfiguredMessage={t('shopMgmt.noProductsHealth')}
            emptyMessage={t('shopMgmt.noProductsHealth')}
            expandLabel={t('insightMeter.breakdown')}
            collapseLabel={t('insightMeter.hide')}
            onSelectSegment={(segId) => {
              if (!segId) setStockFilter('ALL');
              else if (segId === 'in') setStockFilter('IN_STOCK');
              else if (segId === 'low') setStockFilter('LOW_STOCK');
              else if (segId === 'out') setStockFilter('OUT_OF_STOCK');
              else if (segId === 'untracked') setStockFilter('UNTRACKED');
            }}
            segments={[
              { id: 'in', label: t('shop.inStock'), value: metrics.inStockCount, color: '#65A84F' },
              { id: 'low', label: t('shopMgmt.lowStock'), value: metrics.lowStockCount, color: '#D5AA55' },
              { id: 'out', label: t('shop.outOfStock'), value: metrics.outOfStockCount, color: '#991B1B' },
              { id: 'untracked', label: t('shopMgmt.untrackedLabel'), value: metrics.untrackedCount, color: '#A8794F' },
            ]}
          />
        </div>
      </div>

      {/* Filters */}
      <GlassFilterPanel className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="relative flex-1 lg:max-w-sm">
          <Search className="h-4 w-4 text-[#777B73] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('shopMgmt.searchPlaceholder')}
            className={`${inputClassName} ps-10`}
            aria-label={t('shopMgmt.searchPlaceholder')}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className={inputClassName}
            aria-label={t('shop.category')}
          >
            <option value="ALL">{t('shopMgmt.allCategories')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {!c.active ? ` (${t('shopMgmt.inactive')})` : ''}
              </option>
            ))}
          </select>
          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value as 'ALL' | StockHealth)}
            className={inputClassName}
            aria-label={t('shop.stock')}
          >
            <option value="ALL">{t('shopMgmt.allStockStates')}</option>
            <option value="IN_STOCK">{t('shop.inStock')}</option>
            <option value="LOW_STOCK">{t('shopMgmt.lowStock')}</option>
            <option value="OUT_OF_STOCK">{t('shop.outOfStock')}</option>
            <option value="UNTRACKED">{t('shopMgmt.untrackedLabel')}</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className={inputClassName}
            aria-label={t('shop.status')}
          >
            <option value="ALL">{t('shopMgmt.allStatuses')}</option>
            <option value="ACTIVE">{t('shopMgmt.activeOnline')}</option>
            <option value="INACTIVE">{t('shopMgmt.inactive')}</option>
            <option value="DRAFT">{t('shop.productStatus.DRAFT')}</option>
            <option value="ARCHIVED">{t('shop.productStatus.ARCHIVED')}</option>
          </select>
        </div>
      </GlassFilterPanel>

      {/* Main Single Table (Desktop) / Card Stack (Mobile) */}
      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : loadError ? (
        <div className="rounded-2xl bg-[#F5E8E8] border border-[#E3C6C6] p-5 text-sm text-[#7D2A2A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span>{loadError}</span>
          <AuraButton variant="secondary" size="sm" onClick={() => void loadAll()}>
            {t('shopMgmt.retry')}
          </AuraButton>
        </div>
      ) : filteredProducts.length === 0 ? (
        <EmptyState
          title={
            products.length === 0
              ? t('shopMgmt.emptyProductsTitle')
              : t('shop.noMatchesTitle')
          }
          description={
            products.length === 0
              ? t('shopMgmt.emptyProductsDesc')
              : t('shop.noMatchesDesc')
          }
          actionLabel={
            products.length === 0 && allowProducts
              ? t('shopMgmt.addProduct')
              : products.length > 0
              ? t('shop.resetFilters')
              : undefined
          }
          onAction={
            products.length === 0 && allowProducts
              ? openAddProduct
              : () => {
                  setSearch('');
                  setCategoryFilter('ALL');
                  setStockFilter('ALL');
                  setStatusFilter('ALL');
                }
          }
        />
      ) : (
        <>
          {/* Desktop Crisp Table */}
          <GlassSurface tone="solid" className="hidden md:block overflow-x-auto aura-scrollbar">
            <table className="w-full text-sm text-start">
              <thead className="bg-[#F5F1E7] border-b border-[#E8E5DA] text-[11px] font-semibold uppercase tracking-wider text-[#777B73]">
                <tr>
                  <th className="px-4 py-3 text-start">{t('shop.product')}</th>
                  <th className="px-4 py-3 text-start">{t('shop.category')}</th>
                  <th className="px-4 py-3 text-start">{t('shop.priceETB')}</th>
                  <th className="px-4 py-3 text-start">{t('shopMgmt.availableStock')}</th>
                  <th className="px-4 py-3 text-start">{t('shop.status')}</th>
                  <th className="px-4 py-3 text-end">{t('shop.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E5DA]">
                {filteredProducts.map((p) => {
                  const thumb = p.images.find((i) => i.isPrimary)?.url ?? p.images[0]?.url ?? '';
                  const avail = getAvailableStock(p);
                  const health = getStockHealth(p);
                  const catName = categoryMap.get(p.categoryId)?.name ?? t('shopMgmt.uncategorized');
                  return (
                    <tr key={p.id} className="hover:bg-[#F5F1E7]/50 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <div className="h-11 w-11 rounded-xl overflow-hidden shrink-0 border border-[#E8E5DA] bg-[#F5F1E7]">
                            <AuraImage src={thumb} alt={p.name} className="h-full w-full" fallbackLabel="" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-[#203D2A] truncate">{p.name}</p>
                            <p className="text-[11px] text-[#777B73] font-mono truncate ltr-isolate">
                              {p.sku || t('shopMgmt.noSku')}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#292E29]">{catName}</td>
                      <td className="px-4 py-3 font-medium tabular-nums ltr-isolate whitespace-nowrap">
                        {formatEtbPrice(p.priceETB, t('common.priceTbd'))}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1 items-start">
                          <span className="font-mono text-xs font-medium text-[#203D2A] tabular-nums ltr-isolate">
                            {avail !== null ? avail : '—'}
                            {p.reservedQuantity > 0 && (
                              <span className="text-[10px] text-[#777B73] ms-1">
                                ({p.reservedQuantity} {t('shopMgmt.reservedShort')})
                              </span>
                            )}
                          </span>
                          <StockStatusBadge health={health} available={avail} />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <ProductStatusBadge status={p.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {allowProducts && (
                            <button
                              type="button"
                              onClick={() => openEditProduct(p)}
                              title={t('common.edit')}
                              aria-label={`${t('common.edit')} ${p.name}`}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#203D2A] bg-[#F5F1E7] hover:bg-[#E8E5DA] transition-colors cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span className="hidden xl:inline">{t('common.edit')}</span>
                            </button>
                          )}
                          {allowInventory && (
                            <button
                              type="button"
                              onClick={() => openStockModal(p)}
                              title={t('shopMgmt.updateStock')}
                              aria-label={`${t('shopMgmt.updateStock')} ${p.name}`}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#315B36] bg-[#65A84F]/12 hover:bg-[#65A84F]/22 transition-colors cursor-pointer"
                            >
                              <PackagePlus className="h-3.5 w-3.5" />
                              <span>{t('shopMgmt.updateStock')}</span>
                            </button>
                          )}
                          {allowInventory && (
                            <button
                              type="button"
                              onClick={() => void openHistoryModal(p)}
                              title={t('shopMgmt.stockHistory')}
                              aria-label={`${t('shopMgmt.stockHistory')} ${p.name}`}
                              className="inline-flex items-center justify-center rounded-lg p-1.5 text-[#777B73] hover:text-[#203D2A] hover:bg-[#E8E5DA]/70 transition-colors cursor-pointer"
                            >
                              <History className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {allowProducts && p.status !== 'ARCHIVED' && (
                            <button
                              type="button"
                              onClick={() => void handleArchiveProduct(p)}
                              title={t('shop.archive')}
                              aria-label={`${t('shop.archive')} ${p.name}`}
                              className="inline-flex items-center justify-center rounded-lg p-1.5 text-[#777B73] hover:text-[#991B1B] hover:bg-[#991B1B]/10 transition-colors cursor-pointer"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </GlassSurface>

          {/* Mobile Responsive Card Stack — zero horizontal scroll */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredProducts.map((p) => {
              const thumb = p.images.find((i) => i.isPrimary)?.url ?? p.images[0]?.url ?? '';
              const avail = getAvailableStock(p);
              const health = getStockHealth(p);
              const catName = categoryMap.get(p.categoryId)?.name ?? t('shopMgmt.uncategorized');
              return (
                <GlassSurface key={p.id} tone="solid" className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="h-14 w-14 rounded-xl overflow-hidden shrink-0 border border-[#E8E5DA] bg-[#F5F1E7]">
                      <AuraImage src={thumb} alt={p.name} className="h-full w-full" fallbackLabel="" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium text-sm text-[#203D2A] leading-snug">{p.name}</p>
                        <ProductStatusBadge status={p.status} />
                      </div>
                      <p className="text-[11px] text-[#777B73]">{catName}</p>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <span className="text-xs font-semibold text-[#203D2A] tabular-nums ltr-isolate">
                          {formatEtbPrice(p.priceETB, t('common.priceTbd'))}
                        </span>
                        <StockStatusBadge health={health} available={avail} />
                      </div>
                    </div>
                  </div>
                  <div className="pt-2.5 border-t border-[#E8E5DA] flex items-center gap-2 flex-wrap">
                    {allowProducts && (
                      <AuraButton variant="secondary" size="sm" onClick={() => openEditProduct(p)}>
                        <Edit3 className="h-3.5 w-3.5" /> {t('common.edit')}
                      </AuraButton>
                    )}
                    {allowInventory && (
                      <AuraButton variant="primary" size="sm" onClick={() => openStockModal(p)}>
                        <PackagePlus className="h-3.5 w-3.5" /> {t('shopMgmt.updateStock')}
                      </AuraButton>
                    )}
                    {allowInventory && (
                      <AuraButton variant="ghost" size="sm" onClick={() => void openHistoryModal(p)}>
                        <History className="h-3.5 w-3.5" /> {t('shopMgmt.stockHistory')}
                      </AuraButton>
                    )}
                    {allowProducts && p.status !== 'ARCHIVED' && (
                      <AuraButton variant="ghost" size="sm" onClick={() => void handleToggleProductActive(p)}>
                        {p.active ? t('shopMgmt.deactivate') : t('shopMgmt.activate')}
                      </AuraButton>
                    )}
                  </div>
                </GlassSurface>
              );
            })}
          </div>
        </>
      )}

      {/* Compact Expandable Shop Settings Section (only settings supported by shopSettings/main) */}
      {allowSettings && (
        <GlassSurface tone="solid" className="overflow-hidden">
          <button
            type="button"
            aria-expanded={settingsExpanded}
            onClick={() => setSettingsExpanded((prev) => !prev)}
            className="w-full px-5 py-4 flex items-center justify-between gap-4 text-start hover:bg-[#F5F1E7]/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#65A84F]/12 text-[#315B36]">
                <Settings2 className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h2 className="font-serif text-xl font-medium text-[#203D2A]">
                  {t('shopMgmt.shopConfigTitle')}
                </h2>
                <p className="text-xs text-[#777B73] truncate">
                  {t('shopMgmt.shopConfigSub')}
                </p>
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-[#777B73] shrink-0 transition-transform duration-200 ${
                settingsExpanded ? 'rotate-180' : ''
              }`}
            />
          </button>

          <AnimatePresence initial={false}>
            {settingsExpanded && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden"
              >
                <div className="px-5 pb-5 pt-3 border-t border-[#E8E5DA] space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <label className="flex items-center gap-2 rounded-xl bg-[#F5F1E7]/70 px-3 py-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shopSettings.shopEnabled}
                        onChange={(e) =>
                          setShopSettings({ ...shopSettings, shopEnabled: e.target.checked })
                        }
                      />
                      <span className="font-medium text-[#203D2A]">{t('shopMgmt.settingShopEnabled')}</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-xl bg-[#F5F1E7]/70 px-3 py-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shopSettings.collectionEnabled}
                        onChange={(e) =>
                          setShopSettings({ ...shopSettings, collectionEnabled: e.target.checked })
                        }
                      />
                      <span className="font-medium text-[#203D2A]">{t('shopMgmt.settingCollection')}</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-xl bg-[#F5F1E7]/70 px-3 py-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shopSettings.deliveryEnabled}
                        onChange={(e) =>
                          setShopSettings({ ...shopSettings, deliveryEnabled: e.target.checked })
                        }
                      />
                      <span className="font-medium text-[#203D2A]">{t('shopMgmt.settingDelivery')}</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-xl bg-[#F5F1E7]/70 px-3 py-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shopSettings.cashOnCollectionEnabled}
                        onChange={(e) =>
                          setShopSettings({
                            ...shopSettings,
                            cashOnCollectionEnabled: e.target.checked,
                          })
                        }
                      />
                      <span className="font-medium text-[#203D2A]">{t('shopMgmt.settingCashCollection')}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <FormField label={t('shopMgmt.currencyLabel')}>
                      <input value="ETB" readOnly className={`${inputClassName} bg-[#F5F1E7]/60 text-[#777B73] font-mono`} />
                    </FormField>
                    <FormField label={t('shopMgmt.deliveryFeeLabel')} hint={t('shopMgmt.leaveBlankHint')}>
                      <input
                        type="number"
                        min="0"
                        value={shopSettings.deliveryFeeETB ?? ''}
                        onChange={(e) =>
                          setShopSettings({
                            ...shopSettings,
                            deliveryFeeETB: e.target.value === '' ? null : Number(e.target.value),
                          })
                        }
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField label={t('shopMgmt.minOrderLabel')}>
                      <input
                        type="number"
                        min="0"
                        value={shopSettings.minimumOrderETB ?? ''}
                        onChange={(e) =>
                          setShopSettings({
                            ...shopSettings,
                            minimumOrderETB: e.target.value === '' ? null : Number(e.target.value),
                          })
                        }
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField label={t('shopMgmt.inventoryPolicyLabel')}>
                      <select
                        value={shopSettings.inventoryPolicy}
                        onChange={(e) =>
                          setShopSettings({
                            ...shopSettings,
                            inventoryPolicy: e.target.value as ShopSettingsRecord['inventoryPolicy'],
                          })
                        }
                        className={inputClassName}
                      >
                        <option value="DEDUCT_ON_ORDER">DEDUCT_ON_ORDER</option>
                        <option value="RESERVE_THEN_DEDUCT">RESERVE_THEN_DEDUCT</option>
                      </select>
                    </FormField>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField label={t('shopMgmt.collectionLocationLabel')}>
                      <input
                        value={shopSettings.collectionLocation}
                        onChange={(e) =>
                          setShopSettings({ ...shopSettings, collectionLocation: e.target.value })
                        }
                        placeholder={t('common.locationFull')}
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField label={t('shopMgmt.customerInfoLabel')}>
                      <input
                        value={shopSettings.customerPurchasePolicy}
                        onChange={(e) =>
                          setShopSettings({
                            ...shopSettings,
                            customerPurchasePolicy: e.target.value,
                          })
                        }
                        className={inputClassName}
                      />
                    </FormField>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E8E5DA]">
                    <span className="text-[11px] text-[#777B73] font-mono ltr-isolate">
                      {settingsUpdatedAt ? `${t('shopMgmt.lastUpdated')}: ${settingsUpdatedAt}` : t('shop.notConfigured')}
                    </span>
                    <AuraButton
                      variant="primary"
                      size="sm"
                      onClick={() => setConfirmSaveSettings(true)}
                      disabled={savingSettings}
                    >
                      {t('shopMgmt.saveShopSettings')}
                    </AuraButton>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </GlassSurface>
      )}

      {/* ---------------- ADD / EDIT PRODUCT MODAL ---------------- */}
      <GlassModal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={form.id ? t('shop.editProduct') : t('shopMgmt.addProduct')}
        subtitle={t('shopMgmt.productModalSub')}
        maxWidth="max-w-2xl"
        closeLabel={t('common.close')}
      >
        <form onSubmit={(e) => void handleSaveProduct(e)} className="space-y-4">
          {/* Images */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#292E29]">{t('shop.productImages')}</label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImageUpload(file);
                }}
              />
              <AuraButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={uploadingImage}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {uploadingImage ? `${uploadProgress}%` : t('shop.uploadImage')}
                </span>
              </AuraButton>
            </div>
            {form.images.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                {form.images.map((img, idx) => (
                  <div
                    key={img.url + idx}
                    className={`relative rounded-xl overflow-hidden aspect-square border ${
                      img.isPrimary ? 'border-[#65A84F] ring-2 ring-[#65A84F]/25' : 'border-[#E8E5DA]'
                    }`}
                  >
                    <img src={img.url} alt={img.alt} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          images: prev.images
                            .filter((_, i) => i !== idx)
                            .map((im, i) => ({ ...im, isPrimary: i === 0 })),
                        }))
                      }
                      aria-label={t('shop.removeItem')}
                      className="absolute top-1 end-1 rounded-full bg-white/90 p-1 text-[#991B1B] shadow cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label={t('shop.productName')} required className="sm:col-span-2">
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputClassName}
              />
            </FormField>

            <FormField label={t('shop.shortDescription')} className="sm:col-span-2">
              <input
                value={form.shortDescription}
                onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                className={inputClassName}
              />
            </FormField>

            <FormField label={t('shop.category')} className="sm:col-span-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                  className={`${inputClassName} flex-1`}
                >
                  <option value="">{t('shopMgmt.uncategorized')}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {allowCategories && (
                  <div className="flex gap-1.5 sm:w-56">
                    <input
                      value={quickCatName}
                      onChange={(e) => setQuickCatName(e.target.value)}
                      placeholder={t('shopMgmt.quickNewCategory')}
                      className={inputClassName}
                    />
                    <AuraButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={creatingQuickCat || !quickCatName.trim()}
                      onClick={() => void handleQuickCreateCategory()}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </AuraButton>
                  </div>
                )}
              </div>
            </FormField>

            <FormField label={t('shop.priceETB')} hint={t('shopMgmt.publishPriceHint')}>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.priceETB}
                onChange={(e) => setForm({ ...form, priceETB: e.target.value })}
                className={inputClassName}
              />
            </FormField>
            <FormField label={t('shop.lowStockThreshold')}>
              <input
                type="number"
                min="0"
                step="1"
                value={form.lowStockThreshold}
                onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                className={inputClassName}
              />
            </FormField>

            <FormField label={t('shopMgmt.initialStock')}>
              <input
                type="number"
                min="0"
                step="1"
                disabled={!form.trackInventory}
                value={form.stockQuantity}
                onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
                className={inputClassName}
              />
            </FormField>
            <div className="flex flex-col justify-end gap-2 pb-1 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.trackInventory}
                  onChange={(e) => setForm({ ...form, trackInventory: e.target.checked })}
                />
                <span>{t('shop.trackInventoryLabel')}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                />
                <span>{t('shopMgmt.activeStatus')}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.onlineVisible}
                  disabled={!form.active}
                  onChange={(e) => setForm({ ...form, onlineVisible: e.target.checked })}
                />
                <span>{t('shopMgmt.visibleInShop')}</span>
              </label>
            </div>
          </div>

          {/* Expandable Additional Details */}
          <div className="border-t border-[#E8E5DA] pt-3">
            <button
              type="button"
              onClick={() => setShowAdditional((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#315B36] hover:underline cursor-pointer"
            >
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${showAdditional ? 'rotate-180' : ''}`}
              />
              <span>{t('shopMgmt.additionalDetails')}</span>
            </button>
            <AnimatePresence initial={false}>
              {showAdditional && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <FormField label="SKU">
                      <input
                        value={form.sku}
                        onChange={(e) => setForm({ ...form, sku: e.target.value })}
                        className={`${inputClassName} font-mono`}
                      />
                    </FormField>
                    <FormField label={t('shop.compareAtPrice')}>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={form.compareAtPriceETB}
                        onChange={(e) => setForm({ ...form, compareAtPriceETB: e.target.value })}
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField label={t('shop.description')} className="sm:col-span-2">
                      <textarea
                        rows={3}
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField label={t('shop.netVolume')}>
                      <input
                        value={form.netWeightOrVolume}
                        onChange={(e) => setForm({ ...form, netWeightOrVolume: e.target.value })}
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField label={t('shop.skinType')}>
                      <input
                        value={form.skinTypeSuitability}
                        onChange={(e) => setForm({ ...form, skinTypeSuitability: e.target.value })}
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField label={t('shop.ingredients')} className="sm:col-span-2">
                      <textarea
                        rows={2}
                        value={form.ingredients}
                        onChange={(e) => setForm({ ...form, ingredients: e.target.value })}
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField label={t('shop.usage')}>
                      <textarea
                        rows={2}
                        value={form.usageInstructions}
                        onChange={(e) => setForm({ ...form, usageInstructions: e.target.value })}
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField label={t('shop.precautions')}>
                      <textarea
                        rows={2}
                        value={form.precautions}
                        onChange={(e) => setForm({ ...form, precautions: e.target.value })}
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField label={t('shop.manufacturer')}>
                      <input
                        value={form.manufacturerInfo}
                        onChange={(e) => setForm({ ...form, manufacturerInfo: e.target.value })}
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField label={t('shop.batchOrExpiry')}>
                      <input
                        value={form.batchOrExpiry}
                        onChange={(e) => setForm({ ...form, batchOrExpiry: e.target.value })}
                        className={inputClassName}
                      />
                    </FormField>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="pt-3 border-t border-[#E8E5DA] flex items-center justify-end gap-2.5">
            <AuraButton type="button" variant="secondary" size="sm" onClick={() => setProductModalOpen(false)}>
              {t('common.cancel')}
            </AuraButton>
            <AuraButton type="submit" variant="primary" size="sm" disabled={savingProduct}>
              {savingProduct ? t('shopMgmt.saving') : t('common.save')}
            </AuraButton>
          </div>
        </form>
      </GlassModal>

      {/* ---------------- UPDATE STOCK MODAL (WITH CONFIRMATION STEP) ---------------- */}
      <GlassModal
        open={Boolean(stockTarget)}
        onClose={() => {
          setStockTarget(null);
          setConfirmingStock(false);
        }}
        title={t('shopMgmt.updateStock')}
        subtitle={stockTarget?.name}
        maxWidth="max-w-md"
        closeLabel={t('common.close')}
      >
        {stockTarget && !confirmingStock ? (
          <form onSubmit={handleProceedStockConfirm} className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F5F1E7]/85 p-3.5 text-center">
              <div>
                <p className="text-[11px] text-[#777B73]">{t('shopMgmt.currentStock')}</p>
                <p className="mt-1 font-serif text-2xl text-[#203D2A] tabular-nums ltr-isolate">
                  {stockTarget.stockQuantity ?? 0}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#777B73]">{t('shopMgmt.newStock')}</p>
                <p
                  className={`mt-1 font-serif text-2xl tabular-nums ltr-isolate ${
                    projectedNewStock < 0 ? 'text-[#991B1B]' : 'text-[#315B36]'
                  }`}
                >
                  {projectedNewStock}
                </p>
              </div>
            </div>

            <FormField label={t('shopMgmt.adjustmentType')}>
              <select
                value={adjustKind}
                onChange={(e) => setAdjustKind(e.target.value as StockAdjustKind)}
                className={inputClassName}
              >
                {(Object.keys(ADJUST_KIND_META) as StockAdjustKind[]).map((k) => (
                  <option key={k} value={k}>
                    {t(`shopMgmt.adjustTypes.${k}`)}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              label={t('shopMgmt.quantityLabel')}
              hint={
                ADJUST_KIND_META[adjustKind].sign === 0
                  ? t('shopMgmt.qtySignedHint')
                  : ADJUST_KIND_META[adjustKind].sign === 1
                  ? t('shopMgmt.qtyAddHint')
                  : t('shopMgmt.qtyRemoveHint')
              }
              required
            >
              <input
                type="number"
                step="1"
                required
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                className={inputClassName}
              />
            </FormField>

            <FormField label={t('shopMgmt.reasonLabel')} required>
              <textarea
                rows={2}
                required
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                className={inputClassName}
              />
            </FormField>

            <p className="text-[11px] text-[#777B73] leading-relaxed">
              {t('shopMgmt.stockServerNote')}
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <AuraButton type="button" variant="secondary" size="sm" onClick={() => setStockTarget(null)}>
                {t('common.cancel')}
              </AuraButton>
              <AuraButton type="submit" variant="primary" size="sm">
                {t('common.continue')}
              </AuraButton>
            </div>
          </form>
        ) : (
          stockTarget && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#D5AA55]/14 border border-[#D5AA55]/45 p-4 text-xs text-[#6B4F19] space-y-1.5">
                <p className="font-semibold text-[#203D2A]">{t('shopMgmt.confirmStockTitle')}</p>
                <p>
                  {stockTarget.name}: <span className="font-mono ltr-isolate">{currentStockNum} → {projectedNewStock}</span>{' '}
                  ({computedDelta !== null && computedDelta > 0 ? `+${computedDelta}` : computedDelta})
                </p>
                <p>{t(`shopMgmt.adjustTypes.${adjustKind}`)} — {adjustReason}</p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <AuraButton variant="secondary" size="sm" onClick={() => setConfirmingStock(false)}>
                  {t('common.back')}
                </AuraButton>
                <AuraButton
                  variant="primary"
                  size="sm"
                  disabled={submittingStock}
                  onClick={() => void handleSubmitStockAdjustment()}
                >
                  {submittingStock ? t('shopMgmt.saving') : t('common.confirm')}
                </AuraButton>
              </div>
            </div>
          )
        )}
      </GlassModal>

      {/* ---------------- STOCK MOVEMENT HISTORY MODAL ---------------- */}
      <GlassModal
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title={t('shopMgmt.stockHistory')}
        subtitle={historyTarget?.name}
        maxWidth="max-w-xl"
        closeLabel={t('common.close')}
      >
        {historyLoading ? (
          <LoadingSkeleton rows={3} />
        ) : historyError ? (
          <p className="text-xs text-[#991B1B]">{historyError}</p>
        ) : historyRows.length === 0 ? (
          <EmptyState
            title={t('shopMgmt.noHistoryTitle')}
            description={t('shopMgmt.noHistoryDesc')}
          />
        ) : (
          <div className="divide-y divide-[#E8E5DA] text-xs">
            {historyRows.map((m) => (
              <div key={m.id} className="py-3 flex flex-wrap justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-[#203D2A]">{m.movementType}</p>
                  <p className="text-[#777B73]">{m.reason}</p>
                </div>
                <div className="text-end font-mono ltr-isolate shrink-0">
                  <span className={m.quantity >= 0 ? 'text-[#315B36] font-semibold' : 'text-[#991B1B] font-semibold'}>
                    {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                  </span>{' '}
                  <span className="text-[#777B73]">
                    ({m.previousQuantity} → {m.resultingQuantity})
                  </span>
                  <p className="text-[11px] text-[#777B73]">{m.createdAt}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassModal>

      {/* ---------------- INLINE MANAGE CATEGORIES MODAL ---------------- */}
      <GlassModal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={t('shopMgmt.manageCategories')}
        subtitle={t('shopMgmt.categoriesModalSub')}
        maxWidth="max-w-lg"
        closeLabel={t('common.close')}
      >
        <div className="space-y-5">
          <form onSubmit={(e) => void handleSaveCategory(e)} className="space-y-3 pb-4 border-b border-[#E8E5DA]">
            <FormField label={editingCat ? t('shopMgmt.renameCategory') : t('shop.categoryName')} required>
              <input
                required
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className={inputClassName}
              />
            </FormField>
            <FormField label={t('shop.shortDescription')}>
              <input
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                className={inputClassName}
              />
            </FormField>
            <div className="flex items-center justify-end gap-2">
              {editingCat && (
                <AuraButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEditingCat(null);
                    setNewCatName('');
                    setNewCatDesc('');
                  }}
                >
                  {t('common.cancel')}
                </AuraButton>
              )}
              <AuraButton type="submit" variant="primary" size="sm" disabled={savingCat}>
                {editingCat ? t('common.save') : t('shop.addCategory')}
              </AuraButton>
            </div>
          </form>

          {categories.length === 0 ? (
            <p className="text-xs text-[#777B73] text-center py-4">{t('shopMgmt.noCategoriesYet')}</p>
          ) : (
            <div className="divide-y divide-[#E8E5DA]">
              {categories.map((cat) => {
                const count = productCountByCategory.get(cat.id) ?? 0;
                return (
                  <div key={cat.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#203D2A] truncate">
                        {cat.name}{' '}
                        <span className="font-mono font-normal text-[#777B73] tabular-nums">
                          ({count})
                        </span>
                      </p>
                      <p className="text-[#777B73] truncate">
                        {cat.active ? t('shopMgmt.activeStatus') : t('shopMgmt.inactive')}
                        {count > 0 ? ` · ${t('shopMgmt.deleteBlockedInUse')}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCat(cat);
                          setNewCatName(cat.name);
                          setNewCatDesc(cat.description);
                        }}
                        className="rounded-lg px-2 py-1 bg-[#F5F1E7] text-[#203D2A] hover:bg-[#E8E5DA] cursor-pointer"
                      >
                        {t('common.edit')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleCategory(cat)}
                        className="rounded-lg px-2 py-1 bg-[#65A84F]/12 text-[#315B36] hover:bg-[#65A84F]/22 cursor-pointer"
                      >
                        {cat.active ? t('shopMgmt.deactivate') : t('shopMgmt.activate')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </GlassModal>

      {/* ---------------- CONFIRM SHOP SETTINGS SAVE ---------------- */}
      <GlassModal
        open={confirmSaveSettings}
        onClose={() => setConfirmSaveSettings(false)}
        title={t('shopMgmt.confirmSettingsTitle')}
        maxWidth="max-w-md"
        closeLabel={t('common.close')}
      >
        <p className="text-sm text-[#292E29] leading-relaxed">
          {t('shopMgmt.confirmSettingsDesc')}
        </p>
        <div className="mt-5 flex items-center justify-end gap-2">
          <AuraButton variant="secondary" size="sm" onClick={() => setConfirmSaveSettings(false)}>
            {t('common.cancel')}
          </AuraButton>
          <AuraButton
            variant="primary"
            size="sm"
            disabled={savingSettings}
            onClick={() => void handleSaveShopSettings()}
          >
            {savingSettings ? t('shopMgmt.saving') : t('common.confirm')}
          </AuraButton>
        </div>
      </GlassModal>
    </div>
  );
};
