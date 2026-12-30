import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Receipt } from 'lucide-react';
import { FigmaIcon, ICON_STROKE_WIDTH } from '../../components/FigmaIcon';
import {
  DashboardModal,
  TableBadgePill,
} from '../../components/DashboardPrimitives';
import {
  SellerCard,
  SellerPagination,
  SellerStatsStrip,
  SellerStatusBadge,
  SellerTableFrame,
  SellerToolbar,
} from '../../components/SellerUiPrimitives';
import { SelectDropdown } from '../../components/SelectDropdown';
import { useStore } from '../../context/StoreContext';
import { ApiError, customerApi, orderApi } from '../../services/api';
import { formatShortDate } from '../../utils/currency';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { KhqrModal } from '../../components/KhqrModal';
import { OrderStatusStepper } from '../../components/OrderStatusStepper';
import { PosOrderReceiptModal } from '../../components/PosOrderReceiptModal';
import { buildReceiptOrderFromCustomerOrder } from '../../utils/posReceipt';
import { savePendingChatCard } from '../../utils/chatContextCard';
import { useDebouncedValue } from '../../utils/useDebouncedValue';
import type {
  ChatContextCard,
  ChildOrderRecord,
  OrderItemRecord,
  OrderRecord,
  ReviewItem,
} from '../../types/marketplace';

const STATUS_FILTERS = [
  'all',
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'completed',
  'cancelled',
] as const;

const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very good',
  5: 'Excellent',
};

function buildOrderChatCard(
  order: OrderRecord,
  pkg: ChildOrderRecord,
): ChatContextCard {
  const firstItem = pkg.items[0];
  const totalQty = pkg.items.reduce((sum, item) => sum + item.quantity, 0);
  return {
    kind: 'order',
    order_id: order.id,
    order_number: order.order_number,
    order_status: pkg.status || order.status,
    total_amount: pkg.total_amount,
    item_count: totalQty || firstItem?.quantity || 1,
    product_id: firstItem?.product_id ?? null,
    product_name:
      firstItem?.product_name || `Order #${order.order_number}`,
    product_image: firstItem?.image ?? null,
    quantity: firstItem?.quantity ?? null,
    unit_price: firstItem?.unit_price ?? null,
    store_name: pkg.store?.name ?? null,
  };
}

interface ReviewTarget {
  orderItemId: number;
  productId: number;
  productName: string;
  productImage?: string | null;
  storeName?: string | null;
}

function isOrderReviewable(status: string): boolean {
  return status === 'completed' || status === 'delivered';
}

function findItemReview(
  reviews: ReviewItem[],
  item: OrderItemRecord,
): ReviewItem | undefined {
  return reviews.find(
    (r) =>
      (r.order_item_id && r.order_item_id === item.id) ||
      (item.product_id !== null && r.product_id === item.product_id),
  );
}

function ProductReviewModal({
  target,
  onClose,
}: {
  target: ReviewTarget | null;
  onClose: () => void;
}) {
  const { addReview, showToast } = useStore();
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const displayRating = hoverRating ?? rating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    if (comment.trim().length < 5) {
      showToast('Write at least 5 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await addReview({
        product_id: target.productId,
        order_item_id: target.orderItemId,
        rating,
        title: title.trim() || undefined,
        comment: comment.trim(),
      });
      onClose();
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to submit review.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardModal
      open={Boolean(target)}
      onClose={onClose}
      title="Write a review"
      widthClass="max-w-[540px]"
      footer={
        <button
          type="submit"
          form="order-product-review-form"
          disabled={submitting}
          className="h-[36px] bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-60 text-white text-[12.5px] font-semibold px-4 rounded-[10px] transition-colors cursor-pointer"
        >
          {submitting ? 'Submitting...' : 'Submit review'}
        </button>
      }
    >
      {target && (
        <SellerCard padding="md">
          <form
            id="order-product-review-form"
            onSubmit={handleSubmit}
            className="flex flex-col gap-4"
          >
            <div className="bg-[#FAFAFB] p-3 flex items-center gap-3 rounded-[10px]">
              <div className="w-12 h-12 rounded-[10px] overflow-hidden bg-white shrink-0 flex items-center justify-center">
                {target.productImage ? (
                  <img
                    src={target.productImage}
                    alt={target.productName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <FigmaIcon name="package" className="w-5 h-5 text-[#9CA3AF]" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[#111111] truncate">
                  {target.productName}
                </p>
                {target.storeName && (
                  <p className="text-[12px] text-[#71717A] truncate">
                    {target.storeName}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold text-[#111111]">
                  Rating
                </span>
                <span className="text-[12px] font-semibold text-[#ff6e20]">
                  {displayRating}/5 · {RATING_LABELS[displayRating]}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(null)}
                    onClick={() => setRating(star)}
                    aria-label={`Rate ${star} out of 5`}
                    className="p-0.5 transition-transform hover:scale-110 cursor-pointer"
                  >
                    <FigmaIcon
                      name={star <= displayRating ? 'star-filled' : 'star'}
                      className={`w-6 h-6 ${
                        star <= displayRating
                          ? 'text-[#ff6e20]'
                          : 'text-[#D4D4D8]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-[#111111]">
                Title{' '}
                <span className="font-normal text-[#71717A]">(optional)</span>
              </span>
              <input
                type="text"
                maxLength={255}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Short summary..."
                className="h-[40px] border border-[#EAEAEA] focus:border-[#ff6e20] rounded-[10px] px-3.5 text-[13px] text-[#111111] outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-[#111111]">
                Review
              </span>
              <textarea
                required
                minLength={5}
                maxLength={2000}
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Product quality, packaging, delivery..."
                className="border border-[#EAEAEA] focus:border-[#ff6e20] rounded-[10px] px-3.5 py-2.5 text-[13px] text-[#111111] outline-none resize-none"
              />
            </label>
          </form>
        </SellerCard>
      )}
    </DashboardModal>
  );
}

export function MyOrdersPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    orders,
    reviews,
    refreshOrders,
    refreshReviews,
    refreshCart,
    khrRate,
    showToast,
  } = useStore();
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 200);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [selectedOrderNumber, setSelectedOrderNumber] = useState<string | null>(
    () => searchParams.get('order'),
  );
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<{
    order: OrderRecord;
    pkg: ChildOrderRecord;
  } | null>(null);
  const [khqrOrders, setKhqrOrders] = useState<ChildOrderRecord[]>([]);
  const [loadingKhqrOrderId, setLoadingKhqrOrderId] = useState<number | null>(
    null,
  );
  const [activeKhqrOrderId, setActiveKhqrOrderId] = useState<number | null>(
    null,
  );
  const [cancelledKhqrOrderIds, setCancelledKhqrOrderIds] = useState<
    Record<number, boolean>
  >({});

  const selectedOrder = useMemo(
    () =>
      selectedOrderNumber
        ? orders.find(
            (o) =>
              o.order_number === selectedOrderNumber ||
              String(o.id) === selectedOrderNumber,
          ) || null
        : null,
    [orders, selectedOrderNumber],
  );

  const openOrderModal = (orderNumber: string) => {
    setSelectedOrderNumber(orderNumber);
  };

  const closeOrderModal = () => {
    setSelectedOrderNumber(null);
    if (searchParams.has('order')) {
      const next = new URLSearchParams(searchParams);
      next.delete('order');
      setSearchParams(next, { replace: true });
    }
  };

  const handleSendReceiptToSeller = async (receiptImageFile: File) => {
    if (!receiptTarget) return;
    const { order, pkg } = receiptTarget;
    const storeId = pkg.store_id ?? pkg.store?.id ?? null;
    try {
      const receiptUrl = await customerApi.uploadChatImage(
        receiptImageFile,
        'standard',
      );
      const ticket = await customerApi.startConversation({
        store_id: storeId,
        order_id: order.id,
      });
      await customerApi.replyTicket(
        ticket.id,
        `Order receipt for #${order.order_number}`,
        [receiptUrl],
        {
          context_card: buildOrderChatCard(order, pkg),
        },
      );
      showToast('Receipt sent to seller in chat.');
      setReceiptTarget(null);
      closeOrderModal();
      navigate(`/help/tickets?chat=${ticket.id}`);
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? err.message
          : 'Unable to send receipt to seller.',
      );
    }
  };

  const handleResumeKhqr = async (order: OrderRecord) => {
    setLoadingKhqrOrderId(order.id);
    try {
      const shouldRestartTimeout = Boolean(cancelledKhqrOrderIds[order.id]);
      const freshOrder = await orderApi.getOrderKhqr(
        order.id,
        shouldRestartTimeout,
      );
      if (shouldRestartTimeout) {
        setCancelledKhqrOrderIds((prev) => {
          const next = { ...prev };
          delete next[order.id];
          return next;
        });
      }
      const payable = freshOrder.children.filter(
        (c) => c.khqr?.khqr_payload && c.khqr.payment_status !== 'successful',
      );
      if (payable.length > 0) {
        setActiveKhqrOrderId(order.id);
        setKhqrOrders(payable);
      } else {
        showToast('No pending KHQR payment found for this order.');
        void refreshOrders();
      }
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? err.message
          : 'Unable to load Bakong KHQR payment.',
      );
    } finally {
      setLoadingKhqrOrderId(null);
    }
  };

  useEffect(() => {
    void refreshOrders();
    void refreshReviews();
  }, [refreshOrders, refreshReviews]);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (debouncedQuery.trim()) {
        const q = debouncedQuery.trim().toLowerCase();
        const orderQuery = q.replace(/^#/, '');
        return (
          o.order_number.toLowerCase().includes(orderQuery) ||
          `#${o.order_number.toLowerCase()}`.includes(q) ||
          o.children.some((c) => c.store?.name.toLowerCase().includes(q)) ||
          o.children.some((c) =>
            c.items.some((i) => i.product_name.toLowerCase().includes(q)),
          )
        );
      }
      return true;
    });
  }, [orders, statusFilter, debouncedQuery]);

  const lastPage = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, lastPage);
  const pagedOrders = useMemo(
    () => filtered.slice((safePage - 1) * perPage, safePage * perPage),
    [filtered, safePage, perPage],
  );

  const orderStats = useMemo(() => {
    let activeCount = 0;
    let completedCount = 0;
    let totalSpent = 0;
    for (const o of orders) {
      if (o.status === 'delivered' || o.status === 'completed') {
        completedCount += 1;
      } else if (o.status !== 'cancelled' && o.status !== 'refunded') {
        activeCount += 1;
      }
      if (o.status !== 'cancelled' && o.status !== 'refunded') {
        totalSpent += Number(o.total_amount || 0);
      }
    }
    return { activeCount, completedCount, totalSpent };
  }, [orders]);

  return (
    <div className="flex flex-col gap-2.5">
      <SellerStatsStrip
        items={[
          { label: 'Total orders', value: String(orders.length) },
          {
            label: 'In progress',
            value: String(orderStats.activeCount),
            badge: orderStats.activeCount > 0 ? 'Active' : undefined,
            badgeTone: 'orange',
          },
          {
            label: 'Completed',
            value: String(orderStats.completedCount),
          },
          {
            label: 'Total spent',
            value: `$${orderStats.totalSpent.toFixed(2)}`,
          },
        ]}
      />

      <SellerToolbar
        left={
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <SelectDropdown
              ariaLabel="Filter orders by status"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={STATUS_FILTERS.map((f) => ({
                value: f,
                label:
                  f === 'all'
                    ? 'All statuses'
                    : f.charAt(0).toUpperCase() + f.slice(1),
              }))}
              className="kova-seller-select h-[34px] w-full sm:w-auto min-w-[150px] rounded-[10px] border border-[#E6E6E8] bg-white px-3 text-[12.5px] font-medium text-[#111111] outline-none"
            />
          </div>
        }
        right={
          <div className="kova-seller-search-box flex items-center gap-2 h-[34px] w-full sm:w-[240px] rounded-[10px] bg-white border border-[#E6E6E8] focus-within:border-[#FF6E20] px-2.5 transition-colors">
            <FigmaIcon
              name="search"
              className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search order #, store, item..."
              aria-label="Search orders"
              className="flex-1 bg-transparent text-[12.5px] text-[#111111] placeholder:text-[#9CA3AF] outline-none min-w-0"
            />
          </div>
        }
      />

      {filtered.length === 0 ? (
        <SellerCard
          padding="lg"
          className="py-12 text-center flex flex-col items-center gap-2"
        >
          <FigmaIcon name="package" className="w-8 h-8 text-[#9CA3AF]" />
          <p className="text-[14.5px] font-semibold text-[#111111]">
            No orders found
          </p>
        </SellerCard>
      ) : (
        <>
          <SellerTableFrame>
            <table>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Store</th>
                  <th>Date</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {pagedOrders.map((order) => {
                  const pendingKhqr = order.children.filter(
                    (c) =>
                      c.khqr?.khqr_payload &&
                      c.khqr.payment_status !== 'successful',
                  );
                  const unreviewedTargets: ReviewTarget[] =
                    order.children.flatMap((pkg) => {
                      if (
                        !isOrderReviewable(pkg.status) &&
                        !isOrderReviewable(order.status)
                      ) {
                        return [];
                      }
                      return pkg.items
                        .filter(
                          (item) =>
                            item.product_id !== null &&
                            !findItemReview(reviews, item),
                        )
                        .map((item) => ({
                          orderItemId: item.id,
                          productId: item.product_id as number,
                          productName: item.product_name,
                          productImage: item.image,
                          storeName: pkg.store?.name,
                        }));
                    });

                  const totalQty = order.children.reduce(
                    (sum, pkg) =>
                      sum +
                      pkg.items.reduce(
                        (itemSum, item) => itemSum + (item.quantity || 1),
                        0,
                      ),
                    0,
                  );
                  const primaryStore = order.children[0]?.store;
                  const storeNames =
                    order.children
                      .map((c) => c.store?.name || 'Store')
                      .join(' + ') || 'Store';
                  const paymentLabel =
                    order.status === 'pending' &&
                    order.payment_status === 'pending'
                      ? 'pending'
                      : order.payment_status;
                  const statusLabel =
                    order.status === 'pending' &&
                    order.payment_status === 'pending'
                      ? 'awaiting payment'
                      : order.status;

                  return (
                    <tr
                      key={order.id}
                      onClick={() => openOrderModal(order.order_number)}
                      className="cursor-pointer"
                    >
                      <td className="font-mono text-[12px] font-medium text-black whitespace-nowrap">
                        #{order.order_number}
                      </td>
                      <td>
                        <div className="flex items-center gap-2 min-w-0">
                          {primaryStore?.logo ? (
                            <img
                              src={primaryStore.logo}
                              alt={primaryStore.name || 'Store'}
                              className="w-6 h-6 rounded-full object-cover border border-[#ececec] shrink-0"
                            />
                          ) : (
                            <span className="w-6 h-6 rounded-full bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center shrink-0">
                              <FigmaIcon name="home" className="w-3.5 h-3.5" />
                            </span>
                          )}
                          <span className="font-medium text-black truncate max-w-[180px]">
                            {storeNames}
                          </span>
                        </div>
                      </td>
                      <td className="text-[#8a8a8a] whitespace-nowrap">
                        {formatShortDate(order.created_at)}
                      </td>
                      <td className="text-[#555555] whitespace-nowrap">
                        <TableBadgePill
                          label={`${totalQty} item${totalQty === 1 ? '' : 's'}`}
                          tone="neutral"
                          className="!normal-case"
                        />
                      </td>
                      <td className="whitespace-nowrap">
                        <p className="font-semibold text-[#ff6e20] tabular-nums">
                          ${order.total_amount.toFixed(2)}
                        </p>
                      </td>
                      <td className="whitespace-nowrap">
                        <SellerStatusBadge label={paymentLabel} />
                      </td>
                      <td className="whitespace-nowrap">
                        <SellerStatusBadge label={statusLabel} />
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {order.status === 'pending' &&
                            order.payment_status !== 'paid' &&
                            (pendingKhqr.length > 0 ||
                              order.payment_method === 'bakong_khqr') && (
                              <button
                                type="button"
                                disabled={loadingKhqrOrderId === order.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleResumeKhqr(order);
                                }}
                                className="bg-[#E1232E] hover:bg-[#c51b25] disabled:opacity-60 text-white text-[12px] font-semibold px-3 py-1 rounded-full cursor-pointer"
                              >
                                {loadingKhqrOrderId === order.id
                                  ? 'Loading...'
                                  : 'Pay KHQR'}
                              </button>
                            )}
                          {unreviewedTargets.length > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (unreviewedTargets.length === 1) {
                                  setReviewTarget(unreviewedTargets[0]);
                                } else {
                                  openOrderModal(order.order_number);
                                }
                              }}
                              className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12px] font-semibold px-3 py-1 rounded-full transition-colors cursor-pointer"
                            >
                              Review
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openOrderModal(order.order_number);
                            }}
                            className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline cursor-pointer rounded-[8px] px-2 py-1"
                          >
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </SellerTableFrame>

          <SellerPagination
            page={safePage}
            lastPage={lastPage}
            total={filtered.length}
            perPage={perPage}
            perPageOptions={[10, 20, 50]}
            onPerPageChange={(next) => {
              setPerPage(next);
              setPage(1);
            }}
            itemLabel="orders"
            onPageChange={setPage}
          />
        </>
      )}

      <DashboardModal
        open={Boolean(selectedOrder)}
        onClose={closeOrderModal}
        title={selectedOrder ? `Order #${selectedOrder.order_number}` : ''}
        subtitle={
          selectedOrder
            ? `Placed ${formatShortDate(selectedOrder.created_at)} · Status: ${
                selectedOrder.status === 'pending' &&
                selectedOrder.payment_status === 'pending'
                  ? 'Awaiting payment'
                  : selectedOrder.status
              } · Payment: ${selectedOrder.payment_status}`
            : undefined
        }
        widthClass="max-w-[820px]"
        footer={
          selectedOrder &&
          selectedOrder.status === 'pending' &&
          (selectedOrder.payment_status === 'pending' ||
            (selectedOrder.payment_status !== 'paid' &&
              selectedOrder.payment_method === 'bakong_khqr')) ? (
            <>
              {selectedOrder.payment_status === 'pending' && (
                <Link
                  to={`/account/orders/${selectedOrder.id}/cancel`}
                  onClick={closeOrderModal}
                  className="bg-white border border-[#ececec] hover:border-[#e5322d] hover:text-[#e5322d] text-[12.5px] font-semibold text-black px-4 py-2 rounded-full transition-colors"
                >
                  Cancel order
                </Link>
              )}
              {selectedOrder.payment_status !== 'paid' &&
                selectedOrder.payment_method === 'bakong_khqr' && (
                  <button
                    type="button"
                    disabled={loadingKhqrOrderId === selectedOrder.id}
                    onClick={() => {
                      closeOrderModal();
                      void handleResumeKhqr(selectedOrder);
                    }}
                    className="bg-[#E1232E] hover:bg-[#c51b25] disabled:opacity-60 text-white text-[12.5px] font-semibold px-4.5 py-2 rounded-full transition-colors"
                  >
                    {loadingKhqrOrderId === selectedOrder.id
                      ? 'Loading KHQR...'
                      : 'Pay with KHQR'}
                  </button>
                )}
            </>
          ) : undefined
        }
      >
        {selectedOrder && (
          <div className="flex flex-col gap-1.5 md:gap-2.5">
            <OrderStatusStepper
              status={selectedOrder.status}
              paymentStatus={selectedOrder.payment_status}
              paymentMethod={selectedOrder.payment_method}
            />
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_270px] gap-1.5 md:gap-2.5 items-start">
            <div className="flex flex-col gap-1.5 md:gap-2.5">
              {selectedOrder.children.map((pkg, idx) => (
                <div
                  key={pkg.id}
                  className="bg-white border border-[#ececec] p-2.5 flex flex-col gap-3.5 rounded-[24px]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ececec]">
                    {pkg.store ? (
                      <Link
                        to={`/store/${pkg.store.slug}`}
                        onClick={closeOrderModal}
                        className="flex items-center gap-2.5 min-w-0 group"
                      >
                        <span className="w-8 h-8 rounded-full border border-[#ececec] bg-white overflow-hidden shrink-0 flex items-center justify-center">
                          {pkg.store.logo ? (
                            <img
                              src={pkg.store.logo}
                              alt={pkg.store.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FigmaIcon
                              name="home"
                              className="w-4 h-4 text-[#ff6e20]"
                            />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[14px] font-semibold text-black group-hover:text-[#ff6e20] transition-colors flex items-center gap-1.5">
                            <span className="truncate">
                              Package {idx + 1} · {pkg.store.name}
                            </span>
                            {pkg.store.is_verified && <VerifiedBadge size="xs" />}
                          </p>
                          <p className="text-[11.5px] text-[#767676]">
                            {pkg.shipping_method_name || 'Standard shipping'}
                            {pkg.tracking_number
                              ? ` · Tracking ${pkg.tracking_number}`
                              : ''}
                          </p>
                        </div>
                      </Link>
                    ) : (
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-full border border-[#ececec] bg-white overflow-hidden shrink-0 flex items-center justify-center">
                          <FigmaIcon
                            name="home"
                            className="w-4 h-4 text-[#ff6e20]"
                          />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[14px] font-semibold text-black flex items-center gap-1.5">
                            <span className="truncate">
                              Package {idx + 1} · Store
                            </span>
                          </p>
                          <p className="text-[11.5px] text-[#767676]">
                            {pkg.shipping_method_name || 'Standard shipping'}
                            {pkg.tracking_number
                              ? ` · Tracking ${pkg.tracking_number}`
                              : ''}
                          </p>
                        </div>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setReceiptTarget({ order: selectedOrder, pkg })
                        }
                        className="inline-flex items-center gap-1 bg-white hover:bg-[#ffefe6] hover:border-[#ff6e20] hover:text-[#ff6e20] border border-[#ececec] text-[#444444] text-[11.5px] font-semibold px-3 py-1 rounded-full transition-colors"
                      >
                        <Receipt
                          className="w-3.5 h-3.5"
                          strokeWidth={ICON_STROKE_WIDTH}
                        />
                        <span>Generate receipt</span>
                      </button>
                      {pkg.store && (
                        <Link
                          to={`/help/contact?storeId=${pkg.store.id}&storeName=${encodeURIComponent(pkg.store.name)}&storeSlug=${encodeURIComponent(pkg.store.slug)}&orderId=${selectedOrder.id}&orderNumber=${encodeURIComponent(selectedOrder.order_number)}`}
                          onClick={() => {
                            savePendingChatCard(
                              pkg.store!.id,
                              buildOrderChatCard(selectedOrder, pkg),
                            );
                            closeOrderModal();
                          }}
                          title="Contact store"
                          aria-label={`Contact ${pkg.store.name}`}
                          className="inline-flex items-center gap-1.5 bg-[#ffefe6] hover:bg-[#ff6e20] text-[#ff6e20] hover:text-white text-[11.5px] font-semibold px-3 py-1 rounded-full transition-colors shrink-0"
                        >
                          <FigmaIcon name="message-circle" className="w-3.5 h-3.5" />
                          <span>Contact</span>
                        </Link>
                      )}
                    </div>
                  </div>

                  {pkg.items.map((item) => {
                    const canReview =
                      (isOrderReviewable(pkg.status) ||
                        isOrderReviewable(selectedOrder.status)) &&
                      item.product_id !== null;
                    const existingReview = canReview
                      ? findItemReview(reviews, item)
                      : undefined;
                    return (
                      <div key={item.id} className="flex items-center gap-3">
                        <div className="w-[54px] h-[54px] overflow-hidden border border-[#ececec] bg-[#f7f7f7] shrink-0 flex items-center justify-center rounded-[14px]">
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.product_name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FigmaIcon
                              name="package"
                              className="w-5 h-5 text-[#979797]"
                            />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[13.5px] font-medium text-black leading-snug">
                            {item.product_name}
                          </p>
                          {item.attributes_snapshot &&
                            Object.keys(item.attributes_snapshot).length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {Object.entries(item.attributes_snapshot).map(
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
                          <p className="text-[11.5px] text-[#767676] mt-0.5">
                            Qty {item.quantity} · ${item.unit_price.toFixed(2)}{' '}
                            each
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <p className="text-[14px] font-semibold text-[#ff6e20]">
                            ${item.total.toFixed(2)}
                          </p>
                          {canReview &&
                            (existingReview ? (
                              <span className="inline-flex items-center gap-1 bg-[#e7f6e7] text-[#029500] text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
                                ★ {existingReview.rating}/5 · Reviewed
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setReviewTarget({
                                    orderItemId: item.id,
                                    productId: item.product_id as number,
                                    productName: item.product_name,
                                    productImage: item.image,
                                    storeName: pkg.store?.name,
                                  })
                                }
                                className="bg-[#ffefe6] hover:bg-[#ff6e20] text-[#ff6e20] hover:text-white text-[11.5px] font-semibold px-3 py-1 rounded-full transition-colors"
                              >
                                Write review
                              </button>
                            ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>

            <aside className="bg-[#f9f9f9] border border-[#ececec] rounded-[16px] p-4 flex flex-col gap-4">
              <div>
                <h3 className="text-[14px] font-semibold text-black mb-1">
                  Delivery address
                </h3>
                <p className="text-[13px] font-medium text-black">
                  {selectedOrder.shipping_address.full_name}
                </p>
                <p className="text-[12px] text-[#767676] leading-relaxed">
                  {[
                    selectedOrder.shipping_address.address_line_1,
                    selectedOrder.shipping_address.commune,
                    selectedOrder.shipping_address.district,
                    selectedOrder.shipping_address.province,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                <p className="text-[12px] text-[#767676] mt-0.5">
                  {selectedOrder.shipping_address.phone}
                </p>
              </div>

              <div className="border-t border-[#e8e8e8] pt-3.5 flex flex-col gap-2 text-[12.5px]">
                <h3 className="text-[14px] font-semibold text-black mb-0.5">
                  Payment summary
                </h3>
                <div className="flex justify-between">
                  <span className="text-[#767676]">Subtotal</span>
                  <span className="font-medium text-black">
                    ${selectedOrder.subtotal_amount.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#767676]">Shipping</span>
                  <span className="font-medium text-black">
                    ${selectedOrder.shipping_amount.toFixed(2)}
                  </span>
                </div>
                {selectedOrder.discount_amount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[#767676]">Discount</span>
                    <span className="font-medium text-[#029500]">
                      −${selectedOrder.discount_amount.toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-baseline pt-2 border-t border-[#e8e8e8] font-bold text-[14px]">
                  <span>Total</span>
                  <span className="text-[#ff6e20] text-right">
                    ${selectedOrder.total_amount.toFixed(2)}
                  </span>
                </div>
              </div>
            </aside>
            </div>
          </div>
        )}
      </DashboardModal>

      <KhqrModal
        open={khqrOrders.length > 0}
        storeOrders={khqrOrders}
        onCancel={() => {
          if (activeKhqrOrderId !== null) {
            setCancelledKhqrOrderIds((prev) => ({
              ...prev,
              [activeKhqrOrderId]: true,
            }));
          }
          setActiveKhqrOrderId(null);
          setKhqrOrders([]);
          void refreshOrders();
        }}
        onClose={() => {
          setActiveKhqrOrderId(null);
          setKhqrOrders([]);
          void refreshOrders();
        }}
        onTimeout={() => {
          setActiveKhqrOrderId(null);
          setKhqrOrders([]);
          showToast('Payment timed out. Awaiting payment.');
          void refreshOrders();
        }}
        onRetry={async () => {
          if (activeKhqrOrderId === null) {
            throw new Error('Unable to locate this order for retry.');
          }
          const freshOrder = await orderApi.getOrderKhqr(
            activeKhqrOrderId,
            true,
          );
          const payable = freshOrder.children.filter(
            (c) => c.khqr?.khqr_payload && c.khqr.payment_status !== 'successful',
          );
          if (payable.length === 0) {
            throw new Error('No pending KHQR payment found for this order.');
          }
          setCancelledKhqrOrderIds((prev) => {
            const next = { ...prev };
            delete next[activeKhqrOrderId];
            return next;
          });
          setKhqrOrders(payable);
          void refreshOrders();
        }}
        onAllPaid={() => {
          setActiveKhqrOrderId(null);
          setKhqrOrders([]);
          showToast('Payment confirmed.');
          void Promise.all([refreshCart(), refreshOrders()]);
        }}
      />

      <ProductReviewModal
        key={reviewTarget ? `${reviewTarget.orderItemId}-${reviewTarget.productId}` : 'closed'}
        target={reviewTarget}
        onClose={() => setReviewTarget(null)}
      />

      <PosOrderReceiptModal
        open={Boolean(receiptTarget)}
        onClose={() => setReceiptTarget(null)}
        order={
          receiptTarget
            ? buildReceiptOrderFromCustomerOrder(
                receiptTarget.order,
                receiptTarget.pkg,
              )
            : null
        }
        store={
          receiptTarget?.pkg.store
            ? { name: receiptTarget.pkg.store.name }
            : null
        }
        operatorName={receiptTarget?.pkg.store?.name || 'KOVA Store'}
        khrRate={khrRate}
        viewerRole="customer"
        onSendToChat={
          receiptTarget?.pkg.store || receiptTarget?.pkg.store_id
            ? handleSendReceiptToSeller
            : undefined
        }
      />
    </div>
  );
}

export function OrderDetailsPage() {
  const navigate = useNavigate();
  const { orderId } = useParams<{ orderId: string }>();
  const {
    khrRate,
    reviews,
    refreshOrders,
    refreshReviews,
    refreshCart,
    showToast,
  } = useStore();
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [khqrOrders, setKhqrOrders] = useState<ChildOrderRecord[]>([]);
  const [loadingKhqr, setLoadingKhqr] = useState(false);
  const [restartTimeoutOnReopen, setRestartTimeoutOnReopen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<{
    order: OrderRecord;
    pkg: ChildOrderRecord;
  } | null>(null);

  const handleSendReceiptToSeller = async (receiptImageFile: File) => {
    if (!receiptTarget) return;
    const { order: targetOrder, pkg } = receiptTarget;
    const storeId = pkg.store_id ?? pkg.store?.id ?? null;
    try {
      const receiptUrl = await customerApi.uploadChatImage(
        receiptImageFile,
        'standard',
      );
      const ticket = await customerApi.startConversation({
        store_id: storeId,
        order_id: targetOrder.id,
      });
      await customerApi.replyTicket(
        ticket.id,
        `Order receipt for #${targetOrder.order_number}`,
        [receiptUrl],
        {
          context_card: buildOrderChatCard(targetOrder, pkg),
        },
      );
      showToast('Receipt sent to seller in chat.');
      setReceiptTarget(null);
      navigate(`/help/tickets?chat=${ticket.id}`);
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? err.message
          : 'Unable to send receipt to seller.',
      );
    }
  };

  const handleOpenKhqr = async () => {
    if (!order) return;
    setLoadingKhqr(true);
    try {
      const freshOrder = await orderApi.getOrderKhqr(
        order.id,
        restartTimeoutOnReopen,
      );
      if (restartTimeoutOnReopen) setRestartTimeoutOnReopen(false);
      setOrder(freshOrder);
      const payable = freshOrder.children.filter(
        (c) => c.khqr?.khqr_payload && c.khqr.payment_status !== 'successful',
      );
      if (payable.length > 0) {
        setKhqrOrders(payable);
      } else {
        showToast('No pending KHQR payment found for this order.');
      }
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? err.message
          : 'Unable to load Bakong KHQR payment.',
      );
    } finally {
      setLoadingKhqr(false);
    }
  };

  useEffect(() => {
    if (!orderId) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const data = await orderApi.getOrder(orderId);
        if (active) setOrder(data);
      } catch {
        if (active) setOrder(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    void refreshReviews();
    return () => {
      active = false;
    };
  }, [orderId, refreshReviews]);

  if (loading) {
    return (
      <div className="py-10 text-center text-[14px] text-[#767676]">
        Loading order details...
      </div>
    );
  }

  if (!order) {
    return (
      <SellerCard padding="lg" className="w-full min-h-[calc(100dvh-180px)] py-12 text-center flex flex-col items-center justify-center gap-3">
        <p className="text-[15px] font-semibold text-[#111111]">
          Order not found
        </p>
        <Link
          to="/account/orders"
          className="h-[36px] bg-[#ff6e20] text-white text-[12.5px] font-semibold px-4 rounded-[10px] inline-flex items-center"
        >
          Back to orders
        </Link>
      </SellerCard>
    );
  }

  const pendingKhqr = order.children.filter(
    (c) => c.khqr?.khqr_payload && c.khqr.payment_status !== 'successful',
  );

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#71717A]">
            <span className="font-mono font-semibold text-[#111111]">
              #{order.order_number}
            </span>
            <span>·</span>
            <span>{formatShortDate(order.created_at)}</span>
            <SellerStatusBadge
              label={
                order.status === 'pending' && order.payment_status === 'pending'
                  ? 'awaiting payment'
                  : order.status
              }
            />
            <SellerStatusBadge label={order.payment_status} />
          </div>
        }
        right={
          order.status === 'pending' &&
          order.payment_status !== 'paid' &&
          (pendingKhqr.length > 0 ||
            order.payment_method === 'bakong_khqr') ? (
            <button
              type="button"
              disabled={loadingKhqr}
              onClick={() => void handleOpenKhqr()}
              className="h-[34px] bg-[#E1232E] hover:bg-[#c51b25] disabled:opacity-60 text-white text-[12.5px] font-semibold px-4 rounded-[10px] cursor-pointer"
            >
              {loadingKhqr ? 'Loading KHQR...' : 'Pay with KHQR'}
            </button>
          ) : undefined
        }
      />

      <OrderStatusStepper
        status={order.status}
        paymentStatus={order.payment_status}
        paymentMethod={order.payment_method}
      />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-2.5 items-start">
        <div className="flex flex-col gap-2.5">
          {order.children.map((pkg, idx) => (
            <SellerCard
              key={pkg.id}
              padding="md"
              className="flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ececec]">
                {pkg.store ? (
                  <Link
                    to={`/store/${pkg.store.slug}`}
                    className="flex items-center gap-3 group"
                  >
                    <span className="w-9 h-9 rounded-full border border-[#ececec] bg-white overflow-hidden shrink-0 flex items-center justify-center">
                      {pkg.store.logo ? (
                        <img
                          src={pkg.store.logo}
                          alt={pkg.store.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <FigmaIcon name="home" className="w-4 h-4 text-[#ff6e20]" />
                      )}
                    </span>
                    <div>
                      <p className="text-[15px] font-semibold text-black group-hover:text-[#ff6e20] transition-colors flex items-center gap-1.5">
                        <span>
                          Package {idx + 1} · {pkg.store.name}
                        </span>
                        {pkg.store.is_verified && <VerifiedBadge size="xs" />}
                      </p>
                      <p className="text-[12px] text-[#767676]">
                        {pkg.shipping_method_name || 'Standard shipping'}
                        {pkg.tracking_number
                          ? ` · Tracking ${pkg.tracking_number}`
                          : ''}
                      </p>
                    </div>
                  </Link>
                ) : (
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full border border-[#ececec] bg-white overflow-hidden shrink-0 flex items-center justify-center">
                      <FigmaIcon name="home" className="w-4 h-4 text-[#ff6e20]" />
                    </span>
                    <div>
                      <p className="text-[15px] font-semibold text-black flex items-center gap-1.5">
                        <span>Package {idx + 1} · Store</span>
                      </p>
                      <p className="text-[12px] text-[#767676]">
                        {pkg.shipping_method_name || 'Standard shipping'}
                        {pkg.tracking_number
                          ? ` · Tracking ${pkg.tracking_number}`
                          : ''}
                      </p>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setReceiptTarget({ order, pkg })}
                    className="inline-flex items-center gap-1.5 bg-white hover:bg-[#ffefe6] hover:border-[#ff6e20] hover:text-[#ff6e20] border border-[#ececec] text-[#444444] text-[12px] font-semibold px-3.5 py-1 rounded-full transition-colors"
                  >
                    <Receipt
                      className="w-3.5 h-3.5"
                      strokeWidth={ICON_STROKE_WIDTH}
                    />
                    <span>Generate receipt</span>
                  </button>
                  {pkg.store && (
                    <Link
                      to={`/help/contact?storeId=${pkg.store.id}&storeName=${encodeURIComponent(pkg.store.name)}&storeSlug=${encodeURIComponent(pkg.store.slug)}&orderId=${order.id}&orderNumber=${encodeURIComponent(order.order_number)}`}
                      onClick={() => {
                        savePendingChatCard(
                          pkg.store!.id,
                          buildOrderChatCard(order, pkg),
                        );
                      }}
                      title="Contact store"
                      aria-label={`Contact ${pkg.store.name}`}
                      className="inline-flex items-center gap-1.5 bg-[#ffefe6] hover:bg-[#ff6e20] text-[#ff6e20] hover:text-white text-[12px] font-semibold px-3.5 py-1 rounded-full transition-colors shrink-0"
                    >
                      <FigmaIcon name="message-circle" className="w-3.5 h-3.5" />
                      <span>Contact</span>
                    </Link>
                  )}
                </div>
              </div>

              {pkg.items.map((item) => {
                const canReview =
                  (isOrderReviewable(pkg.status) ||
                    isOrderReviewable(order.status)) &&
                  item.product_id !== null;
                const existingReview = canReview
                  ? findItemReview(reviews, item)
                  : undefined;
                return (
                  <div key={item.id} className="flex items-center gap-3.5">
                    <div className="w-[64px] h-[64px] overflow-hidden border border-[#ececec] bg-[#f7f7f7] shrink-0 flex items-center justify-center rounded-[14px]">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.product_name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <FigmaIcon
                          name="package"
                          className="w-6 h-6 text-[#979797]"
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-medium text-black">
                        {item.product_name}
                      </p>
                      {item.attributes_snapshot &&
                        Object.keys(item.attributes_snapshot).length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {Object.entries(item.attributes_snapshot).map(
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
                      <p className="text-[12px] text-[#767676] mt-0.5">
                        Qty {item.quantity} · ${item.unit_price.toFixed(2)} each
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <p className="text-[15px] font-semibold text-[#ff6e20]">
                        ${item.total.toFixed(2)}
                      </p>
                      {canReview &&
                        (existingReview ? (
                          <span className="inline-flex items-center gap-1 bg-[#e7f6e7] text-[#029500] text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
                            ★ {existingReview.rating}/5 · Reviewed
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setReviewTarget({
                                orderItemId: item.id,
                                productId: item.product_id as number,
                                productName: item.product_name,
                                productImage: item.image,
                                storeName: pkg.store?.name,
                              })
                            }
                            className="bg-[#ffefe6] hover:bg-[#ff6e20] text-[#ff6e20] hover:text-white text-[12px] font-semibold px-3.5 py-1 rounded-full transition-colors"
                          >
                            Write review
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </SellerCard>
          ))}
        </div>

        <SellerCard padding="md" className="flex flex-col gap-3">
          <div>
            <h3 className="text-[14.5px] font-semibold text-[#111111] mb-1.5">
              Delivery address
            </h3>
            <p className="text-[13px] font-medium text-[#111111]">
              {order.shipping_address.full_name}
            </p>
            <p className="text-[12.5px] text-[#71717A]">
              {[
                order.shipping_address.address_line_1,
                order.shipping_address.commune,
                order.shipping_address.district,
                order.shipping_address.province,
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
            <p className="text-[12.5px] text-[#71717A]">
              {order.shipping_address.phone}
            </p>
          </div>

          <div className="border-t border-[#EFEFEF] pt-3.5 flex flex-col gap-2 text-[12.5px]">
            <h3 className="text-[14.5px] font-semibold text-[#111111] mb-0.5">
              Payment summary
            </h3>
            <div className="flex justify-between">
              <span className="text-[#71717A]">Subtotal</span>
              <span className="tabular-nums">${order.subtotal_amount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#71717A]">Shipping</span>
              <span className="tabular-nums">${order.shipping_amount.toFixed(2)}</span>
            </div>
            {order.discount_amount > 0 && (
              <div className="flex justify-between">
                <span className="text-[#71717A]">Discount</span>
                <span className="text-[#029500] tabular-nums">
                  −${order.discount_amount.toFixed(2)}
                </span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-[#EFEFEF] font-semibold text-[14.5px]">
              <span>Total</span>
              <span className="text-[#ff6e20] tabular-nums">
                ${order.total_amount.toFixed(2)}
              </span>
            </div>
          </div>

          {order.status === 'pending' && order.payment_status === 'pending' && (
            <Link
              to={`/account/orders/${order.id}/cancel`}
              className="w-full h-[36px] inline-flex items-center justify-center bg-[#fdecec] hover:bg-[#e5322d] text-[#e5322d] hover:text-white text-[12.5px] font-semibold rounded-[10px] transition-colors"
            >
              Cancel order
            </Link>
          )}
        </SellerCard>
      </div>

      <KhqrModal
        open={khqrOrders.length > 0}
        storeOrders={khqrOrders}
        onCancel={() => {
          setRestartTimeoutOnReopen(true);
          setKhqrOrders([]);
          void refreshOrders();
        }}
        onClose={() => {
          setKhqrOrders([]);
          void refreshOrders();
        }}
        onTimeout={() => {
          setRestartTimeoutOnReopen(true);
          setKhqrOrders([]);
          showToast('Payment timed out. Awaiting payment.');
          void refreshOrders();
          if (orderId) {
            void orderApi
              .getOrder(orderId)
              .then((fresh) => setOrder(fresh))
              .catch(() => {
                showToast('Unable to refresh order status right now.');
              });
          }
        }}
        onRetry={async () => {
          if (!order) {
            throw new Error('Unable to locate this order for retry.');
          }
          const freshOrder = await orderApi.getOrderKhqr(order.id, true);
          const payable = freshOrder.children.filter(
            (c) => c.khqr?.khqr_payload && c.khqr.payment_status !== 'successful',
          );
          if (payable.length === 0) {
            throw new Error('No pending KHQR payment found for this order.');
          }
          setRestartTimeoutOnReopen(false);
          setOrder(freshOrder);
          setKhqrOrders(payable);
          void refreshOrders();
        }}
        onAllPaid={() => {
          setRestartTimeoutOnReopen(false);
          setKhqrOrders([]);
          showToast('Payment confirmed.');
          void Promise.all([refreshCart(), refreshOrders()]);
          if (orderId) {
            void orderApi
              .getOrder(orderId)
              .then((fresh) => setOrder(fresh))
              .catch(() => {
                showToast('Unable to refresh order status right now.');
              });
          }
        }}
      />

      <ProductReviewModal
        key={
          reviewTarget
            ? `${reviewTarget.orderItemId}-${reviewTarget.productId}`
            : 'closed'
        }
        target={reviewTarget}
        onClose={() => setReviewTarget(null)}
      />

      <PosOrderReceiptModal
        open={Boolean(receiptTarget)}
        onClose={() => setReceiptTarget(null)}
        order={
          receiptTarget
            ? buildReceiptOrderFromCustomerOrder(
                receiptTarget.order,
                receiptTarget.pkg,
              )
            : null
        }
        store={
          receiptTarget?.pkg.store
            ? { name: receiptTarget.pkg.store.name }
            : null
        }
        operatorName={receiptTarget?.pkg.store?.name || 'KOVA Store'}
        khrRate={khrRate}
        viewerRole="customer"
        onSendToChat={
          receiptTarget?.pkg.store || receiptTarget?.pkg.store_id
            ? handleSendReceiptToSeller
            : undefined
        }
      />
    </div>
  );
}

export function CancelOrderPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { cancelOrder, showToast } = useStore();
  const navigate = useNavigate();

  const [reason, setReason] = useState('Changed my mind');
  const [submitting, setSubmitting] = useState(false);

  const handleCancel = async () => {
    const id = Number(orderId);
    if (!id) return;
    setSubmitting(true);
    try {
      await cancelOrder(id, reason);
      navigate('/account/orders');
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to cancel order.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[560px] flex flex-col gap-2.5">
      <SellerCard padding="md" className="flex flex-col gap-3.5">
        <h2 className="text-[15px] font-semibold text-[#111111]">
          Cancellation reason
        </h2>

        <div className="flex flex-col gap-2">
          {[
            'Changed my mind',
            'Need to update delivery address',
            'Ordered wrong variant or quantity',
            'Found a better price',
          ].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setReason(r)}
              className={`text-left px-3.5 py-2.5 rounded-[10px] text-[13px] transition-colors cursor-pointer border ${
                reason === r
                  ? 'bg-[#ffefe6] border-[#ff6e20] text-[#ff6e20] font-semibold'
                  : 'bg-[#FAFAFB] border-transparent text-[#111111] hover:bg-[#EFEFF1] font-medium'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#EFEFEF]">
          <Link
            to="/account/orders"
            className="kova-seller-toolbar-btn h-[36px] rounded-[10px] border border-[#E6E6E8] bg-white px-4 text-[12.5px] font-medium text-[#27272A] inline-flex items-center"
          >
            Keep order
          </Link>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleCancel()}
            className="h-[36px] bg-[#e5322d] hover:bg-[#c82520] disabled:opacity-60 text-white text-[12.5px] font-semibold px-4 rounded-[10px] cursor-pointer transition-colors"
          >
            {submitting ? 'Cancelling...' : 'Cancel order'}
          </button>
        </div>
      </SellerCard>
    </div>
  );
}
