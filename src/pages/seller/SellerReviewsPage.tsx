import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { DashboardModal } from '../../components/DashboardPrimitives';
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
import { SellerTableSkeleton, SellerStatsStripSkeleton } from '../../components/Skeleton';
import { SkeletonReveal } from '../../components/TransitionPrimitives';
import { SelectDropdown } from '../../components/SelectDropdown';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { useStore } from '../../context/StoreContext';
import { ApiError } from '../../services/api';
import {
  storeOwnerApi,
  type SellerReviewItem,
  type SellerReviewStats,
} from '../../services/dashboardApi';
import { exportRowsToCsv } from '../../utils/csv';
import { formatShortDate } from '../../utils/currency';

type RatingTab = '' | '5' | '4' | '3' | '2' | '1';

const EMPTY_STATS: SellerReviewStats = {
  total_reviews: 0,
  average_rating: 0,
  five_star_count: 0,
  verified_count: 0,
  rating_breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
};

function clampRating(rating: number | string | null | undefined): number {
  return Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
}

function AmberStars({
  rating,
  sizeClass = 'text-[13px]',
}: {
  rating: number | string | null | undefined;
  sizeClass?: string;
}) {
  const safeRating = clampRating(rating);
  return (
    <span
      className={`${sizeClass} text-[#F59E0B] tracking-tight leading-none`}
      aria-label={`${safeRating} out of 5 stars`}
    >
      {'★'.repeat(safeRating)}
      <span className="text-[#dfdfdf]">{'★'.repeat(5 - safeRating)}</span>
    </span>
  );
}

export function SellerReviewsPage() {
  const { showToast } = useStore();
  const [reviews, setReviews] = useState<SellerReviewItem[]>([]);
  const [stats, setStats] = useState<SellerReviewStats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ratingFilter, setRatingFilter] = useState<RatingTab>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(12);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selectedReview, setSelectedReview] = useState<SellerReviewItem | null>(
    null,
  );
  const requestIdRef = useRef(0);

  const loadReviews = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await storeOwnerApi.getReviews({
        rating: ratingFilter ? Number(ratingFilter) : undefined,
        search: search.trim() || undefined,
        page,
        per_page: perPage,
      });
      if (reqId !== requestIdRef.current) return;
      setStats(res.stats || EMPTY_STATS);
      setReviews(res.reviews.data);
      setLastPage(res.reviews.last_page);
      setTotal(res.reviews.total);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to load customer reviews.';
      setErrorMsg(msg);
      showToast(msg);
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [ratingFilter, search, page, perPage, showToast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadReviews();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadReviews]);

  const needsClientSlice = lastPage <= 1 && reviews.length > perPage;
  const effectiveTotal = needsClientSlice ? reviews.length : total;
  const effectiveLastPage = Math.max(
    1,
    needsClientSlice ? Math.ceil(reviews.length / perPage) : lastPage,
    Math.ceil(effectiveTotal / Math.max(1, perPage)),
  );
  const safePage = Math.max(1, Math.min(page, effectiveLastPage));
  const displayedReviews = needsClientSlice
    ? reviews.slice((safePage - 1) * perPage, safePage * perPage)
    : reviews;

  const fiveStarPct =
    stats.total_reviews > 0
      ? Math.round((stats.five_star_count / stats.total_reviews) * 100)
      : 0;

  const verifiedPct =
    stats.total_reviews > 0
      ? Math.round((stats.verified_count / stats.total_reviews) * 100)
      : 0;

  const handleExport = () => {
    exportRowsToCsv(
      `kova-store-reviews-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Customer',
        'Email',
        'Verified',
        'Product',
        'Rating',
        'Title',
        'Comment',
        'Date',
      ],
      displayedReviews.map((rev) => [
        rev.user?.name || 'Customer',
        rev.user?.email || '',
        rev.is_verified_purchase ? 'Yes' : 'No',
        rev.product?.name || `Product #${rev.product_id}`,
        `${clampRating(rev.rating)}/5`,
        rev.title || '',
        rev.comment,
        formatShortDate(rev.created_at),
      ]),
    );
    showToast('Reviews CSV exported.');
  };

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <SelectDropdown
              ariaLabel="Filter by star rating"
              value={ratingFilter}
              onChange={(val) => {
                setRatingFilter(val as RatingTab);
                setPage(1);
              }}
              options={[
                { value: '', label: `All Ratings (${stats.total_reviews})` },
                {
                  value: '5',
                  label: `5 Stars (${stats.rating_breakdown?.[5] ?? 0})`,
                },
                {
                  value: '4',
                  label: `4 Stars (${stats.rating_breakdown?.[4] ?? 0})`,
                },
                {
                  value: '3',
                  label: `3 Stars (${stats.rating_breakdown?.[3] ?? 0})`,
                },
                {
                  value: '2',
                  label: `2 Stars (${stats.rating_breakdown?.[2] ?? 0})`,
                },
                {
                  value: '1',
                  label: `1 Star (${stats.rating_breakdown?.[1] ?? 0})`,
                },
              ]}
              className="kova-seller-select w-full sm:w-auto h-[34px] rounded-[10px] border border-[#E6E6E8] bg-white px-2.5 text-[12.5px] font-medium text-[#111111] outline-none"
            />

            <div className="kova-seller-search-box flex items-center gap-2 bg-white border border-[#E6E6E8] focus-within:border-[#FF6E20] rounded-[10px] px-2.5 h-[34px] w-full sm:w-[250px] min-w-0">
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
                placeholder="Search buyer, product, comment..."
                aria-label="Search customer reviews"
                className="flex-1 bg-transparent text-[12.5px] text-[#111111] placeholder:text-[#979797] outline-none min-w-0"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setPage(1);
                  }}
                  aria-label="Clear review search"
                  className="w-5 h-5 rounded-[6px] text-[#979797] hover:text-[#111111] inline-flex items-center justify-center cursor-pointer shrink-0"
                >
                  <FigmaIcon name="x" className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        }
        right={
          <SellerToolbarButton
            disabled={displayedReviews.length === 0}
            onClick={handleExport}
          >
            <FigmaIcon name="download" className="w-3.5 h-3.5" />
            <span>Export</span>
          </SellerToolbarButton>
        }
      />

      <SkeletonReveal
        loading={loading && stats.total_reviews === 0}
        skeleton={<SellerStatsStripSkeleton count={4} />}
      >
        <SellerStatsStrip
          items={[
            {
              label: 'Total Reviews',
              value: String(stats.total_reviews),
              sub: 'Published customer feedback',
              badge: 'All time',
              badgeTone: 'neutral',
            },
            {
              label: 'Average Rating',
              value:
                stats.total_reviews > 0
                  ? `${stats.average_rating.toFixed(1)} / 5`
                  : '—',
              sub:
                stats.total_reviews > 0
                  ? `Across ${stats.total_reviews} review${stats.total_reviews === 1 ? '' : 's'}`
                  : 'Waiting for first review',
              badge:
                stats.total_reviews > 0
                  ? stats.average_rating >= 4.5
                    ? 'Top rated'
                    : 'Store score'
                  : undefined,
              badgeTone: stats.average_rating >= 4 ? 'green' : 'orange',
            },
            {
              label: '5-Star Reviews',
              value: String(stats.five_star_count),
              sub: `${fiveStarPct}% of all ratings`,
              badge: '5★',
              badgeTone: stats.five_star_count > 0 ? 'green' : 'neutral',
            },
            {
              label: 'Verified Buyers',
              value: String(stats.verified_count),
              sub: `${verifiedPct}% confirmed purchases`,
              badge: 'Verified',
              badgeTone: stats.verified_count > 0 ? 'orange' : 'neutral',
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
          <SellerToolbarButton onClick={() => void loadReviews()}>
            Retry
          </SellerToolbarButton>
        </div>
      ) : displayedReviews.length === 0 ? (
        <SellerCard
          padding="lg"
          className="py-12 flex flex-col items-center text-center gap-2"
        >
          <span className="w-10 h-10 rounded-[10px] bg-[#f7f7f7] text-[#979797] flex items-center justify-center mb-1">
            <FigmaIcon name="star" className="w-5 h-5" />
          </span>
          <p className="text-[14.5px] font-semibold text-[#111111]">
            No customer reviews found
          </p>
          <p className="text-[12.5px] text-[#767676] max-w-[400px]">
            {ratingFilter || search.trim()
              ? 'Try clearing your rating filter or search term.'
              : 'Reviews submitted by customers on completed orders will appear here automatically.'}
          </p>
        </SellerCard>
      ) : (
        <SellerTableFrame>
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Product</th>
                <th>Rating</th>
                <th>Review</th>
                <th>Purchase</th>
                <th>Date</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {displayedReviews.map((rev) => {
                const customerName = rev.user?.name || 'Customer';
                const safeRating = clampRating(rev.rating);
                return (
                  <tr key={rev.id}>
                    <td>
                      <div className="flex items-center gap-2.5 min-w-[165px]">
                        <span className="w-8 h-8 rounded-full border border-[#ececec] bg-[#ffefe6] text-[#ff6e20] overflow-hidden shrink-0 flex items-center justify-center text-[11.5px] font-bold">
                          {rev.user?.avatar ? (
                            <img
                              src={rev.user.avatar}
                              alt={customerName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            customerName.charAt(0).toUpperCase()
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-[#111111] leading-snug inline-flex items-center gap-1 max-w-full">
                            <span className="truncate">{customerName}</span>
                            {rev.is_verified_purchase && (
                              <VerifiedBadge
                                size="xs"
                                label="Verified purchase"
                              />
                            )}
                          </p>
                          {rev.user?.email && (
                            <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5 truncate max-w-[170px]">
                              {rev.user.email}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center gap-2.5 max-w-[230px]">
                        <div className="w-8 h-8 border border-[#ececec] bg-[#f7f7f7] overflow-hidden shrink-0 flex items-center justify-center rounded-[8px]">
                          {rev.product?.primary_image?.image_url ? (
                            <img
                              src={rev.product.primary_image.image_url}
                              alt={rev.product.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FigmaIcon
                              name="package"
                              className="w-4 h-4 text-[#979797]"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <Link
                            to={`/seller/products?view=${rev.product?.id ?? rev.product_id}`}
                            className="text-[13px] font-medium text-[#111111] hover:text-[#ff6e20] line-clamp-1 leading-snug"
                          >
                            {rev.product?.name || `Product #${rev.product_id}`}
                          </Link>
                          {rev.product?.sku && (
                            <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5 truncate">
                              SKU: {rev.product.sku}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <AmberStars rating={safeRating} />
                        <span className="text-[12px] font-medium text-[#767676] tabular-nums">
                          {safeRating}.0
                        </span>
                      </div>
                    </td>
                    <td className="max-w-[300px]">
                      {rev.title && (
                        <p className="text-[12.5px] font-semibold text-[#111111] truncate">
                          {rev.title}
                        </p>
                      )}
                      <p className="text-[12.5px] text-[#555555] line-clamp-1 leading-snug">
                        {rev.comment}
                      </p>
                    </td>
                    <td className="whitespace-nowrap">
                      <SellerStatusBadge
                        label={rev.is_verified_purchase ? 'Verified' : 'Standard'}
                        tone={rev.is_verified_purchase ? 'indigo' : 'neutral'}
                      />
                    </td>
                    <td className="text-[#8a8a8a] whitespace-nowrap tabular-nums">
                      {formatShortDate(rev.created_at)}
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <SellerToolbarButton
                        onClick={() => setSelectedReview(rev)}
                        className="h-[28px] px-2.5 text-[12px] rounded-[8px]"
                      >
                        View
                      </SellerToolbarButton>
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
        perPageOptions={[12, 24, 50]}
        onPerPageChange={(nextPerPage) => {
          setPerPage(nextPerPage);
          setPage(1);
        }}
        itemLabel="reviews"
        onPageChange={setPage}
      />

      <DashboardModal
        open={Boolean(selectedReview)}
        onClose={() => setSelectedReview(null)}
        title="Customer review details"
        subtitle={
          selectedReview
            ? `Submitted on ${formatShortDate(selectedReview.created_at)}`
            : undefined
        }
        widthClass="max-w-[580px]"
        footer={
          selectedReview &&
          (selectedReview.product?.id || selectedReview.product_id) ? (
            <Link
              to={`/seller/products?view=${selectedReview.product?.id ?? selectedReview.product_id}`}
              onClick={() => setSelectedReview(null)}
              className="inline-flex items-center justify-center bg-[#ffefe6] hover:bg-[#ffdfcd] text-[#ff6e20] text-[12.5px] font-semibold px-4 py-2 rounded-[10px] transition-colors"
            >
              View product
            </Link>
          ) : undefined
        }
      >
        {selectedReview && (
          <div className="flex flex-col gap-4">
            <div className="bg-[#f7f7f7] border border-[#ececec] p-3.5 flex items-center justify-between gap-3 rounded-[14px]">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-full border border-[#ececec] bg-[#ffefe6] text-[#ff6e20] overflow-hidden shrink-0 flex items-center justify-center text-[14px] font-bold">
                  {selectedReview.user?.avatar ? (
                    <img
                      src={selectedReview.user.avatar}
                      alt={selectedReview.user.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    (selectedReview.user?.name?.charAt(0) || 'C').toUpperCase()
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-black inline-flex items-center gap-1.5 max-w-full">
                    <span className="truncate">
                      {selectedReview.user?.name || 'Customer'}
                    </span>
                    {selectedReview.is_verified_purchase && (
                      <VerifiedBadge size="xs" label="Verified purchase" />
                    )}
                  </p>
                  {selectedReview.user?.email && (
                    <p className="text-[12px] text-[#767676] truncate">
                      {selectedReview.user.email}
                    </p>
                  )}
                </div>
              </div>
              <div className="text-right shrink-0 pr-1">
                <AmberStars
                  rating={selectedReview.rating}
                  sizeClass="text-[16px]"
                />
                <p className="text-[11.5px] font-semibold text-[#767676] mt-1 tabular-nums">
                  {clampRating(selectedReview.rating)}.0 out of 5
                </p>
              </div>
            </div>

            <div className="bg-white border border-[#ececec] p-3.5 flex items-center gap-3 rounded-[14px]">
              <div className="w-12 h-12 border border-[#ececec] bg-[#f7f7f7] overflow-hidden shrink-0 flex items-center justify-center rounded-[10px]">
                {selectedReview.product?.primary_image?.image_url ? (
                  <img
                    src={selectedReview.product.primary_image.image_url}
                    alt={selectedReview.product.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <FigmaIcon
                    name="package"
                    className="w-5 h-5 text-[#979797]"
                  />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-black truncate">
                  {selectedReview.product?.name ||
                    `Product #${selectedReview.product_id}`}
                </p>
                {selectedReview.product?.sku && (
                  <p className="text-[12px] text-[#767676]">
                    SKU: {selectedReview.product.sku}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-1.5 px-0.5">
              {selectedReview.title && (
                <p className="text-[14.5px] font-bold text-black">
                  {selectedReview.title}
                </p>
              )}
              <p className="text-[14px] text-[#1c1c1c] leading-[1.6] whitespace-pre-line">
                {selectedReview.comment}
              </p>
            </div>

            {selectedReview.images && selectedReview.images.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {selectedReview.images.map((img) => (
                  <img
                    key={img.id}
                    src={img.image_url}
                    alt="Customer review"
                    className="w-20 h-20 rounded-[10px] object-cover border border-[#ececec]"
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </DashboardModal>
    </div>
  );
}
