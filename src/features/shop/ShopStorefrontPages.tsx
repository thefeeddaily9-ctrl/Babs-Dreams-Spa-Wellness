import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Minus, PackageOpen, Plus, Search, ShoppingBag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuraButton } from '@/src/components/common/GlassMotion';
import { EmptyState, LoadingSkeleton, inputClassName } from '@/src/components/common/UiPrimitives';
import { StockStatusBadge } from '@/src/components/shop/ShopStatusBadges';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useCart } from '@/src/app/providers/CartProvider';
import { trackAuraEvent } from '@/src/services/firebase/analytics';
import {
  fetchActiveProductCategories,
  fetchProductById,
  fetchPublishedProducts,
  fetchShopSettingsMain,
} from '@/src/services/shop/shopRepository';
import {
  formatEtbPrice,
  getAvailableStock,
  getStockHealth,
  getUnitPriceETB,
} from '@/src/services/shop/shopValidation';
import {
  STARTER_COSMETIC_CATEGORIES,
  STARTER_COSMETIC_PRODUCTS,
  findStarterProductById,
} from '@/src/services/shop/starterCosmetics';
import type { ProductCategoryRecord, ProductRecord } from '@/src/services/shop/types';

export const ShopCatalogPage: React.FC = () => {
  const { t } = useTranslation();
  const { pushToast } = useAura();
  const { addItem, itemCount } = useCart();

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<ProductCategoryRecord[]>([]);
  const [shopEnabled, setShopEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'NEWEST' | 'PRICE_ASC' | 'PRICE_DESC'>('NEWEST');

  useEffect(() => {
    trackAuraEvent('shop_view', {});
    let active = true;
    setLoading(true);
    setError(null);
    void Promise.all([
      fetchPublishedProducts(80),
      fetchActiveProductCategories(),
      fetchShopSettingsMain(),
    ])
      .then(([prodRows, catRows, settings]) => {
        if (!active) return;
        if (prodRows.length > 0) {
          setProducts(prodRows);
          setCategories(catRows.length > 0 ? catRows : STARTER_COSMETIC_CATEGORIES);
        } else {
          setProducts(STARTER_COSMETIC_PRODUCTS);
          setCategories(catRows.length > 0 ? catRows : STARTER_COSMETIC_CATEGORIES);
        }
        setShopEnabled(settings.shopEnabled);
      })
      .catch(() => {
        if (!active) return;
        setProducts(STARTER_COSMETIC_PRODUCTS);
        setCategories(STARTER_COSMETIC_CATEGORIES);
        setError(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (selectedCategory !== 'ALL' && p.categoryId !== selectedCategory) return false;
      if (!term) return true;
      return (
        p.name.toLowerCase().includes(term) ||
        p.shortDescription.toLowerCase().includes(term) ||
        p.sku.toLowerCase().includes(term)
      );
    });

    if (sortBy === 'PRICE_ASC') {
      return [...list].sort((a, b) => (a.priceETB ?? Number.MAX_SAFE_INTEGER) - (b.priceETB ?? Number.MAX_SAFE_INTEGER));
    }
    if (sortBy === 'PRICE_DESC') {
      return [...list].sort((a, b) => (b.priceETB ?? -1) - (a.priceETB ?? -1));
    }
    return [...list].sort((a, b) => (b.publishedAt ?? b.createdAt).localeCompare(a.publishedAt ?? a.createdAt));
  }, [products, selectedCategory, search, sortBy]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.id, c.name);
    return map;
  }, [categories]);

  const handleQuickAdd = (product: ProductRecord) => {
    const firstActiveVariant = product.variants.find((v) => v.active)?.id ?? null;
    const res = addItem(product, 1, firstActiveVariant);
    if (!res.ok) {
      pushToast(t('shop.cannotAddTitle'), res.error ?? t('shop.outOfStock'), 'warning');
      return;
    }
    pushToast(t('shop.addedToCartTitle'), product.name, 'success');
  };

  return (
    <div className="pt-28 pb-16 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-10 text-start">
        {/* Boutique Header */}
        <section className="glass-light rounded-3xl p-8 sm:p-10 relative overflow-hidden">
          <div className="pointer-events-none absolute inset-x-10 top-0 h-[1.5px] led-glow-line opacity-80" />
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <p className="text-[11px] font-semibold tracking-[0.22em] uppercase text-[#A8794F]">
                {t('shop.eyebrow')}
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl text-[#203D2A] leading-tight">
                {t('shop.title')}
              </h1>
              <p className="text-sm sm:text-base text-[#777B73] leading-relaxed">
                {t('shop.subtitle')}
              </p>
            </div>
            <Link to="/cart" className="shrink-0">
              <AuraButton variant="secondary" size="md">
                <ShoppingBag className="h-4 w-4" />
                <span>{t('shop.viewCart')}</span>
                {itemCount > 0 && (
                  <span className="ms-1 rounded-full bg-[#65A84F] text-white px-2 py-0.5 text-[11px] font-semibold tabular-nums">
                    {itemCount}
                  </span>
                )}
              </AuraButton>
            </Link>
          </div>
        </section>

        {!shopEnabled && (
          <div className="rounded-2xl bg-[#D5AA55]/14 border border-[#D5AA55]/45 px-5 py-4 text-sm text-[#6B4F19]">
            {t('shop.shopPausedNotice')}
          </div>
        )}

        {/* Filter & Sort Controls */}
        <section className="glass-light rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row gap-4 lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory('ALL')}
              className={`min-h-[40px] rounded-full px-4 py-2 text-xs font-medium transition-colors cursor-pointer ${
                selectedCategory === 'ALL'
                  ? 'bg-[#65A84F] text-white'
                  : 'bg-[#E8E5DA]/60 text-[#292E29] hover:bg-[#65A84F]/12'
              }`}
            >
              {t('common.all')}
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`min-h-[40px] rounded-full px-4 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-[#65A84F] text-white'
                    : 'bg-[#E8E5DA]/60 text-[#292E29] hover:bg-[#65A84F]/12'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="h-4 w-4 text-[#777B73] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('shop.searchPlaceholder')}
                className={`${inputClassName} ps-9`}
                aria-label={t('shop.searchPlaceholder')}
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className={`${inputClassName} sm:w-48`}
              aria-label={t('shop.sortLabel')}
            >
              <option value="NEWEST">{t('shop.sortNewest')}</option>
              <option value="PRICE_ASC">{t('shop.sortPriceAsc')}</option>
              <option value="PRICE_DESC">{t('shop.sortPriceDesc')}</option>
            </select>
          </div>
        </section>

        {/* Product Grid */}
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : error ? (
          <div className="rounded-2xl bg-[#F5E8E8] border border-[#E3C6C6] p-6 text-sm text-[#7D2A2A]">
            {error}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title={products.length === 0 ? t('shop.emptyCatalogTitle') : t('shop.noMatchesTitle')}
            description={
              products.length === 0 ? t('shop.emptyCatalogDesc') : t('shop.noMatchesDesc')
            }
            actionLabel={products.length > 0 ? t('shop.resetFilters') : undefined}
            onAction={
              products.length > 0
                ? () => {
                    setSearch('');
                    setSelectedCategory('ALL');
                  }
                : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filtered.map((product) => {
              const primaryImage =
                product.images.find((i) => i.isPrimary)?.url ?? product.images[0]?.url ?? '';
              const health = getStockHealth(product);
              const available = getAvailableStock(product);
              const isOut = health === 'OUT_OF_STOCK';

              return (
                <article
                  key={product.id}
                  className="glass-light rounded-2xl overflow-hidden flex flex-col group transition-transform duration-300 hover:-translate-y-0.5"
                >
                  <Link
                    to={`/shop/${product.id}`}
                    className="block relative aspect-[4/5] bg-[#E8E5DA]/50 overflow-hidden"
                  >
                    {primaryImage ? (
                      <img
                        src={primaryImage}
                        alt={product.name}
                        loading="lazy"
                        className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-[#777B73] gap-2 p-4 text-center">
                        <PackageOpen className="h-8 w-8 opacity-50" />
                        <span className="text-xs">{t('shop.imagePending')}</span>
                      </div>
                    )}
                    <div className="absolute top-3 start-3">
                      <StockStatusBadge health={health} available={available} />
                    </div>
                  </Link>

                  <div className="p-5 flex-1 flex flex-col gap-3">
                    <div className="space-y-1">
                      <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#A8794F]">
                        {categoryNameMap.get(product.categoryId) || t('shop.boutiqueLabel')}
                      </p>
                      <Link
                        to={`/shop/${product.id}`}
                        className="font-serif text-xl text-[#203D2A] leading-snug hover:text-[#65A84F] transition-colors block"
                      >
                        {product.name}
                      </Link>
                      {product.shortDescription && (
                        <p className="text-xs text-[#777B73] line-clamp-2 leading-relaxed">
                          {product.shortDescription}
                        </p>
                      )}
                    </div>

                    <div className="mt-auto pt-3 border-t border-[#E8E5DA] flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#203D2A] tabular-nums ltr-isolate">
                          {formatEtbPrice(product.priceETB, t('common.priceTbd'))}
                        </p>
                        {typeof product.compareAtPriceETB === 'number' &&
                          typeof product.priceETB === 'number' &&
                          product.compareAtPriceETB > product.priceETB && (
                            <p className="text-[11px] text-[#777B73] line-through tabular-nums ltr-isolate">
                              {formatEtbPrice(product.compareAtPriceETB)}
                            </p>
                          )}
                      </div>
                      <AuraButton
                        variant={isOut || !shopEnabled ? 'secondary' : 'primary'}
                        size="sm"
                        disabled={isOut || !shopEnabled || product.priceETB === null}
                        onClick={() => handleQuickAdd(product)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{isOut ? t('shop.outOfStock') : t('shop.addShort')}</span>
                      </AuraButton>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export const ProductDetailPage: React.FC = () => {
  const { productId } = useParams<{ productId: string }>();
  const { t } = useTranslation();
  const { pushToast } = useAura();
  const { addItem } = useCart();

  const [product, setProduct] = useState<ProductRecord | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!productId) return;
    let active = true;
    setLoading(true);
    setError(null);
    void Promise.all([fetchProductById(productId), fetchActiveProductCategories()])
      .then(([prod, cats]) => {
        if (!active) return;
        const resolved =
          prod && prod.status === 'PUBLISHED' && prod.active
            ? prod
            : findStarterProductById(productId);
        if (!resolved) {
          setProduct(null);
          return;
        }
        const resolvedCats = cats.length > 0 ? cats : STARTER_COSMETIC_CATEGORIES;
        setProduct(resolved);
        setSelectedImageIdx(0);
        setSelectedVariantId(resolved.variants.find((v) => v.active)?.id ?? null);
        setCategoryName(resolvedCats.find((c) => c.id === resolved.categoryId)?.name ?? '');
        trackAuraEvent('product_view', { product_id: resolved.id });
      })
      .catch(() => {
        if (!active) return;
        const fallback = findStarterProductById(productId);
        if (fallback) {
          setProduct(fallback);
          setSelectedImageIdx(0);
          setSelectedVariantId(null);
          setCategoryName(
            STARTER_COSMETIC_CATEGORIES.find((c) => c.id === fallback.categoryId)?.name ?? ''
          );
          setError(null);
        } else {
          setError(t('shop.loadError'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId, t]);

  if (loading) {
    return (
      <div className="pt-28 pb-16 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="pt-28 pb-16 px-4 sm:px-6 lg:px-8 max-w-3xl mx-auto space-y-6">
        <Link to="/shop" className="inline-flex items-center gap-2 text-sm text-[#315B36] hover:underline">
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" /> {t('shop.backToShop')}
        </Link>
        <EmptyState
          title={t('shop.productNotFoundTitle')}
          description={error ?? t('shop.productNotFoundDesc')}
        />
      </div>
    );
  }

  const images = product.images;
  const activeImg = images[selectedImageIdx] ?? images[0];
  const unitPrice = getUnitPriceETB(product, selectedVariantId);
  const available = getAvailableStock(product, selectedVariantId);
  const health = getStockHealth(product, selectedVariantId);
  const isOut = health === 'OUT_OF_STOCK';
  const cosmetic = product.cosmeticInformation ?? {};

  const handleAdd = () => {
    const res = addItem(product, quantity, selectedVariantId);
    if (!res.ok) {
      pushToast(t('shop.cannotAddTitle'), res.error ?? t('shop.outOfStock'), 'warning');
      return;
    }
    pushToast(t('shop.addedToCartTitle'), `${quantity} × ${product.name}`, 'success');
  };

  return (
    <div className="pt-28 pb-20 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-10 text-start">
        <Link to="/shop" className="inline-flex items-center gap-2 text-sm text-[#315B36] hover:underline">
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" /> {t('shop.backToShop')}
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">
          {/* Image Gallery */}
          <div className="space-y-3">
            <div className="glass-light rounded-3xl overflow-hidden aspect-[4/5] bg-[#E8E5DA]/45">
              {activeImg ? (
                <img
                  src={activeImg.url}
                  alt={activeImg.alt || product.name}
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-[#777B73] gap-2">
                  <PackageOpen className="h-10 w-10 opacity-50" />
                  <span className="text-xs">{t('shop.imagePending')}</span>
                </div>
              )}
            </div>
            {images.length > 1 && (
              <div className="grid grid-cols-4 gap-3">
                {images.map((img, idx) => (
                  <button
                    key={img.url + idx}
                    type="button"
                    onClick={() => setSelectedImageIdx(idx)}
                    className={`rounded-xl overflow-hidden aspect-square border-2 transition-colors cursor-pointer ${
                      idx === selectedImageIdx ? 'border-[#65A84F]' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={img.url} alt={img.alt || product.name} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Summary & Purchase Panel */}
          <div className="glass-light rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                {categoryName && (
                  <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#A8794F]">
                    {categoryName}
                  </span>
                )}
                <StockStatusBadge health={health} available={available} />
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl text-[#203D2A] leading-tight">
                {product.name}
              </h1>
              {product.sku && (
                <p className="text-xs text-[#777B73] font-mono ltr-isolate">SKU: {product.sku}</p>
              )}
            </div>

            <div className="flex items-baseline gap-3">
              <span className="font-serif text-3xl text-[#203D2A] tabular-nums ltr-isolate">
                {formatEtbPrice(unitPrice, t('common.priceTbd'))}
              </span>
              {typeof product.compareAtPriceETB === 'number' &&
                typeof unitPrice === 'number' &&
                product.compareAtPriceETB > unitPrice && (
                  <span className="text-sm text-[#777B73] line-through tabular-nums ltr-isolate">
                    {formatEtbPrice(product.compareAtPriceETB)}
                  </span>
                )}
            </div>

            {product.shortDescription && (
              <p className="text-sm text-[#292E29]/85 leading-relaxed">{product.shortDescription}</p>
            )}

            {/* Variants */}
            {product.variants.filter((v) => v.active).length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#203D2A]">{t('shop.selectVariant')}</p>
                <div className="flex flex-wrap gap-2">
                  {product.variants
                    .filter((v) => v.active)
                    .map((variant) => (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => {
                          setSelectedVariantId(variant.id);
                          setQuantity(1);
                        }}
                        className={`rounded-xl px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                          selectedVariantId === variant.id
                            ? 'bg-[#65A84F] text-white border-[#65A84F]'
                            : 'bg-white/75 text-[#292E29] border-[#E8E5DA] hover:border-[#65A84F]'
                        }`}
                      >
                        {variant.label}
                        {variant.sizeOrVolume ? ` · ${variant.sizeOrVolume}` : ''}
                      </button>
                    ))}
                </div>
              </div>
            )}

            {/* Quantity & Add to Cart */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <div className="inline-flex items-center justify-between rounded-xl border border-[#E8E5DA] bg-white/80 h-12 sm:w-40 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="h-12 w-12 flex items-center justify-center text-[#203D2A] hover:bg-[#65A84F]/12 cursor-pointer"
                  aria-label={t('shop.decreaseQty')}
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="text-sm font-semibold tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) =>
                      available !== null ? Math.min(available, q + 1) : Math.min(99, q + 1)
                    )
                  }
                  className="h-12 w-12 flex items-center justify-center text-[#203D2A] hover:bg-[#65A84F]/12 cursor-pointer"
                  aria-label={t('shop.increaseQty')}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <AuraButton
                variant="primary"
                size="md"
                className="flex-1 h-12"
                disabled={isOut || unitPrice === null}
                onClick={handleAdd}
              >
                <ShoppingBag className="h-4 w-4" />
                <span>{isOut ? t('shop.outOfStock') : t('shop.addToCart')}</span>
              </AuraButton>
            </div>

            {product.description && (
              <div className="pt-4 border-t border-[#E8E5DA] space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#315B36]">
                  {t('shop.description')}
                </h2>
                <p className="text-sm text-[#292E29]/85 leading-relaxed whitespace-pre-line">
                  {product.description}
                </p>
              </div>
            )}

            {/* Cosmetic & Manufacturer Information — displays ONLY admin-confirmed fields */}
            {Object.values(cosmetic).some((v) => typeof v === 'string' && v.trim()) && (
              <div className="pt-4 border-t border-[#E8E5DA] space-y-3 text-sm">
                <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#315B36]">
                  {t('shop.productDetailsHeading')}
                </h2>
                <dl className="space-y-2.5 text-xs leading-relaxed">
                  {cosmetic.netWeightOrVolume && (
                    <div>
                      <dt className="font-semibold text-[#203D2A]">{t('shop.netVolume')}</dt>
                      <dd className="text-[#777B73]">{cosmetic.netWeightOrVolume}</dd>
                    </div>
                  )}
                  {cosmetic.skinTypeSuitability && (
                    <div>
                      <dt className="font-semibold text-[#203D2A]">{t('shop.skinType')}</dt>
                      <dd className="text-[#777B73]">{cosmetic.skinTypeSuitability}</dd>
                    </div>
                  )}
                  {cosmetic.ingredients && (
                    <div>
                      <dt className="font-semibold text-[#203D2A]">{t('shop.ingredients')}</dt>
                      <dd className="text-[#777B73]">{cosmetic.ingredients}</dd>
                    </div>
                  )}
                  {cosmetic.usageInstructions && (
                    <div>
                      <dt className="font-semibold text-[#203D2A]">{t('shop.usage')}</dt>
                      <dd className="text-[#777B73]">{cosmetic.usageInstructions}</dd>
                    </div>
                  )}
                  {cosmetic.benefits && (
                    <div>
                      <dt className="font-semibold text-[#203D2A]">{t('shop.benefits')}</dt>
                      <dd className="text-[#777B73]">{cosmetic.benefits}</dd>
                    </div>
                  )}
                  {cosmetic.precautions && (
                    <div>
                      <dt className="font-semibold text-[#7D2A2A]">{t('shop.precautions')}</dt>
                      <dd className="text-[#777B73]">{cosmetic.precautions}</dd>
                    </div>
                  )}
                  {cosmetic.manufacturerInfo && (
                    <div>
                      <dt className="font-semibold text-[#203D2A]">{t('shop.manufacturer')}</dt>
                      <dd className="text-[#777B73]">{cosmetic.manufacturerInfo}</dd>
                    </div>
                  )}
                  {cosmetic.batchOrExpiry && (
                    <div>
                      <dt className="font-semibold text-[#203D2A]">{t('shop.batchOrExpiry')}</dt>
                      <dd className="text-[#777B73]">{cosmetic.batchOrExpiry}</dd>
                    </div>
                  )}
                </dl>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
