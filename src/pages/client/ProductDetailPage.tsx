import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DashboardModal } from '../../components/DashboardPrimitives';
import { FigmaIcon } from '../../components/FigmaIcon';
import { LikeHeartButton } from '../../components/TransitionPrimitives';
import { useClientDrawer } from '../../context/ClientDrawerContext';
import { useStore } from '../../context/StoreContext';
import { ApiError, catalogApi, customerApi } from '../../services/api';
import { formatKhr, formatShortDate } from '../../utils/currency';
import { ProductCard } from '../../components/ProductCard';
import { ProductDetailSkeleton } from '../../components/Skeleton';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { savePendingChatCard } from '../../utils/chatContextCard';
import { saveCheckoutSelection } from '../../utils/checkoutSelection';
import { truncateDescription, usePageMeta } from '../../utils/seo';
import type { OrderRecord, Product, ReviewItem } from '../../types/marketplace';

const REVIEW_RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very good',
  5: 'Excellent',
};

const ELIGIBLE_REVIEW_STATUSES = new Set([
  'shipped',
  'delivered',
  'completed',
]);

function findEligibleReviewItem(
  isSignedIn: boolean,
  orders: OrderRecord[],
  myReviews: ReviewItem[],
  product: Product,
) {
  if (!isSignedIn) return null;
  for (const order of orders) {
    if (order.status === 'cancelled' || order.status === 'refunded') {
      continue;
    }
    for (const child of order.children || []) {
      if (child.status === 'cancelled' || child.status === 'refunded') {
        continue;
      }
      const isEligible =
        child.payment_status === 'paid' ||
        order.payment_status === 'paid' ||
        ELIGIBLE_REVIEW_STATUSES.has(child.status) ||
        ELIGIBLE_REVIEW_STATUSES.has(order.status);
      if (!isEligible) continue;

      for (const item of child.items || []) {
        if (item.product_id !== product.id) continue;
        const alreadyReviewed = myReviews.some(
          (r) =>
            (r.order_item_id && r.order_item_id === item.id) ||
            r.product_id === product.id,
        );
        if (alreadyReviewed) continue;

        return {
          orderItemId: item.id,
          orderNumber: order.order_number,
          storeName: child.store?.name || product.store_name,
          productImage: item.image || product.image,
        };
      }
    }
  }
  return null;
}

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [product, setProduct] = useState<Product | null>(null);
  const [moreFromStore, setMoreFromStore] = useState<Product[]>([]);
  const [related, setRelated] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setNotFound(false);
      setMoreFromStore([]);
      try {
        const prod = await catalogApi.getProduct(slug);
        if (!active) return;
        setProduct(prod);
        const [relRes, revRes, storeRes] = await Promise.allSettled([
          catalogApi.getRelatedProducts(prod.id, 5),
          customerApi.getProductReviews(prod.id),
          prod.store_slug || prod.store_id
            ? catalogApi.getStoreProducts(prod.store_slug || prod.store_id, 6)
            : Promise.resolve({ store: null, products: [] as Product[] }),
        ]);
        if (!active) return;
        if (relRes.status === 'fulfilled') setRelated(relRes.value);
        if (revRes.status === 'fulfilled') setReviews(revRes.value.reviews);
        if (storeRes.status === 'fulfilled') {
          setMoreFromStore(
            storeRes.value.products.filter((p) => p.id !== prod.id).slice(0, 4),
          );
        }
      } catch {
        if (active) setNotFound(true);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [slug]);

  const refreshProductReviews = useCallback(async () => {
    if (!product) return;
    try {
      const revRes = await customerApi.getProductReviews(product.id);
      setReviews(revRes.reviews);
      setProduct((prev) =>
        prev
          ? {
              ...prev,
              reviews_count: revRes.stats.total_reviews,
              rating: revRes.stats.average_rating,
            }
          : prev,
      );
    } catch {
      // ignore silent refresh failure
    }
  }, [product]);

  if (loading) {
    return <ProductDetailSkeleton />;
  }

  if (notFound || !product) {
    return (
      <div className="kova-container px-4 py-16">
        <div className="bg-white border border-[#ececec] p-12 text-center flex flex-col items-center gap-2.5 sm:gap-3 max-w-[560px] mx-auto rounded-[24px]">
          <FigmaIcon name="package" className="w-10 h-10 text-[#979797]" />
          <h1 className="text-[26px] font-semibold text-black">
            Product unavailable
          </h1>
          <p className="text-[14.5px] text-[#767676]">
            This product may have been removed or is not currently published.
          </p>
          <div className="flex gap-3 mt-1">
            <Link
              to="/products"
              className="bg-[#ff6e20] text-white font-semibold text-[14px] px-6 py-3 rounded-full"
            >
              Browse products
            </Link>
            <Link
              to="/"
              className="bg-white border border-[#ececec] text-black font-semibold text-[14px] px-6 py-3 rounded-full"
            >
              Go home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ProductDetailContent
      key={product.id}
      product={product}
      moreFromStore={moreFromStore}
      related={related}
      reviews={reviews}
      onReviewSubmitted={refreshProductReviews}
    />
  );
}

function ProductDetailContent({
  product,
  moreFromStore,
  related,
  reviews,
  onReviewSubmitted,
}: {
  product: Product;
  moreFromStore: Product[];
  related: Product[];
  reviews: ReviewItem[];
  onReviewSubmitted: () => Promise<void>;
}) {
  const { openMessages, openCheckout } = useClientDrawer();
  const {
    isSignedIn,
    orders,
    reviews: myReviews,
    addReview,
    addToCart,
    wishlistIds,
    toggleWishlist,
    trackProductView,
    khrRate,
    showToast,
  } = useStore();

  const [activeImg, setActiveImg] = useState(0);
  const [hoveredImg, setHoveredImg] = useState<number | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(
    product.variants[0]?.id ?? null,
  );
  const [quantity, setQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewHoverRating, setReviewHoverRating] = useState<number | null>(
    null,
  );
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const eligibleReviewItem = findEligibleReviewItem(
    isSignedIn,
    orders,
    myReviews,
    product,
  );

  const hasReviewedProduct =
    isSignedIn && myReviews.some((r) => r.product_id === product.id);

  const openReviewModal = () => {
    if (!eligibleReviewItem) return;
    setReviewRating(5);
    setReviewHoverRating(null);
    setReviewTitle('');
    setReviewComment('');
    setReviewModalOpen(true);
  };

  const handleSubmitProductReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eligibleReviewItem) return;
    if (reviewComment.trim().length < 5) {
      showToast('Write at least 5 characters.');
      return;
    }
    setReviewSubmitting(true);
    try {
      await addReview({
        product_id: product.id,
        order_item_id: eligibleReviewItem.orderItemId,
        rating: reviewRating,
        title: reviewTitle.trim() || undefined,
        comment: reviewComment.trim(),
      });
      setReviewModalOpen(false);
      await onReviewSubmitted();
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to submit review.',
      );
    } finally {
      setReviewSubmitting(false);
    }
  };

  const displayReviewRating = reviewHoverRating ?? reviewRating;

  useEffect(() => {
    trackProductView(product.id);
  }, [product.id, trackProductView]);

  const metaDescription =
    truncateDescription(
      product.seo_description ||
        product.short_description ||
        product.description,
    ) ||
    `Buy ${product.name} from ${product.store_name} for $${product.price.toFixed(2)} on KOVA Cambodia.`;

  usePageMeta({
    title:
      product.seo_title?.trim() ||
      `${product.name} — ${product.store_name} | KOVA`,
    description: metaDescription,
    keywords:
      product.seo_keywords ||
      `${product.name}, ${product.category_name}, ${product.store_name}, KOVA`,
    canonicalPath: `/product/${product.slug}`,
    image: product.image || product.gallery[0] || undefined,
    type: 'product',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      image:
        product.gallery.length > 0
          ? product.gallery
          : product.image
            ? [product.image]
            : [],
      description: metaDescription,
      ...(product.sku ? { sku: product.sku } : {}),
      brand: {
        '@type': 'Brand',
        name: product.store_name,
      },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'USD',
        price: product.price.toFixed(2),
        availability: product.in_stock
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
        url:
          typeof window !== 'undefined'
            ? `${window.location.origin}/product/${product.slug}`
            : `/product/${product.slug}`,
      },
      ...(product.reviews_count > 0 && product.rating > 0
        ? {
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: product.rating,
              reviewCount: product.reviews_count,
            },
          }
        : {}),
    },
  });

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) || null;
  const displayPrice = activeVariant ? activeVariant.price : product.price;
  const maxStock = activeVariant
    ? activeVariant.stock_quantity
    : product.stock_quantity;
  const isSaved = wishlistIds.includes(product.id);
  const displayImgIndex = hoveredImg ?? activeImg;
  const selectedImage = product.gallery[activeImg] || product.image;
  const displayImage = product.gallery[displayImgIndex] || product.image;

  const handleAddToCart = async () => {
    if (submitting || maxStock <= 0) return;
    setSubmitting(true);
    try {
      await addToCart(product.id, activeVariant?.id ?? null, quantity);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBuyNow = () => {
    if (maxStock <= 0) {
      showToast('This product is currently out of stock.');
      return;
    }
    saveCheckoutSelection({
      mode: 'buy_now',
      item: {
        product_id: product.id,
        variant_id: activeVariant?.id ?? null,
        quantity,
        product_name: product.name,
        product_slug: product.slug,
        product_image: selectedImage || product.image || null,
        variant_name: activeVariant?.name ?? null,
        unit_price: displayPrice,
        free_shipping: Boolean(product.free_shipping),
        store: {
          id: product.store_id,
          name: product.store_name,
          slug: product.store_slug,
          logo: product.store_logo || null,
          is_verified: product.store_verified,
        },
      },
    });
    openCheckout({ mode: 'buy_now' });
  };

  return (
    <div className="kova-container px-2.5 lg:px-[10px] pt-[14px] pb-7 flex flex-col gap-4">
      <div className="bg-white border border-[#ececec] p-2 sm:p-2.5 flex flex-wrap items-center justify-between gap-2.5 rounded-[24px] sm:rounded-full">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to={`/store/${product.store_slug}`}
            className="w-10 h-10 rounded-full border border-[#ececec] bg-white overflow-hidden shrink-0 flex items-center justify-center"
          >
            {product.store_logo ? (
              <img
                src={product.store_logo}
                alt={product.store_name}
                className="w-full h-full object-cover"
              />
            ) : (
              <FigmaIcon name="home" className="w-5 h-5 text-[#ff6e20]" />
            )}
          </Link>
          <Link
            to={`/store/${product.store_slug}`}
            className="text-[16px] font-bold text-black hover:text-[#ff6e20] transition-colors inline-flex items-center gap-1.5"
          >
            <span>{product.store_name}</span>
            {product.store_verified && (
              <VerifiedBadge size="sm" label="Official store" />
            )}
          </Link>
        </div>

        <div className="flex items-center gap-2">
          {product.store_id && (
            <button
              type="button"
              onClick={() => {
                savePendingChatCard(product.store_id, {
                  kind: 'product',
                  product_id: product.id,
                  product_slug: product.slug,
                  product_name: product.name,
                  product_image: selectedImage || product.image || null,
                  unit_price: product.price,
                  store_name: product.store_name,
                });
                openMessages({ storeId: product.store_id });
              }}
              title="Contact store"
              aria-label={`Contact ${product.store_name}`}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#ffefe6] hover:bg-[#ff6e20] text-[#ff6e20] hover:text-white text-[12.5px] font-semibold transition-colors shrink-0 cursor-pointer"
            >
              <FigmaIcon name="message-circle" className="w-4 h-4" />
              <span>Contact</span>
            </button>
          )}
        </div>
      </div>

      <section
        className={`bg-white border border-[#ececec] rounded-[24px] p-2.5 grid grid-cols-1 gap-4 lg:gap-[22px] items-start ${
          moreFromStore.length > 0
            ? 'lg:grid-cols-[400px_minmax(0,1fr)] xl:grid-cols-[410px_minmax(0,1fr)_306px]'
            : 'lg:grid-cols-[430px_minmax(0,1fr)]'
        }`}
      >
        <div className="flex flex-col gap-2.5 w-full lg:sticky lg:top-[116px]">
          <div className="relative w-full aspect-square sm:aspect-4/3 lg:aspect-square overflow-hidden bg-[#f7f7f7] border border-[#ececec] flex items-center justify-center rounded-[14px]">
            {displayImage ? (
              <img
                src={displayImage}
                alt={product.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <FigmaIcon name="package" className="w-14 h-14 text-[#979797]" />
            )}
            {product.gallery.length > 1 && (
              <span className="pointer-events-none absolute bottom-2.5 right-2.5 bg-black/65 backdrop-blur-xs text-white text-[11px] font-semibold px-2.5 py-1 rounded-full tabular-nums">
                {Math.min(displayImgIndex + 1, product.gallery.length)} /{' '}
                {product.gallery.length}
              </span>
            )}
          </div>

          {product.gallery.length > 1 && (
            <div
              onMouseLeave={() => setHoveredImg(null)}
              className="flex items-center gap-2.5 overflow-x-auto pb-1.5 kova-thin-scrollbar snap-x snap-mandatory"
            >
              {product.gallery.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setActiveImg(idx)}
                  onMouseEnter={() => setHoveredImg(idx)}
                  onFocus={() => setHoveredImg(idx)}
                  onBlur={() => setHoveredImg(null)}
                  className={`w-[72px] h-[72px] shrink-0 snap-start rounded-[14px] overflow-hidden border-2 transition-[border-color] duration-150 cursor-pointer ${
                    activeImg === idx
                      ? 'border-[#ff6e20]'
                      : hoveredImg === idx
                        ? 'border-[#ff6e20]/55'
                        : 'border-transparent hover:border-[#ececec]'
                  }`}
                >
                  <img
                    src={img}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between pt-1 px-1 text-[12.5px]">
            <div className="flex items-center gap-4 text-[#767676] font-medium">
              <LikeHeartButton
                liked={isSaved}
                onClick={() => void toggleWishlist(product.id)}
                ariaLabel={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
                className={`relative inline-flex items-center gap-1.5 hover:text-[#ff6e20] transition-colors cursor-pointer ${
                  isSaved ? 'text-[#ff6e20] font-semibold' : ''
                }`}
              >
                <span>{isSaved ? 'Saved in wishlist' : 'Save to wishlist'}</span>
              </LikeHeartButton>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard
                    ?.writeText(window.location.href)
                    .catch(() => {});
                  showToast('Product link copied.');
                }}
                className="hover:text-[#ff6e20]"
              >
                Copy link
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            {product.category_id && (
              <span className="bg-[#ffefe6] text-[#ff6e20] font-semibold px-3 py-1 rounded-full">
                {product.category_name}
              </span>
            )}
            {(product.has_free_delivery || product.free_shipping) && (
              <span className="bg-[#029500] px-3 py-1 rounded-full inline-flex items-center gap-1">
                <span className="text-[#ffe169]">Free</span>
                <span className="text-white">Delivery</span>
              </span>
            )}
          </div>

          <h1 className="text-[22px] sm:text-[24px] font-bold text-black leading-[1.35]">
            {product.name}
          </h1>

          <div className="kova-gradient kova-floor-banner px-[18px] py-4 flex flex-col gap-1 rounded-[14px]">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <span className="text-[32px] font-bold text-white leading-tight">
                ${displayPrice.toFixed(2)}
              </span>
              <span className="text-[14px] font-bold text-white">USD</span>
              {product.regular_price > displayPrice && (
                <span className="text-[14px] text-[#ffdcc8] line-through">
                  ${product.regular_price.toFixed(2)}
                </span>
              )}
              {product.discount_percent > 0 && (
                <span className="bg-black text-[#ffc58b] text-[12px] font-semibold px-3 py-1 rounded-full">
                  -{product.discount_percent}%
                </span>
              )}
            </div>
            <p className="text-[12.5px] font-medium text-[#fff0e6]">
              {formatKhr(displayPrice, false, khrRate)}
              {product.reviews_count > 0
                ? ` · ★ ${product.rating.toFixed(1)} (${product.reviews_count} reviews)`
                : ''}
            </p>
          </div>

          {product.description?.trim() && (
            <div className="bg-[#f9f9f9] border border-[#f0f0f0] rounded-[14px] px-4 py-3.5">
              <p className="text-[13.5px] text-[#555555] leading-[1.65] whitespace-pre-line">
                {product.description.trim()}
              </p>
            </div>
          )}

          {product.variants.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-[13px] font-semibold text-black">
                Variant:{' '}
                <span className="font-medium text-[#ff6e20]">
                  {activeVariant?.name}
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((variant) => {
                  const selected = variant.id === activeVariant?.id;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(variant.id);
                        setQuantity((q) =>
                          Math.max(
                            1,
                            Math.min(q, Math.max(1, variant.stock_quantity)),
                          ),
                        );
                      }}
                      className={`px-3.5 py-2 rounded-full text-[12.5px] transition-[border-color,background-color,color] duration-150 ${
                        selected
                          ? 'bg-[#ffefe6] border-2 border-[#ff6e20] text-[#ff6e20] font-semibold'
                          : 'bg-white border border-[#ececec] text-black font-medium hover:border-[#ff6e20]/60'
                      }`}
                    >
                      {variant.name} · ${variant.price.toFixed(2)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3.5">
            <span className="text-[13px] font-semibold text-[#767676]">
              Quantity:
            </span>
            <div className="bg-[#f7f7f7] border border-[#ececec] rounded-full px-3.5 py-1.5 flex items-center gap-4 text-[14px] font-bold text-black">
              <button
                type="button"
                aria-label="Decrease quantity"
                disabled={quantity <= 1 || maxStock <= 0}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-5 text-center hover:text-[#ff6e20] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:text-black cursor-pointer"
              >
                −
              </button>
              <span className="w-5 text-center tabular-nums">{quantity}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={quantity >= Math.max(1, maxStock) || maxStock <= 0}
                onClick={() =>
                  setQuantity((q) => Math.min(Math.max(1, maxStock), q + 1))
                }
                className="w-5 text-center hover:text-[#ff6e20] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:text-black cursor-pointer"
              >
                +
              </button>
            </div>
            <span
              className={`text-[12.5px] font-semibold ${maxStock > 0 ? 'text-[#029500]' : 'text-[#e5322d]'}`}
            >
              {maxStock > 0 ? `${maxStock} available` : 'Out of stock'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={submitting || maxStock <= 0}
              onClick={() => void handleAddToCart()}
              className="bg-[#ff9800] hover:bg-[#eb8c00] disabled:opacity-50 transition-colors text-white text-[15px] font-bold py-3.5 px-6 rounded-full"
            >
              Add to cart
            </button>
            <button
              type="button"
              disabled={submitting || maxStock <= 0}
              onClick={handleBuyNow}
              className="kova-gradient hover:opacity-95 disabled:opacity-50 transition-opacity text-white text-[15px] font-bold py-3.5 px-6 rounded-full"
            >
              Buy now · ${(displayPrice * quantity).toFixed(2)}
            </button>
          </div>
        </div>

        {moreFromStore.length > 0 && (
          <aside className="bg-[#f2f2f7] rounded-[14px] p-1.5 flex flex-col gap-2 w-full lg:col-span-2 xl:col-span-1 xl:sticky xl:top-[116px]">
            <h2 className="text-[15px] font-bold text-black px-2 pt-1 leading-snug truncate">
              More from {product.store_name}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-1.5">
              {moreFromStore.slice(0, 4).map((item) => (
                <Link
                  key={item.id}
                  to={`/product/${item.slug}`}
                  className="bg-white h-[82px] hover:shadow-[0_4px_14px_rgba(0,0,0,0.06)] flex items-center gap-3 transition-all group rounded-[8px] overflow-hidden"
                >
                  <div className="w-[82px] h-[82px] overflow-hidden bg-[#f7f7f7] shrink-0 flex items-center justify-center">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                      />
                    ) : (
                      <FigmaIcon
                        name="package"
                        className="w-6 h-6 text-[#979797]"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 flex flex-col gap-1 pr-3 py-2">
                    <p className="text-[13.5px] font-medium text-black leading-[1.35] line-clamp-2 group-hover:text-[#ff6e20] transition-colors">
                      {item.name}
                    </p>
                    <p className="text-[16px] font-bold text-[#ff6e20] leading-none tabular-nums">
                      ${item.price.toFixed(2)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </aside>
        )}
      </section>

      <section className="bg-white border border-[#ececec] p-4 sm:p-5 flex flex-col gap-3.5 rounded-[24px]">
        <h2 className="text-[18px] font-bold text-black">
          Summary &amp; Specifications
        </h2>

        <div className="flex flex-col gap-3 max-w-[860px]">
          {product.short_description?.trim() && (
            <div className="bg-[#fff9f5] border border-[#ffefe6] rounded-[10px] px-4 py-3.5 flex flex-col gap-1">
              <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#ff6e20]">
                Short summary
              </span>
              <p className="text-[14px] text-[#222222] leading-[1.6] whitespace-pre-line">
                {product.short_description.trim()}
              </p>
            </div>
          )}

          {Object.keys(product.specifications).length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {Object.entries(product.specifications).map(([k, v]) => (
                <div
                  key={k}
                  className="bg-[#f7f7f7] px-4 py-3 flex items-center justify-between gap-4 rounded-[10px]"
                >
                  <span className="text-[13px] font-medium text-[#767676]">
                    {k}
                  </span>
                  <span className="text-[13.5px] font-semibold text-black text-right">
                    {v}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            !product.short_description?.trim() && (
              <p className="text-[13.5px] text-[#767676]">
                No summary or specifications listed.
              </p>
            )
          )}
        </div>
      </section>

      <section className="bg-white border border-[#ececec] p-4 sm:p-5 flex flex-col gap-3.5 rounded-[24px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[18px] font-bold text-black">
              Customer Reviews ({reviews.length})
            </h2>
            {product.reviews_count > 0 && product.rating > 0 && (
              <span className="bg-[#ffefe6] text-[#ff6e20] text-[12.5px] font-semibold px-3 py-1 rounded-full tabular-nums">
                ★ {product.rating.toFixed(1)}
              </span>
            )}
          </div>
          {eligibleReviewItem ? (
            <button
              type="button"
              onClick={openReviewModal}
              className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13px] font-semibold px-5 py-2 rounded-full transition-colors cursor-pointer"
            >
              Write a review
            </button>
          ) : (
            hasReviewedProduct && (
              <span className="inline-flex items-center gap-1.5 bg-[#e7f6e7] text-[#029500] text-[12px] font-semibold px-3 py-1 rounded-full">
                <FigmaIcon name="check" className="w-3.5 h-3.5" />
                <span>Reviewed</span>
              </span>
            )
          )}
        </div>

        {reviews.length === 0 ? (
          <p className="text-[13.5px] text-[#767676]">
            No reviews yet for this product.
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="border border-[#ececec] rounded-[10px] p-3.5 flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-full border border-[#ececec] bg-[#ffefe6] text-[#ff6e20] overflow-hidden shrink-0 flex items-center justify-center text-[13px] font-bold">
                      {rev.author_avatar ? (
                        <img
                          src={rev.author_avatar}
                          alt={rev.author}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        (rev.author?.charAt(0) || 'C').toUpperCase()
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-black inline-flex items-center gap-1.5 max-w-full">
                        <span className="truncate">{rev.author}</span>
                        {rev.is_verified_purchase && (
                          <VerifiedBadge size="xs" label="Verified purchase" />
                        )}
                      </p>
                      <p className="text-[13px] text-[#ff6e20] leading-tight">
                        {'★'.repeat(rev.rating)}
                        {'☆'.repeat(5 - rev.rating)}
                      </p>
                    </div>
                  </div>
                  <span className="text-[12px] text-[#767676] shrink-0">
                    {formatShortDate(rev.created_at)}
                  </span>
                </div>
                {rev.title && (
                  <p className="text-[13.5px] font-semibold text-black">
                    {rev.title}
                  </p>
                )}
                <p className="text-[14px] text-black/85 leading-[1.5]">
                  {rev.comment}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {related.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-[20px] font-bold text-black">Related products</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      <DashboardModal
        open={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        title="Write a product review"
        subtitle="Share your experience to help other Kova shoppers."
        widthClass="max-w-[540px]"
        footer={
          <button
            type="submit"
            form="product-detail-write-review-form"
            disabled={reviewSubmitting}
            className="bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-60 text-white text-[12.5px] font-semibold px-5 py-2 rounded-full transition-colors cursor-pointer"
          >
            {reviewSubmitting ? 'Submitting...' : 'Submit review'}
          </button>
        }
      >
        {eligibleReviewItem && (
          <form
            id="product-detail-write-review-form"
            onSubmit={handleSubmitProductReview}
            className="flex flex-col gap-4"
          >
            <div className="bg-[#f7f7f7] border border-[#ececec] p-3 flex items-center gap-3 rounded-[14px]">
              <div className="w-12 h-12 rounded-[10px] overflow-hidden border border-[#ececec] bg-white shrink-0 flex items-center justify-center">
                {eligibleReviewItem.productImage ? (
                  <img
                    src={eligibleReviewItem.productImage}
                    alt={product.name}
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
                  {product.name}
                </p>
                <p className="text-[12px] text-[#767676] truncate">
                  Sold by {eligibleReviewItem.storeName} · #
                  {eligibleReviewItem.orderNumber}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-semibold text-black">
                  Your rating
                </span>
                <span className="text-[12px] font-semibold text-[#ff6e20]">
                  {displayReviewRating}/5 ·{' '}
                  {REVIEW_RATING_LABELS[displayReviewRating]}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setReviewHoverRating(star)}
                    onMouseLeave={() => setReviewHoverRating(null)}
                    onClick={() => setReviewRating(star)}
                    aria-label={`Rate ${star} out of 5`}
                    className={`text-[30px] leading-none transition-transform hover:scale-110 cursor-pointer ${
                      star <= displayReviewRating
                        ? 'text-[#ff6e20]'
                        : 'text-[#dfdfdf]'
                    }`}
                  >
                    ★
                  </button>
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-semibold text-black">
                Review title{' '}
                <span className="font-normal text-[#8a8a8a]">(optional)</span>
              </span>
              <input
                type="text"
                maxLength={255}
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Summarize your experience..."
                className="h-[42px] border border-[#ececec] focus:border-[#ff6e20] rounded-full px-4 text-[13px] text-black outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-semibold text-black">
                Your review
              </span>
              <textarea
                required
                minLength={5}
                maxLength={2000}
                rows={4}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share what you liked about product quality, packaging, and delivery..."
                className="border border-[#ececec] focus:border-[#ff6e20] rounded-[12px] px-3.5 py-2.5 text-[13px] text-black outline-none resize-none"
              />
            </label>
          </form>
        )}
      </DashboardModal>
    </div>
  );
}
