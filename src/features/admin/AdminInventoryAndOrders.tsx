import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuraButton } from '@/src/components/common/GlassMotion';
import {
  EmptyState,
  FormField,
  LoadingSkeleton,
  Modal,
  PageHeader,
  SummaryCard,
  inputClassName,
} from '@/src/components/common/UiPrimitives';
import {
  FulfillmentStatusBadge,
  OrderPaymentStatusBadge,
  OrderStatusBadge,
  StockStatusBadge,
} from '@/src/components/shop/ShopStatusBadges';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useAuth } from '@/src/hooks/useAuth';
import {
  callAdjustInventory,
  callUpdateOrderFulfillment,
} from '@/src/services/shop/shopFunctionsClient';
import {
  fetchAllOrdersAdmin,
  fetchAllProductsAdmin,
  fetchInventoryMovementsAdmin,
  fetchOrderById,
  fetchShopSettingsMain,
  saveShopSettingsMain,
} from '@/src/services/shop/shopRepository';
import {
  ALLOWED_ORDER_TRANSITIONS,
  computeShopReportMetrics,
  formatEtbPrice,
  getAvailableStock,
  getStockHealth,
} from '@/src/services/shop/shopValidation';
import {
  DEFAULT_SHOP_SETTINGS,
  type FulfillmentStatus,
  type InventoryMovementRecord,
  type InventoryMovementType,
  type OrderRecord,
  type OrderStatus,
  type ProductRecord,
  type ShopSettingsRecord,
} from '@/src/services/shop/types';

export const AdminInventoryPage: React.FC = () => {
  const { t } = useTranslation();
  const { pushToast } = useAura();
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [movements, setMovements] = useState<InventoryMovementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ProductRecord | null>(null);
  const [delta, setDelta] = useState('');
  const [movementType, setMovementType] = useState<InventoryMovementType>('RESTOCK');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [prods, movs] = await Promise.all([
        fetchAllProductsAdmin(),
        fetchInventoryMovementsAdmin(undefined, 60),
      ]);
      setProducts(prods);
      setMovements(movs);
    } catch (err) {
      pushToast('Load error', err instanceof Error ? err.message : 'Check inventory permissions.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const qty = Number(delta);
    if (!Number.isFinite(qty) || qty === 0 || !reason.trim()) {
      pushToast('Invalid adjustment', 'Enter a non-zero integer quantity and a reason.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await callAdjustInventory({
        productId: selected.id,
        movementType,
        quantityDelta: qty,
        reason: reason.trim(),
      });
      pushToast('Stock adjusted', 'Immutable inventory movement recorded.', 'success');
      setSelected(null);
      setDelta('');
      setReason('');
      void load();
    } catch (err) {
      pushToast(
        'Cloud Function required',
        err instanceof Error
          ? err.message
          : 'Deploy functions/ on a Blaze plan to perform audited inventory adjustments.',
        'warning'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('shop.inventoryTitle')}
        subtitle="Transaction-safe stock overview and immutable inventory movement audit trail."
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          <div className="glass-light rounded-2xl overflow-x-auto">
            <table className="w-full text-sm text-start">
              <thead className="border-b border-[#E8E5DA] text-[11px] uppercase tracking-wider text-[#777B73]">
                <tr>
                  <th className="py-3 px-4 text-start">{t('shop.product')}</th>
                  <th className="py-3 px-4 text-start">SKU</th>
                  <th className="py-3 px-4 text-start">Available</th>
                  <th className="py-3 px-4 text-start">Reserved</th>
                  <th className="py-3 px-4 text-start">Threshold</th>
                  <th className="py-3 px-4 text-start">{t('shop.status')}</th>
                  <th className="py-3 px-4 text-start">Updated</th>
                  <th className="py-3 px-4 text-end">{t('shop.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E5DA]">
                {products.map((p) => {
                  const avail = getAvailableStock(p);
                  return (
                    <tr key={p.id}>
                      <td className="py-3 px-4 font-medium text-[#203D2A]">{p.name}</td>
                      <td className="py-3 px-4 font-mono text-xs text-[#777B73] ltr-isolate">{p.sku || '—'}</td>
                      <td className="py-3 px-4 tabular-nums">{avail ?? '—'}</td>
                      <td className="py-3 px-4 tabular-nums">{p.reservedQuantity}</td>
                      <td className="py-3 px-4 tabular-nums">{p.lowStockThreshold ?? '—'}</td>
                      <td className="py-3 px-4">
                        <StockStatusBadge health={getStockHealth(p)} available={avail} />
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#777B73] ltr-isolate">{p.updatedAt}</td>
                      <td className="py-3 px-4 text-end">
                        <AuraButton variant="secondary" size="sm" onClick={() => setSelected(p)}>
                          Adjust
                        </AuraButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <section className="glass-light rounded-2xl p-5 space-y-3">
            <h2 className="font-serif text-2xl text-[#203D2A]">Inventory Movement History</h2>
            {movements.length === 0 ? (
              <p className="text-xs text-[#777B73]">No inventory movements recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#E8E5DA] text-xs">
                {movements.map((m) => (
                  <div key={m.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                    <div>
                      <span className="font-semibold text-[#203D2A]">{m.movementType}</span>{' '}
                      <span className="text-[#777B73]">· {m.productName ?? m.productId}</span>
                      <p className="text-[#777B73]">{m.reason}</p>
                    </div>
                    <div className="text-end font-mono ltr-isolate">
                      <span className={m.quantity >= 0 ? 'text-[#315B36]' : 'text-[#7D2A2A]'}>
                        {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                      </span>{' '}
                      ({m.previousQuantity} → {m.resultingQuantity})
                      <p className="text-[11px] text-[#777B73]">{m.createdAt}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={`Adjust Stock — ${selected?.name ?? ''}`}>
        <form onSubmit={(e) => void handleAdjust(e)} className="space-y-4">
          <FormField label="Movement Type">
            <select value={movementType} onChange={(e) => setMovementType(e.target.value as InventoryMovementType)} className={inputClassName}>
              <option value="RESTOCK">RESTOCK (+)</option>
              <option value="MANUAL_ADJUSTMENT">MANUAL_ADJUSTMENT (+/-)</option>
              <option value="DAMAGED_OR_LOSS">DAMAGED_OR_LOSS (-)</option>
              <option value="RETURN">RETURN (+)</option>
            </select>
          </FormField>
          <FormField label="Quantity Delta" hint="Use negative numbers to deduct (e.g. -2) or positive to add (e.g. +10)." required>
            <input type="number" required value={delta} onChange={(e) => setDelta(e.target.value)} className={inputClassName} />
          </FormField>
          <FormField label="Reason" required>
            <textarea rows={2} required value={reason} onChange={(e) => setReason(e.target.value)} className={inputClassName} />
          </FormField>
          <AuraButton type="submit" variant="primary" size="md" className="w-full" disabled={submitting}>
            Submit Audited Adjustment
          </AuraButton>
        </form>
      </Modal>
    </div>
  );
};

export const AdminOrdersPage: React.FC = () => {
  const { t } = useTranslation();
  const { authReady, isAuthenticated, effectiveRole, can } = useAuth();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');

  useEffect(() => {
    if (!authReady) return;
    if (!isAuthenticated || !effectiveRole) {
      setOrders([]);
      setProducts([]);
      setLoading(false);
      return;
    }

    const allowOrders =
      effectiveRole === 'SUPER_ADMIN' || can('view_orders') || can('manage_orders');
    const allowProducts =
      effectiveRole === 'SUPER_ADMIN' || can('manage_products') || can('manage_inventory');

    let active = true;
    setLoading(true);
    void Promise.allSettled([
      allowOrders ? fetchAllOrdersAdmin() : Promise.resolve([]),
      allowProducts ? fetchAllProductsAdmin() : Promise.resolve([]),
    ])
      .then(([ordRes, prodRes]) => {
        if (!active) return;
        if (ordRes.status === 'fulfilled') setOrders(ordRes.value);
        if (prodRes.status === 'fulfilled') setProducts(prodRes.value);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, isAuthenticated, effectiveRole, can]);

  const metrics = useMemo(() => computeShopReportMetrics(orders, products), [orders, products]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.orderStatus !== statusFilter) return false;
      if (!term) return true;
      return (
        o.orderNumber.toLowerCase().includes(term) ||
        o.customerSnapshot.fullName.toLowerCase().includes(term) ||
        o.customerSnapshot.email.toLowerCase().includes(term)
      );
    });
  }, [orders, search, statusFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('shop.adminOrdersTitle')}
        subtitle={t('shopMgmt.ordersSubtitle')}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard label={t('shopMgmt.totalOrdersLabel')} value={metrics.totalOrders} />
        <SummaryCard
          label={t('reports.grossOrderValue')}
          value={formatEtbPrice(metrics.grossOrderValueETB)}
          hint={t('reports.excludesCancelled')}
        />
        <SummaryCard
          label={t('reports.verifiedPaidOrders')}
          value={formatEtbPrice(metrics.verifiedCollectedRevenueETB)}
          hint={t('adminDashboard.paidOnlyHint')}
        />
        <SummaryCard label={t('shopMgmt.lowStock')} value={metrics.lowStockProducts.length} />
      </div>

      <div className="bg-white/94 border border-[#E8E5DA] rounded-2xl p-4 flex flex-col sm:flex-row gap-3 justify-between shadow-[0_6px_20px_-16px_rgba(32,61,42,0.12)]">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className={`${inputClassName} sm:w-64`}
          aria-label={t('shop.status')}
        >
          <option value="ALL">{t('common.all')}</option>
          {(Object.keys(ALLOWED_ORDER_TRANSITIONS) as OrderStatus[]).map((st) => (
            <option key={st} value={st}>
              {t(`shop.orderStatus.${st}`)}
            </option>
          ))}
        </select>
        <div className="relative sm:w-72">
          <Search className="h-4 w-4 text-[#777B73] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('shopMgmt.orderSearchPlaceholder')}
            className={`${inputClassName} ps-9`}
          />
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={t('shopMgmt.noOrdersFoundTitle')}
          description={t('shopMgmt.noOrdersFoundDesc')}
        />
      ) : (
        <>
          <div className="hidden md:block bg-white/95 border border-[#E8E5DA] rounded-2xl overflow-x-auto shadow-[0_8px_24px_-18px_rgba(32,61,42,0.14)]">
            <table className="w-full text-sm text-start">
              <thead className="bg-[#F5F1E7] border-b border-[#E8E5DA] text-[11px] font-semibold uppercase tracking-wider text-[#777B73]">
                <tr>
                  <th className="py-3 px-4 text-start">{t('payments.reference')}</th>
                  <th className="py-3 px-4 text-start">{t('forms.fullName')}</th>
                  <th className="py-3 px-4 text-start">{t('shop.total')}</th>
                  <th className="py-3 px-4 text-start">{t('shop.status')}</th>
                  <th className="py-3 px-4 text-start">{t('navigation.payments')}</th>
                  <th className="py-3 px-4 text-start">{t('shopMgmt.fulfillmentLabel')}</th>
                  <th className="py-3 px-4 text-start">{t('payments.timestamp')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E5DA]">
                {filtered.map((o) => (
                  <tr key={o.id} className="hover:bg-[#F5F1E7]/50 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs ltr-isolate">
                      <Link to={`/admin/orders/${o.id}`} className="text-[#315B36] font-semibold hover:underline">
                        {o.orderNumber}
                      </Link>
                    </td>
                    <td className="py-3 px-4 font-medium text-[#203D2A]">{o.customerSnapshot.fullName}</td>
                    <td className="py-3 px-4 font-medium tabular-nums ltr-isolate">{formatEtbPrice(o.totalETB)}</td>
                    <td className="py-3 px-4"><OrderStatusBadge status={o.orderStatus} /></td>
                    <td className="py-3 px-4"><OrderPaymentStatusBadge status={o.paymentStatus} /></td>
                    <td className="py-3 px-4"><FulfillmentStatusBadge status={o.fulfillmentStatus} /></td>
                    <td className="py-3 px-4 font-mono text-xs text-[#777B73] ltr-isolate">{o.createdAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filtered.map((o) => (
              <Link
                key={o.id}
                to={`/admin/orders/${o.id}`}
                className="bg-white/95 border border-[#E8E5DA] rounded-2xl p-4 space-y-2.5 block shadow-[0_6px_18px_-14px_rgba(32,61,42,0.12)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#315B36] ltr-isolate">
                    {o.orderNumber}
                  </span>
                  <span className="text-xs font-semibold text-[#203D2A] tabular-nums ltr-isolate">
                    {formatEtbPrice(o.totalETB)}
                  </span>
                </div>
                <p className="text-sm font-medium text-[#203D2A]">{o.customerSnapshot.fullName}</p>
                <div className="flex flex-wrap gap-1.5">
                  <OrderStatusBadge status={o.orderStatus} />
                  <OrderPaymentStatusBadge status={o.paymentStatus} />
                  <FulfillmentStatusBadge status={o.fulfillmentStatus} />
                </div>
                <p className="text-[11px] font-mono text-[#777B73] ltr-isolate">{o.createdAt}</p>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export const AdminOrderDetailPage: React.FC = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const { t } = useTranslation();
  const { pushToast } = useAura();
  const { authReady, isAuthenticated, effectiveRole, can } = useAuth();
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [nextOrderStatus, setNextOrderStatus] = useState<OrderStatus>('PROCESSING');
  const [nextFulfillment, setNextFulfillment] = useState<FulfillmentStatus>('PREPARING');
  const [internalNotes, setInternalNotes] = useState('');
  const [updating, setUpdating] = useState(false);

  const load = async () => {
    if (!orderId || !authReady) return;
    if (!isAuthenticated || !effectiveRole) {
      setOrder(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchOrderById(orderId);
      setOrder(data);
      if (data) {
        setNextOrderStatus(data.orderStatus);
        setNextFulfillment(data.fulfillmentStatus);
        setInternalNotes(data.internalNotes ?? '');
      }
    } catch {
      setOrder(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, authReady, isAuthenticated, effectiveRole]);

  const handleUpdate = async () => {
    if (!order) return;
    setUpdating(true);
    try {
      await callUpdateOrderFulfillment({
        orderId: order.id,
        orderStatus: nextOrderStatus,
        fulfillmentStatus: nextFulfillment,
        internalNotes,
        note: `Updated by admin to ${nextOrderStatus} / ${nextFulfillment}`,
      });
      pushToast(t('shopMgmt.orderUpdated'), order.orderNumber, 'success');
      void load();
    } catch (err) {
      pushToast(
        t('shopMgmt.cloudFunctionRequiredTitle'),
        err instanceof Error ? err.message : t('shopMgmt.cloudFunctionRequiredDesc'),
        'warning'
      );
    } finally {
      setUpdating(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;
  if (!order) {
    return (
      <EmptyState
        title={t('shopMgmt.orderNotFoundTitle')}
        description={t('shopMgmt.orderNotFoundDesc')}
      />
    );
  }

  const allowedNext = ALLOWED_ORDER_TRANSITIONS[order.orderStatus] ?? [];

  return (
    <div className="space-y-6 max-w-4xl">
      <Link to="/admin/orders" className="inline-flex items-center gap-1.5 text-xs text-[#315B36] hover:underline">
        <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" /> {t('shopMgmt.backToOrders')}
      </Link>

      <PageHeader
        title={order.orderNumber}
        subtitle={`${order.createdAt} · ${t('shopMgmt.orderPaymentSeparateNote')}`}
      />

      <div className="flex flex-wrap gap-2">
        <OrderStatusBadge status={order.orderStatus} />
        <OrderPaymentStatusBadge status={order.paymentStatus} />
        <FulfillmentStatusBadge status={order.fulfillmentStatus} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white/95 border border-[#E8E5DA] rounded-2xl p-5 space-y-2 text-sm shadow-[0_6px_20px_-16px_rgba(32,61,42,0.12)]">
          <h2 className="font-serif text-xl text-[#203D2A]">{t('shopMgmt.customerAndDelivery')}</h2>
          <p className="font-medium">{order.customerSnapshot.fullName}</p>
          <p className="text-xs text-[#777B73] ltr-isolate">{order.customerSnapshot.email}</p>
          <p className="text-xs text-[#777B73] ltr-isolate">{order.customerSnapshot.phoneNumber}</p>
          <p className="text-xs text-[#315B36] pt-2">{order.deliveryMethod}</p>
          {order.deliveryAddressSnapshot && (
            <p className="text-xs text-[#777B73]">
              {order.deliveryAddressSnapshot.areaOrStreet}, {order.deliveryAddressSnapshot.subCity}, {order.deliveryAddressSnapshot.city}
            </p>
          )}
        </div>

        <div className="bg-white/95 border border-[#E8E5DA] rounded-2xl p-5 space-y-3 shadow-[0_6px_20px_-16px_rgba(32,61,42,0.12)]">
          <h2 className="font-serif text-xl text-[#203D2A]">{t('shopMgmt.fulfillmentControls')}</h2>
          <FormField label={t('shop.status')}>
            <select value={nextOrderStatus} onChange={(e) => setNextOrderStatus(e.target.value as OrderStatus)} className={inputClassName}>
              <option value={order.orderStatus}>{t(`shop.orderStatus.${order.orderStatus}`)}</option>
              {allowedNext.map((st) => (
                <option key={st} value={st}>{t(`shop.orderStatus.${st}`)}</option>
              ))}
            </select>
          </FormField>
          <FormField label={t('shopMgmt.fulfillmentLabel')}>
            <select value={nextFulfillment} onChange={(e) => setNextFulfillment(e.target.value as FulfillmentStatus)} className={inputClassName}>
              {(['UNFULFILLED', 'PREPARING', 'READY_FOR_COLLECTION', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COLLECTED', 'CANCELLED'] as FulfillmentStatus[]).map((fs) => (
                <option key={fs} value={fs}>{t(`shop.fulfillmentStatus.${fs}`)}</option>
              ))}
            </select>
          </FormField>
          <FormField label={t('shopMgmt.internalNotes')}>
            <textarea rows={2} value={internalNotes} onChange={(e) => setInternalNotes(e.target.value)} className={inputClassName} />
          </FormField>
          <p className="text-[11px] text-[#777B73]">{t('shopMgmt.onlinePaymentReadOnlyNote')}</p>
          <AuraButton variant="primary" size="sm" disabled={updating || !can('manage_orders')} onClick={() => void handleUpdate()}>
            {t('shopMgmt.updateFulfillment')}
          </AuraButton>
        </div>
      </div>

      <div className="bg-white/95 border border-[#E8E5DA] rounded-2xl p-5 space-y-3 shadow-[0_6px_20px_-16px_rgba(32,61,42,0.12)]">
        <h2 className="font-serif text-xl text-[#203D2A]">{t('shopMgmt.itemSnapshots')}</h2>
        {order.itemsSnapshot.map((item, idx) => (
          <div key={idx} className="flex justify-between text-sm py-1.5 border-b border-[#E8E5DA] last:border-0">
            <span>{item.quantity} × {item.name} {item.variantLabel ? `(${item.variantLabel})` : ''}</span>
            <span className="font-medium tabular-nums ltr-isolate">{formatEtbPrice(item.lineTotalETB)}</span>
          </div>
        ))}
        <div className="flex justify-between font-semibold text-[#203D2A] pt-2">
          <span>{t('shop.total')}</span>
          <span className="tabular-nums ltr-isolate">{formatEtbPrice(order.totalETB)}</span>
        </div>
      </div>
    </div>
  );
};

export const AdminShopSettingsPage: React.FC = () => {
  const { pushToast } = useAura();
  const [settings, setSettings] = useState<Omit<ShopSettingsRecord, 'updatedAt'>>(DEFAULT_SHOP_SETTINGS);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void fetchShopSettingsMain().then(({ updatedAt: _u, ...rest }) => setSettings(rest));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveShopSettingsMain(settings);
      pushToast('Shop settings saved', 'Synced to shopSettings/main.', 'success');
    } catch (err) {
      pushToast('Save failed', err instanceof Error ? err.message : 'Super Admin required.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6 max-w-2xl">
      <PageHeader title="Shop Settings" subtitle="Configure delivery, collection, fees, and inventory policy. Unknown fees stay blank until confirmed." />
      <div className="glass-light rounded-2xl p-6 space-y-4">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.shopEnabled} onChange={(e) => setSettings({ ...settings, shopEnabled: e.target.checked })} /> Shop enabled publicly</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.collectionEnabled} onChange={(e) => setSettings({ ...settings, collectionEnabled: e.target.checked })} /> In-spa collection enabled</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.deliveryEnabled} onChange={(e) => setSettings({ ...settings, deliveryEnabled: e.target.checked })} /> Delivery enabled</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.cashOnCollectionEnabled} onChange={(e) => setSettings({ ...settings, cashOnCollectionEnabled: e.target.checked })} /> Cash on collection allowed</label>

        <FormField label="Collection Location">
          <input value={settings.collectionLocation} onChange={(e) => setSettings({ ...settings, collectionLocation: e.target.value })} placeholder="Bole Atlas, in front of Sapphire Hotel, Addis Ababa" className={inputClassName} />
        </FormField>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Delivery Fee (ETB)" hint="Leave blank if not confirmed.">
            <input type="number" min="0" value={settings.deliveryFeeETB ?? ''} onChange={(e) => setSettings({ ...settings, deliveryFeeETB: e.target.value === '' ? null : Number(e.target.value) })} className={inputClassName} />
          </FormField>
          <FormField label="Minimum Order (ETB)">
            <input type="number" min="0" value={settings.minimumOrderETB ?? ''} onChange={(e) => setSettings({ ...settings, minimumOrderETB: e.target.value === '' ? null : Number(e.target.value) })} className={inputClassName} />
          </FormField>
        </div>
        <FormField label="Inventory Policy">
          <select value={settings.inventoryPolicy} onChange={(e) => setSettings({ ...settings, inventoryPolicy: e.target.value as ShopSettingsRecord['inventoryPolicy'] })} className={inputClassName}>
            <option value="DEDUCT_ON_ORDER">DEDUCT_ON_ORDER</option>
            <option value="RESERVE_THEN_DEDUCT">RESERVE_THEN_DEDUCT</option>
          </select>
        </FormField>
        <AuraButton type="submit" variant="primary" size="md" disabled={saving}>
          Save Shop Settings
        </AuraButton>
      </div>
    </form>
  );
};
