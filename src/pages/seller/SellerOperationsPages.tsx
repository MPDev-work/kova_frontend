import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Receipt } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useConfirmDelete } from '../../context/ConfirmDeleteContext';
import { ApiError, customerApi } from '../../services/api';
import {
  storeOwnerApi,
  type BakongTxItem,
  type SellerBakongStatus,
  type SellerDashboardData,
  type SellerOrderItem,
  type SellerPayoutItem,
  type SellerPromotionItem,
  type SellerShippingMethod,
  type SellerStoreProfile,
} from '../../services/dashboardApi';
import { formatShortDate } from '../../utils/currency';
import { exportRowsToCsv } from '../../utils/csv';
import { validateUploadFile } from '../../utils/mediaUpload';
import { runOptimisticMutation } from '../../utils/optimisticSync';
import {
  DashboardModal,
  SlideOverDrawer,
  TableBadgePill,
  TableMeter,
} from '../../components/DashboardPrimitives';
import {
  SellerCard,
  SellerCustomerAvatar,
  SellerPagination,
  SellerPrimaryButton,
  SellerStatsStrip,
  SellerStatusBadge,
  SellerTableFrame,
  SellerToolbar,
  SellerToolbarButton,
} from '../../components/SellerUiPrimitives';
import { FigmaIcon, ICON_STROKE_WIDTH } from '../../components/FigmaIcon';
import {
  SellerStatsStripSkeleton,
  SellerTableSkeleton,
} from '../../components/Skeleton';
import { SkeletonReveal } from '../../components/TransitionPrimitives';
import { SelectDropdown } from '../../components/SelectDropdown';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { CambodiaLocationSelector } from '../../components/CambodiaLocationSelector';
import { OrderStatusStepper } from '../../components/OrderStatusStepper';
import { PosOrderReceiptModal } from '../../components/PosOrderReceiptModal';
import { StorefrontPreviewModal } from './SellerStorePreviewPage';

type OrderStatusTab =
  | ''
  | 'pending'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'completed'
  | 'cancelled';

const TOOLBAR_SELECT_CLASS =
  'kova-seller-select h-[34px] rounded-[10px] border border-[#ececec] bg-white px-2.5 text-[12.5px] font-medium text-[#111111] outline-none focus:border-[#ff6e20] cursor-pointer w-full sm:w-auto';

const FIELD_INPUT_CLASS =
  'h-[40px] border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] px-3.5 text-[13px] bg-white text-black outline-none transition-colors';

const FIELD_TEXTAREA_CLASS =
  'border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] p-3 text-[13px] bg-white text-black outline-none transition-colors';

const PER_PAGE_OPTIONS = [10, 20, 50];

function paginateWithFallback<T>(
  items: T[],
  page: number,
  perPage: number,
  serverTotal: number,
  serverLastPage: number,
) {
  const safePerPage = Math.max(1, perPage);
  const isClientSliced = serverLastPage <= 1 && items.length > safePerPage;
  const total = isClientSliced
    ? items.length
    : Math.max(serverTotal, items.length);
  const lastPage = isClientSliced
    ? Math.max(1, Math.ceil(items.length / safePerPage))
    : Math.max(1, serverLastPage, Math.ceil(total / safePerPage));
  const safePage = Math.max(1, Math.min(page, lastPage));
  const paged = isClientSliced
    ? items.slice((safePage - 1) * safePerPage, safePage * safePerPage)
    : items;

  return { paged, safePage, lastPage, total };
}

function toSafeHttpUrl(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function SellerOrdersPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { khrRate, showToast, user } = useStore();

  const [statusFilter, setStatusFilter] = useState<OrderStatusTab>('');
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(
    (searchParams.get('search') || '').trim(),
  );
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [perPage, setPerPage] = useState(10);
  const [orders, setOrders] = useState<SellerOrderItem[]>([]);
  const [dashSummary, setDashSummary] = useState<SellerDashboardData | null>(
    null,
  );
  const [storeProfile, setStoreProfile] = useState<SellerStoreProfile | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const handledOrderParamRef = useRef<string | null>(null);
  const ordersReqIdRef = useRef(0);

  const [selectedOrder, setSelectedOrder] = useState<SellerOrderItem | null>(
    null,
  );
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState<
    'processing' | 'shipped' | 'delivered' | 'completed' | 'cancelled'
  >('processing');
  const [carrier, setCarrier] = useState('');
  const [tracking, setTracking] = useState('');
  const [notes, setNotes] = useState('');
  const [updating, setUpdating] = useState(false);
  const updatingRef = useRef(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadOrders = useCallback(async () => {
    const reqId = ++ordersReqIdRef.current;
    try {
      const [res, dashRes] = await Promise.all([
        storeOwnerApi.getOrders({
          status: statusFilter || undefined,
          search: debouncedSearch || undefined,
          page,
          per_page: perPage,
        }),
        storeOwnerApi.getDashboard({ range: 'all' }).catch(() => null),
      ]);
      if (reqId !== ordersReqIdRef.current) return;
      setOrders(res.data);
      setLastPage(res.last_page);
      setTotal(res.total);
      if (dashRes) setDashSummary(dashRes);
      setSelectedOrder((prev) =>
        prev ? (res.data.find((o) => o.id === prev.id) ?? prev) : null,
      );
    } catch (err) {
      if (reqId !== ordersReqIdRef.current) return;
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load orders.',
      );
    } finally {
      if (reqId === ordersReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [showToast, statusFilter, debouncedSearch, page, perPage]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadOrders();
    });
    return () => {
      active = false;
    };
  }, [loadOrders]);

  useEffect(() => {
    let active = true;
    storeOwnerApi
      .getProfile()
      .then((profile) => {
        if (active) setStoreProfile(profile);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const counts = useMemo(
    () => ({
      all: dashSummary?.orders.total ?? total,
      pending:
        dashSummary?.orders.pending ??
        orders.filter((o) => o.status === 'pending').length,
      processing:
        dashSummary?.orders.processing ??
        orders.filter((o) => o.status === 'processing').length,
      shipped: orders.filter((o) => o.status === 'shipped').length,
      delivered: orders.filter((o) => o.status === 'delivered').length,
      completed:
        dashSummary?.orders.completed ??
        orders.filter((o) => o.status === 'completed').length,
      cancelled:
        dashSummary?.orders.cancelled ??
        orders.filter((o) => o.status === 'cancelled').length,
    }),
    [dashSummary, orders, total],
  );

  const {
    paged,
    safePage,
    lastPage: effectiveLastPage,
    total: effectiveTotal,
  } = paginateWithFallback(orders, page, perPage, total, lastPage);

  const openOrderDrawer = useCallback((ord: SellerOrderItem) => {
    setSelectedOrder(ord);
    setConfirmCancelOpen(false);
    setNextStatus(
      ord.status === 'pending'
        ? 'processing'
        : ord.status === 'processing'
          ? 'shipped'
          : ord.status === 'shipped'
            ? 'delivered'
            : ord.status === 'cancelled'
              ? 'cancelled'
              : 'completed',
    );
    setCarrier(ord.shipping_carrier || ord.shipping_method_name || '');
    setTracking(ord.tracking_number || '');
    setNotes('');
  }, []);

  const closeOrderDrawer = useCallback(() => {
    setConfirmCancelOpen(false);
    setReceiptOpen(false);
    setSelectedOrder(null);
    if (searchParams.has('order')) {
      const next = new URLSearchParams(searchParams);
      next.delete('order');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const orderParam = (searchParams.get('order') || '').trim().replace(/^#/, '');

  useEffect(() => {
    if (!orderParam) {
      handledOrderParamRef.current = null;
      return;
    }
    if (loading || handledOrderParamRef.current === orderParam) return;

    const targetLower = orderParam.toLowerCase();
    const matchOrder = (o: SellerOrderItem) =>
      o.order_number.toLowerCase() === targetLower ||
      (o.parent_order_number || '').toLowerCase() === targetLower ||
      (o.child_order_number || '').toLowerCase() === targetLower ||
      String(o.id) === orderParam;

    const existing = orders.find(matchOrder);
    if (existing) {
      const t = window.setTimeout(() => {
        handledOrderParamRef.current = orderParam;
        openOrderDrawer(existing);
      }, 0);
      return () => window.clearTimeout(t);
    }

    let active = true;
    void storeOwnerApi
      .getOrders({ search: orderParam, page: 1 })
      .then((res) => {
        if (!active) return;
        handledOrderParamRef.current = orderParam;
        const found = res.data.find(matchOrder) || res.data[0];
        if (found) {
          setOrders((prev) =>
            prev.some((o) => o.id === found.id) ? prev : [found, ...prev],
          );
          openOrderDrawer(found);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [orderParam, loading, orders, openOrderDrawer]);

  const commitOrderUpdate = async () => {
    if (!selectedOrder || updatingRef.current) return;
    if (
      selectedOrder.status === 'cancelled' ||
      selectedOrder.status === 'completed'
    ) {
      showToast('Completed or cancelled orders cannot be modified.');
      return;
    }
    const target = selectedOrder;
    const payload = {
      status: nextStatus,
      shipping_carrier: carrier.trim() || undefined,
      tracking_number: tracking.trim() || undefined,
      notes: notes.trim() || undefined,
    };
    const prevOrders = orders;

    updatingRef.current = true;
    setUpdating(true);
    try {
      const res = await runOptimisticMutation({
        label: `Update order #${target.order_number}`,
        applyOptimistic: () => {
          setOrders((prev) =>
            prev.map((o) =>
              o.id === target.id
                ? {
                    ...o,
                    status: nextStatus,
                    shipping_carrier:
                      payload.shipping_carrier ?? o.shipping_carrier,
                    tracking_number:
                      payload.tracking_number ?? o.tracking_number,
                  }
                : o,
            ),
          );
        },
        commit: () => storeOwnerApi.updateOrderStatus(target.id, payload),
        onSuccess: () => {
          setConfirmCancelOpen(false);
          setSelectedOrder(null);
          showToast(`Order #${target.order_number} updated to ${nextStatus}.`);
          void loadOrders();
        },
        rollback: () => {
          setOrders(prevOrders);
        },
        offlineRequest: {
          path: `/store-owner/orders/${target.id}/status`,
          method: 'PUT',
          body: payload,
          dedupeKey: `seller-order-status-${target.id}`,
        },
        onReconcileAfterOffline: () => {
          void loadOrders();
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to update order.',
      });
      if (res.status === 'queued') {
        setConfirmCancelOpen(false);
        setSelectedOrder(null);
      }
    } finally {
      updatingRef.current = false;
      setUpdating(false);
    }
  };

  const handleUpdateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || updatingRef.current) return;
    if (
      selectedOrder.status === 'cancelled' ||
      selectedOrder.status === 'completed'
    ) {
      showToast('Completed or cancelled orders cannot be modified.');
      return;
    }
    if (nextStatus === 'cancelled') {
      setConfirmCancelOpen(true);
      return;
    }
    await commitOrderUpdate();
  };

  const handleSendReceiptToCustomer = async (receiptImageFile: File) => {
    if (!selectedOrder) return;
    let uploadedReceiptUrl: string | null = null;
    try {
      uploadedReceiptUrl = await customerApi.uploadChatImage(
        receiptImageFile,
        'standard',
      );
      const ticket = await storeOwnerApi.startConversation({
        order_id: selectedOrder.id,
      });
      const orderItems = selectedOrder.items || [];
      const firstItem = orderItems[0];
      const totalQty = orderItems.reduce((sum, item) => sum + item.quantity, 0);
      await storeOwnerApi.replyTicket(
        ticket.id,
        `Order receipt for #${selectedOrder.order_number}`,
        [uploadedReceiptUrl],
        {
          context_card: {
            kind: 'order',
            order_id: selectedOrder.id,
            order_number: selectedOrder.order_number,
            order_status: selectedOrder.status,
            total_amount: Number(selectedOrder.total_amount || 0),
            item_count: totalQty || firstItem?.quantity || 1,
            product_name:
              firstItem?.product_name || `Order #${selectedOrder.order_number}`,
            quantity: firstItem?.quantity ?? null,
            unit_price:
              firstItem?.unit_price != null
                ? Number(firstItem.unit_price)
                : null,
            store_name: storeProfile?.name || user?.store?.name || null,
          },
        },
      );
      showToast('Receipt sent to customer in chat.');
      setReceiptOpen(false);
      setSelectedOrder(null);
      navigate(`/seller/messages?chat=${ticket.id}`);
    } catch (err) {
      if (uploadedReceiptUrl) {
        storeOwnerApi.cleanupMedia({ urls: [uploadedReceiptUrl] });
      }
      showToast(
        err instanceof ApiError
          ? err.message
          : 'Unable to send receipt to customer.',
      );
    }
  };

  const handleExport = () => {
    exportRowsToCsv(
      `kova-orders-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Order #',
        'Customer',
        'Phone',
        'Items',
        'Total USD',
        'Payment Status',
        'Fulfillment',
        'Carrier',
        'Tracking #',
        'Date',
      ],
      orders.map((o) => [
        o.order_number,
        o.customer_name,
        o.customer_phone || '',
        o.items?.length ?? 0,
        Number(o.total_amount).toFixed(2),
        o.payment_status,
        o.status,
        o.shipping_carrier || '',
        o.tracking_number || '',
        formatShortDate(o.created_at),
      ]),
    );
    showToast('Orders CSV exported.');
  };

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <SelectDropdown
              ariaLabel="Filter orders by status"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val as OrderStatusTab);
                setPage(1);
              }}
              className={TOOLBAR_SELECT_CLASS}
              options={[
                { value: '', label: `All orders (${counts.all})` },
                { value: 'pending', label: `Pending (${counts.pending})` },
                { value: 'processing', label: `Processing (${counts.processing})` },
                { value: 'shipped', label: `Shipped (${counts.shipped})` },
                { value: 'delivered', label: `Delivered (${counts.delivered})` },
                { value: 'completed', label: `Completed (${counts.completed})` },
                { value: 'cancelled', label: `Cancelled (${counts.cancelled})` },
              ]}
            />

            <div className="kova-seller-search-box flex items-center gap-2 bg-white border border-[#ececec] focus-within:border-[#ff6e20] rounded-[10px] px-3 h-[34px] flex-1 sm:flex-none sm:w-[230px] min-w-0 transition-colors">
              <FigmaIcon
                name="search"
                className="w-3.5 h-3.5 text-[#979797] shrink-0"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search order # or buyer..."
                className="flex-1 bg-transparent text-[12.5px] text-black placeholder:text-[#979797] outline-none min-w-0"
              />
            </div>
          </div>
        }
        right={
          <SellerToolbarButton onClick={handleExport}>
            <FigmaIcon name="download" className="w-3.5 h-3.5" />
            <span>Export</span>
          </SellerToolbarButton>
        }
      />

      <SkeletonReveal
        loading={loading}
        skeleton={
          <div className="flex flex-col gap-2.5">
            <SellerStatsStripSkeleton count={4} />
            <SellerTableSkeleton rows={6} />
          </div>
        }
      >
        <div className="flex flex-col gap-2.5">
          <SellerStatsStrip
            items={[
              {
                label: 'Total Orders',
                value: String(counts.all),
                sub: 'All recorded orders',
                badge:
                  counts.cancelled > 0
                    ? `${counts.cancelled} cancelled`
                    : 'Active',
                badgeTone: 'neutral',
              },
              {
                label: 'Pending',
                value: String(counts.pending),
                sub: 'Awaiting seller confirmation',
                badge: counts.pending > 0 ? 'Action needed' : 'Clear',
                badgeTone: counts.pending > 0 ? 'orange' : 'green',
              },
              {
                label: 'Processing / Shipped',
                value: String(counts.processing + counts.shipped),
                sub: `${counts.processing} packing · ${counts.shipped} in transit`,
                badge:
                  counts.processing + counts.shipped > 0
                    ? 'In progress'
                    : 'Idle',
                badgeTone:
                  counts.processing + counts.shipped > 0 ? 'blue' : 'neutral',
              },
              {
                label: 'Completed',
                value: String(counts.delivered + counts.completed),
                sub: 'Delivered & completed',
                badge: 'Fulfilled',
                badgeTone: 'green',
              },
            ]}
          />

          {paged.length === 0 ? (
            <SellerCard className="py-12 text-center">
              <p className="text-[13.5px] text-[#767676]">
                No orders match this filter.
              </p>
            </SellerCard>
          ) : (
            <SellerTableFrame>
              <table>
                <thead>
                  <tr>
                    <th>Order #</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th>Items</th>
                    <th>Total</th>
                    <th>Payment</th>
                    <th>Fulfillment</th>
                    <th>Delivery</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.map((ord) => (
                    <tr
                      key={ord.id}
                      onClick={() => openOrderDrawer(ord)}
                      className="cursor-pointer"
                    >
                      <td className="font-mono text-[12px] font-medium text-black whitespace-nowrap">
                        #{ord.order_number}
                      </td>
                      <td>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <SellerCustomerAvatar
                            name={ord.customer_name}
                            avatar={
                              ord.customer_avatar ??
                              ord.user?.avatar ??
                              ord.customer?.avatar ??
                              ord.parent?.user?.avatar
                            }
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-black leading-snug truncate max-w-[165px]">
                              {ord.customer_name}
                            </p>
                            <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5 truncate max-w-[165px]">
                              {ord.shipping_address?.province ||
                                ord.customer_phone}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="text-[#8a8a8a] whitespace-nowrap">
                        {formatShortDate(ord.created_at)}
                      </td>
                      <td className="text-[#555555] whitespace-nowrap">
                        <TableBadgePill
                          label={`${ord.items?.length ?? 0} item${
                            (ord.items?.length ?? 0) === 1 ? '' : 's'
                          }`}
                          tone="neutral"
                          className="!normal-case"
                        />
                      </td>
                      <td className="whitespace-nowrap">
                        <p className="font-semibold text-[#ff6e20] tabular-nums">
                          ${Number(ord.total_amount).toFixed(2)}
                        </p>
                      </td>
                      <td>
                        <SellerStatusBadge label={ord.payment_status} />
                      </td>
                      <td>
                        <SellerStatusBadge label={ord.status} />
                      </td>
                      <td className="text-[#555555]">
                        {ord.shipping_carrier ||
                          ord.shipping_method_name ||
                          'Standard'}
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openOrderDrawer(ord);
                          }}
                          className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline cursor-pointer rounded-[8px] px-2 py-1"
                        >
                          {ord.status === 'pending'
                            ? 'Review'
                            : ord.status === 'processing'
                              ? 'Ship'
                              : 'Details'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </SellerTableFrame>
          )}
        </div>
      </SkeletonReveal>

      <SellerPagination
        page={safePage}
        lastPage={effectiveLastPage}
        total={effectiveTotal}
        perPage={perPage}
        perPageOptions={PER_PAGE_OPTIONS}
        onPerPageChange={(next) => {
          setPerPage(next);
          setPage(1);
        }}
        itemLabel="orders"
        onPageChange={setPage}
      />

      <SlideOverDrawer
        open={Boolean(selectedOrder)}
        onClose={closeOrderDrawer}
        title={selectedOrder ? `Order #${selectedOrder.order_number}` : ''}
        subtitle={
          selectedOrder
            ? `Placed ${formatShortDate(selectedOrder.created_at)} · ${selectedOrder.payment_method || 'KHQR'} · ${selectedOrder.items?.length ?? 0} items`
            : undefined
        }
        widthClass="max-w-[640px]"
        footer={
          <>
            <SellerToolbarButton onClick={() => setReceiptOpen(true)}>
              <Receipt
                className="w-3.5 h-3.5"
                strokeWidth={ICON_STROKE_WIDTH}
              />
              <span>Generate receipt</span>
            </SellerToolbarButton>
            {selectedOrder &&
              selectedOrder.status !== 'cancelled' &&
              selectedOrder.status !== 'completed' && (
                <SellerPrimaryButton
                  type="submit"
                  form="seller-order-fulfillment-form"
                  disabled={updating}
                >
                  {updating ? 'Updating...' : 'Update order status'}
                </SellerPrimaryButton>
              )}
          </>
        }
      >
        {selectedOrder && (
          <div className="flex flex-col gap-4">
            <OrderStatusStepper
              status={selectedOrder.status}
              paymentStatus={selectedOrder.payment_status}
              paymentMethod={selectedOrder.payment_method}
              compact
            />

            <SellerCard padding="md" className="flex flex-col gap-3">
              <h3 className="text-[13.5px] font-semibold text-black">
                Ordered products
              </h3>
              {selectedOrder.items && selectedOrder.items.length > 0 ? (
                <div className="divide-y divide-[#f1f1f1] text-[12.5px]">
                  {selectedOrder.items.map((it) => (
                    <div
                      key={it.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-black truncate">
                          {it.product_name}
                        </p>
                        {it.attributes_snapshot &&
                          Object.keys(it.attributes_snapshot).length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-0.5">
                              {Object.entries(it.attributes_snapshot).map(
                                ([attrKey, attrVal]) => (
                                  <span
                                    key={attrKey}
                                    className="inline-flex items-center px-2 py-[1px] rounded-full bg-[#f7f7f7] border border-[#ececec] text-[10.5px] text-[#555555]"
                                  >
                                    {attrKey}: {attrVal}
                                  </span>
                                ),
                              )}
                            </div>
                          )}
                        <p className="text-[11px] text-[#8a8a8a] mt-0.5">
                          Qty {it.quantity} × $
                          {Number(it.unit_price).toFixed(2)}
                          {it.product_sku ? ` · ${it.product_sku}` : ''}
                        </p>
                      </div>
                      <span className="font-bold text-[#ff6e20] shrink-0 tabular-nums">
                        ${Number(it.total).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[12.5px] text-[#767676]">
                  No line items loaded.
                </p>
              )}
            </SellerCard>

            <SellerCard
              padding="sm"
              className="flex flex-col gap-2 text-[12.5px]"
            >
              <h3 className="text-[13.5px] font-semibold text-black pb-0.5">
                Payment breakdown
              </h3>
              <div className="flex justify-between text-[#555555]">
                <span>Subtotal</span>
                <span className="font-semibold text-black tabular-nums">
                  ${Number(selectedOrder.subtotal_amount).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-[#555555]">
                <span>Shipping fee</span>
                <span className="font-semibold text-black tabular-nums">
                  ${Number(selectedOrder.shipping_amount).toFixed(2)}
                </span>
              </div>
              {Number(selectedOrder.discount_amount) > 0 && (
                <div className="flex justify-between text-[#e5322d]">
                  <span>Voucher discount</span>
                  <span className="tabular-nums">
                    -${Number(selectedOrder.discount_amount).toFixed(2)}
                  </span>
                </div>
              )}
              <div className="mt-1.5 bg-[#e7f6e7] px-3.5 py-2.5 flex items-center justify-between rounded-[10px]">
                <span className="font-semibold text-[#029500]">
                  Customer paid total
                </span>
                <span className="font-bold text-[#029500] tabular-nums">
                  ${Number(selectedOrder.total_amount).toFixed(2)}
                </span>
              </div>
            </SellerCard>

            <SellerCard
              padding="md"
              className="flex flex-col gap-1.5 text-[12.5px]"
            >
              <h3 className="text-[13.5px] font-semibold text-black pb-0.5">
                Customer &amp; shipping address
              </h3>
              <div className="flex items-center gap-2.5">
                <SellerCustomerAvatar
                  size="md"
                  name={selectedOrder.customer_name}
                  avatar={
                    selectedOrder.customer_avatar ??
                    selectedOrder.user?.avatar ??
                    selectedOrder.customer?.avatar ??
                    selectedOrder.parent?.user?.avatar
                  }
                />
                <div className="min-w-0">
                  <p className="font-semibold text-black truncate">
                    {selectedOrder.customer_name}
                  </p>
                  <p className="text-[#767676] truncate">
                    {[
                      selectedOrder.customer_phone,
                      selectedOrder.customer_email,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>
              {selectedOrder.shipping_address && (
                <p className="text-[#555555] pt-1">
                  {[
                    selectedOrder.shipping_address.address_line_1,
                    selectedOrder.shipping_address.commune,
                    selectedOrder.shipping_address.district,
                    selectedOrder.shipping_address.province,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              )}
            </SellerCard>

            {selectedOrder.status === 'cancelled' ||
            selectedOrder.status === 'completed' ? (
              <div className="border border-[#ececec] bg-[#f7f7f7] rounded-[14px] p-4 text-[13px] text-[#555555]">
                This order is{' '}
                <strong className="text-black capitalize">
                  {selectedOrder.status}
                </strong>{' '}
                and can no longer change fulfillment status.
              </div>
            ) : (
              <form
                id="seller-order-fulfillment-form"
                onSubmit={handleUpdateOrder}
                className="kova-seller-card border border-[#ececec] bg-white rounded-[14px] p-4 sm:p-5 flex flex-col gap-3.5"
              >
                <h3 className="text-[13.5px] font-semibold text-black">
                  Update fulfillment &amp; tracking
                </h3>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-black">
                    Next status
                  </span>
                  <SelectDropdown
                    value={nextStatus}
                    onChange={(val) =>
                      setNextStatus(
                        val as
                          | 'processing'
                          | 'shipped'
                          | 'delivered'
                          | 'completed'
                          | 'cancelled',
                      )
                    }
                    className={FIELD_INPUT_CLASS}
                    options={[
                      { value: 'processing', label: 'Processing (Confirmed)' },
                      { value: 'shipped', label: 'Shipped (Handed to courier)' },
                      { value: 'delivered', label: 'Delivered' },
                      { value: 'completed', label: 'Completed' },
                      { value: 'cancelled', label: 'Cancelled' },
                    ]}
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-black">
                      Courier / Carrier
                    </span>
                    <input
                      type="text"
                      value={carrier}
                      onChange={(e) => setCarrier(e.target.value)}
                      placeholder="J&T Express, Virak Buntham..."
                      className={FIELD_INPUT_CLASS}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-black">
                      Tracking number
                    </span>
                    <input
                      type="text"
                      value={tracking}
                      onChange={(e) => setTracking(e.target.value)}
                      placeholder="e.g. JT-KH-88412"
                      className={`${FIELD_INPUT_CLASS} font-mono`}
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-black">
                    Internal fulfillment note
                  </span>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional packing or rider note..."
                    className={FIELD_INPUT_CLASS}
                  />
                </label>
              </form>
            )}
          </div>
        )}
      </SlideOverDrawer>

      <DashboardModal
        open={confirmCancelOpen}
        onClose={() => setConfirmCancelOpen(false)}
        title={
          selectedOrder
            ? `Cancel order #${selectedOrder.order_number}?`
            : 'Cancel order?'
        }
        subtitle="Cancelling an order is irreversible and notifies the customer."
        widthClass="max-w-[440px]"
        footer={
          <div className="flex items-center justify-end">
            <button
              type="button"
              disabled={updating}
              onClick={() => void commitOrderUpdate()}
              className="bg-[#e5322d] hover:bg-[#c8231e] disabled:opacity-60 text-white text-[12.5px] font-semibold px-4 h-[34px] rounded-[10px] cursor-pointer"
            >
              {updating ? 'Cancelling...' : 'Confirm cancel'}
            </button>
          </div>
        }
      >
        <p className="text-[13.5px] text-[#555555] leading-relaxed">
          Please confirm you want to cancel order{' '}
          <strong className="text-black">#{selectedOrder?.order_number}</strong>
          . This action cannot be undone from Seller Center.
        </p>
      </DashboardModal>

      <PosOrderReceiptModal
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        order={selectedOrder}
        store={storeProfile}
        operatorName={user?.name}
        khrRate={khrRate}
        carrierOverride={carrier}
        trackingOverride={tracking}
        viewerRole="seller"
        onSendToChat={handleSendReceiptToCustomer}
      />
    </div>
  );
}

function useSellerShippingMethods() {
  const { showToast } = useStore();
  const { confirmDelete } = useConfirmDelete();
  const [methods, setMethods] = useState<SellerShippingMethod[]>([]);
  const [orders, setOrders] = useState<SellerOrderItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<SellerShippingMethod | null>(null);
  const [name, setName] = useState('');
  const [calcType, setCalcType] = useState<
    'fixed' | 'weight_based' | 'free' | 'distance_based'
  >('fixed');
  const [baseCost, setBaseCost] = useState('1.50');
  const [freeThreshold, setFreeThreshold] = useState('25');
  const [estDays, setEstDays] = useState('1-2 business days');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const loadData = useCallback(async () => {
    try {
      const [mRes, oRes] = await Promise.all([
        storeOwnerApi.getShippingMethods(),
        storeOwnerApi.getOrders({ page: 1 }),
      ]);
      setMethods(mRes);
      setOrders(oRes.data);
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load shipping.',
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const openNewDrawer = () => {
    setEditing(null);
    setName('');
    setCalcType('fixed');
    setBaseCost('1.50');
    setFreeThreshold('25');
    setEstDays('1-2 business days');
    setDrawerOpen(true);
  };

  const openEditDrawer = (m: SellerShippingMethod) => {
    setEditing(m);
    setName(m.name);
    setCalcType(m.calculation_type);
    setBaseCost(String(m.base_cost));
    setFreeThreshold(
      m.free_shipping_threshold ? String(m.free_shipping_threshold) : '',
    );
    setEstDays(m.estimated_delivery_days || '');
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (!name.trim()) {
      showToast('Carrier / method name is required.');
      return;
    }
    let parsedBaseCost = 0;
    if (calcType !== 'free') {
      if (baseCost.trim() === '') {
        showToast('Please enter a valid base cost.');
        return;
      }
      parsedBaseCost = Number(baseCost);
      if (!Number.isFinite(parsedBaseCost) || parsedBaseCost < 0) {
        showToast('Base cost must be a valid non-negative number.');
        return;
      }
    }
    let parsedFreeThreshold: number | null = null;
    if (calcType !== 'free' && freeThreshold.trim() !== '') {
      const t = Number(freeThreshold);
      if (!Number.isFinite(t) || t < 0) {
        showToast('Free shipping threshold must be a non-negative number.');
        return;
      }
      parsedFreeThreshold = t;
    }

    const editingTarget = editing;
    const payload = {
      name: name.trim(),
      calculation_type: calcType,
      base_cost: parsedBaseCost,
      free_shipping_threshold: parsedFreeThreshold,
      estimated_delivery_days: estDays.trim() || null,
      is_active: true,
    };
    const prevMethods = methods;
    const optimisticMethod: SellerShippingMethod = {
      id: editingTarget ? editingTarget.id : -Date.now(),
      name: payload.name,
      description: editingTarget?.description ?? null,
      calculation_type: payload.calculation_type,
      base_cost: String(payload.base_cost),
      free_shipping_threshold:
        payload.free_shipping_threshold !== null
          ? String(payload.free_shipping_threshold)
          : null,
      estimated_delivery_days: payload.estimated_delivery_days,
      is_active: true,
    };

    savingRef.current = true;
    setSaving(true);
    try {
      const res = await runOptimisticMutation({
        label: editingTarget
          ? 'Update shipping method'
          : 'Create shipping method',
        applyOptimistic: () => {
          setMethods((prev) =>
            editingTarget
              ? prev.map((m) =>
                  m.id === editingTarget.id ? optimisticMethod : m,
                )
              : [optimisticMethod, ...prev],
          );
        },
        commit: () =>
          editingTarget
            ? storeOwnerApi.updateShippingMethod(editingTarget.id, payload)
            : storeOwnerApi.createShippingMethod(payload),
        onSuccess: () => {
          setDrawerOpen(false);
          showToast(
            editingTarget
              ? 'Shipping method updated.'
              : 'Shipping method added.',
          );
          void loadData();
        },
        rollback: () => {
          setMethods(prevMethods);
        },
        offlineRequest: {
          path: editingTarget
            ? `/store-owner/shipping/${editingTarget.id}`
            : '/store-owner/shipping',
          method: editingTarget ? 'PUT' : 'POST',
          body: payload,
          dedupeKey: editingTarget
            ? `seller-ship-${editingTarget.id}`
            : undefined,
        },
        onReconcileAfterOffline: () => {
          void loadData();
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to save shipping.',
      });
      if (res.status === 'queued') {
        setDrawerOpen(false);
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleDelete = (id: number) => {
    const target = methods.find((m) => m.id === id);
    const label = target?.name || 'shipping method';
    confirmDelete({
      title: 'Delete shipping method?',
      description: `"${label}" will be removed from your store checkout options.`,
      itemLabel: label,
      onOptimisticRemove: () => {
        setMethods((prev) => prev.filter((m) => m.id !== id));
      },
      onUndo: () => {
        void loadData();
      },
      onCommit: async () => {
        await storeOwnerApi.deleteShippingMethod(id);
        showToast('Shipping method removed.');
        await loadData();
      },
    });
  };

  return {
    methods,
    orders,
    loading,
    drawerOpen,
    setDrawerOpen,
    editing,
    name,
    setName,
    calcType,
    setCalcType,
    baseCost,
    setBaseCost,
    freeThreshold,
    setFreeThreshold,
    estDays,
    setEstDays,
    saving,
    openNewDrawer,
    openEditDrawer,
    handleSave,
    handleDelete,
  };
}

function SellerShippingPanel({
  shipping,
}: {
  shipping: ReturnType<typeof useSellerShippingMethods>;
}) {
  const {
    methods,
    orders,
    loading,
    drawerOpen,
    setDrawerOpen,
    editing,
    name,
    setName,
    calcType,
    setCalcType,
    baseCost,
    setBaseCost,
    freeThreshold,
    setFreeThreshold,
    estDays,
    setEstDays,
    saving,
    openNewDrawer,
    openEditDrawer,
    handleSave,
    handleDelete,
  } = shipping;

  const pendingShip = orders.filter(
    (o) => o.status === 'pending' || o.status === 'processing',
  ).length;
  const inTransit = orders.filter((o) => o.status === 'shipped').length;
  const delivered = orders.filter(
    (o) => o.status === 'delivered' || o.status === 'completed',
  ).length;
  const activeShipments = orders
    .filter((o) => o.status !== 'cancelled')
    .slice(0, 10);

  return (
    <div className="flex flex-col gap-2.5">
      <SkeletonReveal
        loading={loading}
        skeleton={
          <div className="flex flex-col gap-2.5">
            <SellerStatsStripSkeleton count={4} />
            <SellerTableSkeleton rows={4} />
          </div>
        }
      >
        <div className="flex flex-col gap-2.5">
          <SellerStatsStrip
            items={[
              {
                label: 'Active Methods',
                value: String(methods.filter((m) => m.is_active).length),
                sub: 'Shown at buyer checkout',
                badge: 'Configured',
                badgeTone: 'green',
              },
              {
                label: 'Pending Dispatch',
                value: String(pendingShip),
                sub: 'Orders waiting to ship',
                badge: pendingShip > 0 ? 'Today' : 'Clear',
                badgeTone: pendingShip > 0 ? 'orange' : 'green',
              },
              {
                label: 'In Transit',
                value: String(inTransit),
                sub: 'Phnom Penh & provinces',
                badge: inTransit > 0 ? 'Active' : undefined,
                badgeTone: 'blue',
              },
              {
                label: 'Delivered',
                value: String(delivered),
                sub: 'Completed deliveries',
                badge: 'Completed',
                badgeTone: 'neutral',
              },
            ]}
          />

          <div className="flex flex-col gap-2.5">
            <div>
              <h2 className="text-[14.5px] font-semibold text-black">
                Configured delivery methods
              </h2>
              <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                Active Cambodia shipping options available to buyers at checkout
              </p>
            </div>

            {methods.length === 0 ? (
              <SellerCard className="py-10 text-center flex flex-col items-center gap-3">
                <p className="text-[13.5px] text-[#767676]">
                  No shipping methods configured yet.
                </p>
                <SellerPrimaryButton onClick={openNewDrawer}>
                  <FigmaIcon name="plus" className="w-3.5 h-3.5" />
                  <span>Add Method</span>
                </SellerPrimaryButton>
              </SellerCard>
            ) : (
              <SellerTableFrame>
                <table>
                  <thead>
                    <tr>
                      <th>Carrier / Method</th>
                      <th>Calculation</th>
                      <th>Base Cost</th>
                      <th>Free Over</th>
                      <th>Est. Delivery</th>
                      <th>Status</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {methods.map((m) => (
                      <tr key={m.id}>
                        <td className="font-semibold text-black">{m.name}</td>
                        <td>
                          <TableBadgePill
                            label={m.calculation_type.replace('_', ' ')}
                            tone="neutral"
                          />
                        </td>
                        <td className="font-semibold text-[#ff6e20] tabular-nums whitespace-nowrap">
                          {m.calculation_type === 'free'
                            ? 'Free'
                            : `$${Number(m.base_cost).toFixed(2)}`}
                        </td>
                        <td className="text-[#555555] tabular-nums whitespace-nowrap">
                          {m.free_shipping_threshold
                            ? `$${Number(m.free_shipping_threshold).toFixed(0)}`
                            : '—'}
                        </td>
                        <td className="text-[#767676]">
                          {m.estimated_delivery_days || 'Standard delivery'}
                        </td>
                        <td>
                          <SellerStatusBadge
                            label={m.is_active ? 'Active' : 'Paused'}
                          />
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditDrawer(m)}
                              title="Edit shipping method"
                              aria-label={`Edit ${m.name}`}
                              className="w-7 h-7 rounded-[8px] bg-[#ffefe6] hover:bg-[#ff6e20] border border-[#ffd8c2] hover:border-[#ff6e20] text-[#ff6e20] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            >
                              <FigmaIcon
                                name="edit-2"
                                className="w-3.5 h-3.5"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(m.id)}
                              title="Delete shipping method"
                              aria-label={`Delete ${m.name}`}
                              className="w-7 h-7 rounded-[8px] bg-red-500/15 hover:bg-red-500 border border-red-300 hover:border-red-500 text-red-600 hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            >
                              <FigmaIcon name="trash" className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </SellerTableFrame>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-semibold text-black">
                Active shipments
              </h2>
              <Link
                to="/seller/orders"
                className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline"
              >
                Manage orders
              </Link>
            </div>

            {activeShipments.length === 0 ? (
              <SellerCard className="py-10 text-center">
                <p className="text-[13px] text-[#767676]">
                  No active shipments yet. Dispatched orders will appear here.
                </p>
              </SellerCard>
            ) : (
              <SellerTableFrame>
                <table>
                  <thead>
                    <tr>
                      <th>Tracking #</th>
                      <th>Order #</th>
                      <th>Recipient</th>
                      <th>Provider</th>
                      <th>Status</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeShipments.map((ord) => (
                      <tr key={ord.id}>
                        <td className="font-mono text-[12px] font-medium text-black">
                          {ord.tracking_number || 'Pending label'}
                        </td>
                        <td className="text-[#555555]">#{ord.order_number}</td>
                        <td>
                          <p className="font-medium text-black leading-snug">
                            {ord.customer_name}
                          </p>
                          <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5">
                            {ord.shipping_address?.province ||
                              ord.customer_phone}
                          </p>
                        </td>
                        <td className="text-[#555555]">
                          {ord.shipping_carrier ||
                            ord.shipping_method_name ||
                            '—'}
                        </td>
                        <td>
                          <SellerStatusBadge label={ord.status} />
                        </td>
                        <td className="text-right">
                          <Link
                            to={`/seller/orders?search=${encodeURIComponent(ord.order_number)}`}
                            className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline"
                          >
                            Update
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </SellerTableFrame>
            )}
          </div>
        </div>
      </SkeletonReveal>

      <SlideOverDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={
          editing ? `Edit shipping · ${editing.name}` : 'Add shipping method'
        }
        subtitle="Set delivery cost and free-shipping threshold for Cambodia buyers."
        footer={
          <SellerPrimaryButton
            type="submit"
            form="seller-shipping-form"
            disabled={saving}
          >
            {saving ? 'Saving...' : editing ? 'Save method' : 'Create method'}
          </SellerPrimaryButton>
        }
      >
        <form
          id="seller-shipping-form"
          onSubmit={handleSave}
          className="flex flex-col gap-4"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Carrier / Method name
            </span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. J&T Express Cambodia"
              className={FIELD_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Rate calculation
            </span>
            <SelectDropdown
              value={calcType}
              onChange={(val) =>
                setCalcType(
                  val as
                    | 'fixed'
                    | 'weight_based'
                    | 'free'
                    | 'distance_based',
                )
              }
              className={FIELD_INPUT_CLASS}
              options={[
                { value: 'fixed', label: 'Fixed rate' },
                { value: 'free', label: 'Free delivery' },
                { value: 'weight_based', label: 'Weight based' },
                { value: 'distance_based', label: 'Distance based' },
              ]}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-black">
                Base cost (USD)
              </span>
              <input
                type="number"
                step="0.01"
                min={0}
                disabled={calcType === 'free'}
                value={calcType === 'free' ? '0' : baseCost}
                onChange={(e) => setBaseCost(e.target.value)}
                className={`${FIELD_INPUT_CLASS} disabled:bg-[#f7f7f7]`}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-black">
                Free over (USD)
              </span>
              <input
                type="number"
                step="0.01"
                min={0}
                disabled={calcType === 'free'}
                value={calcType === 'free' ? '' : freeThreshold}
                onChange={(e) => setFreeThreshold(e.target.value)}
                placeholder={calcType === 'free' ? 'Always free' : 'Optional'}
                className={`${FIELD_INPUT_CLASS} disabled:bg-[#f7f7f7]`}
              />
            </label>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Estimated delivery time
            </span>
            <input
              type="text"
              value={estDays}
              onChange={(e) => setEstDays(e.target.value)}
              placeholder="e.g. Same-day Phnom Penh · 1-3 days provinces"
              className={FIELD_INPUT_CLASS}
            />
          </label>
        </form>
      </SlideOverDrawer>
    </div>
  );
}

export function SellerShippingPage() {
  const shipping = useSellerShippingMethods();

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        right={
          <SellerPrimaryButton onClick={shipping.openNewDrawer}>
            <FigmaIcon name="plus" className="w-3.5 h-3.5" />
            <span>Add Method</span>
          </SellerPrimaryButton>
        }
      />
      <SellerShippingPanel shipping={shipping} />
    </div>
  );
}

type PromoFilterTab = 'all' | 'active' | 'percentage' | 'fixed_amount';

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function getTodayStartDateTimeInput(): string {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return toLocalDateTimeInput(now);
}

function getDefaultPromoWindow(): { start: string; end: string } {
  const now = new Date();
  const end = new Date(now);
  end.setDate(end.getDate() + 7);
  end.setHours(23, 59, 0, 0);
  return {
    start: toLocalDateTimeInput(now),
    end: toLocalDateTimeInput(end),
  };
}

function formatPromoDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${formatShortDate(iso)}, ${d.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })}`;
}

export function SellerPromotionsPage() {
  const { showToast, refreshCatalog } = useStore();
  const { confirmDelete } = useConfirmDelete();
  const [promos, setPromos] = useState<SellerPromotionItem[]>([]);
  const [promoPage, setPromoPage] = useState(1);
  const [promoLastPage, setPromoLastPage] = useState(1);
  const [promoTotal, setPromoTotal] = useState(0);
  const [promoPerPage, setPromoPerPage] = useState(10);
  const [tab, setTab] = useState<PromoFilterTab>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState<SellerPromotionItem | null>(
    null,
  );
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [discountType, setDiscountType] = useState<
    'percentage' | 'fixed_amount'
  >('percentage');
  const [discountValue, setDiscountValue] = useState('10');
  const [minOrder, setMinOrder] = useState('20');
  const [usageLimit, setUsageLimit] = useState('');
  const [startDate, setStartDate] = useState(
    () => getDefaultPromoWindow().start,
  );
  const [endDate, setEndDate] = useState(() => getDefaultPromoWindow().end);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [togglingPause, setTogglingPause] = useState(false);
  const togglingRef = useRef(false);
  const promoReqIdRef = useRef(0);

  const todayMinDateTime = getTodayStartDateTimeInput();

  const openCreateDrawer = () => {
    const win = getDefaultPromoWindow();
    setEditingPromo(null);
    setCode('');
    setName('');
    setDiscountType('percentage');
    setDiscountValue('10');
    setMinOrder('20');
    setUsageLimit('');
    setStartDate(win.start);
    setEndDate(win.end);
    setDrawerOpen(true);
  };

  const openEditDrawer = (pr: SellerPromotionItem) => {
    const win = getDefaultPromoWindow();
    const parsedStart = pr.start_date ? new Date(pr.start_date) : null;
    const parsedEnd = pr.end_date ? new Date(pr.end_date) : null;

    setEditingPromo(pr);
    setCode(pr.code);
    setName(pr.name);
    setDiscountType(
      pr.discount_type === 'percentage' ? 'percentage' : 'fixed_amount',
    );
    setDiscountValue(String(pr.discount_value ?? '0'));
    setMinOrder(
      pr.min_order_amount !== null && pr.min_order_amount !== undefined
        ? String(pr.min_order_amount)
        : '',
    );
    setUsageLimit(
      pr.usage_limit !== null && pr.usage_limit !== undefined
        ? String(pr.usage_limit)
        : '',
    );
    setStartDate(
      parsedStart && !Number.isNaN(parsedStart.getTime())
        ? toLocalDateTimeInput(parsedStart)
        : win.start,
    );
    setEndDate(
      parsedEnd && !Number.isNaN(parsedEnd.getTime())
        ? toLocalDateTimeInput(parsedEnd)
        : win.end,
    );
    setDrawerOpen(true);
  };

  const loadPromos = useCallback(async () => {
    const reqId = ++promoReqIdRef.current;
    try {
      const res = await storeOwnerApi.getPromotions(promoPage, promoPerPage);
      if (reqId !== promoReqIdRef.current) return;
      setPromos(res.data);
      setPromoLastPage(res.last_page);
      setPromoTotal(res.total);
    } catch (err) {
      if (reqId !== promoReqIdRef.current) return;
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load promotions.',
      );
    } finally {
      if (reqId === promoReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [showToast, promoPage, promoPerPage]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadPromos();
    });
    return () => {
      active = false;
    };
  }, [loadPromos]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;

    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      showToast('Voucher code is required.');
      return;
    }

    const parsedDiscount = Number(discountValue);
    if (!Number.isFinite(parsedDiscount) || parsedDiscount <= 0) {
      showToast('Discount value must be greater than 0.');
      return;
    }
    if (discountType === 'percentage' && parsedDiscount > 100) {
      showToast('Percentage discount cannot exceed 100%.');
      return;
    }

    let parsedMinOrder: number | null = null;
    if (minOrder.trim() !== '') {
      const m = Number(minOrder);
      if (!Number.isFinite(m) || m < 0) {
        showToast('Minimum spend must be $0.00 or higher.');
        return;
      }
      parsedMinOrder = m;
    }

    let parsedUsageLimit: number | null = null;
    if (usageLimit.trim() !== '') {
      const u = Number(usageLimit);
      if (!Number.isFinite(u) || !Number.isInteger(u) || u < 1) {
        showToast('Usage limit must be a positive whole number.');
        return;
      }
      parsedUsageLimit = u;
    }

    if (!startDate || !endDate) {
      showToast('Please select both start and end date & time.');
      return;
    }

    const startObj = new Date(startDate);
    const endObj = new Date(endDate);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    if (Number.isNaN(startObj.getTime()) || Number.isNaN(endObj.getTime())) {
      showToast('Please enter a valid start and end date & time.');
      return;
    }
    if (!editingPromo && startObj.getTime() < startOfToday.getTime()) {
      showToast('Start date must be today or later.');
      return;
    }
    if (endObj.getTime() <= startObj.getTime()) {
      showToast('End date & time must be after the start date & time.');
      return;
    }

    const editingTarget = editingPromo;
    const payload = {
      code: cleanCode,
      name: name.trim(),
      discount_type: discountType,
      discount_value: parsedDiscount,
      min_order_amount: parsedMinOrder,
      usage_limit: parsedUsageLimit,
      start_date: startObj.toISOString(),
      end_date: endObj.toISOString(),
      ...(editingTarget ? {} : { is_active: true }),
    };
    const prevPromos = promos;
    const optimisticPromo: SellerPromotionItem = {
      id: editingTarget ? editingTarget.id : -Date.now(),
      code: payload.code,
      name: payload.name,
      discount_type: payload.discount_type,
      discount_value: String(payload.discount_value),
      min_order_amount:
        payload.min_order_amount !== null
          ? String(payload.min_order_amount)
          : null,
      usage_limit: payload.usage_limit,
      used_count: editingTarget?.used_count ?? 0,
      start_date: payload.start_date,
      end_date: payload.end_date,
      is_active: editingTarget ? editingTarget.is_active : true,
    };

    const resetAndClose = () => {
      setEditingPromo(null);
      setCode('');
      setName('');
      setUsageLimit('');
      const win = getDefaultPromoWindow();
      setStartDate(win.start);
      setEndDate(win.end);
      setDrawerOpen(false);
    };

    savingRef.current = true;
    setSaving(true);
    try {
      const res = await runOptimisticMutation({
        label: editingTarget ? 'Update promotion' : 'Create promotion',
        applyOptimistic: () => {
          setPromos((prev) =>
            editingTarget
              ? prev.map((pr) =>
                  pr.id === editingTarget.id ? optimisticPromo : pr,
                )
              : [optimisticPromo, ...prev],
          );
        },
        commit: () =>
          editingTarget
            ? storeOwnerApi.updatePromotion(editingTarget.id, payload)
            : storeOwnerApi.createPromotion({ ...payload, is_active: true }),
        onSuccess: () => {
          resetAndClose();
          showToast(
            editingTarget
              ? 'Discount voucher updated.'
              : 'Discount voucher created.',
          );
          void Promise.all([loadPromos(), refreshCatalog()]);
        },
        rollback: () => {
          setPromos(prevPromos);
        },
        offlineRequest: {
          path: editingTarget
            ? `/store-owner/promotions/${editingTarget.id}`
            : '/store-owner/promotions',
          method: editingTarget ? 'PUT' : 'POST',
          body: payload,
          dedupeKey: editingTarget
            ? `seller-promo-${editingTarget.id}`
            : undefined,
        },
        onReconcileAfterOffline: () => {
          void Promise.all([loadPromos(), refreshCatalog()]);
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError
            ? err.message
            : editingTarget
              ? 'Unable to update promotion.'
              : 'Unable to create promotion.',
      });
      if (res.status === 'queued') {
        resetAndClose();
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleToggleActive = async (pr: SellerPromotionItem) => {
    if (togglingRef.current) return;
    togglingRef.current = true;
    setTogglingPause(true);
    const nextActive = !pr.is_active;
    const prevPromos = promos;
    try {
      await runOptimisticMutation({
        label: nextActive ? 'Activate voucher' : 'Pause voucher',
        applyOptimistic: () => {
          setPromos((prev) =>
            prev.map((item) =>
              item.id === pr.id ? { ...item, is_active: nextActive } : item,
            ),
          );
          setEditingPromo((prev) =>
            prev && prev.id === pr.id
              ? { ...prev, is_active: nextActive }
              : prev,
          );
        },
        commit: () =>
          storeOwnerApi.updatePromotion(pr.id, { is_active: nextActive }),
        onSuccess: () => {
          showToast(nextActive ? 'Voucher activated.' : 'Voucher paused.');
          void Promise.all([loadPromos(), refreshCatalog()]);
        },
        rollback: () => {
          setPromos(prevPromos);
          setEditingPromo((prev) =>
            prev && prev.id === pr.id
              ? { ...prev, is_active: pr.is_active }
              : prev,
          );
        },
        offlineRequest: {
          path: `/store-owner/promotions/${pr.id}`,
          method: 'PUT',
          body: { is_active: nextActive },
          dedupeKey: `seller-promo-toggle-${pr.id}`,
        },
        onReconcileAfterOffline: () => {
          void Promise.all([loadPromos(), refreshCatalog()]);
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to update.',
      });
    } finally {
      togglingRef.current = false;
      setTogglingPause(false);
    }
  };

  const handleDelete = (id: number) => {
    const target = promos.find((pr) => pr.id === id);
    const label = target?.code || target?.name || 'discount voucher';
    confirmDelete({
      title: 'Delete discount voucher?',
      description: `Voucher "${label}" will be removed and can no longer be redeemed by buyers.`,
      itemLabel: label,
      onOptimisticRemove: () => {
        setPromos((prev) => prev.filter((pr) => pr.id !== id));
      },
      onUndo: () => {
        void loadPromos();
      },
      onCommit: async () => {
        await storeOwnerApi.deletePromotion(id);
        showToast('Promotion deleted.');
        await Promise.all([loadPromos(), refreshCatalog()]);
      },
    });
  };

  const activeCount = promos.filter((p) => p.is_active).length;
  const percentageCount = promos.filter(
    (p) => p.discount_type === 'percentage',
  ).length;
  const fixedCount = promos.filter(
    (p) => p.discount_type === 'fixed_amount',
  ).length;
  const totalUses = promos.reduce((s, p) => s + (p.used_count ?? 0), 0);
  const queryLower = search.trim().toLowerCase();
  const isLocallyFiltered = tab !== 'all' || queryLower !== '';
  const filtered = promos.filter((p) => {
    if (tab === 'active' && !p.is_active) return false;
    if (
      (tab === 'percentage' || tab === 'fixed_amount') &&
      p.discount_type !== tab
    ) {
      return false;
    }
    if (!queryLower) return true;
    return (
      p.code.toLowerCase().includes(queryLower) ||
      (p.name || '').toLowerCase().includes(queryLower)
    );
  });

  const {
    paged: pagedPromos,
    safePage: safePromoPage,
    lastPage: effectivePromoLastPage,
    total: effectivePromoTotal,
  } = paginateWithFallback(
    filtered,
    promoPage,
    promoPerPage,
    isLocallyFiltered ? filtered.length : promoTotal,
    isLocallyFiltered ? 1 : promoLastPage,
  );

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <SelectDropdown
              ariaLabel="Filter promotions"
              value={tab}
              onChange={(val) => {
                setTab(val as PromoFilterTab);
                setPromoPage(1);
              }}
              className={TOOLBAR_SELECT_CLASS}
              options={[
                { value: 'all', label: `All (${promos.length})` },
                { value: 'active', label: `Active (${activeCount})` },
                { value: 'percentage', label: `Percentage (${percentageCount})` },
                { value: 'fixed_amount', label: `Fixed price (${fixedCount})` },
              ]}
            />

            <div className="kova-seller-search-box flex items-center gap-2 bg-white border border-[#ececec] focus-within:border-[#ff6e20] rounded-[10px] px-3 h-[34px] flex-1 sm:flex-none sm:w-[230px] min-w-0 transition-colors">
              <FigmaIcon
                name="search"
                className="w-3.5 h-3.5 text-[#979797] shrink-0"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPromoPage(1);
                }}
                placeholder="Search code or campaign..."
                className="flex-1 bg-transparent text-[12.5px] text-black placeholder:text-[#979797] outline-none min-w-0"
              />
            </div>
          </div>
        }
        right={
          <SellerPrimaryButton onClick={openCreateDrawer}>
            <FigmaIcon name="plus" className="w-3.5 h-3.5" />
            <span>Create Promotion</span>
          </SellerPrimaryButton>
        }
      />

      <SkeletonReveal
        loading={loading}
        skeleton={
          <div className="flex flex-col gap-2.5">
            <SellerStatsStripSkeleton count={4} />
            <SellerTableSkeleton rows={5} />
          </div>
        }
      >
        <div className="flex flex-col gap-2.5">
          <SellerStatsStrip
            items={[
              {
                label: 'Active Promotions',
                value: String(activeCount),
                sub: `${promoTotal || promos.length} total vouchers`,
                badge: activeCount > 0 ? 'Live' : 'None',
                badgeTone: activeCount > 0 ? 'green' : 'neutral',
              },
              {
                label: 'Total Redemptions',
                value: String(totalUses),
                sub: 'Applied by buyers at checkout',
                badge: 'Claims',
                badgeTone: 'orange',
              },
              {
                label: 'Percentage Vouchers',
                value: String(percentageCount),
                sub: 'Percent-off campaigns',
                badge: 'Percent',
                badgeTone: 'neutral',
              },
              {
                label: 'Fixed Price Vouchers',
                value: String(fixedCount),
                sub: 'Flat USD savings',
                badge: 'Fixed',
                badgeTone: 'neutral',
              },
            ]}
          />

          {pagedPromos.length === 0 ? (
            <SellerCard className="py-12 text-center flex flex-col items-center gap-3">
              <p className="text-[13.5px] text-[#767676]">
                No store vouchers found for this filter.
              </p>
              <SellerPrimaryButton onClick={openCreateDrawer}>
                <FigmaIcon name="plus" className="w-3.5 h-3.5" />
                <span>Create Promotion</span>
              </SellerPrimaryButton>
            </SellerCard>
          ) : (
            <SellerTableFrame>
              <table>
                <thead>
                  <tr>
                    <th>Discount &amp; Code</th>
                    <th>Type</th>
                    <th>Value</th>
                    <th>Schedule</th>
                    <th>Usage</th>
                    <th>Min spend</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedPromos.map((pr) => {
                    const used = pr.used_count ?? 0;
                    const limit = pr.usage_limit;
                    const usagePct =
                      limit && limit > 0
                        ? Math.min(100, Math.round((used / limit) * 100))
                        : Math.min(100, used * 10);
                    return (
                      <tr key={pr.id}>
                        <td>
                          {pr.name?.trim() && (
                            <p className="font-medium text-black leading-snug">
                              {pr.name.trim()}
                            </p>
                          )}
                          <p className="text-[11.5px] font-mono text-[#ff6e20] font-semibold leading-tight mt-0.5">
                            Code: {pr.code}
                          </p>
                        </td>
                        <td>
                          <TableBadgePill
                            label={
                              pr.discount_type === 'percentage'
                                ? 'Percentage'
                                : pr.discount_type === 'fixed_amount'
                                  ? 'Fixed price'
                                  : pr.discount_type.replace('_', ' ')
                            }
                            tone={
                              pr.discount_type === 'percentage'
                                ? 'orange'
                                : pr.discount_type === 'free_shipping'
                                  ? 'green'
                                  : 'neutral'
                            }
                          />
                        </td>
                        <td className="font-semibold text-black whitespace-nowrap tabular-nums">
                          {pr.discount_type === 'percentage'
                            ? `${pr.discount_value}% off`
                            : pr.discount_type === 'fixed_amount'
                              ? `-$${Number(pr.discount_value).toFixed(2)}`
                              : 'Free shipping'}
                        </td>
                        <td className="text-[12px] text-[#555555] whitespace-nowrap">
                          {pr.start_date || pr.end_date ? (
                            <div className="flex flex-col">
                              <span>
                                Start: {formatPromoDateTime(pr.start_date)}
                              </span>
                              <span className="text-[#8a8a8a]">
                                End: {formatPromoDateTime(pr.end_date)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[#8a8a8a]">
                              Always active
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap">
                          <TableMeter
                            percent={usagePct}
                            label={`${used} / ${limit ?? '∞'}`}
                            tone={
                              !pr.is_active
                                ? 'muted'
                                : limit && used >= limit
                                  ? 'red'
                                  : 'default'
                            }
                          />
                        </td>
                        <td className="text-[#8a8a8a] whitespace-nowrap tabular-nums">
                          {pr.min_order_amount
                            ? `$${Number(pr.min_order_amount).toFixed(2)}`
                            : 'No minimum'}
                        </td>
                        <td>
                          <SellerStatusBadge
                            label={pr.is_active ? 'Active' : 'Paused'}
                          />
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditDrawer(pr)}
                              title="Edit promotion"
                              aria-label={`Edit ${pr.code}`}
                              className="w-7 h-7 rounded-[8px] bg-[#ffefe6] hover:bg-[#ff6e20] border border-[#ffd8c2] hover:border-[#ff6e20] text-[#ff6e20] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            >
                              <FigmaIcon
                                name="edit-2"
                                className="w-3.5 h-3.5"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(pr.id)}
                              title="Delete promotion"
                              aria-label={`Delete ${pr.code}`}
                              className="w-7 h-7 rounded-[8px] bg-red-500/15 hover:bg-red-500 border border-red-300 hover:border-red-500 text-red-600 hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            >
                              <FigmaIcon name="trash" className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </SellerTableFrame>
          )}
        </div>
      </SkeletonReveal>

      <SellerPagination
        page={safePromoPage}
        lastPage={effectivePromoLastPage}
        total={effectivePromoTotal}
        perPage={promoPerPage}
        perPageOptions={PER_PAGE_OPTIONS}
        onPerPageChange={(next) => {
          setPromoPerPage(next);
          setPromoPage(1);
        }}
        itemLabel="vouchers"
        onPageChange={setPromoPage}
      />

      <SlideOverDrawer
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setEditingPromo(null);
        }}
        title={
          editingPromo ? 'Edit discount voucher' : 'Create discount voucher'
        }
        subtitle={
          editingPromo
            ? 'Update voucher details, schedule, or pause this campaign.'
            : 'Customers can claim and apply this code in their Kova shopping cart.'
        }
        footer={
          <>
            {editingPromo && (
              <button
                type="button"
                disabled={togglingPause}
                onClick={() => void handleToggleActive(editingPromo)}
                className={`mr-auto border text-[12.5px] font-semibold px-3.5 h-[34px] rounded-[10px] transition-colors disabled:opacity-60 cursor-pointer ${
                  editingPromo.is_active
                    ? 'bg-[#fff7ed] border-[#ff6e20]/30 text-[#ff6e20] hover:bg-[#ffefe6]'
                    : 'bg-[#ecfdf3] border-[#029500]/30 text-[#029500] hover:bg-[#dcfce7]'
                }`}
              >
                {togglingPause
                  ? 'Updating...'
                  : editingPromo.is_active
                    ? 'Pause'
                    : 'Activate'}
              </button>
            )}
            <SellerPrimaryButton
              type="submit"
              form="seller-promo-form"
              disabled={saving}
            >
              {saving
                ? editingPromo
                  ? 'Saving...'
                  : 'Creating...'
                : editingPromo
                  ? 'Save changes'
                  : 'Create voucher'}
            </SellerPrimaryButton>
          </>
        }
      >
        <form
          id="seller-promo-form"
          onSubmit={handleSubmit}
          className="flex flex-col gap-4"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Voucher code
            </span>
            <input
              type="text"
              required
              maxLength={50}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. KOVA10"
              className={`${FIELD_INPUT_CLASS} font-mono uppercase`}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Campaign name (optional)
            </span>
            <input
              type="text"
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Leave empty or e.g. 10% Weekend Audio Drop"
              className={FIELD_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Discount type
            </span>
            <SelectDropdown
              value={discountType}
              onChange={(val) =>
                setDiscountType(val as 'percentage' | 'fixed_amount')
              }
              className={FIELD_INPUT_CLASS}
              options={[
                { value: 'percentage', label: 'Percentage (%)' },
                { value: 'fixed_amount', label: 'Fixed price (USD)' },
              ]}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-black">
                {discountType === 'percentage'
                  ? 'Discount value (%)'
                  : 'Discount value (USD)'}
              </span>
              <input
                type="number"
                required
                step="0.01"
                min={0.01}
                max={discountType === 'percentage' ? 100 : undefined}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className={FIELD_INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-black">
                Min spend (USD)
              </span>
              <input
                type="number"
                step="0.01"
                min={0}
                value={minOrder}
                onChange={(e) => setMinOrder(e.target.value)}
                className={FIELD_INPUT_CLASS}
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-black">
                Start date &amp; time
              </span>
              <input
                type="datetime-local"
                required
                min={editingPromo ? undefined : todayMinDateTime}
                value={startDate}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setStartDate(nextStart);
                  if (endDate && nextStart && endDate <= nextStart) {
                    const adjusted = new Date(nextStart);
                    if (!Number.isNaN(adjusted.getTime())) {
                      adjusted.setHours(adjusted.getHours() + 1);
                      setEndDate(toLocalDateTimeInput(adjusted));
                    }
                  }
                }}
                className={FIELD_INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-black">
                End date &amp; time
              </span>
              <input
                type="datetime-local"
                required
                min={startDate || todayMinDateTime}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={FIELD_INPUT_CLASS}
              />
            </label>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Total usage limit (optional)
            </span>
            <input
              type="number"
              min={1}
              value={usageLimit}
              onChange={(e) => setUsageLimit(e.target.value)}
              placeholder="Leave empty for unlimited"
              className={FIELD_INPUT_CLASS}
            />
          </label>
        </form>
      </SlideOverDrawer>
    </div>
  );
}

export function SellerBakongPage() {
  const { user, showToast } = useStore();
  const [status, setStatus] = useState<SellerBakongStatus | null>(null);
  const [txStats, setTxStats] = useState<{
    total_volume: number;
    successful_count: number;
    pending_count: number;
    failed_count: number;
  } | null>(null);
  const [txs, setTxs] = useState<BakongTxItem[]>([]);
  const [txPage, setTxPage] = useState(1);
  const [txLastPage, setTxLastPage] = useState(1);
  const [txTotal, setTxTotal] = useState(0);
  const [txPerPage, setTxPerPage] = useState(10);
  const [txFilter, setTxFilter] = useState<
    'all' | 'successful' | 'pending' | 'expired'
  >('all');
  const [loading, setLoading] = useState(true);

  const [accountId, setAccountId] = useState('');
  const [merchantName, setMerchantName] = useState(user?.store?.name || '');
  const [merchantCity, setMerchantCity] = useState('Phnom Penh');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [toggling, setToggling] = useState(false);
  const togglingRef = useRef(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const disconnectingRef = useRef(false);
  const [confirmDisconnectOpen, setConfirmDisconnectOpen] = useState(false);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const bakongReqIdRef = useRef(0);

  const loadBakong = useCallback(async () => {
    const reqId = ++bakongReqIdRef.current;
    try {
      const [st, txRes] = await Promise.all([
        storeOwnerApi.getBakongStatus(),
        storeOwnerApi.getBakongTransactions({
          payment_status:
            txFilter === 'successful' || txFilter === 'pending'
              ? txFilter
              : undefined,
          page: txPage,
          per_page: txPerPage,
        }),
      ]);
      if (reqId !== bakongReqIdRef.current) return;
      setStatus(st);
      setTxStats(txRes.stats);
      setTxs(txRes.transactions.data);
      setTxLastPage(txRes.transactions.last_page);
      setTxTotal(txRes.transactions.total);
      if (st.account) {
        setAccountId(st.account.bakong_account_id);
        setMerchantName(st.account.merchant_name);
        setMerchantCity(st.account.merchant_city || 'Phnom Penh');
      }
    } catch (err) {
      if (reqId !== bakongReqIdRef.current) return;
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load Bakong config.',
      );
    } finally {
      if (reqId === bakongReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [showToast, txFilter, txPage, txPerPage]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadBakong();
    });
    return () => {
      active = false;
    };
  }, [loadBakong]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (!accountId.trim() || !merchantName.trim()) {
      showToast('Bakong Account ID and merchant name are required.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const res = await storeOwnerApi.connectBakong({
        bakong_account_id: accountId.trim(),
        merchant_name: merchantName.trim(),
        merchant_city: merchantCity.trim() || 'Phnom Penh',
      });
      showToast(res.message || 'Bakong merchant details saved.');
      await loadBakong();
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Failed to connect Bakong.',
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleHealthCheck = async () => {
    if (checkingHealth) return;
    setCheckingHealth(true);
    try {
      const res = await storeOwnerApi.checkBakongHealth();
      showToast(res.message || 'Bakong connection verified.');
      await loadBakong();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Health check failed.');
    } finally {
      setCheckingHealth(false);
    }
  };

  const handleToggle = async () => {
    if (!status || togglingRef.current) return;
    togglingRef.current = true;
    setToggling(true);
    const prevStatus = status;
    const nextEnabled = !status.is_enabled;
    try {
      await runOptimisticMutation({
        label: nextEnabled ? 'Enable Bakong KHQR' : 'Pause Bakong KHQR',
        applyOptimistic: () => {
          setStatus((prev) =>
            prev ? { ...prev, is_enabled: nextEnabled } : prev,
          );
        },
        commit: () => storeOwnerApi.toggleBakong(nextEnabled),
        onSuccess: () => {
          showToast(
            nextEnabled ? 'Bakong KHQR enabled.' : 'Bakong KHQR paused.',
          );
          void loadBakong();
        },
        rollback: () => {
          setStatus(prevStatus);
        },
        offlineRequest: {
          path: '/store-owner/bakong/toggle',
          method: 'POST',
          body: { enabled: nextEnabled },
          dedupeKey: 'seller-bakong-toggle',
        },
        onReconcileAfterOffline: () => {
          void loadBakong();
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Update failed.',
      });
    } finally {
      togglingRef.current = false;
      setToggling(false);
    }
  };

  const handleDisconnect = async () => {
    if (disconnectingRef.current) return;
    disconnectingRef.current = true;
    setDisconnecting(true);
    try {
      await storeOwnerApi.disconnectBakong();
      setConfirmDisconnectOpen(false);
      showToast('Bakong disconnected.');
      await loadBakong();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Disconnect failed.');
    } finally {
      disconnectingRef.current = false;
      setDisconnecting(false);
    }
  };

  const filteredTxs = txs.filter((t) => {
    if (txFilter === 'all') return true;
    if (txFilter === 'expired') {
      return t.payment_status === 'expired' || t.payment_status === 'failed';
    }
    return t.payment_status === txFilter;
  });

  const isExpiredClientFilter = txFilter === 'expired';
  const {
    paged: pagedTxs,
    safePage: safeTxPage,
    lastPage: effectiveTxLastPage,
    total: effectiveTxTotal,
  } = paginateWithFallback(
    filteredTxs,
    txPage,
    txPerPage,
    isExpiredClientFilter ? filteredTxs.length : txTotal,
    isExpiredClientFilter ? 1 : txLastPage,
  );

  const allTxCount =
    (txStats?.successful_count ?? 0) +
      (txStats?.pending_count ?? 0) +
      (txStats?.failed_count ?? 0) || txs.length;

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <SelectDropdown
              ariaLabel="Filter KHQR transactions"
              value={txFilter}
              onChange={(val) => {
                setTxFilter(
                  val as
                    | 'all'
                    | 'successful'
                    | 'pending'
                    | 'expired',
                );
                setTxPage(1);
              }}
              className={TOOLBAR_SELECT_CLASS}
              options={[
                { value: 'all', label: `All transactions (${allTxCount})` },
                { value: 'successful', label: `Successful (${txStats?.successful_count ?? 0})` },
                { value: 'pending', label: `Pending (${txStats?.pending_count ?? 0})` },
                { value: 'expired', label: `Expired / Failed (${txStats?.failed_count ?? 0})` },
              ]}
            />
          </div>
        }
        right={
          status && (
            <>
              <SellerStatusBadge
                label={status.connection_status}
                tone={status.is_connected ? 'green' : 'amber'}
              />
              {status.is_connected && (
                <SellerToolbarButton
                  disabled={checkingHealth}
                  onClick={() => void handleHealthCheck()}
                >
                  <FigmaIcon name="refresh-cw" className="w-3.5 h-3.5" />
                  <span>{checkingHealth ? 'Checking...' : 'Check health'}</span>
                </SellerToolbarButton>
              )}
            </>
          )
        }
      />

      <SkeletonReveal
        loading={loading}
        skeleton={
          <div className="flex flex-col gap-2.5">
            <SellerStatsStripSkeleton count={4} />
            <SellerTableSkeleton rows={4} />
          </div>
        }
      >
        <div className="flex flex-col gap-2.5">
          {txStats && (
            <SellerStatsStrip
              items={[
                {
                  label: 'KHQR Paid Volume',
                  value: `$${txStats.total_volume.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`,
                  sub: 'Direct Bakong receipts',
                  badge: 'Settled',
                  badgeTone: 'green',
                },
                {
                  label: 'Successful Payments',
                  value: String(txStats.successful_count),
                  sub: 'Verified via NBC Bakong',
                  badge: 'Paid',
                  badgeTone: 'green',
                },
                {
                  label: 'Pending Scans',
                  value: String(txStats.pending_count),
                  sub: 'Awaiting buyer payment',
                  badge: txStats.pending_count > 0 ? 'Waiting' : 'Clear',
                  badgeTone: txStats.pending_count > 0 ? 'orange' : 'neutral',
                },
                {
                  label: 'Expired / Failed',
                  value: String(txStats.failed_count),
                  sub: 'Timed-out QR invoices',
                  badge: txStats.failed_count > 0 ? 'Review' : 'Clean',
                  badgeTone: txStats.failed_count > 0 ? 'red' : 'neutral',
                },
              ]}
            />
          )}

          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)] gap-2.5 items-start">
            <SellerCard padding="md">
              <form onSubmit={handleConnect} className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-semibold text-black">
                      {status?.is_connected
                        ? 'Bakong merchant credentials'
                        : 'Connect Bakong merchant account'}
                    </h2>
                    <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                      Enter your Bakong receiving details. Kova manages the
                      platform Bakong API token centrally.
                    </p>
                  </div>
                  <SellerPrimaryButton type="submit" disabled={saving}>
                    {saving ? 'Saving...' : 'Save configuration'}
                  </SellerPrimaryButton>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="flex flex-col gap-1.5 sm:col-span-2">
                    <span className="text-[12px] font-semibold text-black">
                      Bakong Account ID
                    </span>
                    <input
                      type="text"
                      required
                      value={accountId}
                      onChange={(e) => setAccountId(e.target.value)}
                      placeholder="yourstore@aclb"
                      className={`${FIELD_INPUT_CLASS} font-mono`}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-black">
                      Merchant display name
                    </span>
                    <input
                      type="text"
                      required
                      value={merchantName}
                      onChange={(e) => setMerchantName(e.target.value)}
                      className={FIELD_INPUT_CLASS}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-black">
                      Merchant city
                    </span>
                    <input
                      type="text"
                      value={merchantCity}
                      onChange={(e) => setMerchantCity(e.target.value)}
                      className={FIELD_INPUT_CLASS}
                    />
                  </label>
                </div>
              </form>
            </SellerCard>

            <SellerCard padding="md" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-black">
                  Connection status
                </h2>
                {status && (
                  <SellerStatusBadge
                    label={status.is_enabled ? 'Checkout Active' : 'Disabled'}
                    tone={status.is_enabled ? 'green' : 'neutral'}
                  />
                )}
              </div>

              <dl className="flex flex-col divide-y divide-[#f1f1f1] text-[12.5px]">
                <div className="flex items-center justify-between py-2.5 gap-2">
                  <dt className="text-[#767676]">Bakong ID</dt>
                  <dd className="font-mono font-semibold text-black truncate">
                    {status?.account?.bakong_account_id || 'Not connected'}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5 gap-2">
                  <dt className="text-[#767676]">Merchant</dt>
                  <dd className="font-semibold text-black truncate">
                    {status?.account?.merchant_name || '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5 gap-2">
                  <dt className="text-[#767676]">Platform API token</dt>
                  <dd
                    className={`font-semibold ${
                      status?.platform_token_configured
                        ? 'text-[#029500]'
                        : 'text-[#ff6e20]'
                    }`}
                  >
                    {status?.platform_token_configured
                      ? 'Active (Admin managed)'
                      : 'Pending admin setup'}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5 gap-2">
                  <dt className="text-[#767676]">Last checked</dt>
                  <dd className="text-[#555555]">
                    {status?.account?.last_checked_at
                      ? formatShortDate(status.account.last_checked_at)
                      : '—'}
                  </dd>
                </div>
              </dl>

              {status?.is_connected && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#f1f1f1]">
                  <SellerToolbarButton
                    disabled={toggling || disconnecting}
                    onClick={() => void handleToggle()}
                  >
                    {toggling
                      ? 'Updating...'
                      : status.is_enabled
                        ? 'Pause KHQR'
                        : 'Enable KHQR'}
                  </SellerToolbarButton>
                  <button
                    type="button"
                    disabled={disconnecting || toggling}
                    onClick={() => setConfirmDisconnectOpen(true)}
                    className="bg-[#fdecec] hover:bg-[#fad8d8] disabled:opacity-60 text-[12.5px] font-semibold text-[#e5322d] px-3.5 h-[34px] rounded-[10px] transition-colors cursor-pointer"
                  >
                    {disconnecting ? 'Disconnecting...' : 'Disconnect'}
                  </button>
                </div>
              )}
            </SellerCard>
          </div>

          <div className="flex flex-col gap-2.5">
            <h2 className="text-[14.5px] font-semibold text-black">
              Store KHQR transactions
            </h2>

            {pagedTxs.length === 0 ? (
              <SellerCard className="py-10 text-center">
                <p className="text-[13px] text-[#767676]">
                  No KHQR transactions found for this filter.
                </p>
              </SellerCard>
            ) : (
              <SellerTableFrame>
                <table>
                  <thead>
                    <tr>
                      <th>Bill #</th>
                      <th>Order #</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedTxs.map((t) => (
                      <tr key={t.id}>
                        <td className="font-mono text-[12px] font-medium text-black">
                          {t.bill_number}
                        </td>
                        <td className="text-[#555555]">
                          {t.child_order?.order_number
                            ? `#${t.child_order.order_number}`
                            : '—'}
                        </td>
                        <td className="font-semibold text-[#ff6e20] tabular-nums">
                          {t.currency} {Number(t.amount).toFixed(2)}
                        </td>
                        <td>
                          <SellerStatusBadge
                            label={t.payment_status}
                            tone={
                              t.payment_status === 'successful'
                                ? 'green'
                                : undefined
                            }
                          />
                        </td>
                        <td className="text-[#8a8a8a] whitespace-nowrap">
                          {formatShortDate(t.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </SellerTableFrame>
            )}

            <SellerPagination
              page={safeTxPage}
              lastPage={effectiveTxLastPage}
              total={effectiveTxTotal}
              perPage={txPerPage}
              perPageOptions={PER_PAGE_OPTIONS}
              onPerPageChange={(next) => {
                setTxPerPage(next);
                setTxPage(1);
              }}
              itemLabel="transactions"
              onPageChange={setTxPage}
            />
          </div>
        </div>
      </SkeletonReveal>

      <DashboardModal
        open={confirmDisconnectOpen}
        onClose={() => setConfirmDisconnectOpen(false)}
        title="Disconnect Bakong KHQR?"
        subtitle="Buyers will not be able to pay with Bakong KHQR for your store until you reconnect."
        widthClass="max-w-[440px]"
        footer={
          <div className="flex items-center justify-end">
            <button
              type="button"
              disabled={disconnecting}
              onClick={() => void handleDisconnect()}
              className="bg-[#e5322d] hover:bg-[#c8231e] disabled:opacity-60 text-white text-[12.5px] font-semibold px-4 h-[34px] rounded-[10px] cursor-pointer"
            >
              {disconnecting ? 'Disconnecting...' : 'Disconnect Bakong'}
            </button>
          </div>
        }
      >
        <p className="text-[13.5px] text-[#555555] leading-relaxed">
          Disconnecting{' '}
          <strong className="font-mono text-black">
            {status?.account?.bakong_account_id || 'your Bakong account'}
          </strong>{' '}
          immediately disables KHQR checkout for your store.
        </p>
      </DashboardModal>
    </div>
  );
}

export function SellerPayoutsPage() {
  const { showToast } = useStore();
  const [dash, setDash] = useState<SellerDashboardData | null>(null);
  const [bakong, setBakong] = useState<SellerBakongStatus | null>(null);
  const [payouts, setPayouts] = useState<SellerPayoutItem[]>([]);
  const [payoutPage, setPayoutPage] = useState(1);
  const [payoutLastPage, setPayoutLastPage] = useState(1);
  const [payoutTotal, setPayoutTotal] = useState(0);
  const [payoutPerPage, setPayoutPerPage] = useState(10);
  const [loading, setLoading] = useState(true);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'bakong' | 'bank_transfer'>('bakong');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const payoutReqIdRef = useRef(0);

  const loadPayouts = useCallback(async () => {
    const reqId = ++payoutReqIdRef.current;
    try {
      const [d, p, b] = await Promise.allSettled([
        storeOwnerApi.getDashboard(),
        storeOwnerApi.getPayouts(payoutPage, payoutPerPage),
        storeOwnerApi.getBakongStatus(),
      ]);
      if (reqId !== payoutReqIdRef.current) return;
      if (d.status === 'fulfilled') setDash(d.value);
      if (p.status === 'fulfilled') {
        setPayouts(p.value.data);
        setPayoutLastPage(p.value.last_page);
        setPayoutTotal(p.value.total);
      }
      if (b.status === 'fulfilled') setBakong(b.value);
      if (
        d.status === 'rejected' &&
        p.status === 'rejected' &&
        b.status === 'rejected'
      ) {
        showToast('Unable to load payouts.');
      }
    } catch (err) {
      if (reqId !== payoutReqIdRef.current) return;
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load payouts.',
      );
    } finally {
      if (reqId === payoutReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [showToast, payoutPage, payoutPerPage]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadPayouts();
    });
    return () => {
      active = false;
    };
  }, [loadPayouts]);

  const avail = dash?.financials.available_balance ?? 0;

  const {
    paged: pagedPayouts,
    safePage: safePayoutPage,
    lastPage: effectivePayoutLastPage,
    total: effectivePayoutTotal,
  } = paginateWithFallback(
    payouts,
    payoutPage,
    payoutPerPage,
    payoutTotal,
    payoutLastPage,
  );

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 10) {
      showToast('Minimum withdrawal amount is $10.00.');
      return;
    }
    if (parsedAmount > avail) {
      showToast(
        `Withdrawal amount cannot exceed your available balance ($${avail.toFixed(2)}).`,
      );
      return;
    }
    if (method === 'bakong' && !bakong?.is_connected) {
      showToast(
        'Connect your Bakong account first or choose Cambodia Bank Transfer.',
      );
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await storeOwnerApi.requestPayout({
        amount: parsedAmount,
        payout_method: method,
      });
      setAmount('');
      setDrawerOpen(false);
      showToast(res.message || 'Payout request submitted.');
      await loadPayouts();
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to request payout.',
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        right={
          <SellerPrimaryButton
            onClick={() => {
              setAmount(avail >= 10 ? avail.toFixed(2) : '');
              setDrawerOpen(true);
            }}
          >
            <FigmaIcon name="plus" className="w-3.5 h-3.5" />
            <span>Request Payout</span>
          </SellerPrimaryButton>
        }
      />

      <SkeletonReveal
        loading={loading || !dash}
        skeleton={
          <div className="flex flex-col gap-2.5">
            <SellerStatsStripSkeleton count={4} />
            <SellerTableSkeleton rows={4} />
          </div>
        }
      >
        {() => {
          const activeDash = dash!;
          return (
            <div className="flex flex-col gap-2.5">
              <SellerStatsStrip
                items={[
                  {
                    label: 'Available Balance',
                    value: `$${activeDash.financials.available_balance.toFixed(2)}`,
                    sub: `Net earnings: $${activeDash.financials.net_earnings.toFixed(2)}`,
                    badge: avail >= 10 ? 'Ready' : 'Below min',
                    badgeTone: avail >= 10 ? 'green' : 'neutral',
                  },
                  {
                    label: 'Pending Payouts',
                    value: `$${activeDash.financials.pending_payouts.toFixed(2)}`,
                    sub: 'Processing settlement',
                    badge:
                      activeDash.financials.pending_payouts > 0
                        ? 'In progress'
                        : 'None',
                    badgeTone:
                      activeDash.financials.pending_payouts > 0
                        ? 'orange'
                        : 'neutral',
                  },
                  {
                    label: 'Total Paid Out',
                    value: `$${activeDash.financials.paid_payouts.toFixed(2)}`,
                    sub: `Platform fees: $${activeDash.financials.platform_commission.toFixed(2)}`,
                    badge: 'Settled',
                    badgeTone: 'green',
                  },
                  {
                    label: 'Min Withdrawal',
                    value: '$10.00',
                    sub: 'Bakong or Cambodia bank',
                    badge: 'Policy',
                    badgeTone: 'neutral',
                  },
                ]}
              />

          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)] gap-2.5 items-start">
            <div className="flex flex-col gap-2.5 min-w-0">
              <div>
                <h2 className="text-[14.5px] font-semibold text-black">
                  Payout history
                </h2>
                <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                  On-demand withdrawals &amp; marketplace settlements
                </p>
              </div>

              {pagedPayouts.length === 0 ? (
                <SellerCard className="py-12 text-center">
                  <p className="text-[13px] text-[#767676]">
                    No payout requests submitted yet.
                  </p>
                </SellerCard>
              ) : (
                <SellerTableFrame>
                  <table>
                    <thead>
                      <tr>
                        <th>Payout ID</th>
                        <th>Destination</th>
                        <th>Amount</th>
                        <th>Status</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedPayouts.map((po) => (
                        <tr key={po.id}>
                          <td className="font-mono text-[12px] font-medium text-black">
                            {po.payout_reference}
                          </td>
                          <td>
                            <TableBadgePill
                              label={po.payment_method.replace('_', ' ')}
                              tone="neutral"
                            />
                          </td>
                          <td>
                            <p
                              className={`font-semibold tabular-nums ${
                                po.status === 'paid'
                                  ? 'text-[#029500]'
                                  : 'text-[#ff6e20]'
                              }`}
                            >
                              ${Number(po.amount).toFixed(2)}
                            </p>
                          </td>
                          <td>
                            <SellerStatusBadge label={po.status} />
                          </td>
                          <td className="text-[#8a8a8a] whitespace-nowrap">
                            {formatShortDate(po.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </SellerTableFrame>
              )}

              <SellerPagination
                page={safePayoutPage}
                lastPage={effectivePayoutLastPage}
                total={effectivePayoutTotal}
                perPage={payoutPerPage}
                perPageOptions={PER_PAGE_OPTIONS}
                onPerPageChange={(next) => {
                  setPayoutPerPage(next);
                  setPayoutPage(1);
                }}
                itemLabel="payouts"
                onPageChange={setPayoutPage}
              />
            </div>

            <SellerCard padding="sm" className="flex flex-col gap-3">
              <div>
                <h2 className="text-[15px] font-semibold text-black">
                  Linked payout accounts
                </h2>
                <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                  Instant Bakong &amp; Cambodian bank transfers
                </p>
              </div>

              <div
                className={`rounded-[10px] p-3.5 border flex items-start justify-between gap-2 ${
                  bakong?.is_connected
                    ? 'border-[#ff6e20]/70 bg-[#fff9f5]'
                    : 'border-[#ececec] bg-[#f7f7f7]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-black">
                    Bakong Wallet KHQR
                  </p>
                  <p className="text-[11.5px] font-mono text-[#767676] truncate mt-0.5">
                    {bakong?.account?.bakong_account_id || 'Not connected yet'}
                  </p>
                </div>
                <SellerStatusBadge
                  label={bakong?.is_connected ? 'Primary' : 'Setup'}
                  tone={bakong?.is_connected ? 'amber' : 'neutral'}
                />
              </div>

              <div className="p-3.5 border border-[#ececec] bg-[#f7f7f7] flex items-start justify-between gap-2 rounded-[10px]">
                <div>
                  <p className="text-[13px] font-semibold text-black">
                    Cambodia Bank Transfer
                  </p>
                  <p className="text-[11.5px] text-[#767676] mt-0.5">
                    ABA / ACLEDA / Wing USD settlement
                  </p>
                </div>
                <SellerStatusBadge label="Available" tone="green" />
              </div>
            </SellerCard>
          </div>
            </div>
          );
        }}
      </SkeletonReveal>

      <SlideOverDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Request payout withdrawal"
        subtitle={`Available balance: $${avail.toFixed(2)} (min $10.00)`}
        footer={
          <SellerPrimaryButton
            type="submit"
            form="seller-payout-form"
            disabled={submitting}
          >
            {submitting ? 'Submitting...' : 'Submit withdrawal'}
          </SellerPrimaryButton>
        }
      >
        <form
          id="seller-payout-form"
          onSubmit={handleRequest}
          className="flex flex-col gap-4"
        >
          <div className="bg-[#f7f7f7] border border-[#ececec] p-3 flex items-center justify-between rounded-[10px]">
            <span className="text-[12.5px] text-[#767676]">
              Withdrawable balance
            </span>
            <span className="text-[18px] font-bold text-[#029500] tabular-nums">
              ${avail.toFixed(2)}
            </span>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Withdrawal amount (USD, min $10)
            </span>
            <input
              type="number"
              required
              min={10}
              max={avail >= 10 ? Number(avail.toFixed(2)) : undefined}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={avail >= 10 ? '10.00' : 'Insufficient balance'}
              className={FIELD_INPUT_CLASS}
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Payout destination
            </span>
            <SelectDropdown
              value={method}
              onChange={(val) =>
                setMethod(val as 'bakong' | 'bank_transfer')
              }
              className={FIELD_INPUT_CLASS}
              options={[
                { value: 'bakong', label: 'Bakong Account' },
                { value: 'bank_transfer', label: 'Cambodia Bank Transfer' },
              ]}
            />
          </label>
        </form>
      </SlideOverDrawer>
    </div>
  );
}

export function SellerStorefrontPage() {
  const { showToast, refreshUser, refreshCatalog } = useStore();
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'profile' | 'shipping'>(() =>
    searchParams.get('tab') === 'shipping' ? 'shipping' : 'profile',
  );
  const shipping = useSellerShippingMethods();

  const [profile, setProfile] = useState<SellerStoreProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [province, setProvince] = useState('Phnom Penh');
  const [district, setDistrict] = useState('');
  const [commune, setCommune] = useState('');
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');
  const [description, setDescription] = useState('');
  const [announcements, setAnnouncements] = useState('');
  const [policies, setPolicies] = useState('');
  const [uploading, setUploading] = useState(false);
  const [draggingBanner, setDraggingBanner] = useState(false);
  const [draggingLogo, setDraggingLogo] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const loadProfile = useCallback(async () => {
    try {
      const p = await storeOwnerApi.getProfile();
      setProfile(p);
      setName(p.name || '');
      setPhone(p.phone || '');
      setEmail(p.email || '');
      if (p.province || p.district || p.commune) {
        setProvince(p.province || 'Phnom Penh');
        setDistrict(p.district || '');
        setCommune(p.commune || '');
      } else if (p.address) {
        const parts = p.address
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        setProvince(parts[parts.length - 1] || 'Phnom Penh');
        setDistrict(parts.length >= 2 ? parts[parts.length - 2] : '');
        setCommune(parts.length >= 3 ? parts[parts.length - 3] : '');
      } else {
        setProvince('Phnom Penh');
        setDistrict('');
        setCommune('');
      }
      setGoogleMapsUrl(p.google_maps_url || '');
      setDescription(p.description || '');
      setAnnouncements(p.announcements || '');
      setPolicies(p.policies || '');
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load store profile.',
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadProfile();
    });
    return () => {
      active = false;
    };
  }, [loadProfile]);

  const [savingSection, setSavingSection] = useState<
    'identity' | 'policies' | null
  >(null);
  const savingSectionRef = useRef<'identity' | 'policies' | null>(null);

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSectionRef.current) return;
    if (!name.trim()) {
      showToast('Store name is required.');
      return;
    }
    const rawMaps = googleMapsUrl.trim();
    const safeMaps = rawMaps ? toSafeHttpUrl(rawMaps) : null;
    if (rawMaps && !safeMaps) {
      showToast('Google Maps link must be a valid http:// or https:// URL.');
      return;
    }
    const addressParts = [
      commune.trim(),
      district.trim(),
      province.trim(),
    ].filter(Boolean);
    const payload = {
      name: name.trim(),
      phone: phone.trim() || null,
      email: email.trim() || null,
      province: province.trim() || null,
      district: district.trim() || null,
      commune: commune.trim() || null,
      address: addressParts.length > 0 ? addressParts.join(', ') : null,
      google_maps_url: safeMaps,
      description: description.trim() || null,
    };
    const prevProfile = profile;
    savingSectionRef.current = 'identity';
    setSavingSection('identity');
    try {
      await runOptimisticMutation({
        label: 'Save storefront identity',
        applyOptimistic: () => {
          setProfile((prev) => (prev ? { ...prev, ...payload } : prev));
        },
        commit: () => storeOwnerApi.updateProfile(payload),
        onSuccess: () => {
          showToast('Store identity & address saved.');
          void Promise.all([loadProfile(), refreshUser(), refreshCatalog()]);
        },
        rollback: () => {
          setProfile(prevProfile);
        },
        offlineRequest: {
          path: '/store-owner/profile',
          method: 'PUT',
          body: payload,
          dedupeKey: 'seller-profile-identity',
        },
        onReconcileAfterOffline: () => {
          void Promise.all([loadProfile(), refreshUser(), refreshCatalog()]);
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to save storefront.',
      });
    } finally {
      savingSectionRef.current = null;
      setSavingSection(null);
    }
  };

  const handleSavePolicies = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSectionRef.current) return;
    const payload = {
      announcements: announcements.trim() || null,
      policies: policies.trim() || null,
    };
    const prevProfile = profile;
    savingSectionRef.current = 'policies';
    setSavingSection('policies');
    try {
      await runOptimisticMutation({
        label: 'Save storefront policies',
        applyOptimistic: () => {
          setProfile((prev) => (prev ? { ...prev, ...payload } : prev));
        },
        commit: () => storeOwnerApi.updateProfile(payload),
        onSuccess: () => {
          showToast('Store announcements & policies saved.');
          void Promise.all([loadProfile(), refreshUser(), refreshCatalog()]);
        },
        rollback: () => {
          setProfile(prevProfile);
        },
        offlineRequest: {
          path: '/store-owner/profile',
          method: 'PUT',
          body: payload,
          dedupeKey: 'seller-profile-policies',
        },
        onReconcileAfterOffline: () => {
          void Promise.all([loadProfile(), refreshUser(), refreshCatalog()]);
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to save policies.',
      });
    } finally {
      savingSectionRef.current = null;
      setSavingSection(null);
    }
  };

  const uploadBrandingFile = async (kind: 'logo' | 'banner', file: File) => {
    const err = validateUploadFile(file, 'image');
    if (err) {
      showToast(err);
      return;
    }
    setUploading(true);
    try {
      await storeOwnerApi.updateBranding({ [kind]: file });
      await Promise.all([loadProfile(), refreshUser(), refreshCatalog()]);
      showToast('Image uploaded.');
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : `Failed to upload ${kind}.`,
      );
    } finally {
      setUploading(false);
    }
  };

  const handleBrandingUpload = async (
    kind: 'logo' | 'banner',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadBrandingFile(kind, file);
  };

  return (
    <SkeletonReveal
      loading={loading || !profile}
      skeleton={
        <div className="flex flex-col gap-2.5">
          <SellerStatsStripSkeleton count={4} />
          <SellerTableSkeleton rows={6} />
        </div>
      }
    >
      {() => {
        if (!profile) return null;
        const activeProfile = profile;
        const savedLocParts =
          activeProfile.province ||
          activeProfile.district ||
          activeProfile.commune
            ? {
                province: activeProfile.province || 'Phnom Penh',
                district: activeProfile.district || '',
                commune: activeProfile.commune || '',
              }
            : activeProfile.address
              ? (() => {
                  const parts = activeProfile.address
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean);
                  return {
                    province: parts[parts.length - 1] || 'Phnom Penh',
                    district:
                      parts.length >= 2 ? parts[parts.length - 2] : '',
                    commune: parts.length >= 3 ? parts[parts.length - 3] : '',
                  };
                })()
              : { province: 'Phnom Penh', district: '', commune: '' };

        const isIdentityDirty =
          name.trim() !== (activeProfile.name || '').trim() ||
          description.trim() !== (activeProfile.description || '').trim() ||
          phone.trim() !== (activeProfile.phone || '').trim() ||
          email.trim() !== (activeProfile.email || '').trim() ||
          province.trim() !== savedLocParts.province.trim() ||
          district.trim() !== savedLocParts.district.trim() ||
          commune.trim() !== savedLocParts.commune.trim() ||
          googleMapsUrl.trim() !==
            (activeProfile.google_maps_url || '').trim();

        const isPoliciesDirty =
          announcements.trim() !== (activeProfile.announcements || '').trim() ||
          policies.trim() !== (activeProfile.policies || '').trim();

        return (
          <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <>
            <SellerToolbarButton
              active={activeTab === 'profile'}
              onClick={() => setActiveTab('profile')}
            >
              <FigmaIcon name="user" className="w-3.5 h-3.5" />
              <span>Store Profile</span>
            </SellerToolbarButton>
            <SellerToolbarButton
              active={activeTab === 'shipping'}
              onClick={() => setActiveTab('shipping')}
            >
              <FigmaIcon name="truck" className="w-3.5 h-3.5" />
              <span>Shipping Methods ({shipping.methods.length})</span>
            </SellerToolbarButton>
          </>
        }
        right={
          <>
            <SellerToolbarButton onClick={() => setPreviewOpen(true)}>
              <FigmaIcon name="external-link" className="w-3.5 h-3.5" />
              <span>Preview live store</span>
            </SellerToolbarButton>
            {activeTab === 'shipping' && (
              <SellerPrimaryButton onClick={shipping.openNewDrawer}>
                <FigmaIcon name="plus" className="w-3.5 h-3.5" />
                <span>Add Method</span>
              </SellerPrimaryButton>
            )}
          </>
        }
      />

      {activeTab === 'shipping' ? (
        <SellerShippingPanel shipping={shipping} />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)] gap-2.5 items-start">
          <div className="flex flex-col gap-2.5">
            <SellerCard padding="md">
              <form
                onSubmit={handleSaveIdentity}
                className="flex flex-col gap-4"
              >
                <h2 className="text-[15px] font-semibold text-black">
                  Store identity &amp; URL
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-black">
                      Store name
                    </span>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className={FIELD_INPUT_CLASS}
                    />
                  </label>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-black">
                      Store URL
                    </span>
                    <div className="h-[40px] border border-[#ececec] bg-[#f7f7f7] px-3.5 flex items-center text-[12.5px] text-[#767676] truncate rounded-[10px]">
                      www.kovashops.store/store/{profile.slug}
                    </div>
                  </div>

                  <label className="flex flex-col gap-1.5 sm:col-span-2">
                    <span className="text-[12px] font-semibold text-black">
                      Store description
                    </span>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Tell buyers what you specialize in and your warranty promise..."
                      className={FIELD_TEXTAREA_CLASS}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-black">
                      Support phone
                    </span>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className={FIELD_INPUT_CLASS}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-black">
                      Support email
                    </span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={FIELD_INPUT_CLASS}
                    />
                  </label>

                  <div className="sm:col-span-2 pt-3 border-t border-[#f1f1f1] flex flex-col gap-3">
                    <div>
                      <h3 className="text-[13px] font-semibold text-black">
                        Store pickup address
                      </h3>
                      <p className="text-[11.5px] text-[#8a8a8a] mt-0.5">
                        Select your store location and optionally add a Google
                        Maps link for customers.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <CambodiaLocationSelector
                        province={province}
                        district={district}
                        commune={commune}
                        required={false}
                        onChange={(loc) => {
                          setProvince(loc.province);
                          setDistrict(loc.district);
                          setCommune(loc.commune);
                        }}
                      />

                      <label className="flex flex-col gap-1.5">
                        <span className="text-[12px] font-semibold text-black">
                          Google Maps link (optional)
                        </span>
                        <input
                          type="url"
                          value={googleMapsUrl}
                          onChange={(e) => setGoogleMapsUrl(e.target.value)}
                          placeholder="https://maps.google.com/..."
                          className={FIELD_INPUT_CLASS}
                        />
                      </label>
                    </div>

                    {(() => {
                      const locationPreview = [
                        commune.trim(),
                        district.trim(),
                        province.trim(),
                      ]
                        .filter(Boolean)
                        .join(', ');
                      const safePreviewUrl = toSafeHttpUrl(googleMapsUrl);
                      if (!locationPreview && !safePreviewUrl) return null;
                      return (
                        <div className="bg-[#f7f7f7] border border-[#ececec] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 rounded-[10px]">
                          <div className="flex items-center gap-2 min-w-0 text-[12.5px] text-[#555555]">
                            <FigmaIcon
                              name="map-pin"
                              className="w-4 h-4 text-[#ff6e20] shrink-0"
                            />
                            <span className="truncate">
                              <strong className="text-black">
                                Location preview:
                              </strong>{' '}
                              {locationPreview || 'No area selected yet'}
                            </span>
                          </div>
                          {safePreviewUrl && (
                            <a
                              href={safePreviewUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[12px] font-semibold text-[#ff6e20] hover:underline shrink-0"
                            >
                              Open Google Maps
                            </a>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                <div className="flex items-center justify-end pt-3 border-t border-[#f1f1f1]">
                  {isIdentityDirty ? (
                    <SellerPrimaryButton
                      type="submit"
                      disabled={savingSection === 'identity'}
                    >
                      {savingSection === 'identity' ? 'Saving...' : 'Save'}
                    </SellerPrimaryButton>
                  ) : (
                    <button
                      type="submit"
                      disabled
                      className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold px-3.5 h-[34px] rounded-[10px] bg-[#e7f6e7] text-[#029500] cursor-default"
                    >
                      <FigmaIcon name="check" className="w-3.5 h-3.5" />
                      <span>Saved</span>
                    </button>
                  )}
                </div>
              </form>
            </SellerCard>

            <SellerCard padding="md">
              <form
                onSubmit={handleSavePolicies}
                className="flex flex-col gap-3.5"
              >
                <div>
                  <h2 className="text-[15px] font-semibold text-black">
                    Store announcements &amp; policies
                  </h2>
                  <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                    Displayed on your public storefront and product pages
                  </p>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-black">
                    Storefront announcement banner
                  </span>
                  <input
                    type="text"
                    value={announcements}
                    onChange={(e) => setAnnouncements(e.target.value)}
                    placeholder="e.g. Same-day delivery inside Phnom Penh for orders before 2:00 PM"
                    className={FIELD_INPUT_CLASS}
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-black">
                    Return &amp; warranty policy
                  </span>
                  <textarea
                    rows={3}
                    value={policies}
                    onChange={(e) => setPolicies(e.target.value)}
                    placeholder="7-day hassle-free returns for unopened items. 12-month warranty..."
                    className={FIELD_TEXTAREA_CLASS}
                  />
                </label>

                <div className="flex items-center justify-end pt-3 border-t border-[#f1f1f1]">
                  {isPoliciesDirty ? (
                    <SellerPrimaryButton
                      type="submit"
                      disabled={savingSection === 'policies'}
                    >
                      {savingSection === 'policies' ? 'Saving...' : 'Save'}
                    </SellerPrimaryButton>
                  ) : (
                    <button
                      type="submit"
                      disabled
                      className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold px-3.5 h-[34px] rounded-[10px] bg-[#e7f6e7] text-[#029500] cursor-default"
                    >
                      <FigmaIcon name="check" className="w-3.5 h-3.5" />
                      <span>Saved</span>
                    </button>
                  )}
                </div>
              </form>
            </SellerCard>
          </div>

          <div className="flex flex-col gap-2.5">
            <SellerCard padding="sm" className="flex flex-col gap-3.5">
              <h2 className="text-[15px] font-semibold text-black">
                Logo &amp; banner
              </h2>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'copy';
                  if (!draggingBanner) setDraggingBanner(true);
                }}
                onDragLeave={() => setDraggingBanner(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDraggingBanner(false);
                  if (uploading) return;
                  const file = e.dataTransfer.files?.[0];
                  if (file) void uploadBrandingFile('banner', file);
                }}
                className={`flex flex-col gap-2 rounded-[10px] transition-all ${
                  draggingBanner
                    ? 'ring-2 ring-[#ff6e20] bg-[#ffefe6]/50 p-1.5 -m-1.5'
                    : ''
                }`}
              >
                {profile.banner ? (
                  <div className="relative">
                    <img
                      src={profile.banner}
                      alt="Store cover banner"
                      className="w-full h-[128px] rounded-[10px] object-cover border border-[#ececec]"
                    />
                    {draggingBanner && (
                      <div className="absolute inset-0 rounded-[10px] bg-[#ff6e20]/20 border-2 border-dashed border-[#ff6e20] flex items-center justify-center text-[12px] font-bold text-[#ff6e20] bg-white/80">
                        Drop cover banner here
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="w-full h-[128px] bg-[#f7f7f7] border border-dashed border-[#dcdcdc] flex flex-col items-center justify-center gap-1 text-[#8a8a8a] rounded-[10px]">
                    <FigmaIcon
                      name="upload"
                      className="w-5 h-5 text-[#979797]"
                    />
                    <span className="text-[12px] font-medium">
                      {draggingBanner
                        ? 'Drop cover banner here'
                        : 'Drag & drop or upload cover banner'}
                    </span>
                  </div>
                )}
                <p className="text-[11px] text-[#8a8a8a]">
                  Max 20MB · Drag &amp; drop supported
                </p>
                <label className="kova-seller-toolbar-btn inline-flex items-center justify-center bg-white border border-[#ececec] hover:border-[#ff6e20] text-[12px] font-medium text-black px-3.5 h-[34px] rounded-[10px] cursor-pointer transition-colors w-full">
                  {uploading ? 'Uploading...' : 'Upload cover banner'}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploading}
                    onChange={(e) => void handleBrandingUpload('banner', e)}
                    className="hidden"
                  />
                </label>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'copy';
                  if (!draggingLogo) setDraggingLogo(true);
                }}
                onDragLeave={() => setDraggingLogo(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDraggingLogo(false);
                  if (uploading) return;
                  const file = e.dataTransfer.files?.[0];
                  if (file) void uploadBrandingFile('logo', file);
                }}
                className={`flex items-center gap-3.5 pt-3 border-t border-[#f1f1f1] rounded-[10px] transition-all ${
                  draggingLogo
                    ? 'ring-2 ring-[#ff6e20] bg-[#ffefe6]/60 p-2 -mx-1'
                    : ''
                }`}
              >
                {profile.logo ? (
                  <img
                    src={profile.logo}
                    alt={profile.name}
                    className="w-14 h-14 rounded-[10px] object-cover border border-[#ececec] shrink-0"
                  />
                ) : (
                  <span className="w-14 h-14 rounded-[10px] bg-[#ff6e20] text-white text-[16px] font-bold flex items-center justify-center shrink-0">
                    {profile.name.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <div className="flex flex-col gap-1.5 min-w-0">
                  <p className="text-[12.5px] font-semibold text-black">
                    Store logo
                  </p>
                  <p className="text-[11px] text-[#8a8a8a]">
                    {draggingLogo
                      ? 'Drop logo image here'
                      : 'Drag & drop or click · Max 20MB'}
                  </p>
                  <label className="kova-seller-toolbar-btn inline-flex items-center justify-center bg-white border border-[#ececec] hover:border-[#ff6e20] text-[12px] font-medium text-black px-3 h-[30px] rounded-[8px] cursor-pointer transition-colors w-fit">
                    {uploading ? 'Uploading...' : 'Upload new logo'}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploading}
                      onChange={(e) => void handleBrandingUpload('logo', e)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </SellerCard>

            <SellerCard padding="md" className="flex flex-col gap-3">
              <h2 className="text-[15px] font-semibold text-black">
                Store verification &amp; status
              </h2>
              <dl className="flex flex-col divide-y divide-[#f1f1f1] text-[12.5px]">
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[#767676]">Store status</dt>
                  <dd className="font-semibold text-[#029500] inline-flex items-center gap-1 capitalize">
                    <span>
                      {profile.is_verified ? 'Live & Verified' : profile.status}
                    </span>
                    {profile.is_verified && <VerifiedBadge size="xs" />}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[#767676]">Commission rate</dt>
                  <dd className="font-semibold text-black">
                    {profile.commission_rate !== null &&
                    profile.commission_rate !== undefined
                      ? `${profile.commission_rate}%`
                      : 'Platform default'}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[#767676]">Bakong KHQR</dt>
                  <dd>
                    <SellerStatusBadge
                      label={
                        profile.bakong_account?.connection_status ||
                        'Not configured'
                      }
                    />
                  </dd>
                </div>
              </dl>
            </SellerCard>
          </div>
        </div>
      )}

      <StorefrontPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
        );
      }}
    </SkeletonReveal>
  );
}
