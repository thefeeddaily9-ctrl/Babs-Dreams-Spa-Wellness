import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  Eye,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuraButton } from '@/src/components/common/GlassMotion';
import {
  EmptyState,
  FormField,
  LoadingSkeleton,
  Modal,
  PageHeader,
  inputClassName,
} from '@/src/components/common/UiPrimitives';
import { ProductStatusBadge, StockStatusBadge } from '@/src/components/shop/ShopStatusBadges';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useAuth } from '@/src/hooks/useAuth';
import { uploadAuraAsset } from '@/src/services/storage/storageService';
import {
  fetchAllProductCategoriesAdmin,
  fetchAllProductsAdmin,
  fetchProductById,
  saveProductCategoryDirectAdmin,
  saveProductDirectAdmin,
} from '@/src/services/shop/shopRepository';
import {
  formatEtbPrice,
  getAvailableStock,
  getStockHealth,
  slugifyProductText,
} from '@/src/services/shop/shopValidation';
import type {
  ProductCategoryRecord,
  ProductImage,
  ProductRecord,
  ProductStatus,
  ProductVariant,
} from '@/src/services/shop/types';

export const AdminProductsPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pushToast } = useAura();
  const { can, identity } = useAuth();
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<ProductCategoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ProductStatus>('ALL');

  const load = async () => {
    setLoading(true);
    try {
      const [prods, cats] = await Promise.all([
        fetchAllProductsAdmin(),
        fetchAllProductCategoriesAdmin(),
      ]);
      setProducts(prods);
      setCategories(cats);
    } catch (err) {
      pushToast('Could not load products', err instanceof Error ? err.message : 'Check permissions.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const catMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of categories) m.set(c.id, c.name);
    return m;
  }, [categories]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (!term) return true;
      return p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term);
    });
  }, [products, search, statusFilter]);

  const handleArchive = async (product: ProductRecord) => {
    if (!identity) return;
    try {
      await saveProductDirectAdmin(
        product.id,
        {
          ...product,
          status: 'ARCHIVED',
          active: false,
        },
        identity.uid
      );
      pushToast('Product archived', `${product.name} removed from storefront (preserved for order history).`, 'neutral');
      void load();
    } catch (err) {
      pushToast('Archive failed', err instanceof Error ? err.message : 'Permission denied.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('shop.adminProductsTitle')}
        subtitle={t('shop.adminProductsSubtitle')}
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/admin/product-categories">
              <AuraButton variant="secondary" size="sm">{t('shop.manageCategories')}</AuraButton>
            </Link>
            <Link to="/admin/products/new">
              <AuraButton variant="primary" size="sm" disabled={!can('manage_products')}>
                <Plus className="h-3.5 w-3.5" /> {t('shop.newProduct')}
              </AuraButton>
            </Link>
          </div>
        }
      />

      <div className="glass-light rounded-2xl p-4 flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'DRAFT', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#65A84F] text-white'
                  : 'bg-[#E8E5DA]/60 text-[#292E29]'
              }`}
            >
              {st === 'ALL' ? t('common.all') : t(`shop.productStatus.${st}`, st)}
            </button>
          ))}
        </div>
        <div className="relative sm:w-64">
          <Search className="h-4 w-4 text-[#777B73] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('shop.searchPlaceholder')}
            className={`${inputClassName} ps-9`}
          />
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={t('shop.adminNoProductsTitle')}
          description={t('shop.adminNoProductsDesc')}
          actionLabel={t('shop.newProduct')}
          onAction={() => {
            navigate('/admin/products/new');
          }}
        />
      ) : (
        <div className="glass-light rounded-2xl overflow-x-auto">
          <table className="w-full text-sm text-start">
            <thead className="border-b border-[#E8E5DA] text-[11px] uppercase tracking-wider text-[#777B73]">
              <tr>
                <th className="py-3 px-4 text-start">{t('shop.product')}</th>
                <th className="py-3 px-4 text-start">{t('shop.category')}</th>
                <th className="py-3 px-4 text-start">SKU</th>
                <th className="py-3 px-4 text-start">{t('shop.priceETB')}</th>
                <th className="py-3 px-4 text-start">{t('shop.stock')}</th>
                <th className="py-3 px-4 text-start">{t('shop.status')}</th>
                <th className="py-3 px-4 text-end">{t('shop.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E5DA]">
              {filtered.map((p) => {
                const thumb = p.images.find((i) => i.isPrimary)?.url ?? p.images[0]?.url;
                return (
                  <tr key={p.id} className="hover:bg-[#65A84F]/5">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 min-w-[200px]">
                        <div className="h-10 w-10 rounded-lg bg-[#E8E5DA]/60 overflow-hidden shrink-0">
                          {thumb && <img src={thumb} alt={p.name} className="w-full h-full object-cover" />}
                        </div>
                        <span className="font-medium text-[#203D2A]">{p.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#777B73]">{catMap.get(p.categoryId) || '—'}</td>
                    <td className="py-3 px-4 font-mono text-xs text-[#777B73] ltr-isolate">{p.sku || '—'}</td>
                    <td className="py-3 px-4 font-medium text-[#203D2A] tabular-nums ltr-isolate">
                      {formatEtbPrice(p.priceETB, 'Unset')}
                    </td>
                    <td className="py-3 px-4">
                      <StockStatusBadge health={getStockHealth(p)} available={getAvailableStock(p)} />
                    </td>
                    <td className="py-3 px-4">
                      <ProductStatusBadge status={p.status} />
                    </td>
                    <td className="py-3 px-4 text-end whitespace-nowrap space-x-2">
                      <Link
                        to={`/admin/products/${p.id}`}
                        className="text-xs font-medium text-[#315B36] hover:underline"
                      >
                        {t('common.edit')}
                      </Link>
                      {p.status !== 'ARCHIVED' && can('manage_products') && (
                        <button
                          type="button"
                          onClick={() => void handleArchive(p)}
                          className="inline-flex items-center gap-1 text-xs text-[#7D2A2A] hover:underline cursor-pointer"
                        >
                          <Archive className="h-3.5 w-3.5" /> {t('shop.archive')}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const AdminProductEditorPage: React.FC = () => {
  const { productId } = useParams<{ productId: string }>();
  const isNew = !productId || productId === 'new';
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { pushToast } = useAura();
  const { identity } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);

  const [categories, setCategories] = useState<ProductCategoryRecord[]>([]);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [sku, setSku] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [compareInput, setCompareInput] = useState('');
  const [status, setStatus] = useState<ProductStatus>('DRAFT');
  const [trackInventory, setTrackInventory] = useState(true);
  const [stockInput, setStockInput] = useState('');
  const [lowStockInput, setLowStockInput] = useState('');
  const [images, setImages] = useState<ProductImage[]>([]);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [netWeightOrVolume, setNetWeightOrVolume] = useState('');
  const [ingredients, setIngredients] = useState('');
  const [skinTypeSuitability, setSkinTypeSuitability] = useState('');
  const [usageInstructions, setUsageInstructions] = useState('');
  const [benefits, setBenefits] = useState('');
  const [precautions, setPrecautions] = useState('');
  const [manufacturerInfo, setManufacturerInfo] = useState('');
  const [batchOrExpiry, setBatchOrExpiry] = useState('');

  useEffect(() => {
    void fetchAllProductCategoriesAdmin().then(setCategories);
    if (isNew || !productId) return;
    setLoading(true);
    void fetchProductById(productId)
      .then((p) => {
        if (!p) return;
        setName(p.name);
        setSlug(p.slug);
        setShortDescription(p.shortDescription);
        setDescription(p.description);
        setCategoryId(p.categoryId);
        setSku(p.sku);
        setPriceInput(p.priceETB !== null ? String(p.priceETB) : '');
        setCompareInput(p.compareAtPriceETB !== null ? String(p.compareAtPriceETB) : '');
        setStatus(p.status);
        setTrackInventory(p.trackInventory);
        setStockInput(p.stockQuantity !== null ? String(p.stockQuantity) : '');
        setLowStockInput(p.lowStockThreshold !== null ? String(p.lowStockThreshold) : '');
        setImages(p.images);
        setVariants(p.variants);
        setNetWeightOrVolume(p.cosmeticInformation.netWeightOrVolume ?? '');
        setIngredients(p.cosmeticInformation.ingredients ?? '');
        setSkinTypeSuitability(p.cosmeticInformation.skinTypeSuitability ?? '');
        setUsageInstructions(p.cosmeticInformation.usageInstructions ?? '');
        setBenefits(p.cosmeticInformation.benefits ?? '');
        setPrecautions(p.cosmeticInformation.precautions ?? '');
        setManufacturerInfo(p.cosmeticInformation.manufacturerInfo ?? '');
        setBatchOrExpiry(p.cosmeticInformation.batchOrExpiry ?? '');
      })
      .finally(() => setLoading(false));
  }, [isNew, productId]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const targetId = isNew ? `draft-${slugifyProductText(name) || Date.now()}` : productId!;
    // Draft assets go to private /product-drafts/; published products use public /products/
    const folder = status === 'PUBLISHED' ? 'products' : 'product-drafts';
    setUploading(0);
    try {
      const res = await uploadAuraAsset({
        folder,
        ownerOrItemId: targetId,
        file,
        maxMb: 10,
        onProgress: setUploading,
      });
      setImages((prev) => [
        ...prev,
        { url: res.downloadURL, storagePath: res.storagePath, alt: name || file.name, isPrimary: prev.length === 0 },
      ]);
      pushToast('Image uploaded', `Stored under /${folder}/${targetId}/`, 'success');
    } catch (err) {
      pushToast('Upload failed', err instanceof Error ? err.message : 'Check Storage rules/role.', 'error');
    } finally {
      setUploading(null);
    }
  };

  const addVariant = () => {
    setVariants((prev) => [
      ...prev,
      {
        id: `var-${Date.now()}`,
        label: '',
        sku: '',
        priceETB: null,
        stockQuantity: null,
        sizeOrVolume: '',
        active: true,
      },
    ]);
  };

  const handleSave = async (targetStatus?: ProductStatus) => {
    if (!identity) {
      pushToast('Sign in required', 'Sign in with Super Admin Google account first.', 'warning');
      return;
    }
    const finalStatus = targetStatus ?? status;
    const parsedPrice = priceInput.trim() === '' ? null : Number(priceInput);
    const parsedCompare = compareInput.trim() === '' ? null : Number(compareInput);
    const parsedStock = stockInput.trim() === '' ? null : Math.max(0, Math.floor(Number(stockInput)));
    const parsedLow = lowStockInput.trim() === '' ? null : Math.max(0, Math.floor(Number(lowStockInput)));

    if (finalStatus === 'PUBLISHED' && (parsedPrice === null || Number.isNaN(parsedPrice))) {
      pushToast('Price required to publish', 'Set a confirmed ETB price before publishing.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const savedId = await saveProductDirectAdmin(
        isNew ? null : productId!,
        {
          name,
          slug: slug || slugifyProductText(name),
          shortDescription,
          description,
          categoryId,
          sku,
          images,
          priceETB: parsedPrice,
          compareAtPriceETB: parsedCompare,
          status: finalStatus,
          active: finalStatus === 'PUBLISHED',
          trackInventory,
          stockQuantity: parsedStock,
          reservedQuantity: 0,
          lowStockThreshold: parsedLow,
          variants: variants.filter((v) => v.label.trim()),
          cosmeticInformation: {
            netWeightOrVolume: netWeightOrVolume.trim(),
            ingredients: ingredients.trim(),
            skinTypeSuitability: skinTypeSuitability.trim(),
            usageInstructions: usageInstructions.trim(),
            benefits: benefits.trim(),
            precautions: precautions.trim(),
            manufacturerInfo: manufacturerInfo.trim(),
            batchOrExpiry: batchOrExpiry.trim(),
          },
        },
        identity.uid
      );
      pushToast('Product saved', `Status: ${finalStatus}`, 'success');
      if (isNew) navigate(`/admin/products/${savedId}`);
      else setStatus(finalStatus);
    } catch (err) {
      pushToast('Save failed', err instanceof Error ? err.message : 'Unable to save product.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-6 max-w-4xl">
      <Link to="/admin/products" className="inline-flex items-center gap-1.5 text-xs text-[#315B36] hover:underline">
        <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" /> {t('shop.backToProducts')}
      </Link>

      <PageHeader
        title={isNew ? t('shop.newProduct') : name || t('shop.editProduct')}
        subtitle="Leave unconfirmed cosmetic claims, expiry dates, or quantities blank — never invent product facts."
        action={
          <div className="flex flex-wrap gap-2">
            <AuraButton variant="secondary" size="sm" onClick={() => setPreviewOpen(true)}>
              <Eye className="h-3.5 w-3.5" /> {t('shop.preview')}
            </AuraButton>
            <AuraButton variant="secondary" size="sm" disabled={saving} onClick={() => void handleSave('DRAFT')}>
              {t('shop.saveDraft')}
            </AuraButton>
            <AuraButton variant="primary" size="sm" disabled={saving} onClick={() => void handleSave('PUBLISHED')}>
              {t('shop.publishProduct')}
            </AuraButton>
          </div>
        }
      />

      <div className="glass-light rounded-2xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label={t('shop.productName')} required>
            <input value={name} onChange={(e) => setName(e.target.value)} className={inputClassName} />
          </FormField>
          <FormField label="SKU">
            <input value={sku} onChange={(e) => setSku(e.target.value)} className={`${inputClassName} ltr-isolate`} />
          </FormField>
          <FormField label={t('shop.category')}>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClassName}>
              <option value="">—</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </FormField>
          <FormField label={t('shop.status')}>
            <select value={status} onChange={(e) => setStatus(e.target.value as ProductStatus)} className={inputClassName}>
              <option value="DRAFT">DRAFT</option>
              <option value="PUBLISHED">PUBLISHED</option>
              <option value="UNPUBLISHED">UNPUBLISHED</option>
              <option value="ARCHIVED">ARCHIVED</option>
            </select>
          </FormField>
          <FormField label={t('shop.priceETB')} hint="Leave blank until confirmed.">
            <input type="number" min="0" step="0.01" value={priceInput} onChange={(e) => setPriceInput(e.target.value)} className={`${inputClassName} ltr-isolate`} />
          </FormField>
          <FormField label={t('shop.compareAtPrice')}>
            <input type="number" min="0" step="0.01" value={compareInput} onChange={(e) => setCompareInput(e.target.value)} className={`${inputClassName} ltr-isolate`} />
          </FormField>
          <FormField label={t('shop.stockQuantity')} hint="Leave blank until counted.">
            <input type="number" min="0" value={stockInput} onChange={(e) => setStockInput(e.target.value)} className={`${inputClassName} ltr-isolate`} />
          </FormField>
          <FormField label={t('shop.lowStockThreshold')}>
            <input type="number" min="0" value={lowStockInput} onChange={(e) => setLowStockInput(e.target.value)} className={`${inputClassName} ltr-isolate`} />
          </FormField>
        </div>

        <label className="flex items-center gap-2 text-xs text-[#292E29]">
          <input type="checkbox" checked={trackInventory} onChange={(e) => setTrackInventory(e.target.checked)} />
          <span>{t('shop.trackInventoryLabel')}</span>
        </label>

        <FormField label={t('shop.shortDescription')}>
          <input value={shortDescription} onChange={(e) => setShortDescription(e.target.value)} className={inputClassName} />
        </FormField>
        <FormField label={t('shop.description')}>
          <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClassName} />
        </FormField>
      </div>

      {/* Product Images (Firebase Storage) */}
      <div className="glass-light rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-serif text-2xl text-[#203D2A]">{t('shop.productImages')}</h2>
            <p className="text-xs text-[#777B73]">
              Draft uploads are stored in private <code>/product-drafts/</code>; published product images go to <code>/products/</code>.
            </p>
          </div>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden onChange={(e) => void handleImageUpload(e)} />
          <AuraButton variant="secondary" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading !== null}>
            <Upload className="h-3.5 w-3.5" /> {uploading !== null ? `${uploading}%` : t('shop.uploadImage')}
          </AuraButton>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {images.map((img, idx) => (
            <div key={img.url + idx} className="relative rounded-xl overflow-hidden aspect-square bg-[#E8E5DA]/50 border border-[#E8E5DA]">
              <img src={img.url} alt={img.alt} className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                className="absolute top-1.5 end-1.5 rounded-lg bg-[#203D2A]/80 text-white p-1 cursor-pointer"
                aria-label="Remove image"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Cosmetic Information (optional) */}
      <div className="glass-light rounded-2xl p-6 space-y-4">
        <h2 className="font-serif text-2xl text-[#203D2A]">{t('shop.productDetailsHeading')}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label={t('shop.netVolume')}>
            <input value={netWeightOrVolume} onChange={(e) => setNetWeightOrVolume(e.target.value)} className={inputClassName} />
          </FormField>
          <FormField label={t('shop.skinType')}>
            <input value={skinTypeSuitability} onChange={(e) => setSkinTypeSuitability(e.target.value)} className={inputClassName} />
          </FormField>
          <FormField label={t('shop.manufacturer')}>
            <input value={manufacturerInfo} onChange={(e) => setManufacturerInfo(e.target.value)} className={inputClassName} />
          </FormField>
          <FormField label={t('shop.batchOrExpiry')}>
            <input value={batchOrExpiry} onChange={(e) => setBatchOrExpiry(e.target.value)} className={inputClassName} />
          </FormField>
        </div>
        <FormField label={t('shop.ingredients')}>
          <textarea rows={2} value={ingredients} onChange={(e) => setIngredients(e.target.value)} className={inputClassName} />
        </FormField>
        <FormField label={t('shop.usage')}>
          <textarea rows={2} value={usageInstructions} onChange={(e) => setUsageInstructions(e.target.value)} className={inputClassName} />
        </FormField>
        <FormField label={t('shop.benefits')}>
          <textarea rows={2} value={benefits} onChange={(e) => setBenefits(e.target.value)} className={inputClassName} />
        </FormField>
        <FormField label={t('shop.precautions')}>
          <textarea rows={2} value={precautions} onChange={(e) => setPrecautions(e.target.value)} className={inputClassName} />
        </FormField>
      </div>

      {/* Variants */}
      <div className="glass-light rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl text-[#203D2A]">{t('shop.variantsHeading')}</h2>
          <AuraButton variant="secondary" size="sm" onClick={addVariant}>
            <Plus className="h-3.5 w-3.5" /> {t('shop.addVariant')}
          </AuraButton>
        </div>
        {variants.map((variant, idx) => (
          <div key={variant.id} className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-end border-t border-[#E8E5DA] pt-3">
            <FormField label="Label">
              <input
                value={variant.label}
                onChange={(e) =>
                  setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, label: e.target.value } : v)))
                }
                className={inputClassName}
              />
            </FormField>
            <FormField label="Size / Volume">
              <input
                value={variant.sizeOrVolume ?? ''}
                onChange={(e) =>
                  setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, sizeOrVolume: e.target.value } : v)))
                }
                className={inputClassName}
              />
            </FormField>
            <FormField label="ETB">
              <input
                type="number"
                min="0"
                value={variant.priceETB ?? ''}
                onChange={(e) =>
                  setVariants((prev) =>
                    prev.map((v, i) =>
                      i === idx ? { ...v, priceETB: e.target.value === '' ? null : Number(e.target.value) } : v
                    )
                  )
                }
                className={inputClassName}
              />
            </FormField>
            <FormField label="Stock">
              <input
                type="number"
                min="0"
                value={variant.stockQuantity ?? ''}
                onChange={(e) =>
                  setVariants((prev) =>
                    prev.map((v, i) =>
                      i === idx
                        ? { ...v, stockQuantity: e.target.value === '' ? null : Number(e.target.value) }
                        : v
                    )
                  )
                }
                className={inputClassName}
              />
            </FormField>
            <AuraButton variant="ghost" size="sm" onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}>
              <Trash2 className="h-4 w-4 text-[#7D2A2A]" />
            </AuraButton>
          </div>
        ))}
      </div>

      {/* Customer Preview Modal before Publishing */}
      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title={t('shop.preview')}>
        <div className="space-y-4">
          {images[0] && (
            <img src={images[0].url} alt={name} className="w-full max-h-64 object-cover rounded-2xl" />
          )}
          <h3 className="font-serif text-2xl text-[#203D2A]">{name || 'Untitled Product'}</h3>
          <p className="text-sm font-semibold text-[#315B36] tabular-nums">
            {formatEtbPrice(priceInput === '' ? null : Number(priceInput))}
          </p>
          <p className="text-xs text-[#777B73]">{shortDescription || description || 'No description entered yet.'}</p>
        </div>
      </Modal>
    </div>
  );
};

export const AdminProductCategoriesPage: React.FC = () => {
  const { t } = useTranslation();
  const { pushToast } = useAura();
  const [categories, setCategories] = useState<ProductCategoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [displayOrder, setDisplayOrder] = useState('0');

  const load = async () => {
    setLoading(true);
    try {
      setCategories(await fetchAllProductCategoriesAdmin());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveProductCategoryDirectAdmin(null, {
        name,
        description,
        displayOrder: Number(displayOrder) || 0,
        active: true,
      });
      setName('');
      setDescription('');
      setDisplayOrder(String(categories.length + 1));
      pushToast('Category saved', name, 'success');
      void load();
    } catch (err) {
      pushToast('Save failed', err instanceof Error ? err.message : 'Check Super Admin role.', 'error');
    }
  };

  const handleToggle = async (cat: ProductCategoryRecord) => {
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
      void load();
    } catch (err) {
      pushToast('Update failed', err instanceof Error ? err.message : 'Permission denied.', 'error');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader title={t('shop.manageCategories')} subtitle="Configure categories shown on /shop." />

      <form onSubmit={(e) => void handleCreate(e)} className="glass-light rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <FormField label={t('shop.categoryName')} required>
          <input value={name} onChange={(e) => setName(e.target.value)} required className={inputClassName} />
        </FormField>
        <FormField label={t('shop.description')} className="sm:col-span-2">
          <input value={description} onChange={(e) => setDescription(e.target.value)} className={inputClassName} />
        </FormField>
        <FormField label="Order">
          <input type="number" value={displayOrder} onChange={(e) => setDisplayOrder(e.target.value)} className={inputClassName} />
        </FormField>
        <div className="sm:col-span-4">
          <AuraButton type="submit" variant="primary" size="sm">
            <Plus className="h-3.5 w-3.5" /> {t('shop.addCategory')}
          </AuraButton>
        </div>
      </form>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : (
        <div className="glass-light rounded-2xl divide-y divide-[#E8E5DA]">
          {categories.map((cat) => (
            <div key={cat.id} className="p-4 flex items-center justify-between gap-4">
              <div>
                <p className="font-medium text-[#203D2A]">{cat.name}</p>
                <p className="text-xs text-[#777B73]">{cat.description || cat.slug}</p>
              </div>
              <AuraButton variant="secondary" size="sm" onClick={() => void handleToggle(cat)}>
                {cat.active ? 'Active' : 'Inactive'}
              </AuraButton>
            </div>
          ))}
          {categories.length === 0 && (
            <p className="p-6 text-xs text-[#777B73]">No categories created yet. Suggested starting options: Skincare, Body Care, Hair Care, Wellness Accessories.</p>
          )}
        </div>
      )}
    </div>
  );
};
