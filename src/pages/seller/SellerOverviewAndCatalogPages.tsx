import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import { useConfirmDelete } from '../../context/ConfirmDeleteContext';
import { ApiError } from '../../services/api';
import {
  storeOwnerApi,
  type DashboardDateRangeParams,
  type InventoryMovementItem,
  type SellerDashboardData,
  type SellerProductItem,
} from '../../services/dashboardApi';
import { formatShortDate } from '../../utils/currency';
import { exportRowsToCsv } from '../../utils/csv';
import { validateUploadFile } from '../../utils/mediaUpload';
import { runOptimisticMutation } from '../../utils/optimisticSync';
import { useDebouncedValue } from '../../utils/useDebouncedValue';
import {
  DashboardModal,
  ProgressBreakdownCard,
  TableCheckbox,
  type BreakdownBarItem,
} from '../../components/DashboardPrimitives';
import {
  SellerCard,
  SellerCustomerAvatar,
  SellerFloatingBar,
  SellerPagination,
  SellerPrimaryButton,
  SellerRevenueBarChart,
  SellerStatsStrip,
  SellerStatusBadge,
  SellerTableFrame,
  SellerToolbar,
  SellerToolbarButton,
  type SellerRevenueBarPoint,
  type SellerStatItem,
  type SellerStatusBadgeTone,
} from '../../components/SellerUiPrimitives';
import { FigmaIcon } from '../../components/FigmaIcon';
import { ToggleSwitch } from '../../components/ToggleSwitch';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import {
  SellerOverviewSkeleton,
  SellerStatsStripSkeleton,
  SellerTableSkeleton,
} from '../../components/Skeleton';
import { SkeletonReveal } from '../../components/TransitionPrimitives';
import { SelectDropdown } from '../../components/SelectDropdown';
import {
  SellerVariantBuilder,
  type SellerVariantAttributeDraft,
  type SellerVariantRowDraft,
} from '../../components/seller/SellerVariantBuilder';
import {
  SellerSpecsEditor,
  type SpecRowDraft,
} from '../../components/seller/SellerSpecsEditor';
import {
  buildVariantKey,
  generateClientSku,
  getColorSwatchHex,
  isColorAttributeName,
  resolveCategoryPreset,
} from '../../data/productPresets';

function getSellerProductPriceInfo(p: SellerProductItem) {
  const regular = Number(p.regular_price || 0);
  const discount =
    p.discount_price !== null &&
    p.discount_price !== undefined &&
    Number(p.discount_price) > 0 &&
    Number(p.discount_price) < regular
      ? Number(p.discount_price)
      : null;
  const effective = discount ?? regular;
  const activeVariants = Array.isArray(p.variants)
    ? p.variants.filter((v) => v.is_active !== false)
    : [];
  const variantPrices = activeVariants
    .map((v) => Number(v.price))
    .filter((n) => Number.isFinite(n) && n > 0);
  const minPrice = variantPrices.length > 0 ? Math.min(...variantPrices) : effective;
  const maxPrice = variantPrices.length > 0 ? Math.max(...variantPrices) : effective;
  const hasRange = activeVariants.length > 1 && maxPrice > minPrice + 0.001;
  const discountPct =
    discount && regular > 0
      ? Math.min(99, Math.max(1, Math.round(((regular - discount) / regular) * 100)))
      : 0;

  return {
    regular,
    discount,
    effective: activeVariants.length > 0 ? minPrice : effective,
    minPrice,
    maxPrice,
    hasRange,
    activeVariantCount: activeVariants.length,
    discountPct,
  };
}

type SellerRange = '7d' | '30d' | '90d' | 'all' | 'custom';

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDefaultCustomRange(): { start: string; end: string } {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 13);
  return { start: toLocalIsoDate(start), end: toLocalIsoDate(end) };
}

function getNinetyDayWindow(): { start: string; end: string } {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 89);
  return { start: toLocalIsoDate(start), end: toLocalIsoDate(end) };
}

function formatCompactRangeLabel(startIso: string, endIso: string): string {
  if (!startIso || !endIso) return 'Custom';
  const fmt = (iso: string) => {
    const dt = new Date(`${iso}T00:00:00`);
    return Number.isNaN(dt.getTime())
      ? iso
      : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };
  return startIso === endIso
    ? fmt(startIso)
    : `${fmt(startIso)} – ${fmt(endIso)}`;
}

async function fetchAllSellerProducts(): Promise<SellerProductItem[]> {
  const first = await storeOwnerApi.getProducts({ page: 1, per_page: 100 });
  if (first.last_page <= 1) return first.data;
  const pages: Promise<{ data: SellerProductItem[] }>[] = [];
  for (let p = 2; p <= first.last_page; p++) {
    pages.push(storeOwnerApi.getProducts({ page: p, per_page: 100 }));
  }
  const rest = await Promise.all(pages);
  return [first.data, ...rest.map((r) => r.data)].flat();
}

function getProductStockBadge(p: SellerProductItem): {
  label: string;
  tone: SellerStatusBadgeTone;
} {
  if (p.status === 'archived') {
    return { label: 'Archived', tone: 'neutral' };
  }
  if (p.status === 'draft') {
    return { label: 'Draft', tone: 'amber' };
  }
  if (p.stock_quantity === 0) {
    return { label: 'Out of Stock', tone: 'red' };
  }
  if (p.stock_quantity <= (p.low_stock_threshold ?? 5)) {
    return { label: 'Restock', tone: 'amber' };
  }
  return { label: 'In Stock', tone: 'indigo' };
}

export function SellerOverviewPage() {
  const navigate = useNavigate();
  const { user, showToast } = useStore();
  const defaultCustom = useMemo(() => getDefaultCustomRange(), []);
  const [range, setRange] = useState<SellerRange>('30d');
  const [customStart, setCustomStart] = useState(defaultCustom.start);
  const [customEnd, setCustomEnd] = useState(defaultCustom.end);
  const [appliedCustom, setAppliedCustom] = useState(defaultCustom);
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [customDateError, setCustomDateError] = useState<string | null>(null);
  const [data, setData] = useState<SellerDashboardData | null>(null);
  const [products, setProducts] = useState<SellerProductItem[]>([]);
  const [productsLoadFailed, setProductsLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const dashReqIdRef = useRef(0);

  useEffect(() => {
    let active = true;
    storeOwnerApi
      .getProducts({ per_page: 100 })
      .then((res) => {
        if (active) {
          setProducts(res.data);
          setProductsLoadFailed(false);
        }
      })
      .catch(() => {
        if (active) setProductsLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadDashboard = useCallback(async () => {
    const reqId = ++dashReqIdRef.current;
    setRefreshing(true);
    try {
      let params: DashboardDateRangeParams;
      if (range === '90d') {
        const win = getNinetyDayWindow();
        params = {
          range: 'custom',
          start_date: win.start,
          end_date: win.end,
        };
      } else if (range === 'custom') {
        params = {
          range: 'custom',
          start_date: appliedCustom.start,
          end_date: appliedCustom.end,
        };
      } else {
        params = { range };
      }
      const dash = await storeOwnerApi.getDashboard(params);
      if (reqId !== dashReqIdRef.current) return;
      setData(dash);
    } catch (err) {
      if (reqId !== dashReqIdRef.current) return;
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load store metrics.',
      );
    } finally {
      if (reqId === dashReqIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [range, appliedCustom.start, appliedCustom.end, showToast]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadDashboard();
    });
    return () => {
      active = false;
    };
  }, [loadDashboard]);

  const handleSelectPreset = (next: Exclude<SellerRange, 'custom'>) => {
    setRange(next);
    setShowCustomPicker(false);
  };

  const handleToggleCustom = () => {
    if (range === 'custom') {
      setShowCustomPicker((prev) => !prev);
      return;
    }
    setCustomStart(appliedCustom.start);
    setCustomEnd(appliedCustom.end);
    setShowCustomPicker(true);
  };

  const handleApplyCustom = () => {
    if (!customStart || !customEnd) {
      const msg = 'Please select both a start date and an end date.';
      setCustomDateError(msg);
      showToast(msg);
      return;
    }
    if (customEnd < customStart) {
      const msg = 'End date must be on or after the start date.';
      setCustomDateError(msg);
      showToast(msg);
      return;
    }
    setCustomDateError(null);
    setAppliedCustom({ start: customStart, end: customEnd });
    setRange('custom');
    setShowCustomPicker(false);
  };

  const trendPoints: SellerRevenueBarPoint[] = useMemo(() => {
    if (!data?.trend || data.trend.length === 0) return [];
    return data.trend.map((pt) => ({
      label: pt.label,
      primary: Number(pt.primary) || 0,
      secondary: Number(pt.secondary) || 0,
    }));
  }, [data]);

  const categoryBreakdown: BreakdownBarItem[] = useMemo(() => {
    const rows = data?.category_breakdown ?? [];
    if (rows.length === 0) {
      return [
        {
          label: 'No category sales in this period',
          rightText: '0 units',
          percent: 0,
          color: 'neutral',
        },
      ];
    }
    const colors: BreakdownBarItem['color'][] = [
      'orange',
      'green',
      'orange',
      'neutral',
    ];
    return rows.map((row, i) => ({
      label: row.category_name,
      rightText: `${row.units_sold} sold · $${Number(row.revenue).toFixed(2)} (${row.percent}%)`,
      percent: row.percent,
      color: colors[i] ?? 'neutral',
    }));
  }, [data]);

  const lowStockProducts = useMemo(
    () =>
      products
        .filter((p) => p.stock_quantity <= (p.low_stock_threshold ?? 5))
        .slice(0, 4),
    [products],
  );

  const todayIso = toLocalIsoDate(new Date());

  return (
    <SkeletonReveal
      loading={loading || !data}
      skeleton={<SellerOverviewSkeleton />}
    >
      {() => {
        if (!data) return null;
        const activeData = data;
        const f = activeData.financials;
        const o = activeData.orders;
        const inv = activeData.inventory;
        const activePeriodLabel =
          range === '90d'
            ? 'Last 90 days'
            : activeData.range?.label ||
              (range === '7d'
                ? 'Last 7 days'
                : range === '30d'
                  ? 'Last 30 days'
                  : range === 'custom'
                    ? formatCompactRangeLabel(
                        appliedCustom.start,
                        appliedCustom.end,
                      )
                    : 'All time');

        const avgOrder = o.total > 0 ? f.gross_sales / o.total : 0;
        const publishedCount =
          inv.published_products ??
          products.filter((p) => p.status === 'published').length;
        const outOfStockCount =
          inv.out_of_stock_count ??
          products.filter((p) => p.stock_quantity === 0).length;
        const lifetimeWithdrawable =
          f.lifetime_available_balance ?? f.available_balance;

        const statItems: SellerStatItem[] = [
          {
            label: 'Revenue',
            value: `$${f.gross_sales.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      sub: `Net $${f.net_earnings.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      badge: activePeriodLabel,
      badgeTone: 'green',
      tooltip: `Gross order revenue after $${f.platform_commission.toFixed(2)} platform fee`,
    },
    {
      label: 'Orders',
      value: String(o.total),
      sub: `${o.completed} delivered · ${o.processing} processing`,
      badge: o.pending > 0 ? `${o.pending} pending` : 'Up to date',
      badgeTone: o.pending > 0 ? 'orange' : 'green',
      tooltip: `Orders recorded for ${user?.store?.name || 'your store'}`,
    },
    {
      label: 'Products',
      value: String(inv.total_products),
      sub: `${publishedCount} published · ${outOfStockCount} out of stock`,
      badge:
        inv.low_stock_count > 0
          ? `${inv.low_stock_count} low stock`
          : 'Healthy',
      badgeTone: inv.low_stock_count > 0 ? 'red' : 'green',
      tooltip: 'Total SKUs in your store catalog',
    },
    {
      label: 'Avg Order Value',
      value: `$${avgOrder.toFixed(2)}`,
      sub: `Available $${lifetimeWithdrawable.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      badge:
        f.pending_payouts > 0
          ? `$${f.pending_payouts.toFixed(2)} pending`
          : 'USD / order',
      badgeTone: f.pending_payouts > 0 ? 'orange' : 'neutral',
      tooltip: 'Average gross revenue per order in selected range',
    },
  ];

  const recentOrders = data.recent_orders ?? [];
  const topProducts = data.top_products ?? [];

  const rangeSwitcher = (
    <div
      role="group"
      aria-label="Dashboard date range"
      className="inline-flex flex-wrap items-center gap-1.5"
    >
      {(
        [
          { id: '7d', label: '7d', aria: 'Last 7 days' },
          { id: '30d', label: '30d', aria: 'Last 30 days' },
          { id: '90d', label: '90d', aria: 'Last 90 days' },
          { id: 'all', label: 'All', aria: 'All time' },
        ] as {
          id: Exclude<SellerRange, 'custom'>;
          label: string;
          aria: string;
        }[]
      ).map((t) => (
        <SellerToolbarButton
          key={t.id}
          active={range === t.id}
          aria-label={t.aria}
          aria-pressed={range === t.id}
          onClick={() => handleSelectPreset(t.id)}
        >
          {t.label}
        </SellerToolbarButton>
      ))}
      <SellerToolbarButton
        active={range === 'custom' || showCustomPicker}
        onClick={handleToggleCustom}
      >
        <FigmaIcon name="calendar" className="w-3.5 h-3.5 shrink-0" />
        <span>
          {range === 'custom'
            ? formatCompactRangeLabel(appliedCustom.start, appliedCustom.end)
            : 'Custom'}
        </span>
      </SellerToolbarButton>
    </div>
  );

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex flex-col gap-0.5 min-w-0">
            <h2 className="text-[20px] sm:text-[22px] font-semibold text-[#111111] tracking-[-0.02em] leading-tight truncate">
              Welcome, {user?.name || user?.store?.name || 'Seller'} 👋
            </h2>
            <p className="text-[12.5px] text-[#71717A] leading-snug">
              An overview of customer insights, sales performance, and revenue
              analytics.
            </p>
          </div>
        }
        right={
          <SellerPrimaryButton
            onClick={() => navigate('/seller/products?add=1')}
          >
            <FigmaIcon name="plus" className="w-3.5 h-3.5 shrink-0" />
            <span>Add New Product</span>
          </SellerPrimaryButton>
        }
      />

      <div
        className={`flex flex-col gap-2.5 transition-opacity duration-200 ${
          refreshing ? 'opacity-65' : 'opacity-100'
        }`}
      >
        <SellerStatsStrip items={statItems} />

        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(310px,1fr)] gap-2.5">
          <div className="flex flex-col gap-2.5 min-w-0">
            <SellerRevenueBarChart
              title="Revenue & sales performance"
              headlineValue={`$${f.gross_sales.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}`}
              subBadge={
                refreshing
                  ? 'Updating...'
                  : `Net $${f.net_earnings.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}`
              }
              subBadgeTone={refreshing ? 'orange' : 'green'}
              subtitle={`Gross order revenue vs net earnings (${activePeriodLabel})`}
              headerRight={rangeSwitcher}
              points={trendPoints}
              emptyHint={`No settled sales recorded for ${activePeriodLabel.toLowerCase()}.`}
            />

            <DashboardModal
              open={showCustomPicker}
              onClose={() => setShowCustomPicker(false)}
              title="Custom date range"
              subtitle="Filter revenue, orders, and product performance by date"
              widthClass="max-w-[440px]"
              footer={
                <SellerPrimaryButton onClick={handleApplyCustom}>
                  Apply range
                </SellerPrimaryButton>
              }
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-[#111111]">
                  <span>From</span>
                  <input
                    type="date"
                    value={customStart}
                    max={todayIso}
                    onChange={(e) => {
                      setCustomStart(e.target.value);
                      if (customDateError) setCustomDateError(null);
                    }}
                    className="kova-seller-select h-[38px] rounded-[10px] px-3 bg-white border border-[#ececec] text-[12.5px] font-normal text-[#111111] focus:outline-none focus:border-[#ff6e20]"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-[#111111]">
                  <span>To</span>
                  <input
                    type="date"
                    value={customEnd}
                    max={todayIso}
                    onChange={(e) => {
                      setCustomEnd(e.target.value);
                      if (customDateError) setCustomDateError(null);
                    }}
                    className="kova-seller-select h-[38px] rounded-[10px] px-3 bg-white border border-[#ececec] text-[12.5px] font-normal text-[#111111] focus:outline-none focus:border-[#ff6e20]"
                  />
                </label>
              </div>
              {customDateError && (
                <p
                  role="alert"
                  className="mt-3 text-[12px] font-medium text-[#e5322d]"
                >
                  {customDateError}
                </p>
              )}
            </DashboardModal>
          </div>

          <SellerCard
            padding="none"
            className="overflow-hidden [&>section]:border-0 [&>section]:rounded-none [&>section]:bg-transparent"
          >
            <ProgressBreakdownCard
              title="Order statistics & categories"
              subtitle={`${o.total} orders · ${activePeriodLabel}`}
              items={categoryBreakdown}
              footerPills={[
                { label: `${o.completed} Completed`, tone: 'green' },
                { label: `${o.pending} Pending`, tone: 'orange' },
                { label: `${o.processing} Processing`, tone: 'neutral' },
              ]}
            />
          </SellerCard>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(310px,1fr)] gap-2.5 items-start">
          <SellerCard padding="sm" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div>
                <h2 className="text-[15px] font-semibold text-[#111111]">
                  Recent orders
                </h2>
                <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                  Incoming customer orders · {activePeriodLabel}
                </p>
              </div>
              <Link
                to="/seller/orders"
                className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline"
              >
                View all orders
              </Link>
            </div>

            {recentOrders.length === 0 ? (
              <div className="py-10 text-center bg-[#f7f7f7] rounded-[10px]">
                <p className="text-[13.5px] font-semibold text-[#111111]">
                  No orders in {activePeriodLabel.toLowerCase()}
                </p>
                <p className="text-[12px] text-[#767676] mt-1">
                  Try widening your date range or switch to All to inspect older
                  orders.
                </p>
              </div>
            ) : (
              <SellerTableFrame className="!rounded-[10px]">
                <table>
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer</th>
                      <th>Total</th>
                      <th>Payment</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentOrders.map((ord) => (
                      <tr key={ord.id}>
                        <td>
                          <p className="font-medium text-[#111111] leading-snug">
                            #{ord.order_number}
                          </p>
                          <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5">
                            {formatShortDate(ord.created_at)}
                          </p>
                        </td>
                        <td>
                          <div className="flex items-center gap-2 min-w-0">
                            <SellerCustomerAvatar
                              name={ord.customer_name}
                              avatar={
                                ord.customer_avatar ??
                                ord.user?.avatar ??
                                ord.customer?.avatar ??
                                ord.parent?.user?.avatar
                              }
                            />
                            <span className="font-medium text-[#111111] truncate max-w-[140px]">
                              {ord.customer_name}
                            </span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap font-semibold text-[#111111] tabular-nums">
                          ${Number(ord.total_amount).toFixed(2)}
                        </td>
                        <td>
                          <SellerStatusBadge label={ord.payment_status} />
                        </td>
                        <td>
                          <SellerStatusBadge label={ord.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </SellerTableFrame>
            )}
          </SellerCard>

          <div className="flex flex-col gap-2.5">
            <SellerCard padding="sm" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#111111]">
                    Top-selling products
                  </h2>
                  <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                    Highest revenue items · {activePeriodLabel}
                  </p>
                </div>
                <Link
                  to="/seller/products"
                  className="text-[12px] font-semibold text-[#ff6e20] hover:underline"
                >
                  Catalog
                </Link>
              </div>
              {topProducts.length === 0 ? (
                <p className="text-[12.5px] text-[#767676] py-6 text-center bg-[#f7f7f7] rounded-[10px]">
                  No product sales recorded for{' '}
                  {activePeriodLabel.toLowerCase()}.
                </p>
              ) : (
                <SellerTableFrame className="!rounded-[10px]">
                  <table>
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Sold</th>
                        <th className="text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topProducts.map((tp) => {
                        const matched = products.find(
                          (p) => p.id === tp.product_id,
                        );
                        return (
                          <tr key={tp.product_id}>
                            <td className="min-w-0">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {matched?.primary_image?.image_url ? (
                                  <img
                                    src={matched.primary_image.image_url}
                                    alt={tp.product_name}
                                    className="w-8 h-8 rounded-[8px] object-cover border border-[#ececec] shrink-0"
                                  />
                                ) : (
                                  <span className="w-8 h-8 bg-[#f7f7f7] border border-[#ececec] flex items-center justify-center shrink-0 rounded-[8px]">
                                    <FigmaIcon
                                      name="package"
                                      className="w-3.5 h-3.5 text-[#979797]"
                                    />
                                  </span>
                                )}
                                <span className="text-[12.5px] font-medium text-[#111111] truncate max-w-[140px]">
                                  {tp.product_name}
                                </span>
                              </div>
                            </td>
                            <td className="text-[12px] text-[#767676] whitespace-nowrap tabular-nums">
                              {tp.total_sold}
                            </td>
                            <td className="text-right font-semibold text-[#111111] whitespace-nowrap tabular-nums">
                              ${Number(tp.revenue).toFixed(2)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </SellerTableFrame>
              )}
            </SellerCard>

            <SellerCard padding="sm" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#111111]">
                    Inventory alerts
                  </h2>
                  <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                    Immediate restock needed
                  </p>
                </div>
                {inv.low_stock_count > 0 && (
                  <SellerStatusBadge
                    label={`${inv.low_stock_count} low stock`}
                    tone="red"
                  />
                )}
              </div>
              {productsLoadFailed ? (
                <p className="text-[12.5px] text-[#e5322d] py-5 px-3 text-center bg-[#fdecec] font-semibold rounded-[10px]">
                  Unable to load low-stock SKU details. Visit Inventory to
                  inspect.
                </p>
              ) : lowStockProducts.length === 0 ? (
                <p className="text-[12.5px] text-[#029500] py-5 text-center bg-[#e7f6e7] font-semibold rounded-[10px]">
                  All SKUs are well-stocked.
                </p>
              ) : (
                <div className="flex flex-col divide-y divide-[#f1f1f1]">
                  {lowStockProducts.map((p) => (
                    <Link
                      key={p.id}
                      to="/seller/inventory"
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0 hover:opacity-80 transition-opacity"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-[#111111] truncate">
                          {p.name}
                        </p>
                        <p className="text-[11px] text-[#8a8a8a] font-mono">
                          {p.sku}
                        </p>
                      </div>
                      <SellerStatusBadge
                        label={
                          p.stock_quantity === 0
                            ? 'Out of Stock'
                            : `${p.stock_quantity} left`
                        }
                        tone={p.stock_quantity === 0 ? 'red' : 'amber'}
                      />
                    </Link>
                  ))}
                </div>
              )}
            </SellerCard>
          </div>
        </div>
      </div>
    </div>
        );
      }}
    </SkeletonReveal>
  );
}

type ProductFilterTab =
  | 'all'
  | 'published'
  | 'draft'
  | 'out_of_stock'
  | 'archived';

type ProductSort =
  | 'newest'
  | 'name_asc'
  | 'price_asc'
  | 'price_desc'
  | 'stock_asc';

export function SellerProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, categories, showToast, refreshCatalog } = useStore();
  const { confirmDelete } = useConfirmDelete();

  const urlSearchParam = searchParams.get('search') || '';
  const [tab, setTab] = useState<ProductFilterTab>('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState(urlSearchParam);
  const debouncedSearch = useDebouncedValue(search, 200);
  const [sortBy, setSortBy] = useState<ProductSort>('newest');
  const [filterOpen, setFilterOpen] = useState<boolean>(() =>
    Boolean(urlSearchParam),
  );
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>(() => {
    try {
      const saved = window.localStorage.getItem('kova_seller_products_view');
      return saved === 'grid' ? 'grid' : 'table';
    } catch {
      return 'table';
    }
  });

  const [prevUrlSearch, setPrevUrlSearch] = useState(urlSearchParam);
  if (urlSearchParam !== prevUrlSearch) {
    setPrevUrlSearch(urlSearchParam);
    setSearch(urlSearchParam);
    if (urlSearchParam) {
      setFilterOpen(true);
      setPage(1);
    }
  }

  const [products, setProducts] = useState<SellerProductItem[]>([]);
  const productsRef = useRef<SellerProductItem[]>([]);
  useEffect(() => {
    productsRef.current = products;
  }, [products]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulkBusyRef = useRef(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [detailProduct, setDetailProduct] = useState<SellerProductItem | null>(
    null,
  );
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeImageUrl, setActiveImageUrl] = useState<string | null>(null);
  const detailRequestIdRef = useRef(0);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);

  const openAddProductModal = useCallback(() => {
    setEditingProductId(null);
    setFormModalOpen(true);
  }, []);

  const openEditProductModal = useCallback((id: number) => {
    setEditingProductId(id);
    setFormModalOpen(true);
  }, []);

  const closeProductFormModal = useCallback(() => {
    setFormModalOpen(false);
    setEditingProductId(null);
    if (searchParams.has('add') || searchParams.has('edit')) {
      const next = new URLSearchParams(searchParams);
      next.delete('add');
      next.delete('edit');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleSetViewMode = (mode: 'table' | 'grid') => {
    setViewMode(mode);
    setPage(1);
    try {
      window.localStorage.setItem('kova_seller_products_view', mode);
    } catch {
      // Ignore storage errors
    }
  };

  const openProductDetail = useCallback(
    async (productOrId: SellerProductItem | number) => {
      const reqId = ++detailRequestIdRef.current;
      const id = typeof productOrId === 'number' ? productOrId : productOrId.id;
      const initial =
        typeof productOrId === 'number'
          ? productsRef.current.find((item) => item.id === productOrId) || null
          : productOrId;

      if (initial) {
        setDetailProduct(initial);
        setActiveImageUrl(
          initial.primary_image?.image_url ||
            initial.images?.[0]?.image_url ||
            null,
        );
      } else {
        setDetailProduct(null);
        setActiveImageUrl(null);
      }
      setDetailLoading(true);

      try {
        const full = await storeOwnerApi.getProduct(id);
        if (reqId !== detailRequestIdRef.current) return;
        setDetailProduct(full);
        const primaryImg =
          full.images?.find((img) => img.is_primary)?.image_url ||
          full.primary_image?.image_url ||
          full.images?.[0]?.image_url ||
          null;
        setActiveImageUrl(primaryImg);
      } catch (err) {
        if (reqId !== detailRequestIdRef.current) return;
        if (!initial) {
          showToast(
            err instanceof ApiError
              ? err.message
              : 'We could not load the product details right now.',
          );
          setDetailProduct(null);
        }
      } finally {
        if (reqId === detailRequestIdRef.current) {
          setDetailLoading(false);
        }
      }
    },
    [showToast],
  );

  const closeProductDetail = useCallback(() => {
    detailRequestIdRef.current += 1;
    setDetailProduct(null);
    setDetailLoading(false);
    setActiveImageUrl(null);
    if (searchParams.has('view')) {
      const next = new URLSearchParams(searchParams);
      next.delete('view');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const viewParam = searchParams.get('view');
  const addParam = searchParams.get('add');
  const editParam = searchParams.get('edit');
  const urlEditProductId =
    editParam && Number.isFinite(Number(editParam)) && Number(editParam) > 0
      ? Number(editParam)
      : null;
  const effectiveFormModalOpen =
    formModalOpen ||
    addParam === '1' ||
    addParam === 'true' ||
    Boolean(urlEditProductId);
  const effectiveEditingProductId = formModalOpen
    ? editingProductId
    : urlEditProductId;

  useEffect(() => {
    if (!viewParam) return;
    const id = Number(viewParam);
    if (!Number.isFinite(id) || id <= 0) return;
    void openProductDetail(id);
  }, [viewParam, openProductDetail]);

  const loadProducts = useCallback(async () => {
    try {
      const all = await fetchAllSellerProducts();
      setProducts(all);
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load products.',
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadProducts();
    });
    return () => {
      active = false;
    };
  }, [loadProducts]);

  const counts = useMemo(
    () => ({
      all: products.length,
      published: products.filter((p) => p.status === 'published').length,
      draft: products.filter((p) => p.status === 'draft').length,
      out_of_stock: products.filter((p) => p.stock_quantity === 0).length,
      low_stock: products.filter(
        (p) =>
          p.stock_quantity > 0 &&
          p.stock_quantity <= (p.low_stock_threshold ?? 5),
      ).length,
      archived: products.filter((p) => p.status === 'archived').length,
    }),
    [products],
  );

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = products.filter((p) => {
      if (tab === 'published' && p.status !== 'published') return false;
      if (tab === 'draft' && p.status !== 'draft') return false;
      if (tab === 'out_of_stock' && p.stock_quantity !== 0) return false;
      if (tab === 'archived' && p.status !== 'archived') return false;
      if (categoryFilter && String(p.category_id) !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'name_asc') {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'price_asc') {
        return (
          Number(a.discount_price || a.regular_price) -
          Number(b.discount_price || b.regular_price)
        );
      }
      if (sortBy === 'price_desc') {
        return (
          Number(b.discount_price || b.regular_price) -
          Number(a.discount_price || a.regular_price)
        );
      }
      if (sortBy === 'stock_asc') {
        return a.stock_quantity - b.stock_quantity;
      }
      const timeDiff =
        new Date(b.created_at || 0).getTime() -
        new Date(a.created_at || 0).getTime();
      return timeDiff !== 0 ? timeDiff : b.id - a.id;
    });
    return sorted;
  }, [products, tab, categoryFilter, debouncedSearch, sortBy]);

  const lastPage = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.max(1, Math.min(page, lastPage));
  const paged = filtered.slice((safePage - 1) * perPage, safePage * perPage);

  const allOnPageSelected =
    paged.length > 0 && paged.every((p) => selectedIds.includes(p.id));

  const toggleSelectAllPage = () => {
    if (allOnPageSelected) {
      setSelectedIds((prev) =>
        prev.filter((id) => !paged.some((p) => p.id === id)),
      );
    } else {
      setSelectedIds((prev) =>
        Array.from(new Set([...prev, ...paged.map((p) => p.id)])),
      );
    }
  };

  const toggleOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleBulkStatus = async (
    nextStatus: 'published' | 'draft' | 'archived',
  ) => {
    if (selectedIds.length === 0 || bulkBusyRef.current) return;
    bulkBusyRef.current = true;
    setBulkBusy(true);
    const targetIds = [...selectedIds];
    const idSet = new Set(targetIds);
    const prevProducts = products;
    try {
      const res = await runOptimisticMutation({
        label: 'Update product statuses',
        applyOptimistic: () => {
          setProducts((prev) =>
            prev.map((item) =>
              idSet.has(item.id) ? { ...item, status: nextStatus } : item,
            ),
          );
          setSelectedIds([]);
        },
        commit: () =>
          Promise.all(
            targetIds.map((id) =>
              storeOwnerApi.updateProduct(id, { status: nextStatus }),
            ),
          ),
        onSuccess: () => {
          showToast(`Updated ${targetIds.length} products to ${nextStatus}.`);
          void Promise.all([loadProducts(), refreshCatalog()]);
        },
        rollback: () => {
          setProducts(prevProducts);
          setSelectedIds(targetIds);
        },
        offlineRequest:
          targetIds.length === 1
            ? {
                path: `/store-owner/products/${targetIds[0]}`,
                method: 'PUT',
                body: { status: nextStatus },
                dedupeKey: `seller-prod-status-${targetIds[0]}`,
              }
            : undefined,
        onReconcileAfterOffline: () => {
          void Promise.all([loadProducts(), refreshCatalog()]);
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Bulk update failed.',
      });
      if (res.status === 'queued') {
        showToast(`Queued status update (${nextStatus}) for offline sync.`);
      }
    } finally {
      bulkBusyRef.current = false;
      setBulkBusy(false);
    }
  };

  const handleDelete = (p: SellerProductItem) => {
    confirmDelete({
      title: 'Delete product?',
      description: `"${p.name}" will be removed from your store catalog.`,
      itemLabel: p.name,
      onOptimisticRemove: () => {
        setProducts((prev) => prev.filter((item) => item.id !== p.id));
        setSelectedIds((prev) => prev.filter((id) => id !== p.id));
        if (detailProduct?.id === p.id) {
          closeProductDetail();
        }
      },
      onUndo: () => {
        void loadProducts();
      },
      onCommit: async () => {
        setDeletingId(p.id);
        try {
          await storeOwnerApi.deleteProduct(p.id);
          showToast(`Deleted "${p.name}".`);
          setSelectedIds((prev) => prev.filter((id) => id !== p.id));
          await Promise.all([loadProducts(), refreshCatalog()]);
        } finally {
          setDeletingId(null);
        }
      },
    });
  };

  const handleExport = () => {
    exportRowsToCsv(
      `kova-products-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Name',
        'SKU',
        'Category',
        'Regular USD',
        'Discount USD',
        'Stock',
        'Status',
      ],
      filtered.map((p) => [
        p.name,
        p.sku,
        p.category?.name || '',
        Number(p.regular_price).toFixed(2),
        p.discount_price ? Number(p.discount_price).toFixed(2) : '',
        p.stock_quantity,
        p.status,
      ]),
    );
    showToast('Products catalog CSV exported.');
  };

  const activeFilterCount =
    (tab !== 'all' ? 1 : 0) +
    (categoryFilter ? 1 : 0) +
    (search.trim() ? 1 : 0);

  const statsItems: SellerStatItem[] = [
    {
      label: 'Total Products',
      value: String(counts.all),
      sub: `${counts.draft} draft · ${counts.archived} archived`,
      badge: `${counts.published} published`,
      badgeTone: 'green',
      tooltip: 'Total catalog products in your store',
    },
    {
      label: 'Published',
      value: String(counts.published),
      sub: 'Live on storefront',
      badge: counts.published > 0 ? 'Active' : 'None',
      badgeTone: counts.published > 0 ? 'green' : 'neutral',
      tooltip: 'Products currently published to buyers',
    },
    {
      label: 'Low Stock',
      value: String(counts.low_stock),
      sub: '1–5 units remaining',
      badge: counts.low_stock > 0 ? 'Restock' : 'Healthy',
      badgeTone: 'orange',
      tooltip: 'Products at or below their low stock threshold (<= 5)',
    },
    {
      label: 'Out of Stock',
      value: String(counts.out_of_stock),
      sub: '0 units available',
      badge: counts.out_of_stock > 0 ? 'Restock' : 'None',
      badgeTone: 'red',
      tooltip: 'Products with stock quantity equal to 0',
    },
  ];

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <>
            <div
              className="inline-flex items-center gap-1"
              role="group"
              aria-label="Product view layout"
            >
              <SellerToolbarButton
                active={viewMode === 'table'}
                aria-pressed={viewMode === 'table'}
                onClick={() => handleSetViewMode('table')}
              >
                <FigmaIcon name="list" className="w-3.5 h-3.5 shrink-0" />
                <span>Table View</span>
              </SellerToolbarButton>
              <SellerToolbarButton
                active={viewMode === 'grid'}
                aria-pressed={viewMode === 'grid'}
                onClick={() => handleSetViewMode('grid')}
              >
                <FigmaIcon name="grid" className="w-3.5 h-3.5 shrink-0" />
                <span>Grid View</span>
              </SellerToolbarButton>
            </div>

            <SellerToolbarButton
              active={filterOpen || activeFilterCount > 0}
              aria-expanded={filterOpen}
              onClick={() => setFilterOpen((prev) => !prev)}
            >
              <FigmaIcon name="sliders" className="w-3.5 h-3.5 shrink-0" />
              <span>Filter</span>
              {activeFilterCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-[6px] bg-[#FF6E20] text-white text-[10px] font-semibold tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </SellerToolbarButton>

            <SelectDropdown
              ariaLabel="Sort products"
              value={sortBy}
              onChange={(val) => {
                setSortBy(val as ProductSort);
                setPage(1);
              }}
              options={[
                { value: 'newest', label: 'Sort: Newest' },
                { value: 'name_asc', label: 'Sort: Name A–Z' },
                { value: 'price_asc', label: 'Sort: Price Low–High' },
                { value: 'price_desc', label: 'Sort: Price High–Low' },
                { value: 'stock_asc', label: 'Sort: Stock Low–High' },
              ]}
              className="kova-seller-select h-[34px] rounded-[10px] border border-[#E6E6E8] bg-white px-2.5 text-[12.5px] font-medium text-[#111111] outline-none"
            />
          </>
        }
        right={
          <>
            <SellerToolbarButton onClick={handleExport}>
              <FigmaIcon name="download" className="w-3.5 h-3.5 shrink-0" />
              <span>Export</span>
            </SellerToolbarButton>
            <SellerPrimaryButton onClick={openAddProductModal}>
              <FigmaIcon name="plus" className="w-3.5 h-3.5 shrink-0" />
              <span>Add New Product</span>
            </SellerPrimaryButton>
          </>
        }
      />

      {filterOpen && (
        <SellerCard padding="sm" className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All', count: counts.all },
                  {
                    id: 'published',
                    label: 'Published',
                    count: counts.published,
                  },
                  { id: 'draft', label: 'Draft', count: counts.draft },
                  {
                    id: 'out_of_stock',
                    label: 'Out of stock',
                    count: counts.out_of_stock,
                  },
                  { id: 'archived', label: 'Archived', count: counts.archived },
                ] as { id: ProductFilterTab; label: string; count: number }[]
              ).map((opt) => (
                <SellerToolbarButton
                  key={opt.id}
                  active={tab === opt.id}
                  onClick={() => {
                    setTab(opt.id);
                    setPage(1);
                  }}
                  className="!h-[30px] !px-2.5 !text-[12px]"
                >
                  <span>{opt.label}</span>
                  <span className="text-[11px] opacity-75 tabular-nums">
                    ({opt.count})
                  </span>
                </SellerToolbarButton>
              ))}
            </div>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTab('all');
                  setCategoryFilter('');
                  setSearch('');
                  setPage(1);
                  if (searchParams.has('search')) {
                    const next = new URLSearchParams(searchParams);
                    next.delete('search');
                    setSearchParams(next, { replace: true });
                  }
                }}
                className="text-[12px] font-medium text-[#ff6e20] hover:underline cursor-pointer rounded-[8px] px-1.5 py-1"
              >
                Clear filters
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="kova-seller-search-box flex items-center gap-2 rounded-[10px] border border-[#E6E6E8] bg-white px-3 h-[34px] flex-1 min-w-0">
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
                placeholder="Search by product name or SKU..."
                className="flex-1 bg-transparent text-[12.5px] text-[#111111] placeholder:text-[#979797] outline-none min-w-0"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearch('');
                    setPage(1);
                  }}
                  className="text-[#8a8a8a] hover:text-[#111111] cursor-pointer rounded-[8px] p-0.5"
                >
                  <FigmaIcon name="x" className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <SelectDropdown
              ariaLabel="Filter by category"
              value={categoryFilter}
              onChange={(val) => {
                setCategoryFilter(val);
                setPage(1);
              }}
              options={[
                { value: '', label: 'All categories' },
                ...categories.map((c) => ({
                  value: String(c.id),
                  label: c.name,
                })),
              ]}
              className="kova-seller-select w-full sm:w-[210px] h-[34px] rounded-[10px] border border-[#E6E6E8] bg-white px-3 text-[12.5px] font-medium text-[#111111] outline-none"
            />
          </div>
        </SellerCard>
      )}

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
          <SellerStatsStrip items={statsItems} />
          {paged.length === 0 ? (
        <SellerCard className="py-12 text-center flex flex-col items-center gap-3">
          <FigmaIcon name="package" className="w-8 h-8 text-[#979797]" />
          <div>
            <p className="text-[14.5px] font-semibold text-[#111111]">
              No products found
            </p>
            <p className="text-[12.5px] text-[#8a8a8a] mt-0.5">
              {activeFilterCount > 0
                ? 'Try adjusting your active filters or search query.'
                : 'Add your first product to start selling on Kova.'}
            </p>
          </div>
          <SellerPrimaryButton onClick={openAddProductModal}>
            <FigmaIcon name="plus" className="w-3.5 h-3.5 shrink-0" />
            <span>Add New Product</span>
          </SellerPrimaryButton>
        </SellerCard>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
          {paged.map((p) => {
            const {
              regular,
              effective: price,
              minPrice,
              maxPrice,
              hasRange,
              activeVariantCount,
              discountPct,
            } = getSellerProductPriceInfo(p);
            const isChecked = selectedIds.includes(p.id);
            const rating = p.reviews_avg_rating
              ? Number(p.reviews_avg_rating)
              : 0;
            const reviewsCount = Number(p.reviews_count ?? 0);
            const badge = getProductStockBadge(p);

            return (
              <div
                key={p.id}
                className={`kova-seller-card group bg-white border transition-all rounded-[14px] p-2.5 flex flex-col gap-2 overflow-hidden min-w-0 ${
                  isChecked
                    ? 'border-[#ff6e20] ring-2 ring-[#ff6e20]/15'
                    : 'border-[#EAEAEA] hover:border-[#cccccc]'
                }`}
              >
                <div className="relative aspect-square sm:aspect-[276/240] w-full overflow-hidden rounded-[10px] bg-[#f7f7f7]">
                  <button
                    type="button"
                    onClick={() => void openProductDetail(p)}
                    className="block w-full h-full cursor-pointer text-left"
                  >
                    {p.primary_image?.image_url ? (
                      <img
                        src={p.primary_image.image_url}
                        alt={p.name}
                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#979797]">
                        <FigmaIcon
                          name="package"
                          className="w-8 h-8 sm:w-10 sm:h-10"
                        />
                      </div>
                    )}
                  </button>

                  <div className="absolute top-2 left-2 z-10 bg-white/90 rounded-[8px] p-0.5 shadow-sm">
                    <TableCheckbox
                      checked={isChecked}
                      onChange={() => toggleOne(p.id)}
                      ariaLabel={`Select ${p.name}`}
                    />
                  </div>

                  {discountPct > 0 && (
                    <div className="absolute top-2 right-2 bg-[#e5322d] text-white text-[10.5px] font-semibold px-2 py-[2px] rounded-[8px]">
                      -{discountPct}%
                    </div>
                  )}

                  {p.free_shipping && (
                    <div className="absolute bottom-2 left-2 z-10 bg-green-600 text-white rounded-[8px] px-2 py-0.5 text-[10.5px] font-medium">
                      Free Delivery
                    </div>
                  )}
                </div>

                <div className="px-0.5 flex flex-col gap-1.5 flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => void openProductDetail(p)}
                    className="text-left text-[12.5px] sm:text-[13.5px] font-medium leading-snug text-[#111111] line-clamp-2 group-hover:text-[#ff6e20] transition-colors cursor-pointer"
                  >
                    {p.name}
                  </button>

                  <div className="flex items-center justify-between gap-1.5 text-[11px] text-[#8a8a8a]">
                    <span className="font-mono truncate">{p.sku}</span>
                    {activeVariantCount > 0 ? (
                      <span className="shrink-0 bg-[#ffefe6] text-[#ff6e20] text-[10px] font-semibold px-1.5 py-[1px] rounded-full">
                        {activeVariantCount} options
                      </span>
                    ) : (
                      reviewsCount > 0 && (
                        <span className="shrink-0">
                          ★ {rating.toFixed(1)} ({reviewsCount})
                        </span>
                      )
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-auto pt-1 flex-wrap">
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <span className="text-[15px] sm:text-[17px] font-semibold text-[#111111] tabular-nums">
                        {hasRange
                          ? `$${minPrice.toFixed(2)} – $${maxPrice.toFixed(2)}`
                          : `$${price.toFixed(2)}`}
                      </span>
                      {!hasRange && regular > price && (
                        <span className="text-[11px] text-[#8a8a8a] line-through tabular-nums">
                          ${regular.toFixed(2)}
                        </span>
                      )}
                    </div>
                    <SellerStatusBadge label={badge.label} tone={badge.tone} />
                  </div>

                  <div className="flex items-center justify-between text-[11.5px] text-[#767676]">
                    <span className="truncate">
                      {p.category?.name || 'Uncategorized'}
                    </span>
                    <span className="font-medium tabular-nums shrink-0">
                      {p.stock_quantity} in stock
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 pt-2 border-t border-[#f1f1f1]">
                    <SellerToolbarButton
                      onClick={() => void openProductDetail(p)}
                      aria-label={`View detail for ${p.name}`}
                      className="flex-1 !h-8 !px-2 sm:!px-3 !text-[12px]"
                    >
                      <FigmaIcon name="eye" className="w-3.5 h-3.5 shrink-0" />
                      <span>View</span>
                    </SellerToolbarButton>
                    <SellerToolbarButton
                      onClick={() => openEditProductModal(p.id)}
                      title="Edit product"
                      aria-label={`Edit ${p.name}`}
                      className="!w-8 !h-8 !px-0 !rounded-[8px] shrink-0"
                    >
                      <FigmaIcon name="edit-2" className="w-3.5 h-3.5" />
                    </SellerToolbarButton>
                    <SellerToolbarButton
                      disabled={deletingId === p.id}
                      onClick={() => void handleDelete(p)}
                      title="Delete product"
                      aria-label={`Delete ${p.name}`}
                      className="!w-8 !h-8 !px-0 !rounded-[8px] !text-[#e5322d] shrink-0"
                    >
                      <FigmaIcon name="trash" className="w-3.5 h-3.5" />
                    </SellerToolbarButton>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <SellerTableFrame>
          <table>
            <thead>
              <tr>
                <th className="w-11 !pr-2">
                  <TableCheckbox
                    checked={allOnPageSelected}
                    onChange={toggleSelectAllPage}
                    ariaLabel="Select all products on page"
                  />
                </th>
                <th>Product</th>
                <th>Price</th>
                <th>Category</th>
                <th>Stock</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((p) => {
                const {
                  regular,
                  discount,
                  effective: price,
                  minPrice,
                  maxPrice,
                  hasRange,
                  activeVariantCount,
                } = getSellerProductPriceInfo(p);
                const isChecked = selectedIds.includes(p.id);
                const badge = getProductStockBadge(p);
                return (
                  <tr
                    key={p.id}
                    className={isChecked ? 'kova-table-row-selected' : ''}
                  >
                    <td className="w-11 !pr-2">
                      <TableCheckbox
                        checked={isChecked}
                        onChange={() => toggleOne(p.id)}
                        ariaLabel={`Select ${p.name}`}
                      />
                    </td>
                    <td className="min-w-0">
                      <button
                        type="button"
                        onClick={() => void openProductDetail(p)}
                        className="flex items-center gap-3 text-left group cursor-pointer min-w-0"
                      >
                        {p.primary_image?.image_url ? (
                          <img
                            src={p.primary_image.image_url}
                            alt={p.name}
                            className="w-9 h-9 rounded-[10px] object-cover border border-[#ececec] shrink-0"
                          />
                        ) : (
                          <span className="w-9 h-9 bg-[#f7f7f7] border border-[#ececec] flex items-center justify-center shrink-0 rounded-[10px]">
                            <FigmaIcon
                              name="package"
                              className="w-4 h-4 text-[#979797]"
                            />
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-medium text-[#111111] leading-snug group-hover:text-[#ff6e20] transition-colors truncate max-w-[200px]">
                              {p.name}
                            </p>
                            {activeVariantCount > 0 && (
                              <span className="shrink-0 bg-[#ffefe6] text-[#ff6e20] text-[10px] font-semibold px-1.5 py-[1px] rounded-full">
                                {activeVariantCount} options
                              </span>
                            )}
                          </div>
                          <p className="text-[11.5px] font-mono text-[#8a8a8a] leading-tight mt-0.5 truncate max-w-[220px]">
                            {p.sku}
                          </p>
                        </div>
                      </button>
                    </td>
                    <td className="whitespace-nowrap tabular-nums">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-medium text-[#111111]">
                          {hasRange
                            ? `$${minPrice.toFixed(2)} – $${maxPrice.toFixed(2)}`
                            : `$${price.toFixed(2)}`}
                        </span>
                        {!hasRange && discount !== null && (
                          <span className="text-[11px] text-[#8a8a8a] line-through">
                            ${regular.toFixed(2)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="text-[#555555] whitespace-nowrap">
                      {p.category?.name || 'Uncategorized'}
                    </td>
                    <td className="whitespace-nowrap tabular-nums">
                      <span
                        className={`font-medium ${
                          p.stock_quantity === 0
                            ? 'text-[#e5322d]'
                            : p.stock_quantity <= (p.low_stock_threshold ?? 5)
                              ? 'text-[#B45309]'
                              : 'text-[#111111]'
                        }`}
                      >
                        {p.stock_quantity}
                      </span>
                    </td>
                    <td>
                      <SellerStatusBadge
                        label={badge.label}
                        tone={badge.tone}
                      />
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void openProductDetail(p)}
                          title="View product"
                          aria-label={`View detail for ${p.name}`}
                          className="w-8 h-8 rounded-[8px] text-[#555555] hover:text-[#111111] hover:bg-[#f7f7f7] inline-flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <FigmaIcon name="eye" className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditProductModal(p.id)}
                          title="Edit product"
                          aria-label={`Edit ${p.name}`}
                          className="w-8 h-8 rounded-[8px] text-[#555555] hover:text-[#ff6e20] hover:bg-[#ffefe6] inline-flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <FigmaIcon name="edit-2" className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === p.id}
                          onClick={() => void handleDelete(p)}
                          title="Delete product"
                          aria-label={`Delete ${p.name}`}
                          className="w-8 h-8 rounded-[8px] text-[#555555] hover:text-[#e5322d] hover:bg-[#fdecec] inline-flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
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

      <SellerFloatingBar
        count={selectedIds.length}
        label="Selected"
        onClear={() => setSelectedIds([])}
      >
        {selectedIds.length === 1 && (
          <SellerToolbarButton
            disabled={bulkBusy}
            onClick={() => openEditProductModal(selectedIds[0])}
            className="!h-[30px] !px-2.5 !text-[12px]"
          >
            <FigmaIcon name="edit-2" className="w-3.5 h-3.5 shrink-0" />
            <span>Edit Info</span>
          </SellerToolbarButton>
        )}
        <SellerToolbarButton
          disabled={bulkBusy}
          onClick={() => void handleBulkStatus('published')}
          className="!h-[30px] !px-2.5 !text-[12px]"
        >
          Publish
        </SellerToolbarButton>
        <SellerToolbarButton
          disabled={bulkBusy}
          onClick={() => void handleBulkStatus('draft')}
          className="!h-[30px] !px-2.5 !text-[12px]"
        >
          Set Draft
        </SellerToolbarButton>
        <SellerToolbarButton
          disabled={bulkBusy}
          onClick={() => void handleBulkStatus('archived')}
          className="!h-[30px] !px-2.5 !text-[12px] !text-[#e5322d]"
        >
          Archive
        </SellerToolbarButton>
      </SellerFloatingBar>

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
        itemLabel="products"
        onPageChange={setPage}
      />

      <DashboardModal
        open={Boolean(detailProduct) || detailLoading}
        onClose={closeProductDetail}
        title={detailProduct?.name || 'Product details'}
        subtitle={
          detailProduct
            ? `SKU: ${detailProduct.sku} · ${detailProduct.category?.name || 'Uncategorized'}`
            : 'Loading product information...'
        }
        widthClass="max-w-[860px]"
        footer={
          detailProduct ? (
            <div className="w-full flex flex-wrap items-center justify-end gap-2">
              <SellerPrimaryButton
                onClick={() => {
                  const targetId = detailProduct.id;
                  closeProductDetail();
                  openEditProductModal(targetId);
                }}
              >
                <FigmaIcon name="edit-2" className="w-3.5 h-3.5" />
                <span>Edit product</span>
              </SellerPrimaryButton>
              <SellerToolbarButton
                disabled={deletingId === detailProduct.id}
                onClick={() => handleDelete(detailProduct)}
                className="!text-[#e5322d]"
              >
                <FigmaIcon name="trash" className="w-3.5 h-3.5" />
                <span>Delete</span>
              </SellerToolbarButton>
            </div>
          ) : undefined
        }
      >
        <SkeletonReveal
          loading={detailLoading && !detailProduct}
          skeleton={<SellerTableSkeleton rows={4} />}
        >
          {detailProduct ? (
          (() => {
            const p = detailProduct;
            const {
              regular,
              discount,
              effective,
              minPrice,
              maxPrice,
              hasRange,
              discountPct,
            } = getSellerProductPriceInfo(p);
            const low = p.stock_quantity <= (p.low_stock_threshold ?? 5);
            const rating = p.reviews_avg_rating
              ? Number(p.reviews_avg_rating)
              : 0;
            const reviewsCount = Number(p.reviews_count ?? 0);
            const badge = getProductStockBadge(p);

            const gallery: { url: string; isPrimary?: boolean }[] = [];
            if (Array.isArray(p.images) && p.images.length > 0) {
              p.images.forEach((img) => {
                if (
                  img.image_url &&
                  !gallery.some((g) => g.url === img.image_url)
                ) {
                  gallery.push({
                    url: img.image_url,
                    isPrimary: Boolean(img.is_primary),
                  });
                }
              });
            }
            if (
              p.primary_image?.image_url &&
              !gallery.some((g) => g.url === p.primary_image?.image_url)
            ) {
              gallery.unshift({
                url: p.primary_image.image_url,
                isPrimary: true,
              });
            }
            const currentImg = activeImageUrl || gallery[0]?.url || null;

            const specEntries =
              p.specifications && typeof p.specifications === 'object'
                ? Object.entries(p.specifications).filter(([, v]) => Boolean(v))
                : [];

            return (
              <div className="flex flex-col gap-5">
                <div className="grid grid-cols-1 md:grid-cols-[310px_minmax(0,1fr)] gap-5">
                  <div className="flex flex-col gap-2.5">
                    <div className="relative aspect-square w-full overflow-hidden bg-[#f7f7f7] border border-[#ececec] flex items-center justify-center rounded-[14px]">
                      {currentImg ? (
                        <img
                          src={currentImg}
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <FigmaIcon
                          name="package"
                          className="w-12 h-12 text-[#979797]"
                        />
                      )}
                      {discountPct > 0 && (
                        <span className="absolute top-3 right-3 bg-[#e5322d] text-white text-[11.5px] font-bold px-2.5 py-0.5 rounded-[8px]">
                          -{discountPct}%
                        </span>
                      )}
                      {p.free_shipping && (
                        <div className="absolute bottom-2 left-2 bg-green-600 text-white rounded-[8px] px-2.5 py-1 text-[11px] font-medium leading-none">
                          Free Delivery
                        </div>
                      )}
                    </div>

                    {gallery.length > 1 && (
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {gallery.map((img, idx) => (
                          <button
                            key={`${img.url}-${idx}`}
                            type="button"
                            onClick={() => setActiveImageUrl(img.url)}
                            className={`relative w-14 h-14 rounded-[10px] overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                              currentImg === img.url
                                ? 'border-[#ff6e20]'
                                : 'border-[#ececec] opacity-75 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={img.url}
                              alt={`${p.name} ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            {img.isPrimary && (
                              <span className="absolute bottom-0 inset-x-0 bg-[#ff6e20]/90 text-white text-[9px] font-bold text-center leading-tight py-[1px]">
                                Main
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-3.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <SellerStatusBadge
                        label={badge.label}
                        tone={badge.tone}
                      />
                      {p.is_featured && (
                        <SellerStatusBadge label="Featured" tone="amber" />
                      )}
                      {p.free_shipping && (
                        <SellerStatusBadge label="Free shipping" tone="green" />
                      )}
                      {reviewsCount > 0 && (
                        <span className="text-[12px] font-semibold text-[#767676]">
                          ★ {rating.toFixed(1)} ({reviewsCount} review
                          {reviewsCount === 1 ? '' : 's'})
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="text-[20px] font-bold text-[#111111] leading-snug">
                        {p.name}
                      </h3>
                    </div>

                    <div className="bg-[#f7f7f7] border border-[#ececec] p-3.5 flex flex-wrap items-baseline justify-between gap-2 rounded-[10px]">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="text-[24px] sm:text-[26px] font-bold text-[#ff6e20] leading-none">
                          {hasRange
                            ? `$${minPrice.toFixed(2)} – $${maxPrice.toFixed(2)}`
                            : `$${effective.toFixed(2)}`}
                        </span>
                        <span className="text-[12px] font-semibold text-[#ff6e20]">
                          USD
                        </span>
                        {!hasRange && discount && (
                          <span className="text-[13.5px] text-[#979797] line-through">
                            ${regular.toFixed(2)}
                          </span>
                        )}
                      </div>
                      {user?.store?.name && (
                        <span className="inline-flex items-center gap-1 text-[11.5px] text-[#767676]">
                          <span>{user.store.name}</span>
                          {user.store.is_verified && (
                            <VerifiedBadge size="xs" />
                          )}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-[12.5px]">
                      <div className="bg-[#fafafa] border border-[#ececec] px-3 py-2.5 rounded-[10px]">
                        <p className="text-[11px] text-[#8a8a8a]">SKU</p>
                        <p className="font-mono font-semibold text-[#111111] mt-0.5 truncate">
                          {p.sku}
                        </p>
                      </div>
                      <div className="bg-[#fafafa] border border-[#ececec] px-3 py-2.5 rounded-[10px]">
                        <p className="text-[11px] text-[#8a8a8a]">Category</p>
                        <p className="font-semibold text-[#111111] mt-0.5 truncate">
                          {p.category?.name || 'Uncategorized'}
                          {p.subcategory?.name
                            ? ` / ${p.subcategory.name}`
                            : ''}
                        </p>
                      </div>
                      <div className="bg-[#fafafa] border border-[#ececec] px-3 py-2.5 rounded-[10px]">
                        <p className="text-[11px] text-[#8a8a8a]">Inventory</p>
                        <p
                          className={`font-semibold mt-0.5 ${
                            p.stock_quantity === 0 || low
                              ? 'text-[#e5322d]'
                              : 'text-[#029500]'
                          }`}
                        >
                          {p.stock_quantity} in stock
                          {p.low_stock_threshold !== undefined && (
                            <span className="text-[11px] font-normal text-[#8a8a8a]">
                              {' '}
                              (alert ≤ {p.low_stock_threshold})
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="bg-[#fafafa] border border-[#ececec] px-3 py-2.5 rounded-[10px]">
                        <p className="text-[11px] text-[#8a8a8a]">
                          Listed / Updated
                        </p>
                        <p className="font-semibold text-[#111111] mt-0.5 truncate">
                          {formatShortDate(p.created_at)}
                          {p.updated_at
                            ? ` · ${formatShortDate(p.updated_at)}`
                            : ''}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {p.description && (
                  <div className="bg-[#fafafa] border border-[#ececec] p-3 flex flex-col gap-1.5 rounded-[10px]">
                    <h4 className="text-[13px] font-bold text-[#111111]">
                      Description
                    </h4>
                    <p className="text-[13px] text-[#555555] leading-relaxed whitespace-pre-line">
                      {p.description}
                    </p>
                  </div>
                )}

                {Array.isArray(p.variants) && p.variants.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h4 className="text-[13px] font-bold text-[#111111]">
                      Variants ({p.variants.length})
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {p.variants.map((v) => {
                        const vPrice = Number(v.price);
                        const vCompare =
                          v.compare_at_price !== null &&
                          v.compare_at_price !== undefined &&
                          Number(v.compare_at_price) > vPrice
                            ? Number(v.compare_at_price)
                            : null;
                        return (
                          <div
                            key={v.id}
                            className={`bg-[#fafafa] border border-[#ececec] p-3 flex items-center justify-between gap-3 rounded-[10px] ${
                              v.is_active === false ? 'opacity-60' : ''
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {v.image_url && (
                                <img
                                  src={v.image_url}
                                  alt={v.name}
                                  className="w-9 h-9 rounded-[8px] object-cover border border-[#ececec] shrink-0"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="text-[13px] font-semibold text-[#111111] truncate">
                                    {v.name}
                                  </p>
                                  {v.is_active === false && (
                                    <span className="text-[10px] font-semibold px-1.5 py-[1px] rounded-full bg-[#f1f1f1] text-[#767676]">
                                      Paused
                                    </span>
                                  )}
                                </div>
                                {v.sku && (
                                  <p className="text-[11px] font-mono text-[#8a8a8a] truncate">
                                    SKU: {v.sku}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="flex items-baseline justify-end gap-1.5">
                                <p className="text-[13px] font-bold text-[#ff6e20] tabular-nums">
                                  ${vPrice.toFixed(2)}
                                </p>
                                {vCompare !== null && (
                                  <span className="text-[11px] text-[#979797] line-through tabular-nums">
                                    ${vCompare.toFixed(2)}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-[#767676]">
                                {v.stock_quantity} in stock
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {(specEntries.length > 0 ||
                  (Array.isArray(p.attributes) && p.attributes.length > 0)) && (
                  <div className="flex flex-col gap-2">
                    <h4 className="text-[13px] font-bold text-[#111111]">
                      Specifications &amp; attributes
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {specEntries.map(([k, v]) => (
                        <div
                          key={k}
                          className="bg-[#fafafa] border border-[#ececec] px-3 py-2 rounded-[10px]"
                        >
                          <p className="text-[11px] text-[#8a8a8a]">{k}</p>
                          <p className="text-[12.5px] font-semibold text-[#111111] truncate">
                            {v}
                          </p>
                        </div>
                      ))}
                      {p.attributes?.map((attr, idx) => (
                        <div
                          key={`${attr.name}-${idx}`}
                          className="bg-[#fafafa] border border-[#ececec] px-3 py-2 rounded-[10px]"
                        >
                          <p className="text-[11px] text-[#8a8a8a]">
                            {attr.name}
                          </p>
                          <p className="text-[12.5px] font-semibold text-[#111111] truncate">
                            {Array.isArray(attr.values)
                              ? attr.values.join(', ')
                              : attr.values || attr.value || '—'}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="bg-[#fafafa] border border-[#ececec] p-3 flex flex-col gap-1.5 text-[12px] rounded-[10px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#111111]">
                      Listing &amp; SEO details
                    </span>
                    <span className="font-mono text-[11px] text-[#8a8a8a]">
                      /product/{p.slug}
                    </span>
                  </div>
                  {p.weight !== null && p.weight !== undefined && (
                    <p className="text-[#666666]">
                      <strong className="text-[#111111]">Weight:</strong>{' '}
                      {p.weight} kg
                    </p>
                  )}
                  {p.seo_title && (
                    <p className="text-[#666666]">
                      <strong className="text-[#111111]">SEO title:</strong>{' '}
                      {p.seo_title}
                    </p>
                  )}
                  {p.seo_description && (
                    <p className="text-[#666666]">
                      <strong className="text-[#111111]">
                        SEO description:
                      </strong>{' '}
                      {p.seo_description}
                    </p>
                  )}
                  {!p.seo_title && !p.seo_description && (
                    <p className="text-[#8a8a8a]">
                      Using default product title and description for storefront
                      search previews.
                    </p>
                  )}
                </div>
              </div>
            );
          })()
        ) : null}
        </SkeletonReveal>
      </DashboardModal>

      <SellerProductFormModal
        open={effectiveFormModalOpen}
        productId={effectiveEditingProductId}
        onClose={closeProductFormModal}
        onOptimisticSave={(optimisticItem, isEditing) => {
          const prevProducts = products;
          if (isEditing) {
            setProducts((prev) =>
              prev.map((item) =>
                item.id === optimisticItem.id
                  ? { ...item, ...optimisticItem }
                  : item,
              ),
            );
          } else {
            setProducts((prev) => [optimisticItem, ...prev]);
          }
          return () => setProducts(prevProducts);
        }}
        onSaved={async () => {
          await loadProducts();
        }}
      />
    </div>
  );
}

function SellerProductFormModal({
  open,
  productId,
  onClose,
  onOptimisticSave,
  onSaved,
}: {
  open: boolean;
  productId: number | null;
  onClose: () => void;
  onOptimisticSave?: (
    item: SellerProductItem,
    isEditing: boolean,
  ) => () => void;
  onSaved: () => Promise<void>;
}) {
  const isEdit = Boolean(productId);
  const { user, categories, showToast, refreshCatalog } = useStore();
  const syncKey = open ? String(productId ?? 'new') : null;
  const [prevSyncKey, setPrevSyncKey] = useState<string | null>(syncKey);

  const [loading, setLoading] = useState(Boolean(productId));
  const [draggingImages, setDraggingImages] = useState(false);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [regularPrice, setRegularPrice] = useState('');
  const [discountPrice, setDiscountPrice] = useState('');
  const [stockQuantity, setStockQuantity] = useState('10');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [status, setStatus] = useState<'draft' | 'published' | 'archived'>(
    'published',
  );
  const [isFeatured, setIsFeatured] = useState(false);
  const [freeShipping, setFreeShipping] = useState(false);
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<
    {
      id?: number;
      image_url: string;
      media_id?: number | null;
      is_primary: boolean;
    }[]
  >([]);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [hasVariants, setHasVariants] = useState(false);
  const [variantAttributes, setVariantAttributes] = useState<
    SellerVariantAttributeDraft[]
  >([]);
  const [variantRows, setVariantRows] = useState<SellerVariantRowDraft[]>([]);
  const [specRows, setSpecRows] = useState<SpecRowDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  if (open && syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    setLoading(Boolean(productId));
    setDraggingImages(false);
    setName('');
    setSku('');
    setCategoryId('');
    setRegularPrice('');
    setDiscountPrice('');
    setStockQuantity('10');
    setLowStockThreshold('5');
    setStatus('published');
    setIsFeatured(false);
    setFreeShipping(false);
    setDescription('');
    setImages([]);
    setUploadingImg(false);
    setHasVariants(false);
    setVariantAttributes([]);
    setVariantRows([]);
    setSpecRows([]);
    setSaving(false);
  } else if (!open && prevSyncKey !== null) {
    setPrevSyncKey(null);
  }

  const unsavedUploadsRef = useRef<{ media_id: number; image_url: string }[]>(
    [],
  );
  const savedSuccessfullyRef = useRef(false);
  const isMountedRef = useRef(true);

  const flushUnsavedUploads = useCallback(() => {
    if (savedSuccessfullyRef.current) {
      unsavedUploadsRef.current = [];
      return;
    }
    const pending = unsavedUploadsRef.current;
    if (pending.length === 0) return;
    unsavedUploadsRef.current = [];
    storeOwnerApi.cleanupMedia({
      media_ids: pending.map((item) => item.media_id),
      urls: pending.map((item) => item.image_url),
    });
  }, []);

  const handleCancelClose = useCallback(() => {
    flushUnsavedUploads();
    onClose();
  }, [flushUnsavedUploads, onClose]);

  useEffect(() => {
    if (open) {
      savedSuccessfullyRef.current = false;
      savingRef.current = false;
    } else {
      flushUnsavedUploads();
    }
  }, [open, flushUnsavedUploads]);

  useEffect(() => {
    isMountedRef.current = true;
    const handlePageHide = () => {
      flushUnsavedUploads();
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      isMountedRef.current = false;
      window.removeEventListener('pagehide', handlePageHide);
      flushUnsavedUploads();
    };
  }, [flushUnsavedUploads]);

  useEffect(() => {
    if (!open || !productId) return;

    let active = true;
    storeOwnerApi
      .getProduct(productId)
      .then((p) => {
        if (!active) return;
        setName(p.name);
        setSku(p.sku);
        setCategoryId(p.category_id ? String(p.category_id) : '');
        setRegularPrice(String(p.regular_price));
        setDiscountPrice(p.discount_price ? String(p.discount_price) : '');
        setStockQuantity(String(p.stock_quantity));
        setLowStockThreshold(String(p.low_stock_threshold ?? 5));
        setStatus(p.status);
        setIsFeatured(Boolean(p.is_featured));
        setFreeShipping(Boolean(p.free_shipping));
        setDescription(p.description || '');
        const rawImages = p.images || [];
        const hasPrimary = rawImages.some((img) => Boolean(img.is_primary));
        setImages(
          rawImages.map((img, i) => ({
            id: img.id,
            image_url: img.image_url,
            media_id: img.media_id ?? null,
            is_primary: hasPrimary ? Boolean(img.is_primary) : i === 0,
          })),
        );

        const loadedSpecs =
          p.specifications && typeof p.specifications === 'object'
            ? Object.entries(p.specifications)
                .filter(([k, v]) => k.trim() !== '' && String(v).trim() !== '')
                .map(([key, value]) => ({ key, value: String(value) }))
            : [];
        setSpecRows(loadedSpecs);

        const loadedVariants = Array.isArray(p.variants) ? p.variants : [];
        if (loadedVariants.length > 0) {
          setHasVariants(true);

          const rawAttrs = Array.isArray(p.attributes)
            ? p.attributes
                .filter(
                  (a) =>
                    a.name &&
                    Array.isArray(a.values) &&
                    a.values.length > 0,
                )
                .map((a) => ({
                  name: a.name,
                  values: a.values as string[],
                }))
            : [];

          if (rawAttrs.length > 0) {
            setVariantAttributes(rawAttrs.slice(0, 2));
          } else {
            const inferredMap = new Map<string, Set<string>>();
            loadedVariants.forEach((v) => {
              if (v.attributes && typeof v.attributes === 'object') {
                Object.entries(v.attributes).forEach(([k, val]) => {
                  if (!inferredMap.has(k)) inferredMap.set(k, new Set());
                  if (String(val).trim()) inferredMap.get(k)!.add(String(val).trim());
                });
              }
            });
            if (inferredMap.size > 0) {
              setVariantAttributes(
                Array.from(inferredMap.entries())
                  .slice(0, 2)
                  .map(([attrName, vals]) => ({
                    name: attrName,
                    values: Array.from(vals),
                  })),
              );
            } else {
              setVariantAttributes([
                {
                  name: 'Option',
                  values: loadedVariants.map((v) => v.name),
                },
              ]);
            }
          }

          setVariantRows(
            loadedVariants.map((v) => {
              const attrs =
                v.attributes &&
                typeof v.attributes === 'object' &&
                Object.keys(v.attributes).length > 0
                  ? Object.fromEntries(
                      Object.entries(v.attributes).map(([k, val]) => [
                        k,
                        String(val),
                      ]),
                    )
                  : { Option: v.name };
              return {
                id: v.id,
                key: buildVariantKey(attrs),
                name: v.name,
                sku: v.sku || '',
                price: String(v.price ?? ''),
                compare_at_price:
                  v.compare_at_price !== null &&
                  v.compare_at_price !== undefined
                    ? String(v.compare_at_price)
                    : '',
                stock_quantity: String(v.stock_quantity ?? 0),
                attributes: attrs,
                image_url: v.image_url ?? null,
                is_active: v.is_active !== false,
              };
            }),
          );
        } else {
          setHasVariants(false);
          setVariantAttributes([]);
          setVariantRows([]);
        }
      })
      .catch((err) => {
        if (!active) return;
        showToast(
          err instanceof ApiError ? err.message : 'Unable to load product.',
        );
        onClose();
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, productId, showToast, onClose]);

  const uploadProductImageFiles = async (rawFiles: File[]) => {
    if (rawFiles.length === 0) return;
    const validFiles: File[] = [];
    for (const file of rawFiles) {
      const err = validateUploadFile(file, 'image');
      if (err) {
        showToast(err);
        continue;
      }
      validFiles.push(file);
    }
    if (validFiles.length === 0) return;

    const remainingSlots = Math.max(0, 8 - images.length);
    if (remainingSlots === 0) {
      showToast('Maximum of 8 product images allowed.');
      return;
    }
    const filesToUpload = validFiles.slice(0, remainingSlots);
    setUploadingImg(true);
    try {
      let uploadedCount = 0;
      for (const file of filesToUpload) {
        if (!isMountedRef.current) break;
        const media = await storeOwnerApi.uploadProductImage(file);
        if (!isMountedRef.current) {
          storeOwnerApi.cleanupMedia({
            media_ids: [media.id],
            urls: [media.secure_url],
          });
          break;
        }
        unsavedUploadsRef.current.push({
          media_id: media.id,
          image_url: media.secure_url,
        });
        uploadedCount += 1;
        setImages((prev) => {
          const hasPrimary = prev.some((item) => item.is_primary);
          return [
            ...prev,
            {
              image_url: media.secure_url,
              media_id: media.id,
              is_primary: !hasPrimary && prev.length === 0,
            },
          ];
        });
      }
      if (isMountedRef.current && uploadedCount > 0) {
        showToast('Image uploaded.');
      }
    } catch (err) {
      if (isMountedRef.current) {
        showToast(
          err instanceof ApiError ? err.message : 'Image upload failed.',
        );
      }
    } finally {
      if (isMountedRef.current) {
        setUploadingImg(false);
      }
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    await uploadProductImageFiles(files);
  };

  const handleProductDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setDraggingImages(false);
    if (uploadingImg) return;
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      void uploadProductImageFiles(files);
    }
  };

  const handleSetPrimaryImage = (idx: number) => {
    setImages((prev) =>
      prev.map((item, i) => ({
        ...item,
        is_primary: i === idx,
      })),
    );
  };

  const handleRemoveImage = (idx: number) => {
    const target = images[idx];
    if (target) {
      const matched = unsavedUploadsRef.current.find(
        (u) =>
          (target.media_id && u.media_id === target.media_id) ||
          u.image_url === target.image_url,
      );
      if (matched) {
        unsavedUploadsRef.current = unsavedUploadsRef.current.filter(
          (u) => u !== matched,
        );
        storeOwnerApi.cleanupMedia({
          media_ids: [matched.media_id],
          urls: [matched.image_url],
        });
      }
    }

    setImages((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length > 0 && !next.some((item) => item.is_primary)) {
        return next.map((item, i) => ({ ...item, is_primary: i === 0 }));
      }
      return next;
    });
  };

  const handleUploadVariantImage = async (file: File): Promise<string | null> => {
    try {
      const media = await storeOwnerApi.uploadProductImage(file);
      if (!isMountedRef.current) {
        storeOwnerApi.cleanupMedia({
          media_ids: [media.id],
          urls: [media.secure_url],
        });
        return null;
      }
      unsavedUploadsRef.current.push({
        media_id: media.id,
        image_url: media.secure_url,
      });
      showToast('Variant image uploaded.');
      return media.secure_url;
    } catch (err) {
      if (isMountedRef.current) {
        showToast(
          err instanceof ApiError ? err.message : 'Variant image upload failed.',
        );
      }
      return null;
    }
  };

  const submitProduct = async (
    forcedStatus?: 'draft' | 'published' | 'archived',
  ) => {
    if (savingRef.current) return;
    if (!name.trim()) {
      showToast('Please enter a Product name.');
      return;
    }

    const lowThresholdNum =
      lowStockThreshold.trim() === '' ? 5 : Number(lowStockThreshold);
    if (
      !Number.isFinite(lowThresholdNum) ||
      !Number.isInteger(lowThresholdNum) ||
      lowThresholdNum < 0
    ) {
      showToast('Low stock threshold must be a non-negative whole number.');
      return;
    }

    let regularNum: number;
    let discountNum: number | null = null;
    let stockNum: number;

    let normalizedAttributes: { name: string; values: string[] }[] = [];
    const normalizedVariants: {
      id?: number;
      sku?: string | null;
      name: string;
      price: number;
      compare_at_price?: number | null;
      stock_quantity: number;
      attributes?: Record<string, string> | null;
      image_url?: string | null;
      is_active?: boolean;
      sort_order?: number;
    }[] = [];

    if (hasVariants) {
      normalizedAttributes = variantAttributes
        .slice(0, 2)
        .map((g) => ({
          name: g.name.trim(),
          values: g.values.map((v) => v.trim()).filter(Boolean),
        }))
        .filter((g) => g.name.length > 0 && g.values.length > 0);

      if (normalizedAttributes.length === 0 || variantRows.length === 0) {
        showToast(
          'Add at least one option name and value, or turn off product variants.',
        );
        return;
      }

      const activeRows = variantRows.filter((r) => r.is_active);
      if (activeRows.length === 0) {
        showToast('Keep at least one variant active.');
        return;
      }

      for (let i = 0; i < variantRows.length; i += 1) {
        const row = variantRows[i];
        const pNum = Number(row.price);
        if (!Number.isFinite(pNum) || pNum <= 0) {
          showToast(`Enter a valid price greater than $0.00 for "${row.name}".`);
          return;
        }
        let compareNum: number | null = null;
        if (row.compare_at_price.trim() !== '') {
          const parsedCompare = Number(row.compare_at_price);
          if (!Number.isFinite(parsedCompare) || parsedCompare <= pNum) {
            showToast(
              `Compare-at price for "${row.name}" must be higher than $${pNum.toFixed(2)}.`,
            );
            return;
          }
          compareNum = parsedCompare;
        }
        const sNum = Number(row.stock_quantity);
        if (
          row.stock_quantity.trim() === '' ||
          !Number.isFinite(sNum) ||
          !Number.isInteger(sNum) ||
          sNum < 0
        ) {
          showToast(
            `Stock for "${row.name}" must be a non-negative whole number.`,
          );
          return;
        }

        normalizedVariants.push({
          id: row.id,
          sku: row.sku.trim() || null,
          name: row.name,
          price: pNum,
          compare_at_price: compareNum,
          stock_quantity: sNum,
          attributes: row.attributes,
          image_url: row.image_url,
          is_active: row.is_active,
          sort_order: i,
        });
      }

      const activePrices = normalizedVariants
        .filter((v) => v.is_active !== false)
        .map((v) => v.price);
      regularNum = Math.min(...activePrices);
      stockNum = normalizedVariants
        .filter((v) => v.is_active !== false)
        .reduce((sum, v) => sum + v.stock_quantity, 0);
    } else {
      if (!regularPrice.trim()) {
        showToast('Please enter a Regular price.');
        return;
      }
      regularNum = Number(regularPrice);
      if (!Number.isFinite(regularNum) || regularNum <= 0) {
        showToast('Regular price must be greater than $0.00.');
        return;
      }

      if (discountPrice.trim() !== '') {
        const parsedDiscount = Number(discountPrice);
        if (
          !Number.isFinite(parsedDiscount) ||
          parsedDiscount <= 0 ||
          parsedDiscount >= regularNum
        ) {
          showToast(
            'Discount price must be greater than $0.00 and less than regular price.',
          );
          return;
        }
        discountNum = parsedDiscount;
      }

      stockNum = Number(stockQuantity);
      if (
        stockQuantity.trim() === '' ||
        !Number.isFinite(stockNum) ||
        !Number.isInteger(stockNum) ||
        stockNum < 0
      ) {
        showToast('Stock quantity must be a non-negative whole number.');
        return;
      }
    }

    const cleanSpecs: Record<string, string> = {};
    for (const row of specRows) {
      const k = row.key.trim();
      const v = row.value.trim();
      if (k && v) {
        cleanSpecs[k] = v;
      }
    }

    const finalStatus = forcedStatus ?? status;
    const effectiveCategory = categoryId ? Number(categoryId) : null;
    const existingImageMetaByUrl = new Map(
      images.map((img) => [img.image_url, img]),
    );

    const normalizedImages = hasVariants
      ? (() => {
          const orderedVariants = [
            ...normalizedVariants.filter((v) => v.is_active !== false),
            ...normalizedVariants.filter((v) => v.is_active === false),
          ];
          const seenUrls = new Set<string>();
          const derived: {
            id?: number;
            image_url: string;
            media_id?: number | null;
            sort_order: number;
            is_primary: boolean;
          }[] = [];

          for (const v of orderedVariants) {
            const url = v.image_url?.trim();
            if (!url || seenUrls.has(url)) continue;
            seenUrls.add(url);
            const matchedMeta = existingImageMetaByUrl.get(url);
            derived.push({
              id: matchedMeta?.id,
              image_url: url,
              media_id: matchedMeta?.media_id ?? null,
              sort_order: derived.length,
              is_primary: derived.length === 0,
            });
            if (derived.length >= 8) break;
          }
          return derived;
        })()
      : images.map((img, idx) => ({
          id: img.id,
          image_url: img.image_url,
          media_id: img.media_id ?? null,
          sort_order: idx,
          is_primary: img.is_primary,
        }));

    const payload = {
      name: name.trim(),
      sku: sku.trim() || null,
      category_id: effectiveCategory,
      regular_price: regularNum,
      discount_price: discountNum,
      stock_quantity: stockNum,
      low_stock_threshold: lowThresholdNum,
      status: finalStatus,
      is_featured: isFeatured,
      free_shipping: freeShipping,
      description: description.trim() || null,
      specifications: Object.keys(cleanSpecs).length > 0 ? cleanSpecs : null,
      images: normalizedImages,
      attributes: hasVariants ? normalizedAttributes : [],
      variants: hasVariants ? normalizedVariants : [],
    };

    const primaryImg =
      normalizedImages.find((img) => img.is_primary) ||
      normalizedImages[0] ||
      null;
    const matchedCategory = effectiveCategory
      ? categories.find((c) => c.id === effectiveCategory) || null
      : null;

    const optimisticProduct: SellerProductItem = {
      id: isEdit && productId ? productId : -Date.now(),
      name: payload.name,
      slug: payload.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, ''),
      sku: payload.sku || 'AUTO-SKU',
      regular_price: String(regularNum),
      discount_price: discountNum !== null ? String(discountNum) : null,
      stock_quantity: stockNum,
      low_stock_threshold: payload.low_stock_threshold,
      status: payload.status,
      is_featured: payload.is_featured,
      free_shipping: payload.free_shipping,
      description: payload.description,
      specifications: payload.specifications,
      attributes: payload.attributes,
      variants: payload.variants.map((v, idx) => ({
        id: v.id ?? -(idx + 1),
        name: v.name,
        sku: v.sku ?? null,
        price: v.price,
        compare_at_price: v.compare_at_price ?? null,
        stock_quantity: v.stock_quantity,
        image_url: v.image_url ?? null,
        attributes: v.attributes ?? null,
        is_active: v.is_active !== false,
        sort_order: v.sort_order ?? idx,
      })),
      category: matchedCategory
        ? { id: matchedCategory.id, name: matchedCategory.name }
        : null,
      primary_image: primaryImg ? { image_url: primaryImg.image_url } : null,
      created_at: new Date().toISOString(),
    };

    let rollbackFn: (() => void) | undefined;
    savingRef.current = true;
    setSaving(true);
    try {
      const res = await runOptimisticMutation({
        label: isEdit ? 'Update product' : 'Create product',
        applyOptimistic: () => {
          rollbackFn = onOptimisticSave?.(
            optimisticProduct,
            Boolean(isEdit && productId),
          );
        },
        commit: () =>
          isEdit && productId
            ? storeOwnerApi.updateProduct(productId, payload)
            : storeOwnerApi.createProduct(payload),
        onSuccess: () => {
          savedSuccessfullyRef.current = true;
          unsavedUploadsRef.current = [];
          showToast(
            isEdit
              ? 'Product updated.'
              : finalStatus === 'draft'
                ? 'Saved as draft.'
                : 'Product published.',
          );
          onClose();
          void Promise.all([onSaved(), refreshCatalog()]);
        },
        rollback: () => {
          rollbackFn?.();
        },
        offlineRequest: {
          path:
            isEdit && productId
              ? `/store-owner/products/${productId}`
              : '/store-owner/products',
          method: isEdit && productId ? 'PUT' : 'POST',
          body: payload,
          dedupeKey:
            isEdit && productId ? `seller-prod-edit-${productId}` : undefined,
        },
        onReconcileAfterOffline: () => {
          void Promise.all([onSaved(), refreshCatalog()]);
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to save product.',
      });
      if (res.status === 'queued') {
        savedSuccessfullyRef.current = true;
        unsavedUploadsRef.current = [];
        onClose();
      }
    } finally {
      savingRef.current = false;
      if (isMountedRef.current) {
        setSaving(false);
      }
    }
  };

  const selectedCategoryObj = categories.find(
    (c) => String(c.id) === categoryId,
  );
  const categoryPreset = resolveCategoryPreset(
    selectedCategoryObj?.slug || selectedCategoryObj?.name,
  );

  const activeVariantDrafts = variantRows.filter((r) => r.is_active);
  const activeVariantPrices = activeVariantDrafts
    .map((r) => Number(r.price))
    .filter((n) => Number.isFinite(n) && n > 0);
  const variantMinPrice =
    activeVariantPrices.length > 0 ? Math.min(...activeVariantPrices) : 0;
  const variantMaxPrice =
    activeVariantPrices.length > 0 ? Math.max(...activeVariantPrices) : 0;
  const variantTotalStock = activeVariantDrafts.reduce(
    (sum, r) => sum + Math.max(0, Number(r.stock_quantity) || 0),
    0,
  );

  const parsedRegular = Number(regularPrice) || 0;
  const parsedDiscount = Number(discountPrice) || 0;
  const effectivePrice =
    parsedDiscount > 0 && parsedDiscount < parsedRegular
      ? parsedDiscount
      : parsedRegular;
  const discountPct =
    parsedDiscount > 0 && parsedDiscount < parsedRegular
      ? Math.min(
          99,
          Math.max(
            1,
            Math.round(
              ((parsedRegular - parsedDiscount) / parsedRegular) * 100,
            ),
          ),
        )
      : 0;
  const previewSlug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const formId = 'seller-product-modal-form';

  return (
    <DashboardModal
      open={open}
      onClose={handleCancelClose}
      title={isEdit ? 'Edit product' : 'Add new product'}
      subtitle="Create a listing with options, pricing, photos, specs, and inventory."
      fullscreen
      footer={
        <div className="w-full flex flex-nowrap items-center justify-end gap-2">
          <SellerToolbarButton disabled={saving} onClick={handleCancelClose}>
            Cancel
          </SellerToolbarButton>
          <SellerToolbarButton
            disabled={saving || uploadingImg || loading}
            onClick={() => void submitProduct('draft')}
          >
            Save as draft
          </SellerToolbarButton>
          <SellerPrimaryButton
            type="submit"
            form={formId}
            disabled={saving || uploadingImg || loading}
          >
            {saving ? 'Saving...' : isEdit ? 'Save product' : 'Publish product'}
          </SellerPrimaryButton>
        </div>
      }
    >
      <SkeletonReveal
        loading={loading}
        skeleton={<SellerTableSkeleton rows={5} />}
      >
        <form
          id={formId}
          onSubmit={(e) => {
            e.preventDefault();
            void submitProduct();
          }}
          className="flex flex-col gap-3 max-w-[1440px] mx-auto w-full"
        >
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2.25fr)_minmax(320px,380px)] gap-4 items-start">
            <div className="flex flex-col gap-2.5">
              <SellerCard padding="md" className="flex flex-col gap-3">
                <h2 className="text-[14.5px] font-semibold text-[#111111]">
                  Basic information
                </h2>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-[#111111]">
                    Product name
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={150}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Studio Wireless Headphones — ANC Edition"
                    className="h-[38px] border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] px-3.5 text-[13px] outline-none"
                  />
                </label>
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[#111111]">
                      Product description
                    </span>
                    {categoryPreset.descriptionTemplates.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-[#8a8a8a]">
                          Insert template:
                        </span>
                        {categoryPreset.descriptionTemplates.map((tpl) => (
                          <button
                            key={tpl.label}
                            type="button"
                            onClick={() =>
                              setDescription((prev) =>
                                prev.trim()
                                  ? `${prev.trim()}\n\n${tpl.content}`
                                  : tpl.content,
                              )
                            }
                            className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#ffefe6] text-[#ff6e20] hover:bg-[#ff6e20] hover:text-white transition-colors cursor-pointer"
                          >
                            + {tpl.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Detailed specifications, warranty coverage, what's in the box..."
                    className="border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] p-3 text-[13px] outline-none"
                  />
                </div>
              </SellerCard>

              <SellerSpecsEditor
                specs={specRows}
                onChangeSpecs={setSpecRows}
                categoryPreset={categoryPreset}
              />

              {!hasVariants && (
              <SellerCard padding="sm" className="flex flex-col gap-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14.5px] font-semibold text-[#111111]">
                      Product media
                    </h2>
                    <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                      Upload up to 8 images (PNG, JPG, WebP) and choose a
                      primary cover image.
                    </p>
                  </div>
                  <span className="text-[11.5px] font-semibold text-[#8a8a8a] tabular-nums">
                    {images.length} / 8
                  </span>
                </div>
                <div className="flex flex-wrap items-stretch gap-3">
                  {images.map((img, idx) => (
                    <div
                      key={`${img.id ?? 'new'}-${img.image_url}-${idx}`}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          'application/x-kova-image-url',
                          img.image_url,
                        );
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      title="Drag onto a color option below to assign"
                      className={`relative border rounded-[10px] p-1.5 w-[114px] flex flex-col gap-1.5 cursor-grab active:cursor-grabbing ${
                        img.is_primary
                          ? 'border-[#ff6e20] bg-[#fff8f4]'
                          : 'border-[#ececec] bg-white'
                      }`}
                    >
                      {img.is_primary && (
                        <span className="absolute top-2.5 left-2.5 bg-[#ff6e20] text-white text-[9.5px] font-bold px-2 py-0.5 rounded-[6px]">
                          Primary
                        </span>
                      )}
                      <img
                        src={img.image_url}
                        alt=""
                        className="w-full h-[88px] object-cover rounded-[8px]"
                      />
                      <div className="flex items-center justify-between text-[10.5px] px-0.5 gap-1">
                        <button
                          type="button"
                          onClick={() => handleSetPrimaryImage(idx)}
                          className={`font-semibold transition-colors cursor-pointer rounded-[6px] ${
                            img.is_primary
                              ? 'text-[#ff6e20]'
                              : 'text-[#555555] hover:text-[#ff6e20]'
                          }`}
                        >
                          {img.is_primary ? 'Main' : 'Set main'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(idx)}
                          className="text-[#e5322d] hover:underline font-semibold cursor-pointer rounded-[6px]"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}

                  {images.length < 8 && (
                    <label
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'copy';
                        if (!draggingImages) setDraggingImages(true);
                      }}
                      onDragLeave={() => setDraggingImages(false)}
                      onDrop={handleProductDrop}
                      className={`flex-1 min-w-[220px] min-h-[114px] border border-dashed transition-all px-4 py-5 flex flex-col items-center justify-center gap-1 cursor-pointer text-center rounded-[10px] ${
                        draggingImages
                          ? 'border-[#ff6e20] bg-[#ffefe6] ring-2 ring-[#ff6e20]/25'
                          : 'border-[#ff6e20]/70 bg-[#fffaf7] hover:bg-[#ffefe6]/60'
                      }`}
                    >
                      <FigmaIcon
                        name="upload"
                        className="w-5 h-5 text-[#ff6e20]"
                      />
                      <span className="text-[13px] font-semibold text-[#ff6e20]">
                        {uploadingImg
                          ? 'Uploading images...'
                          : draggingImages
                            ? 'Drop images here'
                            : 'Drag & drop or click to upload'}
                      </span>
                      <span className="text-[11px] text-[#8a8a8a]">
                        Any browser image · Max 20MB
                      </span>
                      <input
                        type="file"
                        multiple
                        disabled={uploadingImg}
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </SellerCard>
              )}

              <SellerVariantBuilder
                enabled={hasVariants}
                onToggleEnabled={setHasVariants}
                attributes={variantAttributes}
                onChangeAttributes={setVariantAttributes}
                variants={variantRows}
                onChangeVariants={setVariantRows}
                productImages={[]}
                onUploadVariantImage={handleUploadVariantImage}
                categoryPreset={categoryPreset}
                basePrice={regularPrice}
                onShowToast={showToast}
              />

              {!hasVariants ? (
                <SellerCard padding="md" className="flex flex-col gap-3">
                  <div>
                    <h2 className="text-[14.5px] font-semibold text-[#111111]">
                      Pricing
                    </h2>
                    <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                      Set regular and optional promotional prices in USD.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[12px] font-semibold text-[#111111]">
                        Regular price (USD)
                      </span>
                      <input
                        type="number"
                        required
                        step="0.01"
                        min={0}
                        value={regularPrice}
                        onChange={(e) => setRegularPrice(e.target.value)}
                        placeholder="0.00"
                        className="h-[38px] border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] px-3.5 text-[13px] outline-none"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-[12px] font-semibold text-[#111111]">
                        Sale / Discount price (USD, optional)
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={discountPrice}
                        onChange={(e) => setDiscountPrice(e.target.value)}
                        placeholder="Optional promo price"
                        className="h-[38px] border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] px-3.5 text-[13px] outline-none"
                      />
                      <span className="text-[11px] text-[#029500] font-medium">
                        {discountPct > 0
                          ? `Shows -${discountPct}% discount ($${effectivePrice.toFixed(2)} USD)`
                          : 'Leave blank if not on sale'}
                      </span>
                    </label>
                  </div>
                </SellerCard>
              ) : (
                <SellerCard padding="md" className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-[14.5px] font-semibold text-[#111111]">
                        Pricing &amp; stock synced from variants
                      </h2>
                      <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                        Catalog price and inventory automatically reflect your
                        active variant prices and stock.
                      </p>
                    </div>
                    <span className="text-[15px] font-bold text-[#ff6e20] tabular-nums">
                      {variantMinPrice > 0
                        ? variantMaxPrice > variantMinPrice + 0.001
                          ? `$${variantMinPrice.toFixed(2)} – $${variantMaxPrice.toFixed(2)}`
                          : `$${variantMinPrice.toFixed(2)}`
                        : '$0.00'}
                    </span>
                  </div>
                </SellerCard>
              )}

              <SellerCard padding="md" className="flex flex-col gap-3">
                <h2 className="text-[14.5px] font-semibold text-[#111111]">
                  Inventory &amp; SKU
                </h2>
                <div
                  className={`grid grid-cols-1 ${hasVariants ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-4`}
                >
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-[#111111]">
                        Base SKU (optional)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSku(generateClientSku(name || 'PRODUCT'))
                        }
                        className="text-[11px] font-semibold text-[#ff6e20] hover:underline cursor-pointer"
                      >
                        Auto-generate
                      </button>
                    </div>
                    <input
                      type="text"
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      placeholder="Auto-generated if left blank"
                      className="h-[38px] border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] px-3.5 text-[13px] font-mono outline-none"
                    />
                  </div>
                  {!hasVariants ? (
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[12px] font-semibold text-[#111111]">
                        Stock quantity
                      </span>
                      <input
                        type="number"
                        required
                        min={0}
                        value={stockQuantity}
                        onChange={(e) => setStockQuantity(e.target.value)}
                        className="h-[38px] border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] px-3.5 text-[13px] outline-none"
                      />
                    </label>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[12px] font-semibold text-[#111111]">
                        Total variant stock
                      </span>
                      <div className="h-[38px] bg-[#fafafa] border border-[#ececec] rounded-[10px] px-3.5 flex items-center text-[13px] font-semibold text-[#111111] tabular-nums">
                        {variantTotalStock} units across{' '}
                        {activeVariantDrafts.length} active
                      </div>
                    </div>
                  )}
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-[#111111]">
                      Low stock threshold
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={lowStockThreshold}
                      onChange={(e) => setLowStockThreshold(e.target.value)}
                      className="h-[38px] border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] px-3.5 text-[13px] outline-none"
                    />
                  </label>
                </div>
              </SellerCard>
            </div>

            <div className="flex flex-col gap-2.5">
              <SellerCard padding="md" className="flex flex-col gap-3.5">
                <h2 className="text-[14.5px] font-semibold text-[#111111]">
                  Product status
                </h2>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-[#111111]">
                    Visibility
                  </span>
                  <SelectDropdown
                    ariaLabel="Product visibility status"
                    value={status}
                    onChange={(val) =>
                      setStatus(val as 'draft' | 'published' | 'archived')
                    }
                    options={[
                      {
                        value: 'published',
                        label: 'Published — Visible on Marketplace',
                      },
                      {
                        value: 'draft',
                        label: 'Draft — Hidden from buyers',
                      },
                      { value: 'archived', label: 'Archived' },
                    ]}
                    className="kova-seller-select h-[38px] border border-[#ececec] rounded-[10px] px-3 text-[13px] bg-white outline-none"
                  />
                </label>
                <div className="pt-0.5">
                  <SellerStatusBadge
                    label="Track inventory enabled"
                    tone="green"
                  />
                </div>
                <div className="pt-2.5 mt-1 border-t border-[#f1f1f1] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[12.5px] font-semibold text-[#111111]">
                      Feature on my storefront
                    </p>
                    <p className="text-[11px] text-[#8a8a8a] leading-snug mt-0.5">
                      Highlight this product in your store&apos;s featured
                      section.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={isFeatured}
                    onChange={setIsFeatured}
                    ariaLabel="Toggle feature on my storefront"
                  />
                </div>

                <div className="pt-2.5 mt-1 border-t border-[#f1f1f1] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[12.5px] font-semibold text-[#111111]">
                      Free shipping
                    </p>
                    <p className="text-[11px] text-[#8a8a8a] leading-snug mt-0.5">
                      Offer free delivery for this product regardless of minimum
                      order amount.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={freeShipping}
                    onChange={setFreeShipping}
                    ariaLabel="Toggle free shipping"
                  />
                </div>
              </SellerCard>

              <SellerCard padding="md" className="flex flex-col gap-3.5">
                <div>
                  <h2 className="text-[14.5px] font-semibold text-[#111111]">
                    Organization
                  </h2>
                  <p className="text-[11.5px] text-[#8a8a8a] mt-0.5">
                    Optional — leave blank if not applicable.
                  </p>
                </div>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-[#111111]">
                    Category (optional)
                  </span>
                  <SelectDropdown
                    ariaLabel="Category"
                    value={categoryId}
                    onChange={setCategoryId}
                    options={[
                      { value: '', label: 'No category' },
                      ...categories.map((c) => ({
                        value: String(c.id),
                        label: c.name,
                      })),
                    ]}
                    className="kova-seller-select h-[38px] border border-[#ececec] rounded-[10px] px-3 text-[13px] bg-white outline-none"
                  />
                </label>
              </SellerCard>

              <SellerCard padding="md" className="flex flex-col gap-2.5">
                <h2 className="text-[14.5px] font-semibold text-[#111111]">
                  Buyer &amp; search preview
                </h2>
                <div className="bg-[#fafafa] border border-[#ececec] rounded-[10px] p-2.5 flex items-center gap-2.5">
                  <div className="w-12 h-12 rounded-[8px] bg-white border border-[#ececec] overflow-hidden shrink-0 flex items-center justify-center">
                    {(() => {
                      const previewImg = hasVariants
                        ? activeVariantDrafts.find((v) => v.image_url)
                            ?.image_url ??
                          (images.find((i) => i.is_primary) ?? images[0])
                            ?.image_url
                        : (images.find((i) => i.is_primary) ?? images[0])
                            ?.image_url;
                      return previewImg ? (
                        <img
                          src={previewImg}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <FigmaIcon
                          name="package"
                          className="w-5 h-5 text-[#979797]"
                        />
                      );
                    })()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-semibold text-[#111111] truncate">
                      {name.trim() || 'Your product title'}
                    </p>
                    <p className="text-[13px] font-bold text-[#ff6e20] tabular-nums">
                      {hasVariants
                        ? variantMinPrice > 0
                          ? variantMaxPrice > variantMinPrice + 0.001
                            ? `$${variantMinPrice.toFixed(2)} – $${variantMaxPrice.toFixed(2)}`
                            : `$${variantMinPrice.toFixed(2)}`
                          : '$0.00'
                        : `$${effectivePrice.toFixed(2)}`}
                    </p>
                    {hasVariants && variantAttributes[0]?.values.length > 0 && (
                      <div className="flex items-center gap-1 mt-1">
                        {isColorAttributeName(variantAttributes[0].name)
                          ? variantAttributes[0].values
                              .slice(0, 5)
                              .map((val) => {
                                const hex = getColorSwatchHex(val);
                                return hex ? (
                                  <span
                                    key={val}
                                    title={val}
                                    className="w-2.5 h-2.5 rounded-full border border-black/15"
                                    style={{ backgroundColor: hex }}
                                  />
                                ) : null;
                              })
                          : null}
                        <span className="text-[10.5px] text-[#767676]">
                          {activeVariantDrafts.length} options
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                <p className="text-[13px] font-semibold text-[#ff6e20] truncate">
                  {name.trim() || 'Your product title'} |{' '}
                  {user?.store?.name || 'Kova Store'}
                </p>
                <p className="text-[11.5px] text-[#029500] truncate">
                  www.kovashops.store/product/{previewSlug || 'product-slug'}
                </p>
                <p className="text-[12px] text-[#767676] line-clamp-2 leading-relaxed">
                  {description.trim() ||
                    'Add a clear description so Cambodia buyers find your listing faster.'}
                </p>
              </SellerCard>
            </div>
          </div>
        </form>
      </SkeletonReveal>
    </DashboardModal>
  );
}

export function SellerProductFormPage() {
  const { productId } = useParams<{ productId: string }>();
  return (
    <Navigate
      to={
        productId
          ? `/seller/products?edit=${encodeURIComponent(productId)}`
          : '/seller/products?add=1'
      }
      replace
    />
  );
}

type InventoryTab = 'all' | 'low' | 'out' | 'history';

export function SellerInventoryPage() {
  const { showToast } = useStore();
  const [tab, setTab] = useState<InventoryTab>('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 200);
  const [invPage, setInvPage] = useState(1);
  const [invPerPage, setInvPerPage] = useState(10);

  const [products, setProducts] = useState<SellerProductItem[]>([]);
  const [movements, setMovements] = useState<InventoryMovementItem[]>([]);
  const [movPage, setMovPage] = useState(1);
  const [movLastPage, setMovLastPage] = useState(1);
  const [movTotal, setMovTotal] = useState(0);
  const [movPerPage, setMovPerPage] = useState(10);
  const [loading, setLoading] = useState(true);

  const [selectedProductId, setSelectedProductId] = useState<number>(0);
  const [selectedVariantId, setSelectedVariantId] = useState<number>(0);
  const [type, setType] = useState<'restock' | 'adjustment'>('restock');
  const [qtyChange, setQtyChange] = useState('10');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const invReqIdRef = useRef(0);

  const loadData = useCallback(async () => {
    const reqId = ++invReqIdRef.current;
    try {
      const [allProds, movRes] = await Promise.all([
        fetchAllSellerProducts(),
        storeOwnerApi.getInventoryMovements(movPage, movPerPage),
      ]);
      if (reqId !== invReqIdRef.current) return;
      setProducts(allProds);
      setMovements(movRes.data);
      setMovLastPage(movRes.last_page);
      setMovTotal(movRes.total);
      setSelectedProductId((prev) => prev || allProds[0]?.id || 0);
    } catch (err) {
      if (reqId !== invReqIdRef.current) return;
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load inventory.',
      );
    } finally {
      if (reqId === invReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [showToast, movPage, movPerPage]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const totalUnits = products.reduce((sum, p) => sum + p.stock_quantity, 0);
  const totalValue = products.reduce(
    (sum, p) =>
      sum + p.stock_quantity * Number(p.discount_price || p.regular_price),
    0,
  );
  const inStockProducts = products.filter(
    (p) => p.stock_quantity > (p.low_stock_threshold ?? 5),
  );
  const inStockUnits = inStockProducts.reduce(
    (sum, p) => sum + p.stock_quantity,
    0,
  );
  const lowProducts = products.filter(
    (p) =>
      p.stock_quantity > 0 && p.stock_quantity <= (p.low_stock_threshold ?? 5),
  );
  const outProducts = products.filter((p) => p.stock_quantity === 0);

  const filteredProducts = useMemo(() => {
    const tierList =
      tab === 'low' ? lowProducts : tab === 'out' ? outProducts : products;
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return tierList;
    return tierList.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q),
    );
  }, [tab, products, lowProducts, outProducts, debouncedSearch]);

  const filteredMovements = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return movements;
    return movements.filter(
      (m) =>
        (m.product?.name || '').toLowerCase().includes(q) ||
        (m.product?.sku || '').toLowerCase().includes(q) ||
        (m.notes || '').toLowerCase().includes(q),
    );
  }, [movements, debouncedSearch]);

  const invLastPage = Math.max(
    1,
    Math.ceil(filteredProducts.length / invPerPage),
  );
  const invSafePage = Math.max(1, Math.min(invPage, invLastPage));
  const invPaged = filteredProducts.slice(
    (invSafePage - 1) * invPerPage,
    invSafePage * invPerPage,
  );

  // Client-side slicing fallback if backend ignores per_page and returns > movPerPage rows in a single page
  const movShouldClientSlice =
    movLastPage === 1 && filteredMovements.length > movPerPage;
  const movDisplayTotal = movShouldClientSlice
    ? filteredMovements.length
    : search.trim()
      ? filteredMovements.length
      : movTotal || filteredMovements.length;
  const movDisplayLastPage = movShouldClientSlice
    ? Math.max(1, Math.ceil(filteredMovements.length / movPerPage))
    : Math.max(1, movLastPage);
  const movSafePage = Math.max(1, Math.min(movPage, movDisplayLastPage));
  const displayedMovements = movShouldClientSlice
    ? filteredMovements.slice(
        (movSafePage - 1) * movPerPage,
        movSafePage * movPerPage,
      )
    : filteredMovements;

  const selectedProduct = products.find((p) => p.id === selectedProductId);
  const activeVariants = useMemo(
    () =>
      (selectedProduct?.variants || []).filter((v) => v.is_active !== false),
    [selectedProduct],
  );
  const effectiveVariant =
    activeVariants.find((v) => v.id === selectedVariantId) ??
    activeVariants[0] ??
    null;
  const deltaNum = Number(qtyChange) || 0;
  const baseStockForProjection = effectiveVariant
    ? effectiveVariant.stock_quantity
    : selectedProduct
      ? selectedProduct.stock_quantity
      : 0;
  const projectedStock = selectedProduct
    ? Math.max(0, baseStockForProjection + deltaNum)
    : 0;

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    if (
      !selectedProductId ||
      !Number.isFinite(deltaNum) ||
      !Number.isInteger(deltaNum) ||
      deltaNum === 0
    ) {
      showToast('Enter a valid non-zero whole number for quantity change.');
      return;
    }
    if (activeVariants.length > 0 && !effectiveVariant) {
      showToast('Select a variant to adjust stock.');
      return;
    }
    const targetProductId = selectedProductId;
    const targetVariantId = effectiveVariant ? effectiveVariant.id : null;
    const targetDelta = deltaNum;
    const targetType = type;
    const targetNotes = notes.trim() || undefined;
    const prevProducts = products;
    const nextStock = projectedStock;

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await runOptimisticMutation({
        label: 'Adjust inventory stock',
        applyOptimistic: () => {
          setProducts((prev) =>
            prev.map((p) => {
              if (p.id !== targetProductId) return p;
              if (targetVariantId && Array.isArray(p.variants)) {
                const updatedVariants = p.variants.map((v) =>
                  v.id === targetVariantId
                    ? { ...v, stock_quantity: nextStock }
                    : v,
                );
                const totalActiveStock = updatedVariants
                  .filter((v) => v.is_active !== false)
                  .reduce((sum, v) => sum + v.stock_quantity, 0);
                return {
                  ...p,
                  variants: updatedVariants,
                  stock_quantity: totalActiveStock,
                };
              }
              return { ...p, stock_quantity: nextStock };
            }),
          );
        },
        commit: () =>
          storeOwnerApi.adjustStock({
            product_id: targetProductId,
            variant_id: targetVariantId,
            quantity_change: targetDelta,
            type: targetType,
            notes: targetNotes,
          }),
        onSuccess: () => {
          setNotes('');
          showToast(
            `Stock updated. New available quantity: ${nextStock} units.`,
          );
          void loadData();
        },
        rollback: () => {
          setProducts(prevProducts);
        },
        offlineRequest: {
          path: '/store-owner/inventory/adjust',
          method: 'POST',
          body: {
            product_id: targetProductId,
            variant_id: targetVariantId,
            quantity_change: targetDelta,
            type: targetType,
            notes: targetNotes,
          },
          dedupeKey: `seller-inventory-adjust-${targetProductId}-${targetVariantId ?? 'base'}`,
        },
        onReconcileAfterOffline: () => {
          void loadData();
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to adjust stock.',
      });
      if (res.status === 'queued') {
        setNotes('');
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleExport = () => {
    exportRowsToCsv(
      `kova-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Product', 'SKU', 'Available', 'Low Stock Threshold', 'Status'],
      products.map((p) => [
        p.name,
        p.sku,
        p.stock_quantity,
        p.low_stock_threshold ?? 5,
        p.stock_quantity === 0
          ? 'Out of stock'
          : p.stock_quantity <= (p.low_stock_threshold ?? 5)
            ? 'Low stock'
            : 'In stock',
      ]),
    );
    showToast('Inventory snapshot exported.');
  };

  const statsItems: SellerStatItem[] = [
    {
      label: 'Total SKUs',
      value: String(products.length),
      sub: `${totalUnits.toLocaleString('en-US')} total units`,
      badge: `Est. $${totalValue.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      badgeTone: 'neutral',
      tooltip: 'Total tracked SKUs across your catalog',
    },
    {
      label: 'In Stock',
      value: String(inStockProducts.length),
      sub: `${inStockUnits.toLocaleString('en-US')} units ready`,
      badge: 'Healthy',
      badgeTone: 'green',
      tooltip: 'SKUs stocked above their low stock threshold',
    },
    {
      label: 'Low Stock',
      value: String(lowProducts.length),
      sub: 'At or below threshold',
      badge: lowProducts.length > 0 ? 'Restock' : 'Good',
      badgeTone: lowProducts.length > 0 ? 'orange' : 'green',
      tooltip: 'SKUs running low that need restocking',
    },
    {
      label: 'Out of Stock',
      value: String(outProducts.length),
      sub: 'Unavailable at checkout',
      badge: outProducts.length > 0 ? 'Urgent' : 'None',
      badgeTone: outProducts.length > 0 ? 'red' : 'green',
      tooltip: 'SKUs with 0 available units',
    },
  ];

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <>
            <div className="inline-flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All', count: products.length },
                  { id: 'low', label: 'Low Stock', count: lowProducts.length },
                  {
                    id: 'out',
                    label: 'Out of Stock',
                    count: outProducts.length,
                  },
                  {
                    id: 'history',
                    label: 'Movements',
                    count: movTotal || movements.length,
                  },
                ] as { id: InventoryTab; label: string; count: number }[]
              ).map((opt) => (
                <SellerToolbarButton
                  key={opt.id}
                  active={tab === opt.id}
                  onClick={() => {
                    setTab(opt.id);
                    setInvPage(1);
                    setMovPage(1);
                  }}
                >
                  <span>{opt.label}</span>
                  <span className="text-[11px] opacity-75 tabular-nums">
                    ({opt.count})
                  </span>
                </SellerToolbarButton>
              ))}
            </div>

            <div className="kova-seller-search-box flex items-center gap-2 rounded-[10px] border border-[#E6E6E8] bg-white px-3 h-[34px] w-full sm:w-[220px] min-w-0">
              <FigmaIcon
                name="search"
                className="w-3.5 h-3.5 text-[#979797] shrink-0"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setInvPage(1);
                  setMovPage(1);
                }}
                placeholder="Search product or SKU..."
                className="flex-1 bg-transparent text-[12.5px] text-[#111111] placeholder:text-[#979797] outline-none min-w-0"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearch('');
                    setInvPage(1);
                    setMovPage(1);
                  }}
                  className="text-[#8a8a8a] hover:text-[#111111] cursor-pointer rounded-[8px] p-0.5"
                >
                  <FigmaIcon name="x" className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </>
        }
        right={
          <SellerToolbarButton onClick={handleExport}>
            <FigmaIcon name="download" className="w-3.5 h-3.5 shrink-0" />
            <span>Export</span>
          </SellerToolbarButton>
        }
      />

      <SkeletonReveal
        loading={loading}
        skeleton={<SellerStatsStripSkeleton count={4} />}
      >
        <SellerStatsStrip items={statsItems} />
      </SkeletonReveal>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(310px,1fr)] gap-2.5 items-start">
        <SellerCard padding="sm" className="flex flex-col gap-3">
          <div className="px-0.5">
            <h2 className="text-[15px] font-semibold text-[#111111]">
              {tab === 'history'
                ? 'Stock movement history'
                : 'Stock levels & SKU ledger'}
            </h2>
            <p className="text-[12px] text-[#8a8a8a] mt-0.5">
              {tab === 'history'
                ? 'Audit trail of restocks, deductions, and order fulfillments.'
                : 'Click Adjust on any product row to restock or deduct inventory on the right.'}
            </p>
          </div>

          <SkeletonReveal
            loading={loading}
            skeleton={<SellerTableSkeleton rows={5} />}
          >
            {tab === 'history' ? (
            displayedMovements.length === 0 ? (
              <p className="py-12 text-center bg-[#f7f7f7] text-[13px] text-[#767676] rounded-[10px]">
                No stock movements recorded yet.
              </p>
            ) : (
              <>
                <SellerTableFrame className="!rounded-[10px]">
                  <table>
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Type</th>
                        <th>Change</th>
                        <th>Notes</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedMovements.map((m) => (
                        <tr key={m.id}>
                          <td>
                            <p className="font-medium text-[#111111] leading-snug">
                              {m.product?.name || `Product #${m.product_id}`}
                              {m.variant?.name ? ` (${m.variant.name})` : ''}
                            </p>
                            <p className="text-[11.5px] font-mono text-[#8a8a8a] leading-tight mt-0.5">
                              {m.variant?.sku || m.product?.sku}
                            </p>
                          </td>
                          <td>
                            <SellerStatusBadge label={m.type} />
                          </td>
                          <td className="font-semibold tabular-nums">
                            <span
                              className={
                                m.quantity_change >= 0
                                  ? 'text-[#029500]'
                                  : 'text-[#e5322d]'
                              }
                            >
                              {m.quantity_change >= 0
                                ? `+${m.quantity_change}`
                                : m.quantity_change}
                            </span>
                          </td>
                          <td className="text-[#8a8a8a]">{m.notes || '—'}</td>
                          <td className="text-[#8a8a8a] whitespace-nowrap">
                            {formatShortDate(m.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </SellerTableFrame>
                <SellerPagination
                  page={movSafePage}
                  lastPage={movDisplayLastPage}
                  total={movDisplayTotal}
                  perPage={movPerPage}
                  perPageOptions={[10, 20, 50]}
                  onPerPageChange={(next) => {
                    setMovPerPage(next);
                    setMovPage(1);
                  }}
                  itemLabel="movements"
                  onPageChange={setMovPage}
                />
              </>
            )
          ) : invPaged.length === 0 ? (
            <p className="py-12 text-center bg-[#f7f7f7] text-[13px] text-[#767676] rounded-[10px]">
              No products match this stock filter.
            </p>
          ) : (
            <>
              <SellerTableFrame className="!rounded-[10px]">
                <table>
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>SKU</th>
                      <th>Available</th>
                      <th>Status</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invPaged.map((p) => {
                      const isOut = p.stock_quantity === 0;
                      const isLow =
                        !isOut &&
                        p.stock_quantity <= (p.low_stock_threshold ?? 5);
                      const activeRow = p.id === selectedProductId;
                      return (
                        <tr
                          key={p.id}
                          className={activeRow ? 'kova-table-row-selected' : ''}
                        >
                          <td>
                            <div className="flex items-center gap-3">
                              {p.primary_image?.image_url ? (
                                <img
                                  src={p.primary_image.image_url}
                                  alt={p.name}
                                  className="w-9 h-9 rounded-[8px] object-cover border border-[#ececec] shrink-0"
                                />
                              ) : (
                                <span className="w-9 h-9 bg-[#f7f7f7] border border-[#ececec] flex items-center justify-center shrink-0 rounded-[8px]">
                                  <FigmaIcon
                                    name="package"
                                    className="w-4 h-4 text-[#979797]"
                                  />
                                </span>
                              )}
                              <div className="min-w-0">
                                <p className="font-medium text-[#111111] leading-snug truncate max-w-[185px]">
                                  {p.name}
                                </p>
                                <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5">
                                  {p.category?.name || 'General'}
                                  {Array.isArray(p.variants) &&
                                  p.variants.length > 0
                                    ? ` · ${p.variants.filter((v) => v.is_active !== false).length} options`
                                    : ''}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="font-mono text-[12px] text-[#555555]">
                            {p.sku}
                          </td>
                          <td className="font-medium tabular-nums">
                            {p.stock_quantity} units
                          </td>
                          <td>
                            <SellerStatusBadge
                              label={
                                isOut
                                  ? 'Out of Stock'
                                  : isLow
                                    ? 'Low Stock'
                                    : 'In Stock'
                              }
                              tone={isOut ? 'red' : isLow ? 'amber' : 'indigo'}
                            />
                          </td>
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProductId(p.id);
                                setSelectedVariantId(
                                  p.variants?.find((v) => v.is_active !== false)
                                    ?.id ?? 0,
                                );
                                setType(
                                  isOut || isLow ? 'restock' : 'adjustment',
                                );
                                setQtyChange(isOut || isLow ? '20' : '5');
                              }}
                              className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline cursor-pointer rounded-[8px] px-1.5 py-1"
                            >
                              {isOut ? 'Restock' : 'Adjust'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </SellerTableFrame>
              <SellerPagination
                page={invSafePage}
                lastPage={invLastPage}
                total={filteredProducts.length}
                perPage={invPerPage}
                perPageOptions={[10, 20, 50]}
                onPerPageChange={(next) => {
                  setInvPerPage(next);
                  setInvPage(1);
                }}
                itemLabel="SKUs"
                onPageChange={setInvPage}
              />
            </>
          )}
          </SkeletonReveal>
        </SellerCard>

        <SellerCard padding="md" className="border-[#ff6e20]/50">
          <form onSubmit={handleAdjust} className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold text-[#111111]">
                  Stock adjustment
                </h2>
                <p className="text-[12px] text-[#8a8a8a] truncate mt-0.5">
                  {selectedProduct
                    ? `${selectedProduct.name} (${selectedProduct.sku})`
                    : 'Select a product'}
                </p>
              </div>
              {selectedProduct && (
                <SellerStatusBadge
                  label={`Stock: ${selectedProduct.stock_quantity}`}
                  tone={
                    selectedProduct.stock_quantity === 0
                      ? 'red'
                      : selectedProduct.stock_quantity <=
                          (selectedProduct.low_stock_threshold ?? 5)
                        ? 'amber'
                        : 'green'
                  }
                />
              )}
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-[#111111]">
                Product
              </span>
              <SelectDropdown
                required
                ariaLabel="Product"
                value={String(selectedProductId)}
                onChange={(val) => {
                  const nextProdId = Number(val);
                  setSelectedProductId(nextProdId);
                  const nextProd = products.find((p) => p.id === nextProdId);
                  setSelectedVariantId(
                    nextProd?.variants?.find((v) => v.is_active !== false)
                      ?.id ?? 0,
                  );
                }}
                options={
                  products.length === 0
                    ? [{ value: '0', label: 'No products yet' }]
                    : products.map((p) => ({
                        value: String(p.id),
                        label: `${p.name} (${p.stock_quantity} left)`,
                      }))
                }
                className="kova-seller-select h-[38px] border border-[#ececec] rounded-[10px] px-3 text-[13px] bg-white outline-none"
              />
            </label>

            {activeVariants.length > 0 && (
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-[#111111]">
                  Variant option
                </span>
                <SelectDropdown
                  required
                  ariaLabel="Variant option"
                  value={String(effectiveVariant?.id ?? 0)}
                  onChange={(val) => setSelectedVariantId(Number(val))}
                  options={activeVariants.map((v) => ({
                    value: String(v.id),
                    label: `${v.name} (${v.stock_quantity} left)`,
                  }))}
                  className="kova-seller-select h-[38px] border border-[#ececec] rounded-[10px] px-3 text-[13px] bg-white outline-none"
                />
              </label>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-[#111111]">
                Adjustment type
              </span>
              <SelectDropdown
                ariaLabel="Adjustment type"
                value={type}
                onChange={(val) => setType(val as 'restock' | 'adjustment')}
                options={[
                  {
                    value: 'restock',
                    label: 'Add stock (+ Incoming shipment)',
                  },
                  {
                    value: 'adjustment',
                    label: 'Manual adjustment (+/-)',
                  },
                ]}
                className="kova-seller-select h-[38px] border border-[#ececec] rounded-[10px] px-3 text-[13px] bg-white outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-[#111111]">
                Quantity change (negative to deduct)
              </span>
              <input
                type="number"
                required
                value={qtyChange}
                onChange={(e) => setQtyChange(e.target.value)}
                className="h-[38px] border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] px-3.5 text-[13px] outline-none"
              />
              {selectedProduct && (
                <span className="text-[11.5px] text-[#767676]">
                  New available quantity:{' '}
                  <strong className="text-[#111111]">
                    {projectedStock} units
                  </strong>
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-[#111111]">
                Internal notes
              </span>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Supplier restock batch #12..."
                className="border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] p-3 text-[13px] outline-none"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <SellerToolbarButton
                onClick={() => {
                  setQtyChange('10');
                  setNotes('');
                }}
              >
                Reset
              </SellerToolbarButton>
              <SellerPrimaryButton
                type="submit"
                disabled={submitting || !selectedProductId || deltaNum === 0}
                className="flex-1"
              >
                {submitting ? 'Updating...' : 'Confirm adjustment'}
              </SellerPrimaryButton>
            </div>
          </form>
        </SellerCard>
      </div>
    </div>
  );
}
