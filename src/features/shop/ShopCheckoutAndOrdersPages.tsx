import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuraButton } from '@/src/components/common/GlassMotion';
import {
  EmptyState,
  FormField,
  LoadingSkeleton,
  inputClassName,
} from '@/src/components/common/UiPrimitives';
import {
  FulfillmentStatusBadge,
  OrderPaymentStatusBadge,
  OrderStatusBadge,
} from '@/src/components/shop/ShopStatusBadges';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useCart } from '@/src/app/providers/CartProvider';
import { useAuth } from '@/src/hooks/useAuth';
import { trackAuraEvent } from '@/src/services/firebase/analytics';
import { normalizeEthiopianPhone } from '@/src/services/auth/phoneVerificationService';
import { callCreateOrder } from '@/src/services/shop/shopFunctionsClient';
import {
  fetchOrdersForCustomer,
  fetchShopSettingsMain,
} from '@/src/services/shop/shopRepository';
import {
  calculateDeliveryFeeETB,
  formatEtbPrice,
} from '@/src/services/shop/shopValidation';
import {
  DEFAULT_SHOP_SETTINGS,
  type DeliveryMethod,
  type OrderRecord,
  type ShopSettingsRecord,
} from '@/src/services/shop/types';

export const CartPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    items,
    loading,
    subtotalETB,
    hasPriceUnconfirmed,
    revalidationIssues,
    updateQuantity,
    removeItem,
    refreshValidation,
    acknowledgePriceUpdates,
    syncError,
  } = useCart();

  const [settings, setSettings] = useState<ShopSettingsRecord>(DEFAULT_SHOP_SETTINGS);

  useEffect(() => {
    void refreshValidation();
    void fetchShopSettingsMain().then(setSettings);
  }, [refreshValidation]);

  const blockingIssues = revalidationIssues.filter((i) => i.code !== 'PRICE_CHANGED');
  const priceChanges = revalidationIssues.filter((i) => i.code === 'PRICE_CHANGED');

  if (loading) {
    return (
      <div className="pt-28 pb-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  return (
    <div className="pt-28 pb-20 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-8 text-start">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E8E5DA] pb-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#A8794F]">
              {t('shop.eyebrow')}
            </p>
            <h1 className="font-serif text-4xl text-[#203D2A]">{t('shop.cartTitle')}</h1>
          </div>
          <Link to="/shop" className="text-sm text-[#315B36] hover:underline inline-flex items-center gap-1.5">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" /> {t('shop.continueShopping')}
          </Link>
        </div>

        {syncError && (
          <div className="rounded-xl bg-[#F5E8E8] border border-[#E3C6C6] px-4 py-3 text-xs text-[#7D2A2A]">
            {syncError}
          </div>
        )}

        {revalidationIssues.length > 0 && (
          <div className="rounded-2xl bg-[#D5AA55]/14 border border-[#D5AA55]/45 p-4 space-y-2 text-xs text-[#6B4F19]">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{t('shop.cartRevalidationNotice')}</span>
            </div>
            <ul className="list-disc ps-5 space-y-1">
              {revalidationIssues.map((issue, idx) => (
                <li key={idx}>{issue.message}</li>
              ))}
            </ul>
            {priceChanges.length > 0 && (
              <AuraButton variant="secondary" size="sm" onClick={acknowledgePriceUpdates}>
                {t('shop.acceptUpdatedPrices')}
              </AuraButton>
            )}
          </div>
        )}

        {items.length === 0 ? (
          <EmptyState
            title={t('shop.emptyCartTitle')}
            description={t('shop.emptyCartDesc')}
            actionLabel={t('shop.browseProducts')}
            onAction={() => {
              navigate('/shop');
            }}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
            <div className="lg:col-span-2 space-y-4">
              {items.map((item) => {
                const lineTotal =
                  typeof item.addedPriceETB === 'number' ? item.addedPriceETB * item.quantity : null;
                return (
                  <div
                    key={`${item.productId}-${item.variantId ?? 'base'}`}
                    className="glass-light rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-4"
                  >
                    <div className="flex items-center gap-4 flex-1 min-w-0">
                      <Link
                        to={`/shop/${item.productId}`}
                        className="h-20 w-20 rounded-xl bg-[#E8E5DA]/50 overflow-hidden shrink-0"
                      >
                        {item.addedImage ? (
                          <img
                            src={item.addedImage}
                            alt={item.addedName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#777B73]">
                            <ShoppingBag className="h-5 w-5 opacity-40" />
                          </div>
                        )}
                      </Link>

                      <div className="flex-1 min-w-0 space-y-1">
                        <Link
                          to={`/shop/${item.productId}`}
                          className="font-serif text-lg text-[#203D2A] hover:text-[#65A84F] line-clamp-2 sm:truncate block"
                        >
                          {item.addedName}
                        </Link>
                        {item.addedVariantLabel && (
                          <p className="text-[11px] text-[#777B73]">{item.addedVariantLabel}</p>
                        )}
                        <p className="text-xs font-medium text-[#315B36] tabular-nums ltr-isolate">
                          {formatEtbPrice(item.addedPriceETB, t('common.priceTbd'))}
                        </p>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#E8E5DA]/70">
                      <p className="text-sm font-semibold text-[#203D2A] tabular-nums ltr-isolate">
                        {formatEtbPrice(lineTotal, t('common.priceTbd'))}
                      </p>
                      <div className="flex items-center gap-2">
                        <div className="inline-flex items-center rounded-lg border border-[#E8E5DA] bg-white/85">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.productId, item.variantId, item.quantity - 1)}
                            className="h-10 w-10 flex items-center justify-center text-[#203D2A] hover:bg-[#65A84F]/12 rounded-s-lg cursor-pointer"
                            aria-label={t('shop.decreaseQty')}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="px-2.5 text-xs font-semibold tabular-nums">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.productId, item.variantId, item.quantity + 1)}
                            className="h-10 w-10 flex items-center justify-center text-[#203D2A] hover:bg-[#65A84F]/12 rounded-e-lg cursor-pointer"
                            aria-label={t('shop.increaseQty')}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(item.productId, item.variantId)}
                          className="h-10 w-10 flex items-center justify-center text-[#7D2A2A] hover:bg-[#F5E8E8] rounded-lg cursor-pointer"
                          aria-label={t('shop.removeItem')}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <aside className="glass-light rounded-2xl p-6 space-y-4">
              <h2 className="font-serif text-2xl text-[#203D2A]">{t('shop.orderSummary')}</h2>
              <div className="space-y-2 text-sm border-b border-[#E8E5DA] pb-4">
                <div className="flex justify-between">
                  <span className="text-[#777B73]">{t('shop.subtotal')}</span>
                  <span className="font-semibold text-[#203D2A] tabular-nums ltr-isolate">
                    {hasPriceUnconfirmed ? t('common.priceTbd') : formatEtbPrice(subtotalETB)}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-[#777B73]">{t('shop.deliveryFee')}</span>
                  <span className="text-[#777B73] tabular-nums ltr-isolate">
                    {settings.deliveryEnabled && typeof settings.deliveryFeeETB === 'number'
                      ? formatEtbPrice(settings.deliveryFeeETB)
                      : t('shop.calculatedAtCheckout')}
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-[#777B73] leading-relaxed">
                {t('shop.serverRevalidationNote')}
              </p>
              <Link to="/checkout" className="block">
                <AuraButton
                  variant="primary"
                  size="md"
                  className="w-full"
                  disabled={blockingIssues.length > 0 || hasPriceUnconfirmed}
                >
                  {t('shop.proceedToCheckout')}
                </AuraButton>
              </Link>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};

export const CheckoutPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pushToast } = useAura();
  const { isAuthenticated, profile, identity, signInWithGoogle } = useAuth();
  const {
    items,
    subtotalETB,
    revalidationIssues,
    hasPriceUnconfirmed,
    clearCart,
  } = useCart();

  const [settings, setSettings] = useState<ShopSettingsRecord>(DEFAULT_SHOP_SETTINGS);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('COLLECTION');
  const [city, setCity] = useState('Addis Ababa');
  const [subCity, setSubCity] = useState('');
  const [areaOrStreet, setAreaOrStreet] = useState('');
  const [landmark, setLandmark] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentPref, setPaymentPref] = useState<
    'CHAPA' | 'TELEBIRR' | 'CASH_ON_COLLECTION' | 'PENDING_SELECTION'
  >('PENDING_SELECTION');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    totalETB: number;
    paymentStatus: string;
  } | null>(null);

  // Stable idempotency key per checkout session to block duplicate orders on retry/double-click
  const idempotencyKey = useMemo(
    () => `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    []
  );

  useEffect(() => {
    trackAuraEvent('begin_checkout', { item_count: items.length });
    void fetchShopSettingsMain().then((loaded) => {
      setSettings(loaded);
      if (!loaded.collectionEnabled && loaded.deliveryEnabled) {
        setDeliveryMethod('DELIVERY');
      }
    });
  }, [items.length]);

  useEffect(() => {
    setFullName(profile?.displayName || identity?.displayName || '');
    setEmail(profile?.email || identity?.email || '');
    setPhone(profile?.phoneNumber || '');
  }, [profile?.displayName, profile?.email, profile?.phoneNumber, identity?.displayName, identity?.email]);

  const deliveryFee = calculateDeliveryFeeETB(deliveryMethod, settings);
  const estimatedTotal = deliveryFee !== null ? subtotalETB + deliveryFee : subtotalETB;
  const hasBlocking = revalidationIssues.length > 0 || hasPriceUnconfirmed;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!isAuthenticated) {
      setSubmitError(t('shop.signInRequiredCheckout'));
      return;
    }
    const phoneNorm = normalizeEthiopianPhone(phone);
    if (!phoneNorm.valid || !phoneNorm.normalizedE164) {
      setSubmitError(phoneNorm.error ?? t('customer.invalidPhone'));
      return;
    }
    if (deliveryMethod === 'DELIVERY' && !areaOrStreet.trim()) {
      setSubmitError(t('shop.addressRequired'));
      return;
    }

    setSubmitting(true);
    try {
      const response = await callCreateOrder({
        idempotencyKey,
        items: items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId ?? null,
          quantity: i.quantity,
        })),
        customer: {
          fullName: fullName.trim(),
          email: email.trim(),
          phoneNumber: phoneNorm.normalizedE164,
        },
        deliveryMethod,
        deliveryAddress:
          deliveryMethod === 'DELIVERY'
            ? {
                city: city.trim(),
                subCity: subCity.trim(),
                areaOrStreet: areaOrStreet.trim(),
                landmark: landmark.trim(),
                recipientPhone: phoneNorm.normalizedE164,
              }
            : null,
        paymentMethodPreference: paymentPref,
        customerNotes: notes.trim(),
      });

      await clearCart();
      setConfirmedOrder({
        orderNumber: response.data.orderNumber,
        totalETB: response.data.totalETB,
        paymentStatus: response.data.paymentStatus,
      });
      trackAuraEvent('order_created', { delivery_method: deliveryMethod });
      pushToast(t('shop.orderCreatedTitle'), response.data.orderNumber, 'success');
    } catch (err) {
      // Honest error reporting: never fake order creation when Cloud Functions are undeployed!
      setSubmitError(
        err instanceof Error
          ? `${err.message} (${t('shop.functionsDeployRequiredNote')})`
          : t('shop.functionsDeployRequiredNote')
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-2xl mx-auto">
        <div className="glass-light rounded-3xl p-8 text-center space-y-5">
          <CheckCircle2 className="h-12 w-12 text-[#65A84F] mx-auto" />
          <h1 className="font-serif text-3xl text-[#203D2A]">{t('shop.orderConfirmedHeading')}</h1>
          <p className="text-sm text-[#777B73]">{t('shop.orderPendingPaymentDesc')}</p>
          <div className="rounded-2xl bg-white/75 border border-[#E8E5DA] p-4 text-sm space-y-1.5">
            <p className="font-mono font-semibold text-[#203D2A] ltr-isolate">{confirmedOrder.orderNumber}</p>
            <p className="text-[#315B36] font-semibold tabular-nums ltr-isolate">
              {formatEtbPrice(confirmedOrder.totalETB)}
            </p>
            <p className="text-xs text-[#74551B]">{confirmedOrder.paymentStatus}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <AuraButton variant="primary" size="md" onClick={() => navigate('/orders')}>
              {t('shop.viewMyOrders')}
            </AuraButton>
            <AuraButton variant="secondary" size="md" onClick={() => navigate('/shop')}>
              {t('shop.continueShopping')}
            </AuraButton>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-28 pb-20 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-8 text-start">
        <div className="border-b border-[#E8E5DA] pb-5">
          <Link to="/cart" className="text-xs text-[#315B36] hover:underline inline-flex items-center gap-1 mb-2">
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" /> {t('shop.backToCart')}
          </Link>
          <h1 className="font-serif text-4xl text-[#203D2A]">{t('shop.checkoutTitle')}</h1>
        </div>

        {!isAuthenticated && (
          <div className="glass-light rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="font-medium text-[#203D2A]">{t('shop.signInCheckoutHeading')}</p>
              <p className="text-xs text-[#777B73]">{t('shop.signInRequiredCheckout')}</p>
            </div>
            <AuraButton variant="primary" size="md" onClick={() => void signInWithGoogle()}>
              {t('navigation.signIn')}
            </AuraButton>
          </div>
        )}

        {items.length === 0 ? (
          <EmptyState
            title={t('shop.emptyCartTitle')}
            description={t('shop.emptyCartDesc')}
            actionLabel={t('shop.browseProducts')}
            onAction={() => navigate('/shop')}
          />
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
            <div className="lg:col-span-2 space-y-6">
              <section className="glass-light rounded-2xl p-6 space-y-4">
                <h2 className="font-serif text-2xl text-[#203D2A]">{t('shop.contactInfo')}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField label={t('booking.fullName')} required>
                    <input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                      className={inputClassName}
                    />
                  </FormField>
                  <FormField label={t('booking.phone')} required hint={t('shop.phoneNotAutoVerifiedHint')}>
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                      placeholder="+251 9XX XXX XXX"
                      className={`${inputClassName} ltr-isolate`}
                    />
                  </FormField>
                </div>
                <FormField label={t('booking.email')} required>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className={`${inputClassName} ltr-isolate`}
                  />
                </FormField>
              </section>

              <section className="glass-light rounded-2xl p-6 space-y-4">
                <h2 className="font-serif text-2xl text-[#203D2A]">{t('shop.deliveryMethodHeading')}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={!settings.collectionEnabled}
                    onClick={() => setDeliveryMethod('COLLECTION')}
                    className={`rounded-2xl border p-4 text-start transition-colors cursor-pointer disabled:opacity-45 ${
                      deliveryMethod === 'COLLECTION'
                        ? 'border-[#65A84F] bg-[#65A84F]/10'
                        : 'border-[#E8E5DA] bg-white/75'
                    }`}
                  >
                    <p className="text-sm font-semibold text-[#203D2A]">{t('shop.collectionOption')}</p>
                    <p className="text-xs text-[#777B73] mt-1">
                      {settings.collectionLocation || t('shop.collectionLocationPending')}
                    </p>
                  </button>
                  <button
                    type="button"
                    disabled={!settings.deliveryEnabled}
                    onClick={() => setDeliveryMethod('DELIVERY')}
                    className={`rounded-2xl border p-4 text-start transition-colors cursor-pointer disabled:opacity-45 ${
                      deliveryMethod === 'DELIVERY'
                        ? 'border-[#65A84F] bg-[#65A84F]/10'
                        : 'border-[#E8E5DA] bg-white/75'
                    }`}
                  >
                    <p className="text-sm font-semibold text-[#203D2A]">{t('shop.deliveryOption')}</p>
                    <p className="text-xs text-[#777B73] mt-1">
                      {settings.deliveryEnabled
                        ? formatEtbPrice(settings.deliveryFeeETB, t('shop.deliveryFeePending'))
                        : t('shop.deliveryDisabledHint')}
                    </p>
                  </button>
                </div>

                {deliveryMethod === 'DELIVERY' && settings.deliveryEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <FormField label={t('shop.city')} required>
                      <input value={city} onChange={(e) => setCity(e.target.value)} required className={inputClassName} />
                    </FormField>
                    <FormField label={t('shop.subCity')}>
                      <input value={subCity} onChange={(e) => setSubCity(e.target.value)} className={inputClassName} />
                    </FormField>
                    <FormField label={t('shop.areaOrStreet')} required className="sm:col-span-2">
                      <input value={areaOrStreet} onChange={(e) => setAreaOrStreet(e.target.value)} required className={inputClassName} />
                    </FormField>
                    <FormField label={t('shop.landmark')} className="sm:col-span-2">
                      <input value={landmark} onChange={(e) => setLandmark(e.target.value)} className={inputClassName} />
                    </FormField>
                  </div>
                )}

                <FormField label={t('shop.customerNotesLabel')}>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className={inputClassName}
                  />
                </FormField>
              </section>

              <section className="glass-light rounded-2xl p-6 space-y-3">
                <h2 className="font-serif text-2xl text-[#203D2A]">{t('shop.paymentPreferenceHeading')}</h2>
                <p className="text-xs text-[#777B73] leading-relaxed">{t('shop.paymentNotLiveHonestNote')}</p>
                <div className="flex flex-wrap gap-2">
                  {(['PENDING_SELECTION', 'CHAPA', 'TELEBIRR'] as const).map((pref) => (
                    <button
                      key={pref}
                      type="button"
                      onClick={() => setPaymentPref(pref)}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-medium cursor-pointer ${
                        paymentPref === pref
                          ? 'bg-[#203D2A] text-[#F5F1E7] border-[#203D2A]'
                          : 'bg-white/75 text-[#292E29] border-[#E8E5DA]'
                      }`}
                    >
                      {pref === 'PENDING_SELECTION'
                        ? t('shop.payLaterVerify')
                        : pref === 'CHAPA'
                        ? 'Chapa (Phase 4)'
                        : 'Telebirr (Phase 4)'}
                    </button>
                  ))}
                  {settings.cashOnCollectionEnabled && deliveryMethod === 'COLLECTION' && (
                    <button
                      type="button"
                      onClick={() => setPaymentPref('CASH_ON_COLLECTION')}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-medium cursor-pointer ${
                        paymentPref === 'CASH_ON_COLLECTION'
                          ? 'bg-[#203D2A] text-[#F5F1E7] border-[#203D2A]'
                          : 'bg-white/75 text-[#292E29] border-[#E8E5DA]'
                      }`}
                    >
                      {t('shop.cashOnCollection')}
                    </button>
                  )}
                </div>
              </section>
            </div>

            <aside className="glass-light rounded-2xl p-6 space-y-4">
              <h2 className="font-serif text-2xl text-[#203D2A]">{t('shop.orderSummary')}</h2>
              <ul className="space-y-2 text-xs border-b border-[#E8E5DA] pb-4">
                {items.map((item) => (
                  <li key={`${item.productId}-${item.variantId ?? 'base'}`} className="flex justify-between gap-2">
                    <span className="text-[#292E29] truncate">
                      {item.quantity} × {item.addedName}
                    </span>
                    <span className="tabular-nums ltr-isolate shrink-0">
                      {formatEtbPrice(
                        typeof item.addedPriceETB === 'number' ? item.addedPriceETB * item.quantity : null,
                        t('common.priceTbd')
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#777B73]">{t('shop.subtotal')}</span>
                  <span className="tabular-nums ltr-isolate">{formatEtbPrice(subtotalETB)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#777B73]">{t('shop.deliveryFee')}</span>
                  <span className="tabular-nums ltr-isolate">
                    {deliveryFee !== null ? formatEtbPrice(deliveryFee) : t('shop.notConfigured')}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-[#203D2A] pt-2 border-t border-[#E8E5DA]">
                  <span>{t('shop.total')}</span>
                  <span className="tabular-nums ltr-isolate">{formatEtbPrice(estimatedTotal)}</span>
                </div>
              </div>

              {submitError && (
                <div className="rounded-xl bg-[#F5E8E8] border border-[#E3C6C6] p-3 text-xs text-[#7D2A2A] leading-relaxed">
                  {submitError}
                </div>
              )}

              <AuraButton
                type="submit"
                variant="primary"
                size="md"
                className="w-full"
                disabled={submitting || !isAuthenticated || hasBlocking}
              >
                {submitting ? t('shop.submittingOrder') : t('shop.placeOrderPendingPayment')}
              </AuraButton>
              <p className="text-[11px] text-[#777B73] leading-relaxed">
                {t('shop.serverRevalidationNote')}
              </p>
            </aside>
          </form>
        )}
      </div>
    </div>
  );
};

export const OrdersHistoryPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isAuthenticated, identity, signInWithGoogle } = useAuth();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated || !identity?.uid) {
      setOrders([]);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    void fetchOrdersForCustomer(identity.uid)
      .then((rows) => {
        if (active) setOrders(rows);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : t('shop.loadError'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, identity?.uid, t]);

  return (
    <div className="pt-28 pb-20 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-8 text-start">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E8E5DA] pb-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#A8794F]">
              {t('shop.eyebrow')}
            </p>
            <h1 className="font-serif text-4xl text-[#203D2A]">{t('shop.ordersTitle')}</h1>
          </div>
          <Link to="/shop">
            <AuraButton variant="secondary" size="sm">
              {t('shop.browseProducts')}
            </AuraButton>
          </Link>
        </div>

        {!isAuthenticated ? (
          <div className="glass-light rounded-2xl p-8 text-center space-y-4">
            <p className="font-serif text-2xl text-[#203D2A]">{t('shop.signInOrdersTitle')}</p>
            <p className="text-sm text-[#777B73]">{t('shop.signInOrdersDesc')}</p>
            <AuraButton variant="primary" size="md" onClick={() => void signInWithGoogle()}>
              {t('navigation.signIn')}
            </AuraButton>
          </div>
        ) : loading ? (
          <LoadingSkeleton rows={4} />
        ) : error ? (
          <div className="rounded-2xl bg-[#F5E8E8] border border-[#E3C6C6] p-5 text-sm text-[#7D2A2A]">
            {error}
          </div>
        ) : orders.length === 0 ? (
          <EmptyState
            title={t('shop.noOrdersTitle')}
            description={t('shop.noOrdersDesc')}
            actionLabel={t('shop.browseProducts')}
            onAction={() => {
              navigate('/shop');
            }}
          />
        ) : (
          <div className="space-y-5">
            {orders.map((order) => (
              <article key={order.id} className="glass-light rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E8E5DA] pb-4">
                  <div className="space-y-1">
                    <p className="font-mono text-sm font-semibold text-[#203D2A] ltr-isolate">
                      {order.orderNumber}
                    </p>
                    <p className="text-xs text-[#777B73] font-mono ltr-isolate">{order.createdAt}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <OrderStatusBadge status={order.orderStatus} />
                    <OrderPaymentStatusBadge status={order.paymentStatus} />
                    <FulfillmentStatusBadge status={order.fulfillmentStatus} />
                  </div>
                </div>

                <ul className="space-y-2 text-sm">
                  {order.itemsSnapshot.map((item, idx) => (
                    <li key={idx} className="flex justify-between gap-3">
                      <span className="text-[#292E29]">
                        {item.quantity} × {item.name}
                        {item.variantLabel ? ` (${item.variantLabel})` : ''}
                      </span>
                      <span className="font-medium text-[#203D2A] tabular-nums ltr-isolate">
                        {formatEtbPrice(item.lineTotalETB)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E8E5DA] text-sm">
                  <span className="text-xs text-[#777B73]">
                    {order.deliveryMethod === 'COLLECTION'
                      ? t('shop.collectionOption')
                      : t('shop.deliveryOption')}
                  </span>
                  <span className="font-serif text-xl text-[#203D2A] tabular-nums ltr-isolate">
                    {formatEtbPrice(order.totalETB)}
                  </span>
                </div>

                {order.statusTimeline.length > 0 && (
                  <div className="pt-3 border-t border-[#E8E5DA] space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#315B36]">
                      {t('shop.statusTimeline')}
                    </p>
                    <ol className="space-y-1.5 text-xs text-[#777B73]">
                      {order.statusTimeline.map((entry, idx) => (
                        <li key={idx} className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] ltr-isolate">{entry.timestamp}</span>
                          <span className="font-medium text-[#203D2A]">{entry.status}</span>
                          <span>— {entry.note}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
