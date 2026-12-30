import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams } from 'react-router-dom';
import { Store } from 'lucide-react';
import { DashboardModal } from '../../components/DashboardPrimitives';
import { FigmaIcon } from '../../components/FigmaIcon';
import {
  LikeHeartButton,
  useLastNonNull,
  usePresenceTransition,
} from '../../components/TransitionPrimitives';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { useClientDrawer } from '../../context/ClientDrawerContext';
import { useStore } from '../../context/StoreContext';
import {
  getColorSwatchHex,
  isColorAttributeName,
} from '../../data/productPresets';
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

const ELIGIBLE_REVIEW_STATUSES = new Set(['shipped', 'delivered', 'completed']);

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
      try {
        const prod = await catalogApi.getProduct(slug);
        if (!active) return;
        setProduct(prod);
        const [relRes, revRes] = await Promise.allSettled([
          catalogApi.getRelatedProducts(prod.id, 6),
          customerApi.getProductReviews(prod.id),
        ]);
        if (!active) return;
        if (relRes.status === 'fulfilled') setRelated(relRes.value);
        if (revRes.status === 'fulfilled') {
          setReviews(revRes.value.reviews);
          setProduct((prev) =>
            prev
              ? {
                  ...prev,
                  reviews_count: revRes.value.stats.total_reviews,
                  rating: revRes.value.stats.average_rating,
                }
              : prev,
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
      <div className="kova-container px-1.5 md:px-[10px] pt-1.5 md:pt-2.5 pb-7 min-h-[calc(100dvh-67px)] flex flex-col">
        <div className="bg-white border border-[#ececec] w-full flex-1 min-h-[calc(100dvh-104px)] p-10 sm:p-12 text-center flex flex-col items-center justify-center gap-2.5 sm:gap-3 rounded-[24px]">
          <FigmaIcon name="package" className="w-10 h-10 text-[#979797]" />
          <h1 className="text-[26px] font-semibold text-black">
            Product unavailable
          </h1>
          <p className="text-[14.5px] text-[#767676] max-w-[440px]">
            This product may have been removed or is not currently published.
          </p>
          <div className="flex flex-wrap justify-center gap-3 mt-1">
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
      related={related}
      reviews={reviews}
      onReviewSubmitted={refreshProductReviews}
    />
  );
}

function ProductDetailContent({
  product,
  related,
  reviews,
  onReviewSubmitted,
}: {
  product: Product;
  related: Product[];
  reviews: ReviewItem[];
  onReviewSubmitted: () => Promise<void>;
}) {
  const { openMessages, openCheckout } = useClientDrawer();
  const {
    isSignedIn,
    orders,
    addresses,
    reviews: myReviews,
    addReview,
    cart,
    addToCart,
    wishlistIds,
    toggleWishlist,
    trackProductView,
    khrRate,
    showToast,
  } = useStore();

  const activeVariants = useMemo(
    () => product.variants.filter((v) => v.is_active !== false),
    [product.variants],
  );

  const optionGroups = useMemo(() => {
    if (product.attributes.length > 0) {
      return product.attributes;
    }
    const inferred = new Map<string, Set<string>>();
    for (const v of activeVariants) {
      if (v.attributes) {
        for (const [k, val] of Object.entries(v.attributes)) {
          if (!inferred.has(k)) inferred.set(k, new Set());
          if (val) inferred.get(k)!.add(val);
        }
      }
    }
    return Array.from(inferred.entries()).map(([name, set]) => ({
      name,
      values: Array.from(set),
    }));
  }, [product.attributes, activeVariants]);

  const orderedOptionGroups = useMemo(() => {
    return [...optionGroups].sort((a, b) => {
      const aIsColor = isColorAttributeName(a.name);
      const bIsColor = isColorAttributeName(b.name);
      if (aIsColor !== bIsColor) return aIsColor ? -1 : 1;

      const aHasImg = activeVariants.some(
        (v) => Boolean(v.image_url) && Boolean(v.attributes?.[a.name]),
      );
      const bHasImg = activeVariants.some(
        (v) => Boolean(v.image_url) && Boolean(v.attributes?.[b.name]),
      );
      if (aHasImg !== bHasImg) return aHasImg ? -1 : 1;
      return 0;
    });
  }, [optionGroups, activeVariants]);

  const hasDescription = Boolean(product.description?.trim());
  const [colorViewMode, setColorViewMode] = useState<'list' | 'grid'>('list');
  const [heroMode, setHeroMode] = useState<'photos' | 'specs'>('photos');
  // const [rightPanelScrolled, setRightPanelScrolled] = useState(false);

  const specEntries = useMemo(
    () =>
      Object.entries(product.specifications ?? {}).filter(
        ([k, v]) =>
          k.trim() !== '' &&
          v !== null &&
          v !== undefined &&
          String(v).trim() !== '',
      ),
    [product.specifications],
  );

  const scrollToSection = (
    sectionId: 'gallery' | 'description' | 'specs' | 'reviews' | 'related',
  ) => {
    const el = document.getElementById(`pdp-section-${sectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const initialVariant = useMemo(
    () =>
      activeVariants.find((v) => v.stock_quantity > 0) ??
      activeVariants[0] ??
      null,
    [activeVariants],
  );

  const [activeImg, setActiveImg] = useState(0);
  const [hoveredImg, setHoveredImg] = useState<number | null>(null);
  const [manualGalleryOverride, setManualGalleryOverride] = useState<
    number | null
  >(null);
  const mobileCarouselRef = useRef<HTMLDivElement>(null);
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const scrollDrivenIdxRef = useRef<number | null>(null);
  const programmaticTargetRef = useRef<number | null>(null);
  const programmaticTimerRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const hasSyncedCarouselRef = useRef(false);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(
    initialVariant?.id ?? null,
  );
  const [selectedOptions, setSelectedOptions] = useState<
    Record<string, string>
  >(() => ({ ...(initialVariant?.attributes ?? {}) }));
  const [quantity, setQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [mobileSheetMode, setMobileSheetMode] = useState<
    'cart' | 'buy_now' | null
  >(null);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [highlightPhase, setHighlightPhase] = useState<
    'idle' | 'exit' | 'enter-start'
  >('idle');
  const activeSheetMode = useLastNonNull(mobileSheetMode);
  const mobileSheet = usePresenceTransition(mobileSheetMode !== null, 220);

  const openMobileSheet = (mode: 'cart' | 'buy_now') => {
    setHighlightIdx(0);
    setHighlightPhase('idle');
    setMobileSheetMode(mode);
  };

  useBodyScrollLock(mobileSheetMode !== null);

  useEffect(() => {
    if (mobileSheetMode === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileSheetMode(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSheetMode]);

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
    truncateDescription(product.seo_description || product.description) ||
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

  const activeVariant = useMemo(() => {
    if (activeVariants.length === 0) return null;
    if (optionGroups.length > 0 && Object.keys(selectedOptions).length > 0) {
      const exact = activeVariants.find((v) =>
        optionGroups.every(
          (g) =>
            !selectedOptions[g.name] ||
            v.attributes?.[g.name]?.toLowerCase() ===
              selectedOptions[g.name].toLowerCase(),
        ),
      );
      if (exact) return exact;
    }
    return (
      activeVariants.find((v) => v.id === selectedVariantId) ??
      activeVariants[0] ??
      null
    );
  }, [activeVariants, optionGroups, selectedOptions, selectedVariantId]);

  const combinedGallery = useMemo(() => {
    const urls = [...product.gallery];
    for (const v of activeVariants) {
      if (v.image_url && !urls.includes(v.image_url)) {
        urls.push(v.image_url);
      }
    }
    return urls;
  }, [product.gallery, activeVariants]);

  const displayPrice = activeVariant ? activeVariant.price : product.price;
  const displayCompareAt = activeVariant
    ? activeVariant.compare_at_price &&
      activeVariant.compare_at_price > activeVariant.price
      ? activeVariant.compare_at_price
      : null
    : product.regular_price > product.price
      ? product.regular_price
      : null;
  const displayDiscountPct =
    displayCompareAt && displayCompareAt > displayPrice
      ? Math.min(
          99,
          Math.max(
            1,
            Math.round(
              ((displayCompareAt - displayPrice) / displayCompareAt) * 100,
            ),
          ),
        )
      : 0;
  const maxStock = activeVariant
    ? activeVariant.stock_quantity
    : product.stock_quantity;
  const isSaved = wishlistIds.includes(product.id);

  const variantImgIdx = activeVariant?.image_url
    ? combinedGallery.indexOf(activeVariant.image_url)
    : -1;
  const resolvedActiveIdx =
    manualGalleryOverride !== null
      ? manualGalleryOverride
      : variantImgIdx >= 0
        ? variantImgIdx
        : activeImg;
  const displayImgIndex = hoveredImg ?? resolvedActiveIdx;
  const selectedImage =
    combinedGallery[resolvedActiveIdx] ||
    activeVariant?.image_url ||
    product.image;
  const displayImage =
    combinedGallery[displayImgIndex] ||
    activeVariant?.image_url ||
    product.image;

  useEffect(() => {
    return () => {
      if (programmaticTimerRef.current !== null) {
        window.clearTimeout(programmaticTimerRef.current);
      }
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (heroMode !== 'photos' || combinedGallery.length <= 1) {
      hasSyncedCarouselRef.current = false;
      return;
    }
    const el = mobileCarouselRef.current;
    if (!el || el.clientWidth === 0) return;

    if (scrollDrivenIdxRef.current === resolvedActiveIdx) {
      scrollDrivenIdxRef.current = null;
      hasSyncedCarouselRef.current = true;
      return;
    }

    const targetLeft = resolvedActiveIdx * el.clientWidth;
    if (Math.abs(el.scrollLeft - targetLeft) > 2) {
      programmaticTargetRef.current = resolvedActiveIdx;
      if (programmaticTimerRef.current !== null) {
        window.clearTimeout(programmaticTimerRef.current);
      }
      programmaticTimerRef.current = window.setTimeout(() => {
        programmaticTargetRef.current = null;
        programmaticTimerRef.current = null;
      }, 450);
      el.scrollTo({
        left: targetLeft,
        behavior: hasSyncedCarouselRef.current ? 'smooth' : 'instant',
      });
    }
    hasSyncedCarouselRef.current = true;
  }, [resolvedActiveIdx, heroMode, combinedGallery.length]);

  useEffect(() => {
    if (heroMode !== 'photos' || combinedGallery.length <= 1) return;
    const onResize = () => {
      const el = mobileCarouselRef.current;
      if (!el || el.clientWidth === 0) return;
      el.scrollTo({
        left: resolvedActiveIdx * el.clientWidth,
        behavior: 'instant',
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [resolvedActiveIdx, heroMode, combinedGallery.length]);

  const handleMobileCarouselScroll = () => {
    if (scrollRafRef.current !== null) {
      window.cancelAnimationFrame(scrollRafRef.current);
    }
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = mobileCarouselRef.current;
      if (!el || el.clientWidth === 0) return;

      if (programmaticTargetRef.current !== null) {
        if (
          Math.abs(
            el.scrollLeft - programmaticTargetRef.current * el.clientWidth,
          ) <= 2
        ) {
          programmaticTargetRef.current = null;
          if (programmaticTimerRef.current !== null) {
            window.clearTimeout(programmaticTimerRef.current);
            programmaticTimerRef.current = null;
          }
        }
        return;
      }

      const nextIdx = Math.max(
        0,
        Math.min(
          combinedGallery.length - 1,
          Math.round(el.scrollLeft / el.clientWidth),
        ),
      );
      if (nextIdx !== resolvedActiveIdx) {
        scrollDrivenIdxRef.current = nextIdx;
        setActiveImg(nextIdx);
        setManualGalleryOverride(nextIdx);
        setHoveredImg(null);
        thumbRefs.current[nextIdx]?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'center',
        });
      }
    });
  };

  const handleSelectOptionValue = (attrName: string, attrValue: string) => {
    const candidate = { ...selectedOptions, [attrName]: attrValue };
    let matched = activeVariants.find((v) =>
      optionGroups.every(
        (g) =>
          !candidate[g.name] ||
          v.attributes?.[g.name]?.toLowerCase() ===
            candidate[g.name].toLowerCase(),
      ),
    );
    if (!matched) {
      matched =
        activeVariants.find(
          (v) =>
            v.attributes?.[attrName]?.toLowerCase() ===
              attrValue.toLowerCase() && v.stock_quantity > 0,
        ) ??
        activeVariants.find(
          (v) =>
            v.attributes?.[attrName]?.toLowerCase() === attrValue.toLowerCase(),
        );
    }

    if (matched) {
      setSelectedVariantId(matched.id);
      setSelectedOptions({
        ...(matched.attributes ?? {}),
        [attrName]: attrValue,
      });
      setManualGalleryOverride(null);
      setHeroMode('photos');
      if (matched.image_url) {
        const idx = combinedGallery.indexOf(matched.image_url);
        if (idx >= 0) setActiveImg(idx);
      }
      setQuantity((q) =>
        Math.max(1, Math.min(q, Math.max(1, matched.stock_quantity))),
      );
    } else {
      setSelectedOptions(candidate);
    }
  };

  const [localCartBump, setLocalCartBump] = useState(0);
  const productInMyCart = cart.stores.some((group) =>
    group.items.some((item) => item.product_id === product.id),
  );
  const handleAddToCart = async (): Promise<boolean> => {
    if (submitting || maxStock <= 0) return false;
    setSubmitting(true);
    try {
      const wasInCart = productInMyCart;
      const ok = await addToCart(
        product.id,
        activeVariant?.id ?? null,
        quantity,
      );
      if (ok && !wasInCart && localCartBump === 0) {
        setLocalCartBump(1);
      }
      return ok;
    } finally {
      setSubmitting(false);
    }
  };

  const handleContactStore = () => {
    if (!product.store_id) return;
    savePendingChatCard(product.store_id, {
      kind: 'product',
      product_id: product.id,
      product_slug: product.slug,
      product_name: product.name,
      product_image: selectedImage || product.image || null,
      unit_price: displayPrice,
      store_name: product.store_name,
    });
    openMessages({ storeId: product.store_id });
  };

  const defaultAddress =
    isSignedIn && addresses.length > 0
      ? (addresses.find((a) => a.is_default) ?? addresses[0])
      : null;
  const formattedDefaultAddress = defaultAddress
    ? [
        defaultAddress.address_line_1,
        defaultAddress.address_line_2,
        defaultAddress.commune,
        defaultAddress.district,
        defaultAddress.province,
        'Cambodia',
      ]
        .filter(Boolean)
        .join(', ')
    : null;
  const [priceWhole, priceCents] = displayPrice.toFixed(2).split('.');
  const soldCount = Math.max(0, product.sold_count ?? 0);
  const addedToCartCount = Math.max(
    0,
    (product.added_to_cart_count ?? 0) + localCartBump,
  );
  const hasFreeDelivery = Boolean(
    product.has_free_delivery || product.free_shipping,
  );

  const sheetHighlights = useMemo(() => {
    const items: Array<{
      key: string;
      icon: 'fire-filled' | 'truck';
      text: string;
      toneClass: string;
    }> = [
      {
        key: 'cart',
        icon: 'fire-filled',
        text: `${addedToCartCount.toLocaleString()} Added to cart`,
        toneClass: 'text-[#ff6e20]',
      },
      {
        key: 'sold',
        icon: 'fire-filled',
        text: `${soldCount.toLocaleString()} sold`,
        toneClass: 'text-[#ff6e20]',
      },
    ];
    if (hasFreeDelivery) {
      items.push({
        key: 'delivery',
        icon: 'truck',
        text: 'Free delivery',
        toneClass: 'text-[#029500]',
      });
    }
    return items;
  }, [addedToCartCount, soldCount, hasFreeDelivery]);

  useEffect(() => {
    if (mobileSheetMode === null || sheetHighlights.length <= 1) return;
    let swapTimer = 0;
    let raf1 = 0;
    let raf2 = 0;

    const interval = window.setInterval(() => {
      setHighlightPhase('exit');
      swapTimer = window.setTimeout(() => {
        setHighlightIdx((prev) => (prev + 1) % sheetHighlights.length);
        setHighlightPhase('enter-start');
        raf1 = window.requestAnimationFrame(() => {
          raf2 = window.requestAnimationFrame(() => {
            setHighlightPhase('idle');
          });
        });
      }, 150);
    }, 2600);

    return () => {
      window.clearInterval(interval);
      if (swapTimer) window.clearTimeout(swapTimer);
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [mobileSheetMode, sheetHighlights.length]);

  const currentHighlight =
    sheetHighlights[highlightIdx % sheetHighlights.length];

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
        variant_attributes: activeVariant?.attributes ?? null,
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
    <div className="kova-container md:px-2.5 md:pt-2.5 pb-5 flex flex-col gap-4 md:gap-5">
      <div className="bg-white grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(390px,1fr)] xl:grid-cols-[minmax(0,1.55fr)_minmax(430px,1fr)] gap-y-4 md:gap-y-5 md:gap-x-2.5 items-start">
        <div className="order-1 lg:col-start-1 lg:row-start-1 flex flex-col gap-1.5 md:gap-2.5 min-w-0">
          <div className="hidden md:flex px-3 py-2.5 flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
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
              <div className="min-w-0">
                <Link
                  to={`/store/${product.store_slug}`}
                  className="text-[15px] font-bold text-black hover:text-[#ff6e20] transition-colors inline-flex items-center gap-1.5 max-w-full"
                >
                  <span className="truncate">{product.store_name}</span>
                  {product.store_verified && (
                    <VerifiedBadge size="sm" label="Official store" />
                  )}
                </Link>
                {product.reviews_count > 0 && (
                  <p className="text-[11.5px] text-[#767676] leading-tight">
                    ★ {product.rating.toFixed(1)} ({product.reviews_count}{' '}
                    {product.reviews_count === 1 ? 'review' : 'reviews'})
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {product.store_id && (
                <button
                  type="button"
                  onClick={handleContactStore}
                  title="Contact store"
                  aria-label={`Contact ${product.store_name}`}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#ffefe6] hover:bg-[#ff6e20] text-[#ff6e20] hover:text-white text-[12px] font-semibold transition-colors cursor-pointer"
                >
                  <FigmaIcon name="message-circle" className="w-4 h-4" />
                  <span>Contact</span>
                </button>
              )}
              <Link
                to={`/store/${product.store_slug}`}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-[#ececec] bg-white hover:border-[#ff6e20] text-[#111111] hover:text-[#ff6e20] text-[12px] font-semibold transition-colors"
              >
                <span>Visit store</span>
              </Link>
            </div>
          </div>

          <section
            id="pdp-section-gallery"
            className="scroll-mt-[84px] p-2.5 flex flex-col gap-3 min-w-0"
          >
            <div className="flex flex-col-reverse sm:flex-row gap-2.5 items-stretch">
              {combinedGallery.length > 1 && (
                <div
                  onMouseLeave={() => setHoveredImg(null)}
                  className="flex sm:flex-col gap-2 overflow-x-auto sm:overflow-y-auto sm:w-[74px] sm:max-h-[500px] pb-1 sm:pb-0 sm:pr-0.5 kova-thin-scrollbar snap-x sm:snap-y snap-mandatory shrink-0"
                >
                  {combinedGallery.map((img, idx) => (
                    <button
                      key={`${img}-${idx}`}
                      ref={(el) => {
                        thumbRefs.current[idx] = el;
                      }}
                      type="button"
                      onClick={() => {
                        setActiveImg(idx);
                        setManualGalleryOverride(idx);
                        setHoveredImg(null);
                        setHeroMode('photos');
                      }}
                      onMouseEnter={() => {
                        setHoveredImg(idx);
                        setHeroMode('photos');
                      }}
                      onFocus={() => setHoveredImg(idx)}
                      onBlur={() => setHoveredImg(null)}
                      className={`w-[66px] h-[66px] sm:w-[70px] sm:h-[70px] shrink-0 snap-start rounded-[12px] overflow-hidden border-2 transition-[border-color] duration-150 cursor-pointer ${
                        heroMode === 'photos' && resolvedActiveIdx === idx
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

              <div className="relative flex-1 aspect-square sm:aspect-[4/3] lg:aspect-square lg:max-h-[520px] overflow-hidden bg-[#f7f7f7] border border-[#ececec] flex items-center justify-center rounded-[14px]">
                {heroMode === 'specs' && specEntries.length > 0 ? (
                  <div className="w-full h-full bg-white p-4 sm:p-6 overflow-y-auto flex flex-col justify-between gap-4">
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[15px] font-bold text-black">
                          Key specifications
                        </h3>
                        <span className="text-[11.5px] font-semibold text-[#ff6e20]">
                          {specEntries.length} items
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {specEntries.slice(0, 8).map(([k, v]) => (
                          <div
                            key={k}
                            className="bg-[#f7f7f7] rounded-[10px] px-3 py-2.5 flex flex-col gap-0.5"
                          >
                            <span className="text-[11px] font-medium text-[#767676]">
                              {k}
                            </span>
                            <span className="text-[13px] font-semibold text-black truncate">
                              {v}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => scrollToSection('specs')}
                      className="self-start px-4 py-2 rounded-full bg-[#ffefe6] hover:bg-[#ff6e20] text-[#ff6e20] hover:text-white text-[12px] font-semibold transition-colors cursor-pointer"
                    >
                      View all specifications ↓
                    </button>
                  </div>
                ) : combinedGallery.length > 1 ? (
                  <>
                    <div
                      ref={mobileCarouselRef}
                      onScroll={handleMobileCarouselScroll}
                      className="flex sm:hidden w-full h-full overflow-x-auto snap-x snap-mandatory no-scrollbar overscroll-x-contain"
                    >
                      {combinedGallery.map((img, idx) => (
                        <div
                          key={`${img}-${idx}`}
                          className="w-full h-full shrink-0 snap-center snap-always flex items-center justify-center"
                        >
                          <img
                            src={img}
                            alt={
                              idx === 0
                                ? product.name
                                : `${product.name} (${idx + 1})`
                            }
                            draggable={false}
                            className="w-full h-full object-contain select-none"
                          />
                        </div>
                      ))}
                    </div>
                    {displayImage && (
                      <img
                        src={displayImage}
                        alt={product.name}
                        className="hidden sm:block w-full h-full object-contain sm:object-cover"
                      />
                    )}
                  </>
                ) : displayImage ? (
                  <img
                    src={displayImage}
                    alt={product.name}
                    className="w-full h-full object-contain sm:object-cover"
                  />
                ) : (
                  <FigmaIcon
                    name="package"
                    className="w-14 h-14 text-[#979797]"
                  />
                )}
                {heroMode === 'photos' && combinedGallery.length > 1 && (
                  <span className="z-10 pointer-events-none absolute bottom-2.5 right-2.5 bg-black/65 backdrop-blur-xs text-white text-[11px] font-semibold px-2.5 py-1 rounded-full tabular-nums">
                    {Math.min(displayImgIndex + 1, combinedGallery.length)} /{' '}
                    {combinedGallery.length}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 px-1">
              {specEntries.length > 0 ? (
                <div className="inline-flex items-center rounded-full border border-[#ececec] bg-[#f7f7f7] p-1 text-[12px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setHeroMode('photos')}
                    className={`px-3.5 py-1 rounded-full transition-colors cursor-pointer ${
                      heroMode === 'photos'
                        ? 'bg-white text-black shadow-xs'
                        : 'text-[#767676] hover:text-black'
                    }`}
                  >
                    Photos
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroMode('specs')}
                    className={`px-3.5 py-1 rounded-full transition-colors cursor-pointer ${
                      heroMode === 'specs'
                        ? 'bg-white text-[#ff6e20] shadow-xs'
                        : 'text-[#767676] hover:text-black'
                    }`}
                  >
                    Key specs
                  </button>
                </div>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard
                    ?.writeText(window.location.href)
                    .catch(() => {});
                  showToast('Product link copied.');
                }}
                className="text-[12.5px] text-[#767676] font-medium hover:text-[#ff6e20] transition-colors cursor-pointer"
              >
                Copy link
              </button>
            </div>
          </section>
        </div>

        <aside className="order-2 lg:col-start-2 lg:row-start-1 lg:row-span-6 lg:self-stretch min-w-0">
          <div className="flex flex-col overflow-hidden lg:sticky lg:top-[68px] lg:h-[calc(100vh-68px)] lg:max-h-[calc(100vh-68px)]">
            {/* {rightPanelScrolled && (
              <div className="hidden lg:flex flex-col gap-0.5 px-5 py-2.5 border-b border-[#ececec] bg-white/95 backdrop-blur-xs shrink-0">
                <pS className="text-[13px] font-semibold text-black truncate">
                  {product.name}
                </pS>
                <div className="flex items-baseline gap-2">
                  <span className="text-[17px] font-bold text-[#ff6e20] tabular-nums">
                    ${displayPrice.toFixed(2)}
                  </span>
                  <span className="text-[11px] font-semibold text-[#ff6e20]">
                    USD
                  </span>
                  {displayCompareAt !== null && (
                    <span className="text-[11.5px] text-[#979797] line-through tabular-nums">
                      ${displayCompareAt.toFixed(2)}
                    </span>
                  )}
                </div>
              </div>
            )} */}
            <div
              // onScroll={(e) =>
              //   setRightPanelScrolled(e.currentTarget.scrollTop > 110)
              // }
              className="flex-1 lg:overflow-y-auto kova-thin-scrollbar p-2.5 sm:p-2.5 flex flex-col gap-4"
            >
              <div className="flex flex-col gap-2 shrink-0">
                <h1 className="text-[20px] sm:text-[22px] font-bold text-black leading-[1.35]">
                  {product.name}
                </h1>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13.5px] font-normal text-[#333333]">
                  <span className="tabular-nums">
                    {soldCount.toLocaleString()} sold
                  </span>
                  <span
                    aria-hidden="true"
                    className="w-px h-3.5 bg-[#dcdcdc] shrink-0"
                  />
                  <span className="tabular-nums">
                    {addedToCartCount.toLocaleString()} Added to cart
                  </span>
                  <span
                    aria-hidden="true"
                    className="w-px h-3.5 bg-[#dcdcdc] shrink-0"
                  />
                  <button
                    type="button"
                    onClick={() => scrollToSection('reviews')}
                    className="inline-flex items-center gap-1 text-[#333333] hover:text-[#ff6e20] transition-colors cursor-pointer tabular-nums"
                  >
                    <span
                      aria-hidden="true"
                      className="text-[#ff6e20] leading-none"
                    >
                      ★
                    </span>
                    <span>
                      {product.reviews_count > 0 && product.rating > 0
                        ? product.rating.toFixed(1)
                        : '0.0'}
                    </span>
                    {product.reviews_count > 0 && (
                      <span className="text-[#767676]">
                        ({product.reviews_count.toLocaleString()})
                      </span>
                    )}
                  </button>
                </div>
              </div>

              <div className="kova-gradient kova-floor-banner px-[18px] py-3.5 flex flex-col gap-1 rounded-[14px] shrink-0">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-[30px] font-bold text-white leading-tight">
                    ${displayPrice.toFixed(2)}
                  </span>
                  <span className="text-[14px] font-bold text-white">USD</span>
                  {displayCompareAt !== null && (
                    <span className="text-[14px] text-[#ffdcc8] line-through">
                      ${displayCompareAt.toFixed(2)}
                    </span>
                  )}
                  {displayDiscountPct > 0 && (
                    <span className="bg-black text-[#ffc58b] text-[12px] font-semibold px-3 py-1 rounded-full">
                      -{displayDiscountPct}%
                    </span>
                  )}
                </div>
                <p className="text-[12.5px] font-medium text-[#fff0e6]">
                  {formatKhr(displayPrice, false, khrRate)}
                </p>
              </div>

              {(product.has_free_delivery ||
                product.free_shipping ||
                product.category_id) && (
                <div className="divide-y divide-[#f0f0f0] border-y border-[#f0f0f0] shrink-0">
                  {(product.has_free_delivery || product.free_shipping) && (
                    <div className="py-2.5 flex items-center gap-2.5">
                      <FigmaIcon
                        name="truck"
                        className="w-[18px] h-[18px] text-[#029500] shrink-0"
                      />
                      <span className="text-[13.5px] font-semibold text-black">
                        Free delivery 25 provinces across Cambodia
                      </span>
                    </div>
                  )}
                  {product.category_id && (
                    <div className="py-2.5 flex items-center gap-2.5">
                      <FigmaIcon
                        name="tag"
                        className="w-[18px] h-[18px] text-[#029500] shrink-0"
                      />
                      <span className="text-[13.5px] text-[#666666]">
                        Category:{' '}
                        <span className="font-semibold text-black">
                          {product.category_name}
                        </span>
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="hidden md:flex flex-col gap-4 shrink-0">
                {activeVariants.length > 0 &&
                  (orderedOptionGroups.length > 0 ? (
                    <div className="flex flex-col gap-4 shrink-0">
                      {orderedOptionGroups.map((group, groupIdx) => {
                        const currentVal =
                          selectedOptions[group.name] ??
                          activeVariant?.attributes?.[group.name] ??
                          '';
                        const isColorGroup = isColorAttributeName(group.name);
                        const groupHasVariantImages = activeVariants.some(
                          (v) =>
                            Boolean(v.image_url) &&
                            Boolean(v.attributes?.[group.name]),
                        );
                        const isPrimaryImageGroup =
                          groupIdx === 0 &&
                          (isColorGroup || groupHasVariantImages);

                        return (
                          <div key={group.name} className="flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[13px] font-semibold text-black">
                                {group.name}:{' '}
                                <span className="font-medium text-[#ff6e20]">
                                  {currentVal}
                                </span>
                              </p>
                              {isPrimaryImageGroup && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setColorViewMode((prev) =>
                                      prev === 'list' ? 'grid' : 'list',
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#767676] hover:text-[#ff6e20] transition-colors cursor-pointer shrink-0"
                                >
                                  {colorViewMode === 'list' ? (
                                    <>
                                      <svg
                                        viewBox="0 0 16 16"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.4"
                                        className="w-3.5 h-3.5"
                                        aria-hidden="true"
                                      >
                                        <rect
                                          x="2"
                                          y="2"
                                          width="5"
                                          height="5"
                                          rx="1"
                                        />
                                        <rect
                                          x="9"
                                          y="2"
                                          width="5"
                                          height="5"
                                          rx="1"
                                        />
                                        <rect
                                          x="2"
                                          y="9"
                                          width="5"
                                          height="5"
                                          rx="1"
                                        />
                                        <rect
                                          x="9"
                                          y="9"
                                          width="5"
                                          height="5"
                                          rx="1"
                                        />
                                      </svg>
                                      <span>Grid view</span>
                                    </>
                                  ) : (
                                    <>
                                      <svg
                                        viewBox="0 0 16 16"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.5"
                                        strokeLinecap="round"
                                        className="w-3.5 h-3.5"
                                        aria-hidden="true"
                                      >
                                        <path d="M3 4h10M3 8h10M3 12h10" />
                                      </svg>
                                      <span>List view</span>
                                    </>
                                  )}
                                </button>
                              )}
                            </div>

                            {isPrimaryImageGroup ? (
                              colorViewMode === 'grid' ? (
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                  {group.values.map((val) => {
                                    const selected =
                                      currentVal.toLowerCase() ===
                                      val.toLowerCase();
                                    const matchingVariants =
                                      activeVariants.filter(
                                        (v) =>
                                          v.attributes?.[
                                            group.name
                                          ]?.toLowerCase() ===
                                          val.toLowerCase(),
                                      );
                                    const exactComboMatch = activeVariants.find(
                                      (v) =>
                                        optionGroups.every((og) => {
                                          const targetVal =
                                            og.name === group.name
                                              ? val
                                              : selectedOptions[og.name];
                                          return (
                                            !targetVal ||
                                            v.attributes?.[
                                              og.name
                                            ]?.toLowerCase() ===
                                              targetVal.toLowerCase()
                                          );
                                        }),
                                    );
                                    const hasAnyStock =
                                      exactComboMatch !== undefined
                                        ? exactComboMatch.stock_quantity > 0
                                        : matchingVariants.some(
                                            (v) => v.stock_quantity > 0,
                                          );
                                    const thumbUrl =
                                      matchingVariants.find((v) =>
                                        Boolean(v.image_url),
                                      )?.image_url ?? null;
                                    const hex = isColorGroup
                                      ? getColorSwatchHex(val)
                                      : null;

                                    return (
                                      <button
                                        key={val}
                                        type="button"
                                        onClick={() =>
                                          handleSelectOptionValue(
                                            group.name,
                                            val,
                                          )
                                        }
                                        className={`rounded-[12px] overflow-hidden border font-medium flex flex-col text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#ff6e20] cursor-pointer ${
                                          selected
                                            ? 'border-[#ff6e20] bg-[#ff6e20] text-white'
                                            : hasAnyStock
                                              ? 'border-[#e5e5e5] bg-white text-[#111111] hover:border-[#ff6e20]/60'
                                              : 'border-dashed border-[#dcdcdc] bg-[#f7f7f7] text-[#979797] opacity-75'
                                        }`}
                                      >
                                        <div className="aspect-square w-full bg-[#f7f7f7] overflow-hidden flex items-center justify-center">
                                          {thumbUrl ? (
                                            <img
                                              src={thumbUrl}
                                              alt={val}
                                              className="w-full h-full object-cover"
                                            />
                                          ) : hex ? (
                                            <span
                                              className="w-10 h-10 rounded-full border border-black/15"
                                              style={{ backgroundColor: hex }}
                                            />
                                          ) : (
                                            <FigmaIcon
                                              name="image"
                                              className="w-6 h-6 text-[#979797]"
                                            />
                                          )}
                                        </div>
                                        <span
                                          className={`px-2 py-1.5 text-[12px] truncate w-full ${
                                            !hasAnyStock ? 'line-through' : ''
                                          }`}
                                        >
                                          {val}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="flex flex-wrap gap-2">
                                  {group.values.map((val) => {
                                    const selected =
                                      currentVal.toLowerCase() ===
                                      val.toLowerCase();
                                    const matchingVariants =
                                      activeVariants.filter(
                                        (v) =>
                                          v.attributes?.[
                                            group.name
                                          ]?.toLowerCase() ===
                                          val.toLowerCase(),
                                      );
                                    const exactComboMatch = activeVariants.find(
                                      (v) =>
                                        optionGroups.every((og) => {
                                          const targetVal =
                                            og.name === group.name
                                              ? val
                                              : selectedOptions[og.name];
                                          return (
                                            !targetVal ||
                                            v.attributes?.[
                                              og.name
                                            ]?.toLowerCase() ===
                                              targetVal.toLowerCase()
                                          );
                                        }),
                                    );
                                    const hasAnyStock =
                                      exactComboMatch !== undefined
                                        ? exactComboMatch.stock_quantity > 0
                                        : matchingVariants.some(
                                            (v) => v.stock_quantity > 0,
                                          );
                                    const thumbUrl =
                                      matchingVariants.find((v) =>
                                        Boolean(v.image_url),
                                      )?.image_url ?? null;
                                    const hex = isColorGroup
                                      ? getColorSwatchHex(val)
                                      : null;

                                    return (
                                      <button
                                        key={val}
                                        type="button"
                                        onClick={() =>
                                          handleSelectOptionValue(
                                            group.name,
                                            val,
                                          )
                                        }
                                        className={`inline-flex items-center gap-2.5 p-1 pr-3.5 rounded-[12px] border text-[13px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#ff6e20] cursor-pointer ${
                                          selected
                                            ? 'border-[#ff6e20] bg-[#ff6e20] text-white'
                                            : hasAnyStock
                                              ? 'border-[#e5e5e5] bg-white text-[#111111] hover:border-[#ff6e20]/60'
                                              : 'border-dashed border-[#dcdcdc] bg-[#f7f7f7] text-[#979797] line-through hover:border-[#ff6e20]/50'
                                        }`}
                                      >
                                        {thumbUrl ? (
                                          <img
                                            src={thumbUrl}
                                            alt=""
                                            className="w-9 h-9 rounded-[8px] object-cover bg-[#f7f7f7] shrink-0"
                                          />
                                        ) : hex ? (
                                          <span className="w-8 h-8 rounded-[8px] border border-black/15 shrink-0 flex items-center justify-center bg-[#fafafa]">
                                            <span
                                              className="w-4 h-4 rounded-full border border-black/15"
                                              style={{ backgroundColor: hex }}
                                            />
                                          </span>
                                        ) : null}
                                        <span className="text-left leading-snug">
                                          {val}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )
                            ) : (
                              <div className="flex flex-wrap gap-2">
                                {group.values.map((val) => {
                                  const selected =
                                    currentVal.toLowerCase() ===
                                    val.toLowerCase();
                                  const matchingVariants =
                                    activeVariants.filter(
                                      (v) =>
                                        v.attributes?.[
                                          group.name
                                        ]?.toLowerCase() === val.toLowerCase(),
                                    );
                                  const exactComboMatch = activeVariants.find(
                                    (v) =>
                                      optionGroups.every((og) => {
                                        const targetVal =
                                          og.name === group.name
                                            ? val
                                            : selectedOptions[og.name];
                                        return (
                                          !targetVal ||
                                          v.attributes?.[
                                            og.name
                                          ]?.toLowerCase() ===
                                            targetVal.toLowerCase()
                                        );
                                      }),
                                  );
                                  const hasAnyStock =
                                    exactComboMatch !== undefined
                                      ? exactComboMatch.stock_quantity > 0
                                      : matchingVariants.some(
                                          (v) => v.stock_quantity > 0,
                                        );

                                  return (
                                    <button
                                      key={val}
                                      type="button"
                                      onClick={() =>
                                        handleSelectOptionValue(group.name, val)
                                      }
                                      className={`min-w-[54px] h-[38px] px-3.5 rounded-[10px] text-[13px] font-medium border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#ff6e20] cursor-pointer ${
                                        selected
                                          ? 'border-[#ff6e20] bg-[#ff6e20] text-white'
                                          : hasAnyStock
                                            ? 'border-[#e5e5e5] bg-white text-[#111111] hover:border-[#ff6e20]/60'
                                            : 'border-dashed border-[#dcdcdc] bg-[#f7f7f7] text-[#979797] line-through hover:border-[#ff6e20]/50'
                                      }`}
                                    >
                                      {val}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 shrink-0">
                      <p className="text-[13px] font-semibold text-black">
                        Option:{' '}
                        <span className="font-medium text-[#ff6e20]">
                          {activeVariant?.name}
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {activeVariants.map((variant) => {
                          const selected = variant.id === activeVariant?.id;
                          return (
                            <button
                              key={variant.id}
                              type="button"
                              onClick={() => {
                                setSelectedVariantId(variant.id);
                                setManualGalleryOverride(null);
                                setQuantity((q) =>
                                  Math.max(
                                    1,
                                    Math.min(
                                      q,
                                      Math.max(1, variant.stock_quantity),
                                    ),
                                  ),
                                );
                              }}
                              className={`px-3.5 py-2 rounded-[10px] text-[12.5px] font-medium border transition-colors cursor-pointer ${
                                selected
                                  ? 'border-[#ff6e20] bg-[#ff6e20] text-white'
                                  : 'bg-white border-[#e5e5e5] text-black hover:border-[#ff6e20]/60'
                              }`}
                            >
                              {variant.name} · ${variant.price.toFixed(2)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                <div className="flex flex-wrap items-center gap-3.5 pt-1 shrink-0">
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
                    <span className="w-5 text-center tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      disabled={
                        quantity >= Math.max(1, maxStock) || maxStock <= 0
                      }
                      onClick={() =>
                        setQuantity((q) =>
                          Math.min(Math.max(1, maxStock), q + 1),
                        )
                      }
                      className="w-5 text-center hover:text-[#ff6e20] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:text-black cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                  {maxStock <= 0 && (
                    <span className="text-[12.5px] font-semibold text-[#e5322d]">
                      Out of stock
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="hidden md:block sticky bottom-0 z-10 px-3.5 pb-3.5 pt-2 bg-gradient-to-t from-white via-white/95 to-transparent shrink-0">
              <div className="bg-white border border-[#ececec] rounded-full p-1.5 pr-3 flex items-center gap-2">
                <div className="flex-1 flex items-stretch h-[46px] rounded-full overflow-hidden">
                  <button
                    type="button"
                    disabled={submitting || maxStock <= 0}
                    onClick={() => void handleAddToCart()}
                    aria-label="Add to cart"
                    title="Add to cart"
                    className="bg-[#ffad00] hover:bg-[#f29f00] disabled:opacity-50 text-white px-5 flex items-center justify-center gap-1.5 font-bold text-[13.5px] transition-colors cursor-pointer shrink-0"
                  >
                    <FigmaIcon name="shopping-cart" className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    disabled={submitting || maxStock <= 0}
                    onClick={handleBuyNow}
                    className="flex-1 kova-gradient hover:opacity-95 disabled:opacity-50 text-white font-bold text-[14.5px] px-4 flex items-center justify-center transition-opacity cursor-pointer truncate"
                  >
                    Buy now · ${(displayPrice * quantity).toFixed(2)}
                  </button>
                </div>

                <LikeHeartButton
                  liked={isSaved}
                  suppressBurst={!isSignedIn}
                  onClick={() => void toggleWishlist(product.id, product)}
                  ariaLabel={
                    isSaved ? 'Remove from favorites' : 'Add to favorites'
                  }
                  iconClassName="w-5 h-5"
                  className={`relative shrink-0 flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-full hover:bg-[#fff8f4] transition-colors cursor-pointer ${
                    isSaved
                      ? 'text-[#ff6e20]'
                      : 'text-[#555555] hover:text-[#ff6e20]'
                  }`}
                >
                  <span className="text-[10.5px] font-semibold leading-none">
                    {isSaved ? 'Saved' : 'Favorite'}
                  </span>
                </LikeHeartButton>
              </div>
            </div>
          </div>
        </aside>

        {hasDescription && (
          <section
            id="pdp-section-description"
            className="order-3 lg:col-start-1 scroll-mt-[84px] mx-2.5 sm:mx-5 py-3 flex flex-col gap-2.5 min-w-0"
          >
            <h2 className="text-[18px] font-bold text-black">
              Product description
            </h2>
            <p className="text-[13.5px] text-[#555555] leading-[1.65] whitespace-pre-line">
              {product.description!.trim()}
            </p>
          </section>
        )}

        {specEntries.length > 0 && (
          <section
            id="pdp-section-specs"
            className="order-4 lg:col-start-1 scroll-mt-[84px] mx-2.5 sm:mx-5 py-3 flex flex-col gap-3.5 min-w-0"
          >
            <h2 className="text-[18px] font-bold text-black">
              Key specifications
            </h2>

            <div className="overflow-hidden border border-[#ececec] rounded-[14px]">
              <table className="w-full border-collapse text-left">
                <tbody className="divide-y divide-[#ececec]">
                  {specEntries.map(([k, v]) => (
                    <tr key={k}>
                      <th
                        scope="row"
                        className="w-[36%] sm:w-[30%] bg-white px-4 py-3 text-[13px] font-semibold text-[#1f1f24] border-r border-[#ececec] align-top"
                      >
                        {k}
                      </th>
                      <td className="bg-white px-4 py-3 text-[13.5px] font-medium text-black align-top break-words">
                        {v}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section
          id="pdp-section-reviews"
          className="order-5 lg:col-start-1 scroll-mt-[84px] mx-2.5 sm:mx-5 py-3 flex flex-col gap-3.5 min-w-0"
        >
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
                            <VerifiedBadge
                              size="xs"
                              label="Verified purchase"
                            />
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

        {product.support_media && product.support_media.length > 0 && (
          <section
            id="pdp-section-support-media"
            className="order-6 lg:col-start-1 scroll-mt-[84px] mx-1.5 sm:mx-5 py-3 min-w-0"
          >
            <div className="w-full overflow-hidden rounded-[14px] flex flex-col bg-[#f7f7f7]">
              {product.support_media.map((url, idx) => (
                <img
                  key={`${url}-${idx}`}
                  src={url}
                  alt={`${product.name} detail ${idx + 1}`}
                  loading="lazy"
                  className="block w-full h-auto"
                />
              ))}
            </div>
          </section>
        )}
      </div>

      {related.length > 0 && (
        <section
          id="pdp-section-related"
          className="scroll-mt-[84px] mx-2.5 pt-2 flex flex-col gap-1.5 md:gap-2.5 min-w-0"
        >
          <h2 className="text-[18px] font-bold text-black">Related products</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-1.5 md:gap-2.5">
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

      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#ececec] pb-[env(safe-area-inset-bottom)] select-none">
        <div className="px-2.5 py-2 flex items-center gap-2">
          <div className="flex items-center shrink-0">
            <Link
              to={`/store/${product.store_slug}`}
              className="w-[46px] flex flex-col items-center justify-center gap-0.5 text-[#555555]"
            >
              <Store
                className="w-[21px] h-[21px] text-[#111111]"
                strokeWidth={1.6}
              />
              <span className="text-[10.5px] font-medium leading-tight">
                Store
              </span>
            </Link>
            <button
              type="button"
              onClick={handleContactStore}
              disabled={!product.store_id}
              className="w-[46px] flex flex-col items-center justify-center gap-0.5 text-[#555555] cursor-pointer disabled:opacity-45"
            >
              <FigmaIcon
                name="message-circle"
                className="w-[21px] h-[21px] text-[#111111]"
              />
              <span className="text-[10.5px] font-medium leading-tight">
                Chat
              </span>
            </button>
            <button
              type="button"
              onClick={() => void toggleWishlist(product.id, product)}
              aria-pressed={isSaved}
              className="w-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer"
            >
              <FigmaIcon
                name={isSaved ? 'star-filled' : 'star'}
                className={`w-[21px] h-[21px] ${
                  isSaved ? 'text-[#ff6e20]' : 'text-[#111111]'
                }`}
              />
              <span
                className={`text-[10.5px] leading-tight ${
                  isSaved
                    ? 'font-semibold text-[#ff6e20]'
                    : 'font-medium text-[#555555]'
                }`}
              >
                Wishlist
              </span>
            </button>
          </div>

          <div className="flex-1 flex items-stretch h-[44px] rounded-[12px] overflow-hidden min-w-0">
            <button
              type="button"
              disabled={maxStock <= 0}
              onClick={() => openMobileSheet('cart')}
              className="flex-1 bg-[#111111] active:bg-[#222222] disabled:opacity-50 text-white font-semibold text-[14px] flex items-center justify-center cursor-pointer"
            >
              Add to cart
            </button>
            <button
              type="button"
              disabled={maxStock <= 0}
              onClick={() => openMobileSheet('buy_now')}
              className="flex-1 bg-[#ff6e20] active:bg-[#e55a10] disabled:opacity-50 text-white font-semibold text-[14px] flex items-center justify-center cursor-pointer"
            >
              Buy now
            </button>
          </div>
        </div>
      </div>

      {mobileSheet.shouldRender &&
        activeSheetMode &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={`md:hidden fixed inset-0 z-[70] flex items-end overflow-hidden ${
              mobileSheetMode === null ? 'pointer-events-none' : ''
            }`}
          >
            <div
              role="presentation"
              onClick={() => setMobileSheetMode(null)}
              className={`t-panel-backdrop fixed inset-0 bg-black/50 touch-none ${
                mobileSheet.isOpen ? 'is-open' : ''
              }`}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={
                activeSheetMode === 'buy_now' ? 'Buy now' : 'Add to cart'
              }
              data-open={mobileSheet.isOpen ? 'true' : 'false'}
              style={{ '--panel-translate-y': '120px' } as CSSProperties}
              className="t-panel-slide relative z-10 w-full max-h-[85dvh] bg-white rounded-t-[20px] flex flex-col overflow-hidden shadow-[0_-12px_40px_rgba(0,0,0,0.18)]"
            >
              <div className="relative px-4 pt-3 pb-2 flex items-center justify-center shrink-0">
                <span
                  className={`t-text-swap ${
                    highlightPhase === 'exit'
                      ? 'is-exit'
                      : highlightPhase === 'enter-start'
                        ? 'is-enter-start'
                        : ''
                  }`}
                >
                  <span
                    className={`inline-flex items-center justify-center gap-1.5 text-[13px] font-medium leading-none ${currentHighlight.toneClass}`}
                  >
                    <FigmaIcon
                      name={currentHighlight.icon}
                      className="w-4 h-4 shrink-0"
                    />
                    <span>{currentHighlight.text}</span>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setMobileSheetMode(null)}
                  aria-label="Close"
                  className="absolute right-3 top-2.5 w-8 h-8 rounded-full text-[#333333] hover:bg-[#f4f4f4] flex items-center justify-center cursor-pointer"
                >
                  <FigmaIcon name="x" className="w-[18px] h-[18px]" />
                </button>
              </div>

              <div className="px-4 pt-1 pb-3.5 flex items-center gap-3.5 shrink-0">
                <div className="w-[84px] h-[84px] rounded-[12px] bg-[#f7f7f7] border border-[#f0f0f0] overflow-hidden shrink-0 flex items-center justify-center">
                  {selectedImage || product.image ? (
                    <img
                      src={selectedImage || product.image || undefined}
                      alt={product.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <FigmaIcon
                      name="package"
                      className="w-8 h-8 text-[#979797]"
                    />
                  )}
                </div>

                <div className="flex-1 min-w-0 flex flex-col gap-2.5">
                  <div className="flex items-baseline flex-wrap gap-2">
                    <span className="text-[#ff6e20] tabular-nums leading-none">
                      <span className="text-[15px] font-bold">$</span>
                      <span className="text-[24px] font-bold">
                        {priceWhole}
                      </span>
                      <span className="text-[15px] font-bold">
                        .{priceCents}
                      </span>
                    </span>
                    {displayDiscountPct > 0 && (
                      <span className="bg-[#ff6e20] text-white text-[11px] font-bold px-1.5 py-0.5 rounded-[5px] self-center leading-tight">
                        -{displayDiscountPct}%
                      </span>
                    )}
                    {displayCompareAt !== null && (
                      <span className="text-[12px] text-[#979797] line-through tabular-nums">
                        ${displayCompareAt.toFixed(2)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        disabled={quantity <= 1 || maxStock <= 0}
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="w-8 h-8 rounded-[8px] bg-[#f4f4f4] text-[#111111] font-semibold text-[16px] flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        −
                      </button>
                      <span className="min-w-[20px] text-center text-[15px] font-bold text-[#111111] tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={
                          quantity >= Math.max(1, maxStock) || maxStock <= 0
                        }
                        onClick={() =>
                          setQuantity((q) =>
                            Math.min(Math.max(1, maxStock), q + 1),
                          )
                        }
                        className="w-8 h-8 rounded-[8px] bg-[#f4f4f4] text-[#111111] font-semibold text-[16px] flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                    <span
                      className={`text-[13px] ${
                        maxStock > 0
                          ? 'text-[#8e8e93]'
                          : 'font-semibold text-[#ff3a30]'
                      }`}
                    >
                      {maxStock > 0 ? 'In stock' : 'Out of stock'}
                    </span>
                  </div>
                </div>
              </div>

              <Link
                to={isSignedIn ? '/account/addresses' : '/login'}
                onClick={() => setMobileSheetMode(null)}
                className={`px-4 py-3 border-t border-[#f0f0f0] ${
                  activeVariants.length > 0
                    ? 'border-b-[8px] border-b-[#f5f5f5]'
                    : ''
                } flex items-center gap-2.5 shrink-0`}
              >
                <FigmaIcon
                  name="map-pin"
                  className="w-[18px] h-[18px] text-[#111111] shrink-0 self-start mt-0.5"
                />
                <div className="flex-1 min-w-0">
                  {defaultAddress && formattedDefaultAddress ? (
                    <>
                      <p className="text-[14px] font-bold text-[#111111] leading-snug line-clamp-2">
                        {formattedDefaultAddress}
                      </p>
                      <p className="text-[13px] text-[#8e8e93] mt-0.5 truncate">
                        {defaultAddress.full_name}
                        {defaultAddress.phone ? ` ${defaultAddress.phone}` : ''}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-[14px] font-bold text-[#111111] leading-snug">
                        {isSignedIn
                          ? 'Add a delivery address'
                          : 'Delivery across Cambodia'}
                      </p>
                      <p className="text-[13px] text-[#8e8e93] mt-0.5 truncate">
                        {isSignedIn
                          ? 'Tap to manage your saved addresses'
                          : 'Sign in to select a saved address'}
                      </p>
                    </>
                  )}
                </div>
                <FigmaIcon
                  name="chevron-right"
                  className="w-4 h-4 text-[#a1a1aa] shrink-0"
                />
              </Link>

              {activeVariants.length > 0 && (
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 flex flex-col gap-5">
                  {orderedOptionGroups.length > 0 ? (
                    orderedOptionGroups.map((group, groupIdx) => {
                      const currentVal =
                        selectedOptions[group.name] ??
                        activeVariant?.attributes?.[group.name] ??
                        '';
                      const isColorGroup = isColorAttributeName(group.name);
                      const groupHasVariantImages = activeVariants.some(
                        (v) =>
                          Boolean(v.image_url) &&
                          Boolean(v.attributes?.[group.name]),
                      );
                      const isPrimaryImageGroup =
                        groupIdx === 0 &&
                        (isColorGroup || groupHasVariantImages);

                      return (
                        <div key={group.name} className="flex flex-col gap-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[15px] font-bold text-[#111111]">
                              {group.name}
                              {isPrimaryImageGroup
                                ? ` (${group.values.length})`
                                : ''}
                            </p>
                            {isPrimaryImageGroup && (
                              <button
                                type="button"
                                onClick={() =>
                                  setColorViewMode((prev) =>
                                    prev === 'list' ? 'grid' : 'list',
                                  )
                                }
                                aria-label={
                                  colorViewMode === 'list'
                                    ? 'Switch to grid view'
                                    : 'Switch to list view'
                                }
                                className="w-7 h-7 rounded-[8px] flex items-center justify-center text-[#555555] hover:bg-[#f4f4f4] cursor-pointer"
                              >
                                <FigmaIcon
                                  name={
                                    colorViewMode === 'list' ? 'grid' : 'list'
                                  }
                                  className="w-4 h-4"
                                />
                              </button>
                            )}
                          </div>

                          {isPrimaryImageGroup ? (
                            colorViewMode === 'grid' ? (
                              <div className="grid grid-cols-3 gap-2">
                                {group.values.map((val) => {
                                  const selected =
                                    currentVal.toLowerCase() ===
                                    val.toLowerCase();
                                  const matchingVariants =
                                    activeVariants.filter(
                                      (v) =>
                                        v.attributes?.[
                                          group.name
                                        ]?.toLowerCase() === val.toLowerCase(),
                                    );
                                  const exactComboMatch = activeVariants.find(
                                    (v) =>
                                      optionGroups.every((og) => {
                                        const targetVal =
                                          og.name === group.name
                                            ? val
                                            : selectedOptions[og.name];
                                        return (
                                          !targetVal ||
                                          v.attributes?.[
                                            og.name
                                          ]?.toLowerCase() ===
                                            targetVal.toLowerCase()
                                        );
                                      }),
                                  );
                                  const hasAnyStock =
                                    exactComboMatch !== undefined
                                      ? exactComboMatch.stock_quantity > 0
                                      : matchingVariants.some(
                                          (v) => v.stock_quantity > 0,
                                        );
                                  const thumbUrl =
                                    matchingVariants.find((v) =>
                                      Boolean(v.image_url),
                                    )?.image_url ?? null;
                                  const hex = isColorGroup
                                    ? getColorSwatchHex(val)
                                    : null;

                                  return (
                                    <button
                                      key={val}
                                      type="button"
                                      onClick={() =>
                                        handleSelectOptionValue(group.name, val)
                                      }
                                      className={`relative rounded-[8px] overflow-hidden flex flex-col text-left cursor-pointer ${
                                        selected
                                          ? 'bg-[#ff6e20] text-white'
                                          : 'bg-[#f4f4f4] text-[#111111]'
                                      } ${!hasAnyStock && !selected ? 'opacity-70' : ''}`}
                                    >
                                      {!hasAnyStock && (
                                        <span className="absolute top-1 right-1 z-10 bg-[#9e9e9e] text-white text-[9.5px] font-semibold px-1.5 py-[1px] rounded-[4px] leading-tight">
                                          Sold Out
                                        </span>
                                      )}
                                      <div className="aspect-square w-full bg-[#f7f7f7] overflow-hidden flex items-center justify-center">
                                        {thumbUrl ? (
                                          <img
                                            src={thumbUrl}
                                            alt={val}
                                            className="w-full h-full object-cover"
                                          />
                                        ) : hex ? (
                                          <span
                                            className="w-9 h-9 rounded-full border border-black/15"
                                            style={{ backgroundColor: hex }}
                                          />
                                        ) : (
                                          <FigmaIcon
                                            name="image"
                                            className="w-6 h-6 text-[#979797]"
                                          />
                                        )}
                                      </div>
                                      <span
                                        className={`px-2 py-1.5 text-[12px] font-medium truncate w-full ${
                                          !hasAnyStock && !selected
                                            ? 'text-[#8e8e93]'
                                            : ''
                                        }`}
                                      >
                                        {val}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="flex flex-wrap gap-2">
                                {group.values.map((val) => {
                                  const selected =
                                    currentVal.toLowerCase() ===
                                    val.toLowerCase();
                                  const matchingVariants =
                                    activeVariants.filter(
                                      (v) =>
                                        v.attributes?.[
                                          group.name
                                        ]?.toLowerCase() === val.toLowerCase(),
                                    );
                                  const exactComboMatch = activeVariants.find(
                                    (v) =>
                                      optionGroups.every((og) => {
                                        const targetVal =
                                          og.name === group.name
                                            ? val
                                            : selectedOptions[og.name];
                                        return (
                                          !targetVal ||
                                          v.attributes?.[
                                            og.name
                                          ]?.toLowerCase() ===
                                            targetVal.toLowerCase()
                                        );
                                      }),
                                  );
                                  const hasAnyStock =
                                    exactComboMatch !== undefined
                                      ? exactComboMatch.stock_quantity > 0
                                      : matchingVariants.some(
                                          (v) => v.stock_quantity > 0,
                                        );
                                  const thumbUrl =
                                    matchingVariants.find((v) =>
                                      Boolean(v.image_url),
                                    )?.image_url ?? null;
                                  const hex = isColorGroup
                                    ? getColorSwatchHex(val)
                                    : null;

                                  return (
                                    <button
                                      key={val}
                                      type="button"
                                      onClick={() =>
                                        handleSelectOptionValue(group.name, val)
                                      }
                                      className={`relative rounded-[8px] overflow-hidden inline-flex items-center gap-2 p-1 pr-3 text-[13.5px] font-medium cursor-pointer ${
                                        selected
                                          ? 'bg-[#ff6e20] text-white'
                                          : hasAnyStock
                                            ? 'bg-[#f4f4f4] text-[#111111]'
                                            : 'bg-[#f4f4f4] text-[#8e8e93] opacity-80'
                                      }`}
                                    >
                                      {thumbUrl ? (
                                        <img
                                          src={thumbUrl}
                                          alt=""
                                          className="w-7 h-7 rounded-[6px] object-cover bg-white shrink-0"
                                        />
                                      ) : hex ? (
                                        <span className="w-7 h-7 rounded-[6px] bg-white border border-black/10 shrink-0 flex items-center justify-center">
                                          <span
                                            className="w-4 h-4 rounded-full border border-black/15"
                                            style={{ backgroundColor: hex }}
                                          />
                                        </span>
                                      ) : null}
                                      <span className="leading-snug">
                                        {val}
                                      </span>
                                      {!hasAnyStock && (
                                        <span className="text-[10px] font-semibold bg-[#9e9e9e] text-white px-1.5 py-[1px] rounded-[4px] leading-tight">
                                          Sold Out
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            )
                          ) : (
                            <div className="grid grid-cols-4 gap-2.5">
                              {group.values.map((val) => {
                                const selected =
                                  currentVal.toLowerCase() ===
                                  val.toLowerCase();
                                const matchingVariants = activeVariants.filter(
                                  (v) =>
                                    v.attributes?.[
                                      group.name
                                    ]?.toLowerCase() === val.toLowerCase(),
                                );
                                const exactComboMatch = activeVariants.find(
                                  (v) =>
                                    optionGroups.every((og) => {
                                      const targetVal =
                                        og.name === group.name
                                          ? val
                                          : selectedOptions[og.name];
                                      return (
                                        !targetVal ||
                                        v.attributes?.[
                                          og.name
                                        ]?.toLowerCase() ===
                                          targetVal.toLowerCase()
                                      );
                                    }),
                                );
                                const hasAnyStock =
                                  exactComboMatch !== undefined
                                    ? exactComboMatch.stock_quantity > 0
                                    : matchingVariants.some(
                                        (v) => v.stock_quantity > 0,
                                      );

                                return (
                                  <button
                                    key={val}
                                    type="button"
                                    onClick={() =>
                                      handleSelectOptionValue(group.name, val)
                                    }
                                    className={`relative h-[38px] px-2 rounded-[8px] text-[13.5px] flex items-center justify-center cursor-pointer ${
                                      selected
                                        ? 'bg-[#ff6e20] text-white font-semibold'
                                        : hasAnyStock
                                          ? 'bg-[#f4f4f4] text-[#111111] font-medium'
                                          : 'bg-[#f4f4f4] text-[#8e8e93] font-medium'
                                    }`}
                                  >
                                    {!hasAnyStock && (
                                      <span className="absolute -top-1.5 right-0 bg-[#9e9e9e] text-white text-[9.5px] font-semibold px-1.5 py-[1px] rounded-[4px] leading-tight">
                                        Sold Out
                                      </span>
                                    )}
                                    <span className="truncate">{val}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      <p className="text-[15px] font-bold text-[#111111]">
                        Option
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {activeVariants.map((variant) => {
                          const selected = variant.id === activeVariant?.id;
                          const inStock = variant.stock_quantity > 0;
                          return (
                            <button
                              key={variant.id}
                              type="button"
                              onClick={() => {
                                setSelectedVariantId(variant.id);
                                setManualGalleryOverride(null);
                                setQuantity((q) =>
                                  Math.max(
                                    1,
                                    Math.min(
                                      q,
                                      Math.max(1, variant.stock_quantity),
                                    ),
                                  ),
                                );
                              }}
                              className={`relative h-[38px] px-3.5 rounded-[8px] text-[13.5px] flex items-center justify-center cursor-pointer ${
                                selected
                                  ? 'bg-[#ff6e20] text-white font-semibold'
                                  : inStock
                                    ? 'bg-[#f4f4f4] text-[#111111] font-medium'
                                    : 'bg-[#f4f4f4] text-[#8e8e93] font-medium'
                              }`}
                            >
                              {!inStock && (
                                <span className="absolute -top-1.5 right-0 bg-[#9e9e9e] text-white text-[9.5px] font-semibold px-1.5 py-[1px] rounded-[4px] leading-tight">
                                  Sold Out
                                </span>
                              )}
                              <span>
                                {variant.name} · ${variant.price.toFixed(2)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="px-4 pt-3 pb-[calc(14px+env(safe-area-inset-bottom))] bg-white border-t border-[#f0f0f0] shrink-0">
                <button
                  type="button"
                  disabled={submitting || maxStock <= 0}
                  onClick={async () => {
                    if (activeSheetMode === 'buy_now') {
                      handleBuyNow();
                      setMobileSheetMode(null);
                    } else {
                      const ok = await handleAddToCart();
                      if (ok) setMobileSheetMode(null);
                    }
                  }}
                  className={`h-[48px] w-full rounded-full font-bold text-[15px] text-white flex items-center justify-center cursor-pointer disabled:opacity-50 ${
                    activeSheetMode === 'buy_now'
                      ? 'bg-[#ff6e20]'
                      : 'bg-[#111111]'
                  }`}
                >
                  {activeSheetMode === 'buy_now' ? 'Buy now' : 'Add to cart'}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
