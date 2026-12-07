import { useCallback, useEffect, useRef, useState } from 'react';
import { FigmaIcon } from '../../components/FigmaIcon';
import { useStore } from '../../context/StoreContext';
import { ApiError } from '../../services/api';
import {
  storeOwnerApi,
  type PaginatedResult,
  type SellerFollowerItem,
  type SellerFollowerStats,
} from '../../services/dashboardApi';
import { formatShortDate } from '../../utils/currency';
import {
  DashboardTableFrame,
  TableBadgePill,
} from '../../components/DashboardPrimitives';
import { DashboardTableSkeleton } from '../../components/Skeleton';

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
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 280);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadFollowers = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await storeOwnerApi.getFollowers({
        search: debouncedSearch || undefined,
        page,
        per_page: 20,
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
  }, [debouncedSearch, page, showToast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadFollowers();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadFollowers]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-[24px] font-bold text-black tracking-tight">
            Store Followers
          </h1>
          <p className="text-[13px] text-[#767676] mt-0.5">
            Customers who follow your storefront and stay connected with your
            updates.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadFollowers()}
          disabled={loading}
          className="self-start sm:self-auto inline-flex items-center gap-2 bg-white border border-[#ececec] hover:border-[#ff6e20] text-black text-[13px] font-semibold px-4 py-2 rounded-full transition-colors cursor-pointer disabled:opacity-50"
        >
          <FigmaIcon
            name="refresh-cw"
            className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
        <div className="bg-white border border-[#ececec] p-3.5 flex items-center gap-3.5 rounded-[24px]">
          <span className="w-11 h-11 bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center shrink-0 rounded-[10px]">
            <FigmaIcon name="users" className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-[#767676]">
              Total Followers
            </p>
            <p className="text-[22px] font-bold text-black leading-tight mt-0.5">
              {stats.total_followers}
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#ececec] p-3.5 flex items-center gap-3.5 rounded-[24px]">
          <span className="w-11 h-11 bg-[#eaf7ee] text-[#189a45] flex items-center justify-center shrink-0 rounded-[10px]">
            <FigmaIcon name="user-plus" className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-[#767676]">
              New (Last 30 Days)
            </p>
            <p className="text-[22px] font-bold text-black leading-tight mt-0.5">
              {stats.new_last_30_days}
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#ececec] p-3.5 flex items-center gap-3.5 rounded-[24px]">
          <span className="w-11 h-11 bg-[#eef4ff] text-[#2563eb] flex items-center justify-center shrink-0 rounded-[10px]">
            <FigmaIcon name="shopping-bag" className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-[#767676]">
              Repeat Buyers
            </p>
            <p className="text-[22px] font-bold text-black leading-tight mt-0.5">
              {stats.ordering_followers}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-2.5 sm:gap-3 rounded-[24px]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative w-full sm:flex-1 sm:max-w-[360px]">
            <FigmaIcon
              name="search"
              className="w-4 h-4 text-[#979797] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search follower by name, email, or phone..."
              className="w-full h-[38px] bg-[#f7f7f7] focus:bg-white border border-[#ececec] focus:border-[#ff6e20] rounded-full pl-9 pr-4 text-[13px] text-black placeholder:text-[#979797] outline-none transition-colors"
            />
          </div>
          <p className="text-[12.5px] font-medium text-[#8a8a8a] px-1">
            Showing {followers.data.length} of {followers.total} follower
            {followers.total === 1 ? '' : 's'}
          </p>
        </div>

        {loading ? (
          <DashboardTableSkeleton rows={5} embedded />
        ) : errorMsg ? (
          <div className="py-14 px-6 bg-[#fdecec] rounded-[14px] text-center flex flex-col items-center gap-2.5">
            <p className="text-[15px] font-semibold text-[#e5322d]">
              {errorMsg}
            </p>
            <button
              type="button"
              onClick={() => void loadFollowers()}
              className="bg-white border border-[#ececec] hover:border-[#ff6e20] text-black text-[12.5px] font-semibold px-4 py-1.5 rounded-full cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : followers.data.length === 0 ? (
          <div className="py-14 px-6 bg-[#f7f7f7] rounded-[14px] text-center flex flex-col items-center gap-2.5">
            <span className="w-12 h-12 rounded-full bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center">
              <FigmaIcon name="users" className="w-5 h-5" />
            </span>
            <p className="text-[16px] font-semibold text-black">
              {debouncedSearch ? 'No matching followers' : 'No followers yet'}
            </p>
            <p className="text-[13px] text-[#767676] max-w-[380px]">
              {debouncedSearch
                ? 'Try searching with a different name, email, or phone number.'
                : 'When customers click Follow on your store card or storefront, they will appear here.'}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <DashboardTableFrame>
                <table className="kova-data-table">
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
                    {followers.data.map((f) => {
                      const initials = (f.name || 'F')
                        .split(' ')
                        .filter(Boolean)
                        .map((p) => p[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase() || 'F';
                      return (
                        <tr key={f.id}>
                          <td>
                            <div className="flex items-center gap-3 min-w-0">
                              {f.avatar ? (
                                <img
                                  src={f.avatar}
                                  alt={f.name}
                                  className="w-9 h-9 rounded-full object-cover border border-[#ececec] shrink-0"
                                />
                              ) : (
                                <span className="w-9 h-9 rounded-full bg-[#ffefe6] text-[#ff6e20] text-[12px] font-bold flex items-center justify-center shrink-0">
                                  {initials}
                                </span>
                              )}
                              <span className="font-medium text-black truncate">
                                {f.name}
                              </span>
                            </div>
                          </td>
                          <td>
                            <div className="flex flex-col">
                              <span className="text-[13px] text-black leading-snug truncate max-w-[240px]">
                                {f.email}
                              </span>
                              {f.phone && (
                                <span className="text-[12px] text-[#8a8a8a] leading-tight mt-0.5">
                                  {f.phone}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <TableBadgePill
                              label={`${f.orders_count} ${
                                f.orders_count === 1 ? 'order' : 'orders'
                              }`}
                              tone={f.orders_count > 0 ? 'orange' : 'neutral'}
                            />
                          </td>
                          <td className="font-semibold text-[#029500]">
                            ${Number(f.total_spent || 0).toFixed(2)}
                          </td>
                          <td className="text-right text-[#8a8a8a] whitespace-nowrap">
                            {f.followed_at
                              ? formatShortDate(f.followed_at)
                              : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </DashboardTableFrame>
            </div>

            <div className="md:hidden kova-table-frame rounded-[14px] divide-y divide-[#f0f0f0]">
              {followers.data.map((f) => {
                const initials = (f.name || 'F')
                  .split(' ')
                  .filter(Boolean)
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase() || 'F';
                return (
                  <div key={f.id} className="p-4 flex items-start gap-3">
                    {f.avatar ? (
                      <img
                        src={f.avatar}
                        alt={f.name}
                        className="w-10 h-10 rounded-full object-cover border border-[#ececec] shrink-0"
                      />
                    ) : (
                      <span className="w-10 h-10 rounded-full bg-[#ffefe6] text-[#ff6e20] text-[12px] font-bold flex items-center justify-center shrink-0">
                        {initials}
                      </span>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[14px] font-semibold text-black truncate">
                          {f.name}
                        </p>
                        <span className="text-[11.5px] text-[#767676] shrink-0">
                          {f.followed_at ? formatShortDate(f.followed_at) : '—'}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-[#767676] truncate">
                        {f.email}
                      </p>
                      {f.phone && (
                        <p className="text-[12px] text-[#767676]">{f.phone}</p>
                      )}
                      <div className="flex items-center gap-2 mt-2">
                        <span className="bg-[#f4f4f4] text-black text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full">
                          {f.orders_count}{' '}
                          {f.orders_count === 1 ? 'order' : 'orders'}
                        </span>
                        <span className="text-[12px] font-semibold text-[#189a45]">
                          ${Number(f.total_spent || 0).toFixed(2)} spent
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {followers.last_page > 1 && (
              <div className="px-4 py-3 border-t border-[#ececec] flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3.5 py-1.5 rounded-full border border-[#ececec] text-[12.5px] font-semibold text-black hover:border-[#ff6e20] disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <span className="text-[12.5px] text-[#767676]">
                  Page {followers.current_page} of {followers.last_page}
                </span>
                <button
                  type="button"
                  disabled={page >= followers.last_page}
                  onClick={() =>
                    setPage((p) => Math.min(followers.last_page, p + 1))
                  }
                  className="px-3.5 py-1.5 rounded-full border border-[#ececec] text-[12.5px] font-semibold text-black hover:border-[#ff6e20] disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
