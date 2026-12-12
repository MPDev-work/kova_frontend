import { useCallback, useEffect, useRef, useState } from 'react';
import { FigmaIcon } from '../../components/FigmaIcon';
import {
  SellerCard,
  SellerPagination,
  SellerStatsStrip,
  SellerStatusBadge,
  SellerTableFrame,
  SellerToolbar,
  SellerToolbarButton,
} from '../../components/SellerUiPrimitives';
import {
  SellerStatsStripSkeleton,
  SellerTableSkeleton,
} from '../../components/Skeleton';
import { SkeletonReveal } from '../../components/TransitionPrimitives';
import { useStore } from '../../context/StoreContext';
import { ApiError } from '../../services/api';
import {
  storeOwnerApi,
  type PaginatedResult,
  type SellerFollowerItem,
  type SellerFollowerStats,
} from '../../services/dashboardApi';
import { exportRowsToCsv } from '../../utils/csv';
import { formatShortDate } from '../../utils/currency';

const EMPTY_STATS: SellerFollowerStats = {
  total_followers: 0,
  new_last_30_days: 0,
  ordering_followers: 0,
};

export function SellerFollowersPage() {
  const { showToast } = useStore();
  const [stats, setStats] = useState<SellerFollowerStats>(EMPTY_STATS);
  const [followers, setFollowers] = useState<
    PaginatedResult<SellerFollowerItem>
  >({
    data: [],
    current_page: 1,
    last_page: 1,
    per_page: 20,
    total: 0,
  });
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const trimmed = search.trim();
    const t = window.setTimeout(() => {
      if (trimmed !== debouncedSearch) {
        setDebouncedSearch(trimmed);
        setPage(1);
      }
    }, 280);
    return () => window.clearTimeout(t);
  }, [search, debouncedSearch]);

  const loadFollowers = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await storeOwnerApi.getFollowers({
        search: debouncedSearch || undefined,
        page,
        per_page: perPage,
      });
      if (reqId !== requestIdRef.current) return;
      setStats(res.stats || EMPTY_STATS);
      setFollowers(res.followers);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to load store followers.';
      setErrorMsg(msg);
      showToast(msg);
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [debouncedSearch, page, perPage, showToast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadFollowers();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadFollowers]);

  const needsClientSlice =
    followers.last_page <= 1 && followers.data.length > perPage;
  const effectiveTotal = needsClientSlice
    ? followers.data.length
    : followers.total;
  const effectiveLastPage = Math.max(
    1,
    needsClientSlice
      ? Math.ceil(followers.data.length / perPage)
      : followers.last_page,
    Math.ceil(effectiveTotal / Math.max(1, perPage)),
  );
  const safePage = Math.max(1, Math.min(page, effectiveLastPage));
  const displayedFollowers = needsClientSlice
    ? followers.data.slice((safePage - 1) * perPage, safePage * perPage)
    : followers.data;

  const buyerConversionPct =
    stats.total_followers > 0
      ? Math.round((stats.ordering_followers / stats.total_followers) * 100)
      : 0;

  const handleExport = () => {
    exportRowsToCsv(
      `kova-store-followers-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Name', 'Email', 'Phone', 'Orders', 'Total Spent', 'Followed On'],
      displayedFollowers.map((f) => [
        f.name || 'Follower',
        f.email || '',
        f.phone || '',
        f.orders_count,
        Number(f.total_spent || 0).toFixed(2),
        f.followed_at ? formatShortDate(f.followed_at) : '',
      ]),
    );
    showToast('Followers CSV exported.');
  };

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="kova-seller-search-box flex items-center gap-2 bg-white border border-[#E6E6E8] focus-within:border-[#FF6E20] rounded-[10px] px-2.5 h-[34px] w-full sm:w-[270px] min-w-0">
            <FigmaIcon
              name="search"
              className="w-3.5 h-3.5 text-[#979797] shrink-0"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, or phone..."
              aria-label="Search store followers"
              className="flex-1 bg-transparent text-[12.5px] text-[#111111] placeholder:text-[#979797] outline-none min-w-0"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setDebouncedSearch('');
                  setPage(1);
                }}
                aria-label="Clear follower search"
                className="w-5 h-5 rounded-[6px] text-[#979797] hover:text-[#111111] inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <FigmaIcon name="x" className="w-3 h-3" />
              </button>
            )}
          </div>
        }
        right={
          <>
            <SellerToolbarButton
              onClick={() => void loadFollowers()}
              disabled={loading}
            >
              <FigmaIcon
                name="refresh-cw"
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </SellerToolbarButton>

            <SellerToolbarButton
              disabled={displayedFollowers.length === 0}
              onClick={handleExport}
            >
              <FigmaIcon name="download" className="w-3.5 h-3.5" />
              <span>Export</span>
            </SellerToolbarButton>
          </>
        }
      />

      <SkeletonReveal
        loading={loading && stats.total_followers === 0}
        skeleton={<SellerStatsStripSkeleton count={4} />}
      >
        <SellerStatsStrip
          items={[
            {
              label: 'Total Followers',
              value: String(stats.total_followers),
              sub: 'All-time store followers',
              badge: 'All time',
              badgeTone: 'neutral',
            },
            {
              label: 'New (Last 30 Days)',
              value: String(stats.new_last_30_days),
              sub: 'Joined in the past 30 days',
              badge: '30d',
              badgeTone: stats.new_last_30_days > 0 ? 'green' : 'neutral',
            },
            {
              label: 'Repeat Buyers',
              value: String(stats.ordering_followers),
              sub: 'Followers who placed orders',
              badge: 'Buyers',
              badgeTone: stats.ordering_followers > 0 ? 'blue' : 'neutral',
            },
            {
              label: 'Buyer Conversion',
              value: `${buyerConversionPct}%`,
              sub:
                stats.total_followers > 0
                  ? `${stats.ordering_followers} of ${stats.total_followers} followers ordered`
                  : 'Waiting for first follower',
              badge: stats.ordering_followers > 0 ? 'Active' : 'Waiting',
              badgeTone: stats.ordering_followers > 0 ? 'orange' : 'neutral',
            },
          ]}
        />
      </SkeletonReveal>

      <SkeletonReveal
        loading={loading}
        skeleton={<SellerTableSkeleton rows={6} />}
      >
        {errorMsg ? (
        <div className="rounded-[14px] border border-[#fdecec] bg-[#fdecec] p-5 sm:p-6 text-center flex flex-col items-center gap-3">
          <p className="text-[14.5px] font-semibold text-[#e5322d]">
            {errorMsg}
          </p>
          <SellerToolbarButton onClick={() => void loadFollowers()}>
            Retry
          </SellerToolbarButton>
        </div>
      ) : displayedFollowers.length === 0 ? (
        <SellerCard
          padding="lg"
          className="py-12 text-center flex flex-col items-center gap-2"
        >
          <span className="w-10 h-10 rounded-[10px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center mb-1">
            <FigmaIcon name="users" className="w-5 h-5" />
          </span>
          <p className="text-[14.5px] font-semibold text-[#111111]">
            {debouncedSearch ? 'No matching followers' : 'No followers yet'}
          </p>
          <p className="text-[12.5px] text-[#767676] max-w-[380px]">
            {debouncedSearch
              ? 'Try searching with a different name, email, or phone number.'
              : 'When customers click Follow on your store card or storefront, they will appear here.'}
          </p>
        </SellerCard>
      ) : (
        <SellerTableFrame>
          <table>
            <thead>
              <tr>
                <th>Follower</th>
                <th>Contact</th>
                <th>Orders</th>
                <th>Total Spent</th>
                <th className="text-right">Followed On</th>
              </tr>
            </thead>
            <tbody>
              {displayedFollowers.map((f) => {
                const initials =
                  (f.name || 'F')
                    .split(' ')
                    .filter(Boolean)
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase() || 'F';
                return (
                  <tr key={f.id}>
                    <td>
                      <div className="flex items-center gap-2.5 min-w-[160px]">
                        {f.avatar ? (
                          <img
                            src={f.avatar}
                            alt={f.name}
                            className="w-8 h-8 rounded-full object-cover border border-[#ececec] shrink-0"
                          />
                        ) : (
                          <span className="w-8 h-8 rounded-full bg-[#ffefe6] text-[#ff6e20] text-[11.5px] font-bold flex items-center justify-center shrink-0">
                            {initials}
                          </span>
                        )}
                        <span className="font-medium text-[#111111] truncate">
                          {f.name}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[13px] text-[#111111] leading-snug truncate max-w-[240px]">
                          {f.email}
                        </span>
                        {f.phone && (
                          <span className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5">
                            {f.phone}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap">
                      <SellerStatusBadge
                        label={`${f.orders_count} ${
                          f.orders_count === 1 ? 'order' : 'orders'
                        }`}
                        tone={f.orders_count > 0 ? 'indigo' : 'neutral'}
                      />
                    </td>
                    <td className="font-semibold text-[#029500] tabular-nums whitespace-nowrap">
                      ${Number(f.total_spent || 0).toFixed(2)}
                    </td>
                    <td className="text-right text-[#8a8a8a] whitespace-nowrap tabular-nums">
                      {f.followed_at ? formatShortDate(f.followed_at) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </SellerTableFrame>
      )}
      </SkeletonReveal>

      <SellerPagination
        page={safePage}
        lastPage={effectiveLastPage}
        total={effectiveTotal}
        perPage={perPage}
        perPageOptions={[20, 50, 100]}
        onPerPageChange={(nextPerPage) => {
          setPerPage(nextPerPage);
          setPage(1);
        }}
        itemLabel="followers"
        onPageChange={setPage}
      />
    </div>
  );
}
