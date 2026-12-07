import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import { useConfirmDelete } from '../../context/ConfirmDeleteContext';
import { ApiError } from '../../services/api';
import {
  storeOwnerApi,
  type InventoryMovementItem,
  type SellerDashboardData,
  type SellerProductItem,
} from '../../services/dashboardApi';
import { formatShortDate } from '../../utils/currency';
import { exportRowsToCsv } from '../../utils/csv';
import { validateUploadFile } from '../../utils/mediaUpload';
import { runOptimisticMutation } from '../../utils/optimisticSync';
import {
  DashboardModal,
  DashboardPageHeader,
  DashboardTableFrame,
  FilterPillTabs,
  KpiGrid,
  ProgressBreakdownCard,
  StatusPill,
  TableBadgePill,
  TableCheckbox,
  TableMeter,
  TablePagination,
  TableStatus,
  TrendAreaChart,
  type BreakdownBarItem,
  type KpiCardItem,
  type TrendSeriesPoint,
} from '../../components/DashboardPrimitives';
import { FigmaIcon } from '../../components/FigmaIcon';
import { ToggleSwitch } from '../../components/ToggleSwitch';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import {
  DashboardKpiSkeleton,
  DashboardTableSkeleton,
} from '../../components/Skeleton';

type SellerRange = 'today' | '7d' | '30d' | 'all' | 'custom';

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

function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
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

export function SellerOverviewPage() {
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
    setRefreshing(true);
    try {
      const params =
        range === 'custom'
          ? {
              range: 'custom' as const,
              start_date: appliedCustom.start,
              end_date: appliedCustom.end,
            }
          : { range };
      const dash = await storeOwnerApi.getDashboard(params);
      setData(dash);
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load store metrics.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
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

  const trendPoints: TrendSeriesPoint[] = useMemo(() => {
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

  const firstName = user?.name?.split(' ')[0] || 'Seller';
  const todayIso = toLocalIsoDate(new Date());

  if (loading || !data) {
    return (
      <div className="flex flex-col gap-5">
        <DashboardPageHeader
          title={`${getTimeGreeting()}, ${firstName}`}
          subtitle="Loading live store performance across Cambodia..."
        />
        <DashboardKpiSkeleton count={8} />
        <DashboardTableSkeleton rows={5} />
      </div>
    );
  }

  const f = data.financials;
  const o = data.orders;
  const inv = data.inventory;
  const isFiltered = range !== 'all';
  const activePeriodLabel =
    data.range?.label ||
    (range === 'today'
      ? 'Today'
      : range === '7d'
        ? 'Last 7 days'
        : range === '30d'
          ? 'Last 30 days'
          : range === 'custom'
            ? formatCompactRangeLabel(appliedCustom.start, appliedCustom.end)
            : 'All time');

  const subtitleSuffix =
    range === 'today'
      ? 'today.'
      : range === '7d'
        ? 'over the last 7 days.'
        : range === '30d'
          ? 'over the last 30 days.'
          : range === 'custom'
            ? `for ${activePeriodLabel}.`
            : 'across all time.';

  const avgOrder = o.total > 0 ? f.gross_sales / o.total : 0;
  const publishedCount =
    inv.published_products ??
    products.filter((p) => p.status === 'published').length;
  const outOfStockCount =
    inv.out_of_stock_count ??
    products.filter((p) => p.stock_quantity === 0).length;
  const lifetimeWithdrawable =
    f.lifetime_available_balance ?? f.available_balance;

  const kpis: KpiCardItem[] = [
    {
      label: 'Total revenue',
      value: `$${f.gross_sales.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      sub: activePeriodLabel,
      badge: 'Gross',
      tone: 'green',
    },
    {
      label: 'Net revenue',
      value: `$${f.net_earnings.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      sub: `After $${f.platform_commission.toFixed(2)} platform fee`,
      badge: 'Net',
      tone: 'green',
    },
    {
      label: 'Total orders',
      value: String(o.total),
      sub: `${o.pending} pending · ${o.completed} delivered`,
      badge: o.pending > 0 ? `${o.pending} pending` : 'Up to date',
      tone: o.pending > 0 ? 'orange' : 'green',
    },
    {
      label: 'Average order value',
      value: `$${avgOrder.toFixed(2)}`,
      sub: 'USD per order',
      badge: 'AOV',
      tone: 'green',
    },
    {
      label: isFiltered ? 'Period net balance' : 'Available balance',
      value: `$${f.available_balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      sub: isFiltered
        ? `$${lifetimeWithdrawable.toFixed(2)} total withdrawable`
        : `$${f.pending_payouts.toFixed(2)} pending withdrawal`,
      badge: isFiltered ? activePeriodLabel : 'Withdrawable',
      tone: 'orange',
    },
    {
      label: isFiltered ? 'New catalog SKUs' : 'Catalog SKUs',
      value: String(isFiltered ? (inv.new_products ?? 0) : inv.total_products),
      sub: isFiltered
        ? `${inv.total_products} total · ${publishedCount} published`
        : `${publishedCount} published listings`,
      badge: isFiltered ? 'Added' : 'Active',
      tone: 'green',
    },
    {
      label: 'Paid payouts',
      value: `$${f.paid_payouts.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      sub: isFiltered
        ? `Settled in ${activePeriodLabel.toLowerCase()}`
        : 'Settled to bank / Bakong',
      badge: 'Settled',
      tone: 'green',
    },
    {
      label: 'Low stock alerts',
      value: String(inv.low_stock_count),
      sub: `${outOfStockCount} out of stock · ${inv.low_stock_count} low`,
      badge:
        inv.low_stock_count > 0
          ? `${inv.low_stock_count} ${inv.low_stock_count === 1 ? 'alert' : 'alerts'}`
          : 'Healthy',
      tone: inv.low_stock_count > 0 ? 'red' : 'green',
    },
  ];

  const recentOrders = data.recent_orders ?? [];
  const topProducts = data.top_products ?? [];

  return (
    <div className="flex flex-col gap-5">
      <DashboardPageHeader
        title={`${getTimeGreeting()}, ${firstName}`}
        subtitle={`Here is how ${user?.store?.name || 'your store'} is performing across Cambodia ${subtitleSuffix}`}
        actions={
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: 'Last 7 days' },
                  { id: '30d', label: 'Last 30 days' },
                  { id: 'all', label: 'All time' },
                ] as { id: Exclude<SellerRange, 'custom'>; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectPreset(t.id)}
                  className={`px-3.5 py-[7px] rounded-full text-[12px] font-semibold transition-colors ${
                    range === t.id
                      ? 'bg-[#ff6e20] text-white border border-[#ff6e20]'
                      : 'bg-white border border-[#ececec] text-[#555555] hover:border-[#cccccc] hover:text-black'
                  }`}
                >
                  {t.label}
                </button>
              ))}
              <button
                type="button"
                onClick={handleToggleCustom}
                className={`inline-flex items-center gap-1.5 px-3.5 py-[7px] rounded-full text-[12px] font-semibold transition-colors ${
                  range === 'custom' || showCustomPicker
                    ? 'bg-[#ff6e20] text-white border border-[#ff6e20]'
                    : 'bg-white border border-[#ececec] text-[#555555] hover:border-[#cccccc] hover:text-black'
                }`}
              >
                <FigmaIcon name="calendar" className="w-3.5 h-3.5 shrink-0" />
                {range === 'custom'
                  ? formatCompactRangeLabel(
                      appliedCustom.start,
                      appliedCustom.end,
                    )
                  : 'Custom'}
              </button>
            </div>
            <Link
              to="/seller/products?add=1"
              className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12.5px] font-semibold px-4.5 py-2 rounded-full transition-colors"
            >
              Add product
            </Link>
          </>
        }
      />

      {showCustomPicker && (
        <div className="bg-white border border-[#ececec] p-2.5 lg:px-4 flex flex-wrap items-center justify-between gap-2.5 rounded-[24px] lg:rounded-full">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[12.5px] font-semibold text-black">
              Custom date range
            </span>
            <label className="inline-flex items-center gap-2 text-[12px] text-[#767676]">
              <span>From</span>
              <input
                type="date"
                value={customStart}
                max={todayIso}
                onChange={(e) => {
                  setCustomStart(e.target.value);
                  if (customDateError) setCustomDateError(null);
                }}
                className="h-[38px] rounded-full px-3.5 bg-[#f7f7f7] border border-[#e5e5e5] text-[12.5px] text-black focus:outline-none focus:border-[#ff6e20]"
              />
            </label>
            <label className="inline-flex items-center gap-2 text-[12px] text-[#767676]">
              <span>To</span>
              <input
                type="date"
                value={customEnd}
                max={todayIso}
                onChange={(e) => {
                  setCustomEnd(e.target.value);
                  if (customDateError) setCustomDateError(null);
                }}
                className="h-[38px] rounded-full px-3.5 bg-[#f7f7f7] border border-[#e5e5e5] text-[12.5px] text-black focus:outline-none focus:border-[#ff6e20]"
              />
            </label>
          </div>
          {customDateError && (
            <p role="alert" className="w-full text-[12px] font-medium text-[#e5322d]">
              {customDateError}
            </p>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCustomPicker(false)}
              className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold bg-white border border-[#ececec] text-[#555555] hover:border-[#cccccc] hover:text-black transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyCustom}
              className="px-4 py-1.5 rounded-full text-[12px] font-semibold bg-[#ff6e20] hover:bg-[#e85d12] text-white transition-colors"
            >
              Apply range
            </button>
          </div>
        </div>
      )}

      <div
        className={`flex flex-col gap-5 transition-opacity duration-200 ${
          refreshing ? 'opacity-65' : 'opacity-100'
        }`}
      >
        <KpiGrid items={kpis} />

        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(310px,1fr)] gap-4">
          <TrendAreaChart
            title="Revenue & sales performance"
            subtitle={`Gross order revenue vs net seller earnings (${activePeriodLabel})`}
            badge={refreshing ? 'Updating...' : activePeriodLabel}
            badgeTone={refreshing ? 'orange' : 'green'}
            primaryLabel="Gross sales"
            secondaryLabel="Net earnings"
            secondaryDashed
            points={trendPoints}
            emptyHint={`No settled sales recorded for ${activePeriodLabel.toLowerCase()}.`}
          />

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
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(310px,1fr)] gap-4 items-start">
          <section className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-2.5 sm:gap-3 rounded-[24px]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[15.5px] font-bold text-black">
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
              <div className="py-12 text-center bg-[#f7f7f7] rounded-[14px]">
                <p className="text-[14px] font-semibold text-black">
                  No orders in {activePeriodLabel.toLowerCase()}
                </p>
                <p className="text-[12.5px] text-[#767676] mt-1">
                  Try widening your date range or switch to All time to inspect
                  older orders.
                </p>
              </div>
            ) : (
              <DashboardTableFrame radiusClass="rounded-[10px]">
                <table className="kova-data-table">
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
                          <p className="font-medium text-black leading-snug">
                            #{ord.order_number}
                          </p>
                          <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5">
                            {formatShortDate(ord.created_at)}
                          </p>
                        </td>
                        <td className="font-medium text-black">
                          {ord.customer_name}
                        </td>
                        <td>
                          <p className="font-semibold text-[#ff6e20]">
                            ${Number(ord.total_amount).toFixed(2)}
                          </p>
                        </td>
                        <td>
                          <TableStatus label={ord.payment_status} />
                        </td>
                        <td>
                          <TableStatus label={ord.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DashboardTableFrame>
            )}
          </section>

          <div className="flex flex-col gap-4">
            <section className="bg-white border border-[#ececec] p-3.5 flex flex-col gap-3.5 rounded-[24px]">
              <div>
                <h2 className="text-[15.5px] font-bold text-black">
                  Top-selling products
                </h2>
                <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                  Highest revenue items · {activePeriodLabel}
                </p>
              </div>
              {topProducts.length === 0 ? (
                <p className="text-[12.5px] text-[#767676] py-6 text-center bg-[#f7f7f7] rounded-[10px]">
                  No product sales recorded for{' '}
                  {activePeriodLabel.toLowerCase()}.
                </p>
              ) : (
                <div className="flex flex-col divide-y divide-[#f1f1f1]">
                  {topProducts.map((tp) => {
                    const matched = products.find(
                      (p) => p.id === tp.product_id,
                    );
                    return (
                      <div
                        key={tp.product_id}
                        className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {matched?.primary_image?.image_url ? (
                            <img
                              src={matched.primary_image.image_url}
                              alt={tp.product_name}
                              className="w-10 h-10 rounded-[10px] object-cover border border-[#ececec] shrink-0"
                            />
                          ) : (
                            <span className="w-10 h-10 bg-[#f7f7f7] border border-[#ececec] flex items-center justify-center shrink-0 rounded-[10px]">
                              <FigmaIcon
                                name="package"
                                className="w-4 h-4 text-[#979797]"
                              />
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-black truncate">
                              {tp.product_name}
                            </p>
                            <p className="text-[11px] text-[#8a8a8a]">
                              {tp.total_sold} sold
                            </p>
                          </div>
                        </div>
                        <span className="text-[13px] font-bold text-[#ff6e20] shrink-0">
                          ${Number(tp.revenue).toFixed(2)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="bg-white border border-[#ececec] p-3.5 flex flex-col gap-3.5 rounded-[24px]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15.5px] font-bold text-black">
                    Inventory alerts
                  </h2>
                  <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                    Immediate restock needed
                  </p>
                </div>
                {inv.low_stock_count > 0 && (
                  <StatusPill
                    label={`${inv.low_stock_count} low stock`}
                    tone="red"
                  />
                )}
              </div>
              {productsLoadFailed ? (
                <p className="text-[12.5px] text-[#e5322d] py-5 px-3 text-center bg-[#fdecec] font-semibold rounded-[10px]">
                  Unable to load low-stock SKU details. Visit Inventory to inspect.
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
                        <p className="text-[13px] font-semibold text-black truncate">
                          {p.name}
                        </p>
                        <p className="text-[11px] text-[#8a8a8a] font-mono">
                          {p.sku}
                        </p>
                      </div>
                      <StatusPill
                        label={
                          p.stock_quantity === 0
                            ? 'Out of stock'
                            : `${p.stock_quantity} left`
                        }
                        tone="red"
                      />
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

type ProductFilterTab =
  | 'all'
  | 'published'
  | 'draft'
  | 'out_of_stock'
  | 'archived';

export function SellerProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, categories, showToast, refreshCatalog } = useStore();
  const { confirmDelete } = useConfirmDelete();

  const [tab, setTab] = useState<ProductFilterTab>('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>(() => {
    try {
      const saved = window.localStorage.getItem('kova_seller_products_view');
      return saved === 'grid' ? 'grid' : 'table';
    } catch {
      return 'table';
    }
  });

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
      archived: products.filter((p) => p.status === 'archived').length,
    }),
    [products],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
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
  }, [products, tab, categoryFilter, search]);

  const perPage = viewMode === 'grid' ? 12 : 10;
  const lastPage = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, lastPage);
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
        showToast(
          `Queued status update (${nextStatus}) for offline sync.`,
        );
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

  return (
    <div className="flex flex-col gap-5">
      <DashboardPageHeader
        title="Products"
        subtitle="Manage your catalog, pricing, SKU inventory, and product statuses."
        actions={
          <>
            <button
              type="button"
              onClick={handleExport}
              className="bg-white border border-[#ececec] hover:border-[#cccccc] text-[12.5px] font-semibold text-black px-4 py-2 rounded-full transition-colors"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={openAddProductModal}
              className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12.5px] font-semibold px-4.5 py-2 rounded-full transition-colors cursor-pointer"
            >
              Add product
            </button>
          </>
        }
      />

      <section className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-2.5 sm:gap-3 rounded-[24px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterPillTabs<ProductFilterTab>
            value={tab}
            onChange={(next) => {
              setTab(next);
              setPage(1);
            }}
            options={[
              { id: 'all', label: 'All', count: counts.all },
              { id: 'published', label: 'Active', count: counts.published },
              { id: 'draft', label: 'Draft', count: counts.draft },
              {
                id: 'out_of_stock',
                label: 'Out of Stock',
                count: counts.out_of_stock,
              },
              { id: 'archived', label: 'Archived', count: counts.archived },
            ]}
          />

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by category"
              className="w-full sm:w-auto bg-white border border-[#ececec] focus:border-[#ff6e20] rounded-full px-3.5 h-[36px] text-[12px] font-medium text-black outline-none"
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="flex items-center gap-2 bg-[#f7f7f7] border border-[#ececec] focus-within:border-[#ff6e20] focus-within:bg-white rounded-full px-3.5 h-[36px] flex-1 sm:flex-none sm:w-[210px] min-w-0">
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
                  placeholder="Search SKU or title..."
                  className="flex-1 bg-transparent text-[12px] text-black placeholder:text-[#979797] outline-none min-w-0"
                />
              </div>

              <div
                className="inline-flex items-center bg-[#f7f7f7] border border-[#ececec] rounded-full p-0.5 h-[36px] shrink-0"
                role="group"
                aria-label="Product view layout"
              >
                <button
                  type="button"
                  onClick={() => handleSetViewMode('table')}
                  title="Table view"
                  aria-label="Table view"
                  aria-pressed={viewMode === 'table'}
                  className={`inline-flex items-center gap-1.5 h-[30px] px-3 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                    viewMode === 'table'
                      ? 'bg-[#ff6e20] text-white'
                      : 'text-[#767676] hover:text-black'
                  }`}
                >
                  <FigmaIcon name="list" className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Table</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSetViewMode('grid')}
                  title="Grid view"
                  aria-label="Grid view"
                  aria-pressed={viewMode === 'grid'}
                  className={`inline-flex items-center gap-1.5 h-[30px] px-3 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-[#ff6e20] text-white'
                      : 'text-[#767676] hover:text-black'
                  }`}
                >
                  <FigmaIcon name="grid" className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Grid</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {selectedIds.length > 0 && (
          <div className="bg-[#ffefe6] border border-[#ffd8c2] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 rounded-[14px]">
            <span className="text-[12.5px] font-bold text-[#ff6e20]">
              {selectedIds.length} product{selectedIds.length > 1 ? 's' : ''}{' '}
              selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkStatus('published')}
                className="bg-white hover:bg-[#fafafa] text-black text-[12px] font-semibold px-3.5 py-1.5 rounded-full border border-[#f2d4c2] disabled:opacity-50"
              >
                Set Active
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkStatus('draft')}
                className="bg-white hover:bg-[#fafafa] text-black text-[12px] font-semibold px-3.5 py-1.5 rounded-full border border-[#f2d4c2] disabled:opacity-50"
              >
                Move to Draft
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkStatus('archived')}
                className="bg-white hover:bg-[#fafafa] text-[#e5322d] text-[12px] font-semibold px-3.5 py-1.5 rounded-full border border-[#f2d4c2] disabled:opacity-50"
              >
                Archive
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <DashboardTableSkeleton rows={6} embedded />
        ) : paged.length === 0 ? (
          <div className="py-14 text-center bg-[#f7f7f7] flex flex-col items-center gap-3 rounded-[14px]">
            <FigmaIcon name="package" className="w-8 h-8 text-[#979797]" />
            <p className="text-[14.5px] font-semibold text-black">
              No products found
            </p>
            <button
              type="button"
              onClick={openAddProductModal}
              className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12.5px] font-semibold px-5 py-2 rounded-full cursor-pointer"
            >
              Add product
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
            {paged.map((p) => {
              const regular = Number(p.regular_price || 0);
              const discount =
                p.discount_price !== null &&
                p.discount_price !== undefined &&
                Number(p.discount_price) > 0 &&
                Number(p.discount_price) < regular
                  ? Number(p.discount_price)
                  : null;
              const price = discount ?? regular;
              const discountPct =
                discount && regular > 0
                  ? Math.min(99, Math.max(1, Math.round(((regular - discount) / regular) * 100)))
                  : 0;
              const low = p.stock_quantity <= (p.low_stock_threshold ?? 5);
              const isChecked = selectedIds.includes(p.id);
              const rating = p.reviews_avg_rating
                ? Number(p.reviews_avg_rating)
                : 0;
              const reviewsCount = Number(p.reviews_count ?? 0);
              const storeName = user?.store?.name || 'My Store';
              const storeVerified = Boolean(user?.store?.is_verified);

              return (
                <div
                  key={p.id}
                  className={`group bg-white border transition-all rounded-[24px] p-2.5 flex flex-col gap-2 overflow-hidden min-w-0 ${
                    isChecked
                      ? 'border-[#ff6e20] ring-2 ring-[#ff6e20]/15'
                      : 'border-[#ececec] hover:border-[#ff6e20]/60 hover:shadow-md'
                  }`}
                >
                  <div className="relative aspect-square sm:aspect-[276/260] w-full overflow-hidden rounded-[14px] bg-[#f7f7f7]">
                    <button
                      type="button"
                      onClick={() => void openProductDetail(p)}
                      className="block w-full h-full cursor-pointer text-left"
                    >
                      {p.primary_image?.image_url ? (
                        <img
                          src={p.primary_image.image_url}
                          alt={p.name}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#979797]">
                          <FigmaIcon name="package" className="w-8 h-8 sm:w-10 sm:h-10" />
                        </div>
                      )}
                    </button>

                    {discountPct > 0 && (
                      <div className="absolute top-2 right-2 bg-[#e5322d] text-white text-[10px] sm:text-[11px] font-bold leading-[1.35] px-1.5 sm:px-2 py-[2px] sm:py-[3px] rounded-full">
                        -{discountPct}%
                      </div>
                    )}

                    {p.free_shipping && (
                      <div className="absolute bottom-0 left-0 z-10 bg-green-600 rounded-tr-[14px] px-2 py-0.5 sm:px-2.5 sm:py-1 flex items-center gap-1 leading-none shadow-sm">
                        <span className="text-[10px] sm:text-[11.5px] text-[#ffe169]">
                          Free
                        </span>
                        <span className="text-[10px] sm:text-[11.5px] text-white">
                          Delivery
                        </span>
                      </div>
                    )}

                    {p.stock_quantity === 0 && (
                      <div className="absolute bottom-2 right-2 bg-black/75 text-white text-[10px] sm:text-[10.5px] font-semibold px-2 py-0.5 rounded-full">
                        Out of stock
                      </div>
                    )}
                  </div>

                  <div className="px-0.5 flex flex-col gap-1 sm:gap-[5px] flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => void openProductDetail(p)}
                      className="text-left text-[12.5px] sm:text-[14px] font-medium leading-[1.3] sm:leading-[1.35] text-black line-clamp-2 min-h-[33px] sm:min-h-[38px] group-hover:text-[#ff6e20] transition-colors cursor-pointer"
                    >
                      {p.name}
                    </button>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="bg-[#ffefe6] text-[#ff6e20] text-[9.5px] sm:text-[10px] font-semibold leading-[1.35] px-1.5 py-[2px] rounded-full inline-flex items-center gap-1 max-w-full">
                        <span className="truncate">{storeName}</span>
                        {storeVerified && <VerifiedBadge size="xs" />}
                      </span>
                      {reviewsCount > 0 && (
                        <span className="text-[10.5px] sm:text-[11px] text-[#979797] leading-[1.35]">
                          ★ {rating.toFixed(1)} ({reviewsCount})
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-1 sm:gap-1.5 flex-wrap mt-auto pt-0.5">
                      <span className="text-[16px] sm:text-[21px] font-bold leading-[1.2] text-[#ff6e20]">
                        ${price.toFixed(2)}
                      </span>
                      <span className="text-[10px] sm:text-[11px] font-semibold text-[#ff6e20]">
                        USD
                      </span>
                      {regular > price && (
                        <span className="text-[10px] sm:text-[11px] text-[#979797] line-through">
                          ${regular.toFixed(2)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-1 text-[10px] sm:text-[11px]">
                      <span
                        className={`font-semibold shrink-0 ${
                          p.stock_quantity === 0 || low
                            ? 'text-[#e5322d]'
                            : 'text-[#029500]'
                        }`}
                      >
                        {p.stock_quantity} left
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 pt-2 mt-1 border-t border-[#f1f1f1]">
                      <button
                        type="button"
                        onClick={() => void openProductDetail(p)}
                        title="Detail"
                        aria-label={`View detail for ${p.name}`}
                        className="flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 h-8 bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12px] font-semibold px-3 rounded-full transition-colors cursor-pointer"
                      >
                        <FigmaIcon name="eye" className="w-3.5 h-3.5 shrink-0" />
                        <span>Detail</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditProductModal(p.id)}
                        title="Edit product"
                        aria-label={`Edit ${p.name}`}
                        className="w-8 h-8 rounded-full bg-[#ffefe6] hover:bg-[#ff6e20] border border-[#ffd8c2] hover:border-[#ff6e20] text-[#ff6e20] hover:text-white inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                      >
                        <FigmaIcon name="edit-2" className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === p.id}
                        onClick={() => void handleDelete(p)}
                        title="Delete product"
                        aria-label={`Delete ${p.name}`}
                        className="w-8 h-8 rounded-full bg-red-500/15 hover:bg-red-500 border border-red-300 hover:border-red-500 text-red-600 hover:text-white inline-flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        <FigmaIcon name="trash" className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <DashboardTableFrame>
            <table className="kova-data-table">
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
                  <th>SKU</th>
                  <th className="hidden 2xl:table-cell">Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th className="hidden 2xl:table-cell">Created</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((p) => {
                  const price = Number(p.discount_price || p.regular_price);
                  const low =
                    p.stock_quantity > 0 &&
                    p.stock_quantity <= (p.low_stock_threshold ?? 5);
                  const isChecked = selectedIds.includes(p.id);
                  const stockPercent =
                    p.stock_quantity <= 0
                      ? 0
                      : Math.min(100, Math.round((p.stock_quantity / 50) * 100));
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
                            <p className="font-medium text-black leading-snug group-hover:text-[#ff6e20] transition-colors truncate max-w-[175px]">
                              {p.name}
                            </p>
                            <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5 truncate max-w-[175px]">
                              {p.category?.name || 'Standard'}
                            </p>
                          </div>
                        </button>
                      </td>
                      <td className="font-mono text-[12px] text-[#555555] whitespace-nowrap">
                        {p.sku}
                      </td>
                      <td className="hidden 2xl:table-cell">
                        <TableBadgePill
                          label={p.category?.name || 'Standard'}
                          tone="neutral"
                        />
                      </td>
                      <td className="whitespace-nowrap">
                        <p className="font-semibold text-[#ff6e20]">
                          ${price.toFixed(2)}
                        </p>
                      </td>
                      <td className="whitespace-nowrap">
                        <TableMeter
                          percent={stockPercent}
                          label={
                            p.stock_quantity === 0
                              ? '0 in stock'
                              : low
                                ? `${p.stock_quantity} low`
                                : `${p.stock_quantity} in stock`
                          }
                          tone={
                            p.stock_quantity === 0
                              ? 'red'
                              : low
                                ? 'orange'
                                : 'default'
                          }
                        />
                      </td>
                      <td>
                        <TableStatus
                          label={
                            p.stock_quantity === 0
                              ? 'Out of stock'
                              : p.status === 'published'
                                ? 'Active'
                                : p.status
                          }
                        />
                      </td>
                      <td className="text-[#8a8a8a] whitespace-nowrap hidden 2xl:table-cell">
                        {formatShortDate(p.created_at)}
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openProductDetail(p)}
                            title="Detail"
                            aria-label={`View detail for ${p.name}`}
                            className="inline-flex items-center justify-center gap-1 h-8 bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12px] font-semibold px-2.5 rounded-full transition-colors shrink-0 cursor-pointer"
                          >
                            <FigmaIcon
                              name="eye"
                              className="w-3.5 h-3.5 shrink-0"
                            />
                            <span>Detail</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditProductModal(p.id)}
                            title="Edit product"
                            aria-label={`Edit ${p.name}`}
                            className="w-8 h-8 rounded-full bg-[#ffefe6] hover:bg-[#ff6e20] border border-[#ffd8c2] hover:border-[#ff6e20] text-[#ff6e20] hover:text-white inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                          >
                            <FigmaIcon name="edit-2" className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === p.id}
                            onClick={() => void handleDelete(p)}
                            title="Delete product"
                            aria-label={`Delete ${p.name}`}
                            className="w-8 h-8 rounded-full bg-red-500/15 hover:bg-red-500 border border-red-300 hover:border-red-500 text-red-600 hover:text-white inline-flex items-center justify-center transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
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
          </DashboardTableFrame>
        )}

        <TablePagination
          page={safePage}
          lastPage={lastPage}
          total={filtered.length}
          perPage={perPage}
          itemLabel="products"
          onPageChange={setPage}
        />
      </section>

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
            <div className="w-full flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const targetId = detailProduct.id;
                  closeProductDetail();
                  openEditProductModal(targetId);
                }}
                className="inline-flex items-center gap-1.5 bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13px] font-semibold px-5 py-2 rounded-full transition-colors cursor-pointer"
              >
                <FigmaIcon name="edit-2" className="w-3.5 h-3.5" />
                <span>Edit product</span>
              </button>
              <button
                type="button"
                disabled={deletingId === detailProduct.id}
                onClick={() => handleDelete(detailProduct)}
                className="inline-flex items-center gap-1.5 bg-[#fff0f0] hover:bg-[#e5322d] text-[#e5322d] hover:text-white text-[13px] font-semibold px-4.5 py-2 rounded-full transition-colors disabled:opacity-50 cursor-pointer"
              >
                <FigmaIcon name="trash" className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          ) : undefined
        }
      >
        {detailLoading && !detailProduct ? (
          <div className="py-12 text-center text-[13.5px] text-[#767676]">
            Loading product details...
          </div>
        ) : detailProduct ? (
          (() => {
            const p = detailProduct;
            const regular = Number(p.regular_price || 0);
            const discount =
              p.discount_price !== null &&
              p.discount_price !== undefined &&
              Number(p.discount_price) > 0 &&
              Number(p.discount_price) < regular
                ? Number(p.discount_price)
                : null;
            const effective = discount ?? regular;
            const discountPct =
              discount && regular > 0
                ? Math.round(((regular - discount) / regular) * 100)
                : 0;
            const low = p.stock_quantity <= (p.low_stock_threshold ?? 5);
            const rating = p.reviews_avg_rating
              ? Number(p.reviews_avg_rating)
              : 0;
            const reviewsCount = Number(p.reviews_count ?? 0);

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
                        <span className="absolute top-3 right-3 bg-[#e5322d] text-white text-[11.5px] font-bold px-2.5 py-0.5 rounded-full">
                          -{discountPct}%
                        </span>
                      )}
                      {p.free_shipping && (
                        <div className="absolute bottom-0 left-0 bg-green-600 rounded-tr-[14px] px-3 py-1 flex items-center gap-1 leading-none">
                          <span className="text-[11.5px] text-[#ffe169]">
                            Free
                          </span>
                          <span className="text-[11.5px] text-white">
                            Delivery
                          </span>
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
                      <StatusPill
                        label={
                          p.stock_quantity === 0
                            ? 'Out of stock'
                            : p.status === 'published'
                              ? 'Active'
                              : p.status
                        }
                      />
                      {p.is_featured && (
                        <span className="bg-[#ffefe6] text-[#ff6e20] text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
                          Featured
                        </span>
                      )}
                      {p.free_shipping && (
                        <span className="bg-[#e7f6e7] text-[#029500] text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
                          Free shipping
                        </span>
                      )}
                      {reviewsCount > 0 && (
                        <span className="text-[12px] font-semibold text-[#767676]">
                          ★ {rating.toFixed(1)} ({reviewsCount} review
                          {reviewsCount === 1 ? '' : 's'})
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="text-[20px] font-bold text-black leading-snug">
                        {p.name}
                      </h3>
                      {p.short_description && (
                        <p className="text-[13px] text-[#666666] mt-1 leading-relaxed">
                          {p.short_description}
                        </p>
                      )}
                    </div>

                    <div className="bg-[#f7f7f7] border border-[#ececec] p-3.5 flex flex-wrap items-baseline justify-between gap-2 rounded-[14px]">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="text-[26px] font-bold text-[#ff6e20] leading-none">
                          ${effective.toFixed(2)}
                        </span>
                        <span className="text-[12px] font-semibold text-[#ff6e20]">
                          USD
                        </span>
                        {discount && (
                          <span className="text-[13.5px] text-[#979797] line-through">
                            ${regular.toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-[12.5px]">
                      <div className="bg-[#fafafa] border border-[#ececec] px-3 py-2.5 rounded-[14px]">
                        <p className="text-[11px] text-[#8a8a8a]">SKU</p>
                        <p className="font-mono font-semibold text-black mt-0.5 truncate">
                          {p.sku}
                        </p>
                      </div>
                      <div className="bg-[#fafafa] border border-[#ececec] px-3 py-2.5 rounded-[14px]">
                        <p className="text-[11px] text-[#8a8a8a]">Category</p>
                        <p className="font-semibold text-black mt-0.5 truncate">
                          {p.category?.name || 'Uncategorized'}
                          {p.subcategory?.name
                            ? ` / ${p.subcategory.name}`
                            : ''}
                        </p>
                      </div>
                      <div className="bg-[#fafafa] border border-[#ececec] px-3 py-2.5 rounded-[14px]">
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
                      <div className="bg-[#fafafa] border border-[#ececec] px-3 py-2.5 rounded-[14px]">
                        <p className="text-[11px] text-[#8a8a8a]">
                          Listed / Updated
                        </p>
                        <p className="font-semibold text-black mt-0.5 truncate">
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
                  <div className="bg-[#fafafa] border border-[#ececec] p-2.5 flex flex-col gap-1.5 rounded-[14px]">
                    <h4 className="text-[13px] font-bold text-black">
                      Description
                    </h4>
                    <p className="text-[13px] text-[#555555] leading-relaxed whitespace-pre-line">
                      {p.description}
                    </p>
                  </div>
                )}

                {Array.isArray(p.variants) && p.variants.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h4 className="text-[13px] font-bold text-black">
                      Variants ({p.variants.length})
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {p.variants.map((v) => (
                        <div
                          key={v.id}
                          className="bg-[#fafafa] border border-[#ececec] p-3 flex items-center justify-between gap-3 rounded-[14px]"
                        >
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-black truncate">
                              {v.name}
                            </p>
                            {v.sku && (
                              <p className="text-[11px] font-mono text-[#8a8a8a]">
                                SKU: {v.sku}
                              </p>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-[13px] font-bold text-[#ff6e20]">
                              ${Number(v.price).toFixed(2)}
                            </p>
                            <p className="text-[11px] text-[#767676]">
                              {v.stock_quantity} in stock
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(specEntries.length > 0 ||
                  (Array.isArray(p.attributes) && p.attributes.length > 0)) && (
                  <div className="flex flex-col gap-2">
                    <h4 className="text-[13px] font-bold text-black">
                      Specifications &amp; attributes
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {specEntries.map(([k, v]) => (
                        <div
                          key={k}
                          className="bg-[#fafafa] border border-[#ececec] px-3 py-2 rounded-[14px]"
                        >
                          <p className="text-[11px] text-[#8a8a8a]">{k}</p>
                          <p className="text-[12.5px] font-semibold text-black truncate">
                            {v}
                          </p>
                        </div>
                      ))}
                      {p.attributes?.map((attr, idx) => (
                        <div
                          key={`${attr.name}-${idx}`}
                          className="bg-[#fafafa] border border-[#ececec] px-3 py-2 rounded-[14px]"
                        >
                          <p className="text-[11px] text-[#8a8a8a]">
                            {attr.name}
                          </p>
                          <p className="text-[12.5px] font-semibold text-black truncate">
                            {Array.isArray(attr.values)
                              ? attr.values.join(', ')
                              : attr.values || attr.value || '—'}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="bg-[#fafafa] border border-[#ececec] p-2.5 flex flex-col gap-1.5 text-[12px] rounded-[14px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-black">
                      Listing &amp; SEO details
                    </span>
                    <span className="font-mono text-[11px] text-[#8a8a8a]">
                      /product/{p.slug}
                    </span>
                  </div>
                  {p.weight !== null && p.weight !== undefined && (
                    <p className="text-[#666666]">
                      <strong className="text-black">Weight:</strong> {p.weight}{' '}
                      kg
                    </p>
                  )}
                  {p.seo_title && (
                    <p className="text-[#666666]">
                      <strong className="text-black">SEO title:</strong>{' '}
                      {p.seo_title}
                    </p>
                  )}
                  {p.seo_description && (
                    <p className="text-[#666666]">
                      <strong className="text-black">SEO description:</strong>{' '}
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
      </DashboardModal>

      {effectiveFormModalOpen && (
        <SellerProductFormModal
          key={effectiveEditingProductId ?? 'new'}
          open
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
      )}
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
  const [shortDescription, setShortDescription] = useState('');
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
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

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
        setShortDescription(p.short_description || '');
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
        showToast('Image uploaded successfully.');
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

  const submitProduct = async (
    forcedStatus?: 'draft' | 'published' | 'archived',
  ) => {
    if (savingRef.current) return;
    if (!name.trim() || !sku.trim() || !regularPrice.trim()) {
      showToast('Please fill in Product name, SKU, and Regular price.');
      return;
    }

    const regularNum = Number(regularPrice);
    if (!Number.isFinite(regularNum) || regularNum <= 0) {
      showToast('Regular price must be greater than $0.00.');
      return;
    }

    let discountNum: number | null = null;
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

    const stockNum = Number(stockQuantity);
    if (
      stockQuantity.trim() === '' ||
      !Number.isFinite(stockNum) ||
      !Number.isInteger(stockNum) ||
      stockNum < 0
    ) {
      showToast('Stock quantity must be a non-negative whole number.');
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

    const finalStatus = forcedStatus ?? status;
    const effectiveCategory = categoryId ? Number(categoryId) : null;
    const normalizedImages = images.map((img, idx) => ({
      id: img.id,
      image_url: img.image_url,
      media_id: img.media_id ?? null,
      sort_order: idx,
      is_primary: img.is_primary,
    }));

    const payload = {
      name: name.trim(),
      sku: sku.trim(),
      category_id: effectiveCategory,
      regular_price: regularNum,
      discount_price: discountNum,
      stock_quantity: stockNum,
      low_stock_threshold: lowThresholdNum,
      status: finalStatus,
      is_featured: isFeatured,
      free_shipping: freeShipping,
      short_description: shortDescription.trim() || null,
      description: description.trim() || null,
      images: normalizedImages,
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
      sku: payload.sku,
      regular_price: String(payload.regular_price),
      discount_price:
        payload.discount_price !== null ? String(payload.discount_price) : null,
      stock_quantity: payload.stock_quantity,
      low_stock_threshold: payload.low_stock_threshold,
      status: payload.status,
      is_featured: payload.is_featured,
      free_shipping: payload.free_shipping,
      short_description: payload.short_description,
      description: payload.description,
      category: matchedCategory
        ? { id: matchedCategory.id, name: matchedCategory.name }
        : null,
      primary_image: primaryImg
        ? { image_url: primaryImg.image_url }
        : null,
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

  const parsedRegular = Number(regularPrice) || 0;
  const parsedDiscount = Number(discountPrice) || 0;
  const effectivePrice =
    parsedDiscount > 0 && parsedDiscount < parsedRegular
      ? parsedDiscount
      : parsedRegular;
  const discountPct =
    parsedDiscount > 0 && parsedDiscount < parsedRegular
      ? Math.min(99, Math.max(1, Math.round(((parsedRegular - parsedDiscount) / parsedRegular) * 100)))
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
      subtitle="Create a product listing with pricing, product media, inventory, and SEO preview."
      widthClass="max-w-[960px]"
      footer={
        <div className="w-full flex flex-nowrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={handleCancelClose}
            className="bg-white border border-[#ececec] hover:border-black text-[12px] sm:text-[12.5px] font-semibold text-black px-3.5 sm:px-4.5 py-2 rounded-full transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || uploadingImg || loading}
            onClick={() => void submitProduct('draft')}
            className="bg-[#ffefe6] hover:bg-[#ffe1cf] disabled:opacity-60 text-[#ff6e20] text-[12px] sm:text-[12.5px] font-semibold px-3.5 sm:px-4.5 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Save as draft
          </button>
          <button
            type="submit"
            form={formId}
            disabled={saving || uploadingImg || loading}
            className="bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-60 text-white text-[12px] sm:text-[12.5px] font-semibold px-4 sm:px-5 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {saving ? 'Saving...' : isEdit ? 'Save product' : 'Publish product'}
          </button>
        </div>
      }
    >
      {loading ? (
        <DashboardTableSkeleton rows={5} />
      ) : (
        <form
          id={formId}
          onSubmit={(e) => {
            e.preventDefault();
            void submitProduct();
          }}
          className="flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)] gap-4 items-start">
            <div className="flex flex-col gap-4">
              <section className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-2.5 sm:gap-3 rounded-[24px]">
                <h2 className="text-[15.5px] font-bold text-black">
                  Basic information
                </h2>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-black">
                    Product name
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={150}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Studio Wireless Headphones — ANC Edition"
                    className="h-[42px] border border-[#ececec] focus:border-[#ff6e20] rounded-full px-4 text-[13.5px] outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-black">
                    Short summary
                  </span>
                  <input
                    type="text"
                    maxLength={255}
                    value={shortDescription}
                    onChange={(e) => setShortDescription(e.target.value)}
                    placeholder="One-line highlight displayed on product cards"
                    className="h-[42px] border border-[#ececec] focus:border-[#ff6e20] rounded-full px-4 text-[13.5px] outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-black">
                    Product description
                  </span>
                  <textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Detailed specifications, warranty coverage, what's in the box..."
                    className="border border-[#ececec] focus:border-[#ff6e20] rounded-[12px] p-3.5 text-[13.5px] outline-none"
                  />
                </label>
              </section>

              <section className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-3.5 rounded-[24px]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[15.5px] font-bold text-black">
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
                      className={`relative border rounded-[14px] p-1.5 w-[114px] flex flex-col gap-1.5 ${
                        img.is_primary
                          ? 'border-[#ff6e20] bg-[#fff8f4]'
                          : 'border-[#ececec] bg-white'
                      }`}
                    >
                      {img.is_primary && (
                        <span className="absolute top-2.5 left-2.5 bg-[#ff6e20] text-white text-[9.5px] font-bold px-2 py-0.5 rounded-full">
                          Primary
                        </span>
                      )}
                      <img
                        src={img.image_url}
                        alt=""
                        className="w-full h-[88px] object-cover rounded-[10px]"
                      />
                      <div className="flex items-center justify-between text-[10.5px] px-0.5 gap-1">
                        <button
                          type="button"
                          onClick={() => handleSetPrimaryImage(idx)}
                          className={`font-semibold transition-colors ${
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
                          className="text-[#e5322d] hover:underline font-semibold"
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
                      className={`flex-1 min-w-[220px] min-h-[114px] border border-dashed transition-all px-4 py-5 flex flex-col items-center justify-center gap-1 cursor-pointer text-center rounded-[14px] ${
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
              </section>

              <section className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-2.5 sm:gap-3 rounded-[24px]">
                <div>
                  <h2 className="text-[15.5px] font-bold text-black">
                    Pricing
                  </h2>
                  <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                    Set regular and optional promotional prices in USD.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-black">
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
                      className="h-[42px] border border-[#ececec] focus:border-[#ff6e20] rounded-full px-4 text-[13.5px] outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-black">
                      Sale / Discount price (USD, optional)
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={discountPrice}
                      onChange={(e) => setDiscountPrice(e.target.value)}
                      placeholder="Optional promo price"
                      className="h-[42px] border border-[#ececec] focus:border-[#ff6e20] rounded-full px-4 text-[13.5px] outline-none"
                    />
                    <span className="text-[11px] text-[#029500] font-medium">
                      {discountPct > 0
                        ? `Shows -${discountPct}% discount ($${effectivePrice.toFixed(2)} USD)`
                        : 'Leave blank if not on sale'}
                    </span>
                  </label>
                </div>
              </section>

              <section className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-2.5 sm:gap-3 rounded-[24px]">
                <h2 className="text-[15.5px] font-bold text-black">
                  Inventory &amp; SKU
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-black">
                      SKU
                    </span>
                    <input
                      type="text"
                      required
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      placeholder="e.g. KT-AUD-001"
                      className="h-[42px] border border-[#ececec] focus:border-[#ff6e20] rounded-full px-4 text-[13.5px] font-mono outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-black">
                      Stock quantity
                    </span>
                    <input
                      type="number"
                      required
                      min={0}
                      value={stockQuantity}
                      onChange={(e) => setStockQuantity(e.target.value)}
                      className="h-[42px] border border-[#ececec] focus:border-[#ff6e20] rounded-full px-4 text-[13.5px] outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-black">
                      Low stock threshold
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={lowStockThreshold}
                      onChange={(e) => setLowStockThreshold(e.target.value)}
                      className="h-[42px] border border-[#ececec] focus:border-[#ff6e20] rounded-full px-4 text-[13.5px] outline-none"
                    />
                  </label>
                </div>
              </section>
            </div>

            <div className="flex flex-col gap-4">
              <section className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-3.5 rounded-[24px]">
                <h2 className="text-[15.5px] font-bold text-black">
                  Product status
                </h2>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-black">
                    Visibility
                  </span>
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(
                        e.target.value as 'draft' | 'published' | 'archived',
                      )
                    }
                    className="h-[42px] border border-[#ececec] focus:border-[#ff6e20] rounded-full px-4 text-[13px] bg-white outline-none"
                  >
                    <option value="published">
                      Active — Visible on Marketplace
                    </option>
                    <option value="draft">Draft — Hidden from buyers</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>
                <div className="pt-0.5">
                  <StatusPill label="Track inventory enabled" tone="green" />
                </div>
                <div className="pt-2.5 mt-1 border-t border-[#f1f1f1] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[12.5px] font-semibold text-black">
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
                    <p className="text-[12.5px] font-semibold text-black">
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
              </section>

              <section className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-3.5 rounded-[24px]">
                <div>
                  <h2 className="text-[15.5px] font-bold text-black">
                    Organization
                  </h2>
                  <p className="text-[11.5px] text-[#8a8a8a] mt-0.5">
                    Optional — leave blank if not applicable.
                  </p>
                </div>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-black">
                    Category (optional)
                  </span>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="h-[42px] border border-[#ececec] focus:border-[#ff6e20] rounded-full px-4 text-[13px] bg-white outline-none"
                  >
                    <option value="">No category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </section>

              <section className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-2 rounded-[24px]">
                <h2 className="text-[15.5px] font-bold text-black">
                  Search engine preview
                </h2>
                <p className="text-[13.5px] font-semibold text-[#ff6e20] truncate">
                  {name.trim() || 'Your product title'} |{' '}
                  {user?.store?.name || 'Kova Store'}
                </p>
                <p className="text-[11.5px] text-[#029500] truncate">
                  www.kovashops.store/product/{previewSlug || 'product-slug'}
                </p>
                <p className="text-[12px] text-[#767676] line-clamp-2 leading-relaxed">
                  {shortDescription.trim() ||
                    description.trim() ||
                    'Add a clear summary so Cambodia buyers find your listing faster.'}
                </p>
              </section>
            </div>
          </div>
        </form>
      )}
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
  const [products, setProducts] = useState<SellerProductItem[]>([]);
  const [movements, setMovements] = useState<InventoryMovementItem[]>([]);
  const [movPage, setMovPage] = useState(1);
  const [movLastPage, setMovLastPage] = useState(1);
  const [movTotal, setMovTotal] = useState(0);
  const [movPerPage, setMovPerPage] = useState(20);
  const [loading, setLoading] = useState(true);

  const [selectedProductId, setSelectedProductId] = useState<number>(0);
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
        storeOwnerApi.getInventoryMovements(movPage),
      ]);
      if (reqId !== invReqIdRef.current) return;
      setProducts(allProds);
      setMovements(movRes.data);
      setMovLastPage(movRes.last_page);
      setMovTotal(movRes.total);
      setMovPerPage(movRes.per_page || 20);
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
  }, [showToast, movPage]);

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
  const lowProducts = products.filter(
    (p) =>
      p.stock_quantity > 0 && p.stock_quantity <= (p.low_stock_threshold ?? 5),
  );
  const outProducts = products.filter((p) => p.stock_quantity === 0);

  const filteredProducts =
    tab === 'low' ? lowProducts : tab === 'out' ? outProducts : products;

  const selectedProduct = products.find((p) => p.id === selectedProductId);
  const deltaNum = Number(qtyChange) || 0;
  const projectedStock = selectedProduct
    ? Math.max(0, selectedProduct.stock_quantity + deltaNum)
    : 0;

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    if (!selectedProductId || !Number.isFinite(deltaNum) || !Number.isInteger(deltaNum) || deltaNum === 0) {
      showToast('Enter a valid non-zero whole number for quantity change.');
      return;
    }
    const targetProductId = selectedProductId;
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
            prev.map((p) =>
              p.id === targetProductId ? { ...p, stock_quantity: nextStock } : p,
            ),
          );
        },
        commit: () =>
          storeOwnerApi.adjustStock({
            product_id: targetProductId,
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
            quantity_change: targetDelta,
            type: targetType,
            notes: targetNotes,
          },
          dedupeKey: `seller-inventory-adjust-${targetProductId}`,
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

  return (
    <div className="flex flex-col gap-5">
      <DashboardPageHeader
        title="Inventory control"
        subtitle="Track real-time stock levels, low-stock alerts, manual adjustments, and movement history."
        actions={
          <button
            type="button"
            onClick={handleExport}
            className="bg-white border border-[#ececec] hover:border-[#cccccc] text-[12.5px] font-semibold text-black px-4 py-2 rounded-full transition-colors"
          >
            Export CSV
          </button>
        }
      />

      <KpiGrid
        items={[
          {
            label: 'Total SKUs',
            value: String(products.length),
            sub: 'Tracked in your store',
            badge: 'Active',
            tone: 'neutral',
          },
          {
            label: 'In stock units',
            value: totalUnits.toLocaleString('en-US'),
            sub: `Est. value $${totalValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
            badge: 'Healthy',
            tone: 'green',
          },
          {
            label: 'Low stock alerts',
            value: `${lowProducts.length} ${lowProducts.length === 1 ? 'SKU' : 'SKUs'}`,
            sub: 'At or below threshold',
            badge: lowProducts.length > 0 ? 'Restock' : 'Good',
            tone: lowProducts.length > 0 ? 'red' : 'green',
          },
          {
            label: 'Out of stock',
            value: `${outProducts.length} ${outProducts.length === 1 ? 'SKU' : 'SKUs'}`,
            sub: 'Unavailable at checkout',
            badge: outProducts.length > 0 ? 'Urgent' : 'None',
            tone: outProducts.length > 0 ? 'red' : 'green',
          },
        ]}
      />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(310px,1fr)] gap-5 items-start">
        <section className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-2.5 sm:gap-3 rounded-[24px]">
          <div>
            <h2 className="text-[15.5px] font-bold text-black">
              Stock levels &amp; SKU ledger
            </h2>
            <p className="text-[12px] text-[#8a8a8a] mt-0.5">
              Click Adjust on any product row to restock or deduct inventory on
              the right.
            </p>
          </div>

          <FilterPillTabs<InventoryTab>
            value={tab}
            onChange={setTab}
            options={[
              { id: 'all', label: 'All', count: products.length },
              { id: 'low', label: 'Low stock', count: lowProducts.length },
              { id: 'out', label: 'Out of stock', count: outProducts.length },
              {
                id: 'history',
                label: 'Stock history',
                count: movTotal || movements.length,
              },
            ]}
          />

          {loading ? (
            <DashboardTableSkeleton rows={5} embedded />
          ) : tab === 'history' ? (
            movements.length === 0 ? (
              <p className="py-12 text-center bg-[#f7f7f7] text-[13px] text-[#767676] rounded-[14px]">
                No stock movements recorded yet.
              </p>
            ) : (
              <>
                <DashboardTableFrame>
                  <table className="kova-data-table">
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
                      {movements.map((m) => (
                        <tr key={m.id}>
                          <td>
                            <p className="font-medium text-black leading-snug">
                              {m.product?.name || `Product #${m.product_id}`}
                            </p>
                            <p className="text-[11.5px] font-mono text-[#8a8a8a] leading-tight mt-0.5">
                              {m.product?.sku}
                            </p>
                          </td>
                          <td>
                            <TableBadgePill label={m.type} tone="neutral" />
                          </td>
                          <td className="font-semibold">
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
                </DashboardTableFrame>
                <TablePagination
                  page={movPage}
                  lastPage={movLastPage}
                  total={movTotal}
                  perPage={movPerPage}
                  itemLabel="movements"
                  onPageChange={setMovPage}
                />
              </>
            )
          ) : filteredProducts.length === 0 ? (
            <p className="py-12 text-center bg-[#f7f7f7] text-[13px] text-[#767676] rounded-[14px]">
              No products in this stock tier.
            </p>
          ) : (
            <DashboardTableFrame>
              <table className="kova-data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>SKU</th>
                    <th>Available</th>
                    <th>Status</th>
                    <th className="text-right">Adjust</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((p) => {
                    const isOut = p.stock_quantity === 0;
                    const isLow =
                      !isOut &&
                      p.stock_quantity <= (p.low_stock_threshold ?? 5);
                    const activeRow = p.id === selectedProductId;
                    const stockPercent =
                      p.stock_quantity <= 0
                        ? 0
                        : Math.min(
                            100,
                            Math.round((p.stock_quantity / 50) * 100),
                          );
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
                              <p className="font-medium text-black leading-snug truncate max-w-[185px]">
                                {p.name}
                              </p>
                              <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5">
                                {p.category?.name || 'General'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="font-mono text-[12px] text-[#555555]">
                          {p.sku}
                        </td>
                        <td>
                          <TableMeter
                            percent={stockPercent}
                            label={`${p.stock_quantity} units`}
                            tone={
                              isOut ? 'red' : isLow ? 'orange' : 'default'
                            }
                          />
                        </td>
                        <td>
                          <TableStatus
                            label={
                              isOut
                                ? 'Out of stock'
                                : isLow
                                  ? 'Low stock'
                                  : 'In stock'
                            }
                          />
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProductId(p.id);
                              setType(
                                isOut || isLow ? 'restock' : 'adjustment',
                              );
                              setQtyChange(isOut || isLow ? '20' : '5');
                            }}
                            className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline"
                          >
                            {isOut ? 'Restock' : 'Adjust'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </DashboardTableFrame>
          )}
        </section>

        <form
          onSubmit={handleAdjust}
          className="bg-white border border-[#ff6e20]/60 p-2.5 sm:p-3 flex flex-col gap-2.5 sm:gap-3 rounded-[24px]"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-[15.5px] font-bold text-black">
                Stock adjustment
              </h2>
              <p className="text-[12px] text-[#8a8a8a] truncate mt-0.5">
                {selectedProduct
                  ? `${selectedProduct.name} (${selectedProduct.sku})`
                  : 'Select a product'}
              </p>
            </div>
            {selectedProduct && (
              <StatusPill
                label={`Stock: ${selectedProduct.stock_quantity}`}
                tone={
                  selectedProduct.stock_quantity <=
                  (selectedProduct.low_stock_threshold ?? 5)
                    ? 'red'
                    : 'green'
                }
              />
            )}
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Product
            </span>
            <select
              required
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(Number(e.target.value))}
              className="h-[42px] border border-[#ececec] focus:border-[#ff6e20] rounded-full px-4 text-[13px] bg-white outline-none"
            >
              {products.length === 0 && (
                <option value={0}>No products yet</option>
              )}
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.stock_quantity} left)
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Adjustment type
            </span>
            <select
              value={type}
              onChange={(e) =>
                setType(e.target.value as 'restock' | 'adjustment')
              }
              className="h-[42px] border border-[#ececec] focus:border-[#ff6e20] rounded-full px-4 text-[13px] bg-white outline-none"
            >
              <option value="restock">Add stock (+ Incoming shipment)</option>
              <option value="adjustment">Manual adjustment (+/-)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Quantity change (negative to deduct)
            </span>
            <input
              type="number"
              required
              value={qtyChange}
              onChange={(e) => setQtyChange(e.target.value)}
              className="h-[42px] border border-[#ececec] focus:border-[#ff6e20] rounded-full px-4 text-[13px] outline-none"
            />
            {selectedProduct && (
              <span className="text-[11.5px] text-[#767676]">
                New available quantity:{' '}
                <strong className="text-black">{projectedStock} units</strong>
              </span>
            )}
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Internal notes
            </span>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Supplier restock batch #12..."
              className="border border-[#ececec] focus:border-[#ff6e20] rounded-[12px] p-3 text-[13px] outline-none"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setQtyChange('10');
                setNotes('');
              }}
              className="bg-white border border-[#ececec] hover:border-[#cccccc] text-[12.5px] font-semibold text-black px-4 py-2 rounded-full"
            >
              Reset
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedProductId || deltaNum === 0}
              className="flex-1 bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-60 text-white text-[12.5px] font-semibold py-2.5 rounded-full transition-colors"
            >
              {submitting ? 'Updating...' : 'Confirm adjustment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
