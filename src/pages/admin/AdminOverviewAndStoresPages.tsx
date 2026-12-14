import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDebouncedValue } from '../../utils/useDebouncedValue';
import { useStore } from '../../context/StoreContext';
import { ApiError } from '../../services/api';
import {
  adminApi,
  type AdminBakongOverview,
  type AdminDashboardData,
  type AdminDisputeItem,
  type AdminStoreApplication,
  type AdminStoreItem,
} from '../../services/dashboardApi';
import { formatShortDate } from '../../utils/currency';
import { exportRowsToCsv } from '../../utils/csv';
import { runOptimisticMutation } from '../../utils/optimisticSync';
import {
  DashboardModal,
  SlideOverDrawer,
} from '../../components/DashboardPrimitives';
import {
  DonutBreakdownCard,
  type DonutBreakdownTab,
} from '../../components/DonutBreakdownCard';
import {
  SellerCard,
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
} from '../../components/SellerUiPrimitives';
import { FigmaIcon } from '../../components/FigmaIcon';
import {
  SellerOverviewSkeleton,
  SellerStatsStripSkeleton,
  SellerTableSkeleton,
} from '../../components/Skeleton';
import { SkeletonReveal } from '../../components/TransitionPrimitives';
import { VerifiedBadge } from '../../components/VerifiedBadge';

type OverviewRange = 'today' | '7d' | '30d' | 'ytd' | 'all' | 'custom';

const PER_PAGE_OPTIONS = [10, 20, 50];

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDefaultAdminCustomRange(): { start: string; end: string } {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 13);
  return { start: toLocalIsoDate(start), end: toLocalIsoDate(end) };
}

function formatAdminCompactRange(startIso: string, endIso: string): string {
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

async function fetchAllAdminStores(): Promise<AdminStoreItem[]> {
  const first = await adminApi.getStores({ page: 1, per_page: 100 });
  if (first.last_page <= 1) return first.data;
  const pages: Promise<{ data: AdminStoreItem[] }>[] = [];
  for (let p = 2; p <= first.last_page; p++) {
    pages.push(adminApi.getStores({ page: p, per_page: 100 }));
  }
  const rest = await Promise.all(pages);
  return [first.data, ...rest.map((r) => r.data)].flat();
}

async function fetchAllAdminStoreApplications(): Promise<
  AdminStoreApplication[]
> {
  const first = await adminApi.getStoreApplications({
    page: 1,
    per_page: 100,
  });
  if (first.last_page <= 1) return first.data;
  const pages: Promise<{ data: AdminStoreApplication[] }>[] = [];
  for (let p = 2; p <= first.last_page; p++) {
    pages.push(adminApi.getStoreApplications({ page: p, per_page: 100 }));
  }
  const rest = await Promise.all(pages);
  return [first.data, ...rest.map((r) => r.data)].flat();
}

export function AdminOverviewPage() {
  const { user, showToast, refreshCatalog } = useStore();
  const defaultCustom = useMemo(() => getDefaultAdminCustomRange(), []);
  const [range, setRange] = useState<OverviewRange>('30d');
  const [customStart, setCustomStart] = useState(defaultCustom.start);
  const [customEnd, setCustomEnd] = useState(defaultCustom.end);
  const [appliedCustom, setAppliedCustom] = useState(defaultCustom);
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [customDateError, setCustomDateError] = useState<string | null>(null);
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [bakong, setBakong] = useState<AdminBakongOverview | null>(null);
  const [pendingApps, setPendingApps] = useState<AdminStoreApplication[]>([]);
  const [openDisputes, setOpenDisputes] = useState<AdminDisputeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const busyIdRef = useRef<number | null>(null);
  const [confirmApproveApp, setConfirmApproveApp] =
    useState<AdminStoreApplication | null>(null);

  const loadAuxQueues = useCallback(async () => {
    const [appsRes, bakongRes, dispRes] = await Promise.allSettled([
      adminApi.getStoreApplications({ status: 'pending', per_page: 6 }),
      adminApi.getBakongOverview(),
      adminApi.getDisputes({ status: 'open', page: 1 }),
    ]);

    if (appsRes.status === 'fulfilled') setPendingApps(appsRes.value.data);
    if (bakongRes.status === 'fulfilled') setBakong(bakongRes.value);
    if (dispRes.status === 'fulfilled') {
      setOpenDisputes(dispRes.value.data.slice(0, 4));
    }
    if (
      appsRes.status === 'rejected' ||
      bakongRes.status === 'rejected' ||
      dispRes.status === 'rejected'
    ) {
      showToast('Some admin queue metrics failed to load. Try refreshing.');
    }
  }, [showToast]);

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
      const dash = await adminApi.getDashboard(params);
      setData(dash);
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? err.message
          : 'Failed to load platform analytics.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [range, appliedCustom.start, appliedCustom.end, showToast]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadAuxQueues();
    });
    return () => {
      active = false;
    };
  }, [loadAuxQueues]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadDashboard();
    });
    return () => {
      active = false;
    };
  }, [loadDashboard]);

  const handleQuickApprove = async (id: number) => {
    if (busyIdRef.current !== null) return;
    busyIdRef.current = id;
    setBusyId(id);
    const prevApps = pendingApps;
    try {
      const res = await runOptimisticMutation({
        label: 'Approve store application',
        applyOptimistic: () => {
          setPendingApps((prev) => prev.filter((a) => a.id !== id));
        },
        commit: () => adminApi.approveApplication(id),
        onSuccess: () => {
          setConfirmApproveApp(null);
          showToast('Store application approved.');
          void Promise.all([
            loadDashboard(),
            loadAuxQueues(),
            refreshCatalog(),
          ]);
        },
        rollback: () => {
          setPendingApps(prevApps);
        },
        offlineRequest: {
          path: `/admin/store-applications/${id}/approve`,
          method: 'POST',
          dedupeKey: `admin-approve-app-${id}`,
        },
        onReconcileAfterOffline: () => {
          void Promise.all([
            loadDashboard(),
            loadAuxQueues(),
            refreshCatalog(),
          ]);
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to approve store.',
      });
      if (res.status === 'queued') {
        setConfirmApproveApp(null);
      }
    } finally {
      busyIdRef.current = null;
      setBusyId(null);
    }
  };

  const handleSelectPreset = (next: Exclude<OverviewRange, 'custom'>) => {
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

  const todayIso = toLocalIsoDate(new Date());

  return (
    <SkeletonReveal
      loading={loading || !data}
      skeleton={<SellerOverviewSkeleton statsStrips={2} />}
    >
      {() => {
        if (!data) return null;
        const activeData = data;
        const m = activeData.metrics;
        const isFiltered = range !== 'all';
        const activePeriodLabel =
          activeData.range?.label ||
          (range === 'today'
            ? 'Today'
            : range === '7d'
              ? 'Last 7 days'
              : range === '30d'
                ? 'Last 30 days'
                : range === 'ytd'
                  ? 'Year to date'
                  : range === 'custom'
                    ? formatAdminCompactRange(
                        appliedCustom.start,
                        appliedCustom.end,
                      )
                    : 'All time');

        const avgTakeRate =
          m.total_gross_revenue > 0
            ? (
                (m.total_platform_commission / m.total_gross_revenue) *
                100
              ).toFixed(1)
            : '0.0';

        const pendingQueueTotal =
          (m.pending_store_applications_all ?? m.pending_store_applications) +
          openDisputes.length;

        const primaryStatItems: SellerStatItem[] = [
          {
            label: 'Marketplace GMV',
            value: `$${m.total_gross_revenue.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      sub: `${m.total_orders} orders`,
      badge: activePeriodLabel,
      badgeTone: 'green',
      tooltip: 'Total gross merchandise value across all Cambodia stores',
    },
    {
      label: 'Commission earned',
      value: `$${m.total_platform_commission.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      sub: `Avg take rate ${avgTakeRate}%`,
      badge: 'Settled',
      badgeTone: 'green',
      tooltip: 'Platform commission earned on settled orders',
    },
    {
      label: 'Bakong KHQR volume',
      value: `$${m.successful_payments_volume.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      sub: `${m.pending_payments_count} pending KHQR ${m.pending_payments_count === 1 ? 'invoice' : 'invoices'}`,
      badge: 'KHQR',
      badgeTone: 'orange',
      tooltip: 'Successful Bakong KHQR payment settlement volume',
    },
    {
      label: 'Total orders',
      value: m.total_orders.toLocaleString('en-US'),
      sub: `Orders in ${activePeriodLabel.toLowerCase()}`,
      badge: 'Orders',
      badgeTone: 'neutral',
      tooltip: 'Total marketplace orders recorded in the selected range',
    },
  ];

  const secondaryStatItems: SellerStatItem[] = [
    {
      label: isFiltered ? 'New stores' : 'Active stores',
      value: String(m.total_stores),
      sub: isFiltered
        ? `${m.total_stores_all ?? m.total_stores} total active · ${m.pending_store_applications} pending`
        : `${m.pending_store_applications} pending approval`,
      badge:
        m.pending_store_applications > 0
          ? `${m.pending_store_applications} pending`
          : 'Up to date',
      badgeTone: m.pending_store_applications > 0 ? 'orange' : 'green',
      tooltip: 'Approved marketplace merchant storefronts',
    },
    {
      label: isFiltered ? 'New customers' : 'Total customers',
      value: m.total_customers.toLocaleString('en-US'),
      sub: isFiltered
        ? `${(m.total_customers_all ?? m.total_customers).toLocaleString('en-US')} total buyers`
        : 'Registered buyer accounts',
      badge: 'Buyers',
      badgeTone: 'green',
      tooltip: 'Registered customer accounts on Kova',
    },
    {
      label: isFiltered ? 'New products' : 'Total products',
      value: m.total_products.toLocaleString('en-US'),
      sub: isFiltered
        ? `${(m.total_products_all ?? m.total_products).toLocaleString('en-US')} active catalog`
        : 'Active marketplace catalog',
      badge: 'Catalog',
      badgeTone: 'neutral',
      tooltip: 'Published products across all stores',
    },
    {
      label: 'Pending queue',
      value: String(pendingQueueTotal),
      sub: `${m.pending_store_applications_all ?? m.pending_store_applications} KYC · ${openDisputes.length} disputes`,
      badge: pendingQueueTotal > 0 ? 'Action needed' : 'All clear',
      badgeTone: pendingQueueTotal > 0 ? 'red' : 'green',
      tooltip: 'Pending store KYC applications and open customer disputes',
    },
  ];

  const allExportKpis = [...primaryStatItems, ...secondaryStatItems];

  const succTxCount =
    m.successful_payments_count ?? bakong?.transactions.successful_count ?? 0;
  const pendingTxCount = m.pending_payments_count;
  const failedTxCount =
    m.failed_payments_count ?? bakong?.transactions.failed_count ?? 0;
  const totalTxCount = succTxCount + pendingTxCount + failedTxCount;

  const totalStoreConnections =
    (bakong?.stores.connected ?? 0) +
    (bakong?.stores.disconnected_or_expired ?? 0) +
    (bakong?.stores.not_configured ?? 0);

  const pct = (part: number, whole: number) =>
    whole > 0 ? Math.round((part / whole) * 100) : 0;

  const connectedStores = bakong?.stores.connected ?? 0;
  const disconnectedStores = bakong?.stores.disconnected_or_expired ?? 0;
  const unconfiguredStores = bakong?.stores.not_configured ?? 0;
  const [paidWholeRaw, paidCents] = m.successful_payments_volume
    .toFixed(2)
    .split('.');
  const paidWhole = Number(paidWholeRaw).toLocaleString('en-US');

  const paymentHealthTabs: DonutBreakdownTab[] = [
    {
      id: 'payments',
      label: 'KHQR',
      headlineLabel: `Paid volume · ${activePeriodLabel}`,
      headlineMain: `$${paidWhole}`,
      headlineDecimal: `.${paidCents}`,
      headlineMeta: `${totalTxCount.toLocaleString('en-US')} total tx`,
      centerDefaultCaption: 'Top status',
      centerEmptyLabel: 'No KHQR tx',
      items: [
        {
          id: 'paid',
          label: 'Paid Payments',
          shortLabel: 'Paid',
          value: succTxCount,
          valueText: `$${m.successful_payments_volume.toFixed(2)}`,
          percent: pct(succTxCount, totalTxCount),
          color: '#ff6e20',
          icon: 'check-circle',
        },
        {
          id: 'pending',
          label: 'Pending Invoices',
          shortLabel: 'Pending',
          value: pendingTxCount,
          valueText: `${pendingTxCount} tx`,
          percent: pct(pendingTxCount, totalTxCount),
          color: '#9CA3AF',
          icon: 'clock',
        },
        {
          id: 'failed',
          label: 'Expired / Failed',
          shortLabel: 'Expired',
          value: failedTxCount,
          valueText: `${failedTxCount} tx`,
          percent: pct(failedTxCount, totalTxCount),
          color: '#e5322d',
          icon: 'alert-circle',
        },
      ],
    },
    {
      id: 'stores',
      label: 'Stores',
      headlineLabel: 'Connected Bakong stores',
      headlineMain: `${connectedStores}`,
      headlineDecimal: ` / ${totalStoreConnections}`,
      headlineMeta: `${pct(connectedStores, totalStoreConnections)}% connected`,
      centerDefaultCaption: 'Store health',
      centerEmptyLabel: 'No stores',
      items: [
        {
          id: 'connected',
          label: 'Connected Stores',
          shortLabel: 'Connected',
          value: connectedStores,
          valueText: `${connectedStores} stores`,
          percent: pct(connectedStores, totalStoreConnections),
          color: '#16A34A',
          icon: 'check-circle',
        },
        {
          id: 'disconnected',
          label: 'Disconnected / Expired',
          shortLabel: 'Offline',
          value: disconnectedStores,
          valueText: `${disconnectedStores} stores`,
          percent: pct(disconnectedStores, totalStoreConnections),
          color: '#F59E0B',
          icon: 'alert-triangle',
        },
        {
          id: 'unconfigured',
          label: 'Unconfigured Stores',
          shortLabel: 'Unconfigured',
          value: unconfiguredStores,
          valueText: `${unconfiguredStores} stores`,
          percent: pct(unconfiguredStores, totalStoreConnections),
          color: '#9CA3AF',
          icon: 'sliders',
        },
      ],
    },
  ];

  const handleExportReport = () => {
    const rangeSlug =
      range === 'all'
        ? 'all-time'
        : range === 'custom'
          ? `${appliedCustom.start}-to-${appliedCustom.end}`
          : range;
    exportRowsToCsv(
      `kova-platform-overview-${rangeSlug}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Period', 'Metric', 'Value'],
      allExportKpis.map((k) => [activePeriodLabel, k.label, k.value]),
    );
    showToast('Platform overview CSV exported.');
  };

  const rangeSwitcher = (
    <div
      role="group"
      aria-label="Dashboard date range"
      className="inline-flex flex-wrap items-center gap-1.5"
    >
      {(
        [
          { id: 'today', label: 'Today', aria: 'Today' },
          { id: '7d', label: '7d', aria: 'Last 7 days' },
          { id: '30d', label: '30d', aria: 'Last 30 days' },
          { id: 'ytd', label: 'YTD', aria: 'Year to date' },
          { id: 'all', label: 'All', aria: 'All time' },
        ] as {
          id: Exclude<OverviewRange, 'custom'>;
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
            ? formatAdminCompactRange(appliedCustom.start, appliedCustom.end)
            : 'Custom'}
        </span>
      </SellerToolbarButton>
    </div>
  );

  const topStores = data.top_stores ?? [];
  const bestProducts = data.best_selling_products ?? [];

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex flex-col gap-0.5 min-w-0">
            <h2 className="text-[20px] sm:text-[22px] font-semibold text-[#111111] tracking-[-0.02em] leading-tight truncate">
              Welcome, {user?.name || 'Admin'} 👋
            </h2>
            <p className="text-[12.5px] text-[#71717A] leading-snug">
              An overview of marketplace insights, store performance, and
              revenue analytics.
            </p>
          </div>
        }
        right={
          <SellerPrimaryButton onClick={handleExportReport}>
            <FigmaIcon name="download" className="w-3.5 h-3.5 shrink-0" />
            <span>Export report</span>
          </SellerPrimaryButton>
        }
      />

      <div
        className={`flex flex-col gap-2.5 transition-opacity duration-200 ${
          refreshing ? 'opacity-65' : 'opacity-100'
        }`}
      >
        <SellerStatsStrip items={primaryStatItems} />
        <SellerStatsStrip items={secondaryStatItems} />

        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.75fr)_minmax(340px,1fr)] gap-2.5 items-stretch">
          <div className="flex flex-col gap-2.5 min-w-0 h-full">
            <SellerRevenueBarChart
              title="Platform GMV & commission revenue"
              headlineValue={`$${m.total_gross_revenue.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}`}
              subBadge={
                refreshing
                  ? 'Updating...'
                  : `Commission $${m.total_platform_commission.toLocaleString(
                      'en-US',
                      {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      },
                    )}`
              }
              subBadgeTone={refreshing ? 'orange' : 'green'}
              subtitle={`Marketplace transaction volume across Cambodia (${activePeriodLabel})`}
              headerRight={rangeSwitcher}
              points={trendPoints}
              emptyHint={`No settled payments recorded for ${activePeriodLabel.toLowerCase()}.`}
              className="flex-1"
            />

            <DashboardModal
              open={showCustomPicker}
              onClose={() => setShowCustomPicker(false)}
              title="Custom date range"
              subtitle="Filter marketplace GMV, commission, and order volume by date"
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

          <DonutBreakdownCard
            title="Payment & merchant health"
            tabs={paymentHealthTabs}
          />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(310px,1fr)] gap-2.5 items-start">
          <SellerTableFrame
            header={
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#111111]">
                    Pending approvals &amp; system alerts
                  </h2>
                  <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                    Requires Root Admin review
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <SellerStatusBadge
                    label={`${pendingApps.length} stores · ${openDisputes.length} disputes`}
                    tone={
                      pendingApps.length + openDisputes.length > 0
                        ? 'amber'
                        : 'green'
                    }
                  />
                  <Link
                    to="/admin/stores?tab=applications"
                    className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline"
                  >
                    View all
                  </Link>
                </div>
              </div>
            }
          >
            {pendingApps.length === 0 && openDisputes.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <p className="text-[13.5px] font-semibold text-[#111111]">
                  All queues are clear
                </p>
                <p className="text-[12px] text-[#767676] mt-1">
                  New store applications and escalated customer disputes will
                  appear here immediately.
                </p>
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Queue item</th>
                    <th>Owner / Entity</th>
                    <th>Submitted</th>
                    <th>Type</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingApps.map((app) => (
                    <tr key={`app-${app.id}`}>
                      <td>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-[8px] bg-[#ffefe6] text-[#ff6e20] text-[11px] font-bold flex items-center justify-center shrink-0">
                            {(app.store_name || 'S')
                              .slice(0, 2)
                              .toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium text-[#111111] leading-snug truncate max-w-[200px]">
                              {app.store_name}
                            </p>
                            <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5 truncate max-w-[220px]">
                              {app.store_address || app.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="text-[#555555] font-medium">
                        {app.user?.name || app.phone}
                      </td>
                      <td className="text-[#8a8a8a] whitespace-nowrap">
                        {formatShortDate(app.created_at)}
                      </td>
                      <td>
                        <SellerStatusBadge label="New store" tone="amber" />
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            disabled={busyId === app.id}
                            onClick={() => setConfirmApproveApp(app)}
                            className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline disabled:opacity-50 cursor-pointer"
                          >
                            {busyId === app.id ? 'Approving...' : 'Approve'}
                          </button>
                          <Link
                            to="/admin/stores?tab=applications"
                            className="text-[12.5px] font-medium text-[#767676] hover:text-[#111111]"
                          >
                            Review
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {openDisputes.map((disp) => (
                    <tr key={`disp-${disp.id}`}>
                      <td>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-[8px] bg-[#fdecec] text-[#e5322d] text-[11px] font-bold flex items-center justify-center shrink-0">
                            #{disp.id}
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium text-[#111111] leading-snug">
                              Dispute #{disp.id}
                              {disp.refund?.amount
                                ? ` ($${Number(disp.refund.amount).toFixed(2)})`
                                : ''}
                            </p>
                            <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5 truncate max-w-[220px]">
                              {disp.reason || 'Refund dispute'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="text-[#555555] font-medium">
                        {disp.user?.name || 'Customer'} vs{' '}
                        {disp.store?.name || 'Store'}
                      </td>
                      <td className="text-[#8a8a8a] whitespace-nowrap">
                        {formatShortDate(disp.created_at)}
                      </td>
                      <td>
                        <SellerStatusBadge label="Dispute" tone="red" />
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <Link
                          to="/admin/disputes"
                          className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline"
                        >
                          Mediate
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </SellerTableFrame>

          <div className="flex flex-col gap-2.5">
            <SellerTableFrame
              header={
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-semibold text-[#111111]">
                      Top-performing stores
                    </h2>
                    <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                      Gross marketplace sales · {activePeriodLabel}
                    </p>
                  </div>
                  <Link
                    to="/admin/stores"
                    className="text-[12px] font-semibold text-[#ff6e20] hover:underline"
                  >
                    Stores
                  </Link>
                </div>
              }
            >
              {topStores.length === 0 ? (
                <p className="text-[12.5px] text-[#767676] py-8 px-4 text-center">
                  No store sales recorded for {activePeriodLabel.toLowerCase()}.
                </p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Store</th>
                      <th className="text-right">Sales</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topStores.map((s) => (
                      <tr key={s.id}>
                        <td className="min-w-0">
                          <Link
                            to={`/admin/stores?search=${encodeURIComponent(s.name)}`}
                            className="flex items-center gap-2.5 min-w-0 hover:opacity-85 transition-opacity"
                          >
                            {s.logo ? (
                              <img
                                src={s.logo}
                                alt={s.name}
                                className="w-8 h-8 rounded-[8px] object-cover border border-[#ececec] shrink-0"
                              />
                            ) : (
                              <span className="w-8 h-8 rounded-[8px] bg-[#ff6e20] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                                {(s.name || 'S').slice(0, 2).toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="text-[12.5px] font-medium text-[#111111] truncate max-w-[140px]">
                                {s.name}
                              </p>
                              <p className="text-[11px] text-[#8a8a8a] truncate max-w-[140px]">
                                /store/{s.slug}
                              </p>
                            </div>
                          </Link>
                        </td>
                        <td className="text-right font-semibold text-[#111111] whitespace-nowrap tabular-nums">
                          $
                          {Number(s.total_sales).toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </SellerTableFrame>

            <SellerCard padding="sm" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#111111]">
                    Best-selling products
                  </h2>
                  <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                    Platform-wide unit volume · {activePeriodLabel}
                  </p>
                </div>
              </div>
              {bestProducts.length === 0 ? (
                <p className="text-[12.5px] text-[#767676] py-6 text-center bg-[#f7f7f7] rounded-[10px]">
                  No product orders recorded for{' '}
                  {activePeriodLabel.toLowerCase()}.
                </p>
              ) : (
                <div className="flex flex-col divide-y divide-[#f1f1f1]">
                  {bestProducts.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-[#111111] truncate">
                          {p.name}
                        </p>
                        <p className="text-[11px] text-[#8a8a8a] truncate">
                          {p.store?.name || p.sku}
                        </p>
                      </div>
                      <SellerStatusBadge
                        label={`${p.units_sold} sold`}
                        tone="amber"
                      />
                    </div>
                  ))}
                </div>
              )}
            </SellerCard>
          </div>
        </div>
      </div>

      <DashboardModal
        open={Boolean(confirmApproveApp)}
        onClose={() => setConfirmApproveApp(null)}
        title={
          confirmApproveApp
            ? `Approve store "${confirmApproveApp.store_name}"?`
            : 'Approve store?'
        }
        subtitle="Approving activates the seller storefront and dashboard immediately."
        widthClass="max-w-[440px]"
        footer={
          confirmApproveApp && (
            <button
              type="button"
              disabled={busyId === confirmApproveApp.id}
              onClick={() => void handleQuickApprove(confirmApproveApp.id)}
              className="h-[34px] bg-[#029500] hover:bg-[#027d00] disabled:opacity-60 text-white text-[12.5px] font-semibold px-4 rounded-[10px] transition-colors cursor-pointer"
            >
              {busyId === confirmApproveApp.id
                ? 'Approving...'
                : 'Confirm approve'}
            </button>
          )
        }
      >
        <p className="text-[13.5px] text-[#555555] leading-relaxed">
          Confirm KYC approval for{' '}
          <strong className="text-[#111111]">
            {confirmApproveApp?.store_name}
          </strong>{' '}
          ({confirmApproveApp?.user?.name || confirmApproveApp?.email}).
        </p>
      </DashboardModal>
    </div>
        );
      }}
    </SkeletonReveal>
  );
}

type StoreFilterMode =
  | 'all_stores'
  | 'active_stores'
  | 'pending_apps'
  | 'suspended_stores';

export function AdminStoresPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast, refreshCatalog } = useStore();

  const initialFilter: StoreFilterMode =
    searchParams.get('tab') === 'applications' ? 'pending_apps' : 'all_stores';

  const [filterMode, setFilterMode] = useState<StoreFilterMode>(initialFilter);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const debouncedSearch = useDebouncedValue(search, 200);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  const [stores, setStores] = useState<AdminStoreItem[]>([]);
  const [applications, setApplications] = useState<AdminStoreApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const busyIdRef = useRef<number | null>(null);
  const [confirmStoreAction, setConfirmStoreAction] = useState<
    | { kind: 'approve_app'; app: AdminStoreApplication }
    | { kind: 'suspend_store'; store: AdminStoreItem }
    | { kind: 'verify_store'; store: AdminStoreItem }
    | null
  >(null);

  const [selectedStore, setSelectedStore] = useState<AdminStoreItem | null>(
    null,
  );
  const [commissionDraft, setCommissionDraft] = useState('');

  const [selectedApp, setSelectedApp] = useState<AdminStoreApplication | null>(
    null,
  );
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [allStores, allApps] = await Promise.all([
        fetchAllAdminStores(),
        fetchAllAdminStoreApplications(),
      ]);
      setStores(allStores);
      setApplications(allApps);

      setSelectedStore((prev) =>
        prev ? (allStores.find((s) => s.id === prev.id) ?? null) : null,
      );
      setSelectedApp((prev) =>
        prev ? (allApps.find((a) => a.id === prev.id) ?? null) : null,
      );
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load stores.',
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

  const visibleStores = useMemo(
    () => stores.filter((s) => s.status !== 'rejected'),
    [stores],
  );
  const activeCount = visibleStores.filter(
    (s) => s.status === 'approved',
  ).length;
  const suspendedCount = visibleStores.filter(
    (s) => s.status === 'suspended',
  ).length;
  const verifiedCount = visibleStores.filter((s) => s.is_verified).length;
  const pendingAppCount = applications.filter(
    (a) => a.status === 'pending',
  ).length;

  const isAppTab = filterMode === 'pending_apps';

  const q = debouncedSearch.trim().toLowerCase();

  const filteredStores = useMemo(() => {
    return visibleStores.filter((s) => {
      if (filterMode === 'active_stores' && s.status !== 'approved') {
        return false;
      }
      if (filterMode === 'suspended_stores' && s.status !== 'suspended') {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        (s.owner?.name || '').toLowerCase().includes(q) ||
        (s.address || '').toLowerCase().includes(q)
      );
    });
  }, [visibleStores, filterMode, q]);

  const filteredApps = useMemo(() => {
    return applications.filter((a) => {
      if (a.status !== 'pending') return false;
      if (!q) return true;
      return (
        a.store_name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        (a.user?.name || '').toLowerCase().includes(q)
      );
    });
  }, [applications, q]);

  const activeListLen = isAppTab ? filteredApps.length : filteredStores.length;
  const lastPage = Math.max(1, Math.ceil(activeListLen / perPage));
  const safePage = Math.min(page, lastPage);
  const pagedStores = filteredStores.slice(
    (safePage - 1) * perPage,
    safePage * perPage,
  );
  const pagedApps = filteredApps.slice(
    (safePage - 1) * perPage,
    safePage * perPage,
  );

  const openStoreDrawer = (store: AdminStoreItem) => {
    setSelectedStore(store);
    setCommissionDraft(
      store.commission_rate !== null && store.commission_rate !== undefined
        ? String(store.commission_rate)
        : '',
    );
  };

  const openAppDrawer = (app: AdminStoreApplication) => {
    setSelectedApp(app);
    setRejectReason(app.rejection_reason || '');
    setShowRejectBox(false);
  };

  const handleApproveApp = async (appId: number) => {
    if (busyIdRef.current !== null) return;
    busyIdRef.current = appId;
    setBusyId(appId);
    const prevApps = applications;
    try {
      const res = await runOptimisticMutation({
        label: 'Approve store application',
        applyOptimistic: () => {
          setApplications((prev) =>
            prev.map((a) =>
              a.id === appId ? { ...a, status: 'approved' } : a,
            ),
          );
        },
        commit: () => adminApi.approveApplication(appId),
        onSuccess: () => {
          setConfirmStoreAction(null);
          setSelectedApp(null);
          showToast('Store application approved.');
          void Promise.all([loadData(), refreshCatalog()]);
        },
        rollback: () => {
          setApplications(prevApps);
        },
        offlineRequest: {
          path: `/admin/store-applications/${appId}/approve`,
          method: 'POST',
          dedupeKey: `admin-approve-app-${appId}`,
        },
        onReconcileAfterOffline: () => {
          void Promise.all([loadData(), refreshCatalog()]);
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Approve failed.',
      });
      if (res.status === 'queued') {
        setConfirmStoreAction(null);
        setSelectedApp(null);
      }
    } finally {
      busyIdRef.current = null;
      setBusyId(null);
    }
  };

  const handleRejectApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp || !rejectReason.trim() || busyIdRef.current !== null) {
      return;
    }
    busyIdRef.current = selectedApp.id;
    setBusyId(selectedApp.id);
    const targetApp = selectedApp;
    const reason = rejectReason.trim();
    const prevApps = applications;
    const prevStores = stores;
    try {
      const res = await runOptimisticMutation({
        label: 'Reject store application',
        applyOptimistic: () => {
          setApplications((prev) => prev.filter((a) => a.id !== targetApp.id));
          setStores((prev) =>
            prev.filter(
              (s) =>
                !(
                  s.owner?.id === targetApp.user_id && s.status !== 'approved'
                ),
            ),
          );
        },
        commit: () => adminApi.rejectApplication(targetApp.id, reason),
        onSuccess: () => {
          setSelectedApp(null);
          setRejectReason('');
          setShowRejectBox(false);
          showToast('Application rejected and removed.');
          void loadData();
        },
        rollback: () => {
          setApplications(prevApps);
          setStores(prevStores);
        },
        offlineRequest: {
          path: `/admin/store-applications/${targetApp.id}/reject`,
          method: 'POST',
          body: { rejection_reason: reason },
          dedupeKey: `admin-reject-app-${targetApp.id}`,
        },
        onReconcileAfterOffline: () => {
          void loadData();
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Reject failed.',
      });
      if (res.status === 'queued') {
        setSelectedApp(null);
        setRejectReason('');
        setShowRejectBox(false);
      }
    } finally {
      busyIdRef.current = null;
      setBusyId(null);
    }
  };

  const handleToggleVerify = async (store: AdminStoreItem) => {
    if (busyIdRef.current !== null) return;
    busyIdRef.current = store.id;
    setBusyId(store.id);
    const prevStores = stores;
    const nextVerified = !store.is_verified;
    try {
      const res = await runOptimisticMutation({
        label: 'Toggle store verification',
        applyOptimistic: () => {
          setStores((prev) =>
            prev.map((s) =>
              s.id === store.id ? { ...s, is_verified: nextVerified } : s,
            ),
          );
          setSelectedStore((prev) =>
            prev && prev.id === store.id
              ? { ...prev, is_verified: nextVerified }
              : prev,
          );
        },
        commit: () => adminApi.toggleStoreVerification(store.id),
        onSuccess: () => {
          setConfirmStoreAction(null);
          showToast(
            nextVerified
              ? `${store.name} verified.`
              : `${store.name} verification removed.`,
          );
          void Promise.all([loadData(), refreshCatalog()]);
        },
        rollback: () => {
          setStores(prevStores);
          setSelectedStore((prev) =>
            prev && prev.id === store.id
              ? { ...prev, is_verified: store.is_verified }
              : prev,
          );
        },
        offlineRequest: {
          path: `/admin/stores/${store.id}/toggle-verification`,
          method: 'POST',
          dedupeKey: `admin-store-verify-${store.id}`,
        },
        onReconcileAfterOffline: () => {
          void Promise.all([loadData(), refreshCatalog()]);
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Update failed.',
      });
      if (res.status === 'queued') {
        setConfirmStoreAction(null);
      }
    } finally {
      busyIdRef.current = null;
      setBusyId(null);
    }
  };

  const handleToggleSuspend = async (store: AdminStoreItem) => {
    if (busyIdRef.current !== null) return;
    busyIdRef.current = store.id;
    setBusyId(store.id);
    const nextStatus =
      store.status === 'suspended' ? 'approved' : 'suspended';
    const prevStores = stores;
    try {
      const res = await runOptimisticMutation({
        label: 'Update store status',
        applyOptimistic: () => {
          setStores((prev) =>
            prev.map((s) =>
              s.id === store.id ? { ...s, status: nextStatus } : s,
            ),
          );
          setSelectedStore((prev) =>
            prev && prev.id === store.id
              ? { ...prev, status: nextStatus }
              : prev,
          );
        },
        commit: () => adminApi.toggleStoreSuspension(store.id, nextStatus),
        onSuccess: () => {
          setConfirmStoreAction(null);
          showToast(`Store status set to ${nextStatus}.`);
          void Promise.all([loadData(), refreshCatalog()]);
        },
        rollback: () => {
          setStores(prevStores);
          setSelectedStore((prev) =>
            prev && prev.id === store.id
              ? { ...prev, status: store.status }
              : prev,
          );
        },
        offlineRequest: {
          path: `/admin/stores/${store.id}/toggle-suspension`,
          method: 'POST',
          body: { status: nextStatus },
          dedupeKey: `admin-store-status-${store.id}`,
        },
        onReconcileAfterOffline: () => {
          void Promise.all([loadData(), refreshCatalog()]);
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Update failed.',
      });
      if (res.status === 'queued') {
        setConfirmStoreAction(null);
      }
    } finally {
      busyIdRef.current = null;
      setBusyId(null);
    }
  };

  const handleSaveCommission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStore || busyIdRef.current !== null) return;
    const trimmed = commissionDraft.trim();
    let parsed: number | null = null;
    if (trimmed !== '') {
      const num = Number(trimmed);
      if (!Number.isFinite(num) || num < 0 || num > 100) {
        showToast('Commission rate must be between 0% and 100%.');
        return;
      }
      parsed = num;
    }
    busyIdRef.current = selectedStore.id;
    setBusyId(selectedStore.id);
    const targetStore = selectedStore;
    const prevStores = stores;
    try {
      await runOptimisticMutation({
        label: 'Save store commission',
        applyOptimistic: () => {
          setStores((prev) =>
            prev.map((s) =>
              s.id === targetStore.id ? { ...s, commission_rate: parsed } : s,
            ),
          );
          setSelectedStore((prev) =>
            prev && prev.id === targetStore.id
              ? { ...prev, commission_rate: parsed }
              : prev,
          );
        },
        commit: () => adminApi.updateStoreCommission(targetStore.id, parsed),
        onSuccess: () => {
          showToast('Commission rate saved.');
          void loadData();
        },
        rollback: () => {
          setStores(prevStores);
          setSelectedStore(targetStore);
        },
        offlineRequest: {
          path: `/admin/stores/${targetStore.id}/commission`,
          method: 'PUT',
          body: { commission_rate: parsed },
          dedupeKey: `admin-store-commission-${targetStore.id}`,
        },
        onReconcileAfterOffline: () => {
          void loadData();
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Save failed.',
      });
    } finally {
      busyIdRef.current = null;
      setBusyId(null);
    }
  };

  const handleExportDirectory = () => {
    exportRowsToCsv(
      `kova-stores-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'ID',
        'Store Name',
        'Owner',
        'Email',
        'Products',
        'Orders',
        'Status',
        'Verified',
        'Commission %',
      ],
      stores.map((s) => [
        s.id,
        s.name,
        s.owner?.name || '',
        s.email || s.owner?.email || '',
        s.products_count ?? 0,
        s.orders_count ?? 0,
        s.status,
        s.is_verified ? 'Yes' : 'No',
        s.commission_rate ?? 'Default',
      ]),
    );
    showToast('Store directory CSV exported.');
  };

  const statItems: SellerStatItem[] = [
    {
      label: 'Active stores',
      value: String(activeCount),
      sub: 'Verified & selling on Kova',
      badge: `${visibleStores.length} total`,
      badgeTone: 'green',
      tooltip: 'Approved stores actively selling on Kova',
    },
    {
      label: 'Pending approval',
      value: String(pendingAppCount),
      sub: 'Awaiting KYC review',
      badge: pendingAppCount > 0 ? 'Action' : 'Clear',
      badgeTone: pendingAppCount > 0 ? 'orange' : 'green',
      tooltip: 'New store applications pending Root Admin KYC approval',
    },
    {
      label: 'Suspended stores',
      value: String(suspendedCount),
      sub: 'SLA / policy hold',
      badge: suspendedCount > 0 ? 'Review' : 'None',
      badgeTone: suspendedCount > 0 ? 'red' : 'neutral',
      tooltip: 'Stores currently suspended from selling',
    },
    {
      label: 'Official stores',
      value: String(verifiedCount),
      sub: 'Official KYC badge granted',
      badge: 'Verified',
      badgeTone: 'blue',
      tooltip: 'Stores with the official Kova verification badge',
    },
  ];

  const filterTabs: { id: StoreFilterMode; label: string; count: number }[] = [
    { id: 'all_stores', label: 'All stores', count: visibleStores.length },
    { id: 'active_stores', label: 'Active', count: activeCount },
    {
      id: 'pending_apps',
      label: 'Pending approval',
      count: pendingAppCount,
    },
    {
      id: 'suspended_stores',
      label: 'Suspended',
      count: suspendedCount,
    },
  ];

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <div
              role="group"
              aria-label="Filter stores"
              className="flex flex-wrap items-center gap-1.5"
            >
              {filterTabs.map((opt) => (
                <SellerToolbarButton
                  key={opt.id}
                  active={filterMode === opt.id}
                  aria-pressed={filterMode === opt.id}
                  onClick={() => {
                    setFilterMode(opt.id);
                    setPage(1);
                    if (opt.id === 'pending_apps') {
                      setSearchParams({ tab: 'applications' });
                    } else {
                      setSearchParams({});
                    }
                  }}
                >
                  <span>{opt.label}</span>
                  <span className="text-[11px] opacity-75 tabular-nums">
                    ({opt.count})
                  </span>
                </SellerToolbarButton>
              ))}
            </div>

            <div className="kova-seller-search-box flex items-center gap-2 bg-white border border-[#E6E6E8] focus-within:border-[#ff6e20] rounded-[10px] px-3 h-[34px] w-full sm:w-[230px] min-w-0 transition-colors">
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
                placeholder="Search store or owner..."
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
          </div>
        }
        right={
          <SellerToolbarButton onClick={handleExportDirectory}>
            <FigmaIcon name="download" className="w-3.5 h-3.5 shrink-0" />
            <span>Export directory</span>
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
          <SellerStatsStrip items={statItems} />
          {isAppTab ? (
        pagedApps.length === 0 ? (
          <SellerCard className="py-12 text-center flex flex-col items-center gap-2.5">
            <FigmaIcon name="shopping-bag" className="w-8 h-8 text-[#979797]" />
            <div>
              <p className="text-[14.5px] font-semibold text-[#111111]">
                No store applications found
              </p>
              <p className="text-[12.5px] text-[#8a8a8a] mt-0.5">
                {search.trim()
                  ? 'Try adjusting your search query.'
                  : 'New seller applications awaiting KYC approval will appear here.'}
              </p>
            </div>
          </SellerCard>
        ) : (
          <SellerTableFrame>
            <table>
              <thead>
                <tr>
                  <th>Store</th>
                  <th>Owner</th>
                  <th>Submitted</th>
                  <th>Business ID / Tax</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedApps.map((app) => (
                  <tr key={app.id}>
                    <td>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-[8px] bg-[#ffefe6] text-[#ff6e20] text-[11px] font-bold flex items-center justify-center shrink-0">
                          {(app.store_name || 'S').slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium text-[#111111] leading-snug truncate max-w-[200px]">
                            {app.store_name}
                          </p>
                          <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5 truncate max-w-[220px]">
                            {app.store_address || app.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <p className="font-medium text-[#111111] leading-snug">
                        {app.user?.name || 'Applicant'}
                      </p>
                      <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5">
                        {app.phone}
                      </p>
                    </td>
                    <td className="text-[#8a8a8a] whitespace-nowrap">
                      {formatShortDate(app.created_at)}
                    </td>
                    <td className="text-[12.5px] text-[#555555]">
                      {app.business_registration_number || app.tax_id || '—'}
                    </td>
                    <td>
                      <SellerStatusBadge label={app.status} />
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        {app.status === 'pending' && (
                          <button
                            type="button"
                            disabled={busyId === app.id}
                            onClick={() =>
                              setConfirmStoreAction({
                                kind: 'approve_app',
                                app,
                              })
                            }
                            className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline disabled:opacity-50 cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openAppDrawer(app)}
                          className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline cursor-pointer"
                        >
                          Review KYC
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </SellerTableFrame>
        )
      ) : pagedStores.length === 0 ? (
        <SellerCard className="py-12 text-center flex flex-col items-center gap-2.5">
          <FigmaIcon name="shopping-bag" className="w-8 h-8 text-[#979797]" />
          <div>
            <p className="text-[14.5px] font-semibold text-[#111111]">
              No stores found
            </p>
            <p className="text-[12.5px] text-[#8a8a8a] mt-0.5">
              {search.trim() || filterMode !== 'all_stores'
                ? 'Try adjusting your active filter or search query.'
                : 'Approved stores on Kova will appear here.'}
            </p>
          </div>
        </SellerCard>
      ) : (
        <SellerTableFrame>
          <table>
            <thead>
              <tr>
                <th>Store</th>
                <th>Owner</th>
                <th>Registered</th>
                <th>Products</th>
                <th>Commission</th>
                <th>Status</th>
                <th>KYC</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pagedStores.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="flex items-center gap-2.5 min-w-0">
                      {s.logo ? (
                        <img
                          src={s.logo}
                          alt={s.name}
                          className="w-8 h-8 rounded-[8px] object-cover border border-[#ececec] shrink-0"
                        />
                      ) : (
                        <span
                          className={`w-8 h-8 rounded-[8px] text-white text-[11px] font-bold flex items-center justify-center shrink-0 ${
                            s.status === 'suspended'
                              ? 'bg-[#e5322d]'
                              : 'bg-[#ff6e20]'
                          }`}
                        >
                          {(s.name || 'S').slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-[#111111] leading-snug inline-flex items-center gap-1">
                          <span className="truncate max-w-[180px]">
                            {s.name}
                          </span>
                          {s.is_verified && <VerifiedBadge size="xs" />}
                        </p>
                        <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5 truncate max-w-[200px]">
                          {s.address || s.email || s.slug}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <p className="font-medium text-[#111111] leading-snug">
                      {s.owner?.name || '—'}
                    </p>
                    <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5">
                      {s.owner?.email || s.email}
                    </p>
                  </td>
                  <td className="text-[#8a8a8a] whitespace-nowrap">
                    {formatShortDate(s.created_at)}
                  </td>
                  <td className="font-medium text-[#111111] tabular-nums">
                    {s.products_count ?? 0}
                  </td>
                  <td className="text-[#555555] tabular-nums">
                    {s.commission_rate !== null &&
                    s.commission_rate !== undefined
                      ? `${s.commission_rate}%`
                      : 'Platform default'}
                  </td>
                  <td>
                    <SellerStatusBadge
                      label={s.status === 'approved' ? 'Active' : s.status}
                    />
                  </td>
                  <td>
                    <SellerStatusBadge
                      label={s.is_verified ? 'Official' : 'Standard'}
                      tone={s.is_verified ? 'indigo' : 'neutral'}
                    />
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openStoreDrawer(s)}
                      className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline cursor-pointer"
                    >
                      Manage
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

      {!loading && activeListLen > 0 && (
        <SellerPagination
          page={safePage}
          lastPage={lastPage}
          total={activeListLen}
          perPage={perPage}
          perPageOptions={PER_PAGE_OPTIONS}
          onPerPageChange={(nextPerPage) => {
            setPerPage(nextPerPage);
            setPage(1);
          }}
          itemLabel={isAppTab ? 'applications' : 'stores'}
          onPageChange={setPage}
        />
      )}

      <SlideOverDrawer
        open={Boolean(selectedStore)}
        onClose={() => setSelectedStore(null)}
        title={
          selectedStore ? `${selectedStore.name} — Store administration` : ''
        }
        subtitle={
          selectedStore
            ? `Owner: ${selectedStore.owner?.name || '—'} · Registered ${formatShortDate(selectedStore.created_at)}`
            : undefined
        }
        widthClass="max-w-[620px]"
        footer={
          selectedStore && (
            <>
              <button
                type="button"
                disabled={busyId === selectedStore.id}
                onClick={() =>
                  setConfirmStoreAction({
                    kind: 'suspend_store',
                    store: selectedStore,
                  })
                }
                className={`h-[34px] text-[12.5px] font-semibold px-3.5 rounded-[10px] transition-colors cursor-pointer disabled:opacity-60 ${
                  selectedStore.status === 'suspended'
                    ? 'bg-[#e7f6e7] text-[#029500] hover:bg-[#d5efd5]'
                    : 'bg-[#e5322d] text-white hover:bg-[#c92823]'
                }`}
              >
                {selectedStore.status === 'suspended'
                  ? 'Reactivate store'
                  : 'Suspend store'}
              </button>
              <button
                type="button"
                disabled={busyId === selectedStore.id}
                onClick={() =>
                  setConfirmStoreAction({
                    kind: 'verify_store',
                    store: selectedStore,
                  })
                }
                className="h-[34px] bg-[#029500] hover:bg-[#027d00] disabled:opacity-60 text-white text-[12.5px] font-semibold px-3.5 rounded-[10px] transition-colors cursor-pointer"
              >
                {selectedStore.is_verified
                  ? 'Remove official badge'
                  : 'Set as Official store'}
              </button>
            </>
          )
        }
      >
        {selectedStore && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-[#f7f7f7] border border-[#ececec] p-3.5 rounded-[10px]">
                <p className="text-[11px] font-medium text-[#767676]">
                  Products
                </p>
                <p className="text-[20px] font-semibold text-[#111111] mt-1 tabular-nums">
                  {selectedStore.products_count ?? 0}
                </p>
              </div>
              <div className="bg-[#f7f7f7] border border-[#ececec] p-3.5 rounded-[10px]">
                <p className="text-[11px] font-medium text-[#767676]">Orders</p>
                <p className="text-[20px] font-semibold text-[#111111] mt-1 tabular-nums">
                  {selectedStore.orders_count ?? 0}
                </p>
              </div>
              <div className="bg-[#f7f7f7] border border-[#ececec] p-3.5 rounded-[10px]">
                <p className="text-[11px] font-medium text-[#767676]">Status</p>
                <div className="mt-1.5">
                  <SellerStatusBadge
                    label={
                      selectedStore.status === 'approved'
                        ? 'Active'
                        : selectedStore.status
                    }
                  />
                </div>
              </div>
            </div>

            <SellerCard padding="md" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[14px] font-semibold text-[#111111]">
                  Store &amp; owner profile
                </h3>
                {selectedStore.is_verified ? (
                  <SellerStatusBadge label="Business Verified" tone="green" />
                ) : (
                  <SellerStatusBadge label="Standard Seller" tone="neutral" />
                )}
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px]">
                <div>
                  <dt className="text-[#8a8a8a]">Store name</dt>
                  <dd className="font-semibold text-[#111111] mt-0.5 flex items-center gap-1">
                    {selectedStore.name}
                    {selectedStore.is_verified && <VerifiedBadge size="xs" />}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8a8a8a]">Owner</dt>
                  <dd className="font-semibold text-[#111111] mt-0.5">
                    {selectedStore.owner?.name || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8a8a8a]">Email</dt>
                  <dd className="font-medium text-[#111111] mt-0.5">
                    {selectedStore.email || selectedStore.owner?.email || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8a8a8a]">Phone</dt>
                  <dd className="font-medium text-[#111111] mt-0.5">
                    {selectedStore.phone || selectedStore.owner?.phone || '—'}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[#8a8a8a]">Address</dt>
                  <dd className="font-medium text-[#111111] mt-0.5">
                    {selectedStore.address || '—'}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[#8a8a8a]">Bakong KHQR Connection</dt>
                  <dd className="mt-1">
                    {selectedStore.bakong_account ? (
                      <div className="inline-flex items-center gap-2">
                        <span className="font-mono text-[12px] font-semibold text-[#111111]">
                          {selectedStore.bakong_account.bakong_account_id}
                        </span>
                        <SellerStatusBadge
                          label={selectedStore.bakong_account.connection_status}
                        />
                      </div>
                    ) : (
                      <span className="text-[#767676]">Not configured</span>
                    )}
                  </dd>
                </div>
              </dl>
            </SellerCard>

            <SellerCard padding="md">
              <form
                onSubmit={handleSaveCommission}
                className="flex flex-col gap-3"
              >
                <div>
                  <h3 className="text-[14px] font-semibold text-[#111111]">
                    Store commission override
                  </h3>
                  <p className="text-[12px] text-[#767676] mt-0.5">
                    Leave empty to inherit the global platform commission rate.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={100}
                    value={commissionDraft}
                    onChange={(e) => setCommissionDraft(e.target.value)}
                    placeholder="Platform default (e.g. 5)"
                    className="kova-seller-select h-[38px] flex-1 min-w-[180px] border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] px-3.5 text-[13px] bg-white text-[#111111] outline-none transition-colors"
                  />
                  <SellerPrimaryButton
                    type="submit"
                    disabled={busyId === selectedStore.id}
                    className="!h-[38px]"
                  >
                    Save commission
                  </SellerPrimaryButton>
                </div>
              </form>
            </SellerCard>
          </div>
        )}
      </SlideOverDrawer>

      <SlideOverDrawer
        open={Boolean(selectedApp)}
        onClose={() => {
          setSelectedApp(null);
          setShowRejectBox(false);
        }}
        title={selectedApp ? `KYC Review — ${selectedApp.store_name}` : ''}
        subtitle={
          selectedApp
            ? `Submitted ${formatShortDate(selectedApp.created_at)}`
            : undefined
        }
        footer={
          selectedApp &&
          selectedApp.status === 'pending' &&
          !showRejectBox && (
            <>
              <button
                type="button"
                onClick={() => setShowRejectBox(true)}
                className="h-[34px] bg-[#fdecec] hover:bg-[#fad8d8] text-[#e5322d] text-[12.5px] font-semibold px-3.5 rounded-[10px] transition-colors cursor-pointer"
              >
                Reject application
              </button>
              <button
                type="button"
                disabled={busyId === selectedApp.id}
                onClick={() =>
                  setConfirmStoreAction({
                    kind: 'approve_app',
                    app: selectedApp,
                  })
                }
                className="h-[34px] bg-[#029500] hover:bg-[#027d00] disabled:opacity-60 text-white text-[12.5px] font-semibold px-4 rounded-[10px] transition-colors cursor-pointer"
              >
                {busyId === selectedApp.id
                  ? 'Approving...'
                  : 'Approve & activate store'}
              </button>
            </>
          )
        }
      >
        {selectedApp && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between bg-[#f7f7f7] border border-[#ececec] p-3.5 rounded-[10px]">
              <div>
                <p className="text-[11.5px] text-[#767676]">
                  Application status
                </p>
                <p className="text-[15px] font-semibold text-[#111111] mt-0.5">
                  {selectedApp.store_name}
                </p>
              </div>
              <SellerStatusBadge label={selectedApp.status} />
            </div>

            <SellerCard padding="md">
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-[12.5px]">
                <div>
                  <dt className="text-[#8a8a8a]">Applicant name</dt>
                  <dd className="font-semibold text-[#111111] mt-0.5">
                    {selectedApp.user?.name || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8a8a8a]">Contact phone</dt>
                  <dd className="font-semibold text-[#111111] mt-0.5">
                    {selectedApp.phone}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[#8a8a8a]">Business email</dt>
                  <dd className="font-medium text-[#111111] mt-0.5">
                    {selectedApp.email}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[#8a8a8a]">Business address</dt>
                  <dd className="font-medium text-[#111111] mt-0.5">
                    {selectedApp.store_address || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8a8a8a]">Business Reg #</dt>
                  <dd className="font-mono font-medium text-[#111111] mt-0.5">
                    {selectedApp.business_registration_number || 'Not provided'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8a8a8a]">Cambodia Tax TIN</dt>
                  <dd className="font-mono font-medium text-[#111111] mt-0.5">
                    {selectedApp.tax_id || 'Not provided'}
                  </dd>
                </div>
                {selectedApp.store_description && (
                  <div className="sm:col-span-2">
                    <dt className="text-[#8a8a8a]">Store description</dt>
                    <dd className="text-[#333333] mt-0.5 leading-relaxed">
                      {selectedApp.store_description}
                    </dd>
                  </div>
                )}
                {selectedApp.rejection_reason && (
                  <div className="sm:col-span-2 bg-[#fdecec] p-3 rounded-[10px]">
                    <dt className="text-[#e5322d] font-semibold">
                      Rejection reason
                    </dt>
                    <dd className="text-[#a11d19] mt-0.5">
                      {selectedApp.rejection_reason}
                    </dd>
                  </div>
                )}
              </dl>
            </SellerCard>

            {showRejectBox && selectedApp.status === 'pending' && (
              <form
                onSubmit={handleRejectApp}
                className="border border-[#f5c2c0] bg-[#fff8f8] rounded-[14px] p-4 flex flex-col gap-3"
              >
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12.5px] font-semibold text-[#e5322d]">
                    Reason for rejection
                  </span>
                  <textarea
                    rows={3}
                    required
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Explain clearly what documents or business details need correction..."
                    className="bg-white border border-[#ececec] focus:border-[#e5322d] rounded-[10px] p-3 text-[13px] text-[#111111] outline-none"
                  />
                </label>
                <div className="flex justify-end gap-2">
                  <SellerToolbarButton onClick={() => setShowRejectBox(false)}>
                    Back
                  </SellerToolbarButton>
                  <button
                    type="submit"
                    disabled={busyId === selectedApp.id}
                    className="h-[34px] bg-[#e5322d] hover:bg-[#c92823] disabled:opacity-60 text-white text-[12.5px] font-semibold px-4 rounded-[10px] transition-colors cursor-pointer"
                  >
                    Confirm reject
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </SlideOverDrawer>

      <DashboardModal
        open={Boolean(confirmStoreAction)}
        onClose={() => setConfirmStoreAction(null)}
        title={
          confirmStoreAction?.kind === 'approve_app'
            ? `Approve "${confirmStoreAction.app.store_name}"?`
            : confirmStoreAction?.kind === 'suspend_store'
              ? confirmStoreAction.store.status === 'suspended'
                ? `Reactivate "${confirmStoreAction.store.name}"?`
                : `Suspend "${confirmStoreAction.store.name}"?`
              : confirmStoreAction?.kind === 'verify_store'
                ? confirmStoreAction.store.is_verified
                  ? `Remove official badge from "${confirmStoreAction.store.name}"?`
                  : `Set "${confirmStoreAction.store.name}" as Official store?`
                : 'Confirm action'
        }
        subtitle={
          confirmStoreAction?.kind === 'suspend_store' &&
          confirmStoreAction.store.status !== 'suspended'
            ? 'Suspending hides all store products from buyers and blocks seller dashboard access.'
            : undefined
        }
        widthClass="max-w-[440px]"
        footer={
          confirmStoreAction && (
            <button
              type="button"
              disabled={busyId !== null}
              onClick={() => {
                if (confirmStoreAction.kind === 'approve_app') {
                  void handleApproveApp(confirmStoreAction.app.id);
                } else if (confirmStoreAction.kind === 'suspend_store') {
                  void handleToggleSuspend(confirmStoreAction.store);
                } else {
                  void handleToggleVerify(confirmStoreAction.store);
                }
              }}
              className={`h-[34px] text-white text-[12.5px] font-semibold px-4 rounded-[10px] transition-colors cursor-pointer disabled:opacity-60 ${
                confirmStoreAction.kind === 'suspend_store' &&
                confirmStoreAction.store.status !== 'suspended'
                  ? 'bg-[#e5322d] hover:bg-[#c8231e]'
                  : 'bg-[#029500] hover:bg-[#027d00]'
              }`}
            >
              {busyId !== null ? 'Processing...' : 'Confirm'}
            </button>
          )
        }
      >
        <p className="text-[13.5px] text-[#555555] leading-relaxed">
          {confirmStoreAction?.kind === 'approve_app'
            ? `Approve KYC and activate "${confirmStoreAction.app.store_name}"?`
            : confirmStoreAction?.kind === 'suspend_store'
              ? confirmStoreAction.store.status === 'suspended'
                ? `Restore "${confirmStoreAction.store.name}" to active marketplace status?`
                : `Suspend "${confirmStoreAction.store.name}" immediately?`
              : confirmStoreAction?.kind === 'verify_store'
                ? confirmStoreAction.store.is_verified
                  ? `Remove the Official Verified badge from "${confirmStoreAction.store.name}"?`
                  : `Grant the Official Verified badge to "${confirmStoreAction.store.name}"?`
                : ''}
        </p>
      </DashboardModal>
    </div>
  );
}
