import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, RotateCw } from 'lucide-react';
import { FigmaIcon } from '../../components/FigmaIcon';
import { useStore } from '../../context/StoreContext';
import { ProductCard } from '../../components/ProductCard';
import {
  HomeCategoryListSkeleton,
  HomeUserHubSkeleton,
  ProductGridSkeleton,
  Skeleton,
  SkeletonImage,
} from '../../components/Skeleton';
import {
  GUESS_YOU_LIKE_ICON,
  getCategoryIcon,
  getCategoryLineIcon,
} from '../../utils/categoryIcons';
import {
  buildImageSrcSet,
  optimizeImageUrl,
} from '../../utils/imageOptimization';
import type { Category, Product } from '../../types/marketplace';

function collectCategoryIdsAndSlugs(
  cat: Category,
  slugs: Set<string>,
  ids: Set<number>,
): void {
  slugs.add(cat.slug);
  ids.add(cat.id);
  if (cat.children && cat.children.length > 0) {
    for (const child of cat.children) {
      collectCategoryIdsAndSlugs(child, slugs, ids);
    }
  }
}

function findCategoryBySlug(
  cats: Category[],
  slug: string,
): Category | undefined {
  for (const cat of cats) {
    if (cat.slug === slug) return cat;
    if (cat.children && cat.children.length > 0) {
      const found = findCategoryBySlug(cat.children, slug);
      if (found) return found;
    }
  }
  return undefined;
}

function matchesSelectedCategory(
  product: Product,
  selectedCategorySlug: string,
  categories: Category[],
): boolean {
  if (!selectedCategorySlug) return true;
  const matchedCat = findCategoryBySlug(categories, selectedCategorySlug);
  const slugs = new Set<string>([selectedCategorySlug]);
  const ids = new Set<number>();
  if (matchedCat) {
    collectCategoryIdsAndSlugs(matchedCat, slugs, ids);
  }
  if (product.category_slug && slugs.has(product.category_slug)) return true;
  if (product.category_id !== null && ids.has(product.category_id)) return true;
  if (
    matchedCat &&
    product.category_name &&
    product.category_name.trim().toLowerCase() ===
      matchedCat.name.trim().toLowerCase()
  ) {
    return true;
  }
  return false;
}

export function HomePage() {
  const {
    bootstrapping,
    isSignedIn,
    user,
    categories,
    products,
    promotions,
    orders,
    followedStoreIds,
    wishlistIds,
    recentlyViewedIds,
    privacyPrefs,
    refreshCatalog,
  } = useStore();
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('');
  const [visibleCount, setVisibleCount] = useState(20);
  const categoryScrollRef = useRef<HTMLDivElement>(null);
  const categoryBarWrapperRef = useRef<HTMLDivElement>(null);
  const heroSectionRef = useRef<HTMLElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [refreshingFeed, setRefreshingFeed] = useState(false);

  const syncCategoryScroll = useCallback(() => {
    const el = categoryScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = categoryScrollRef.current;
    syncCategoryScroll();
    const rafId = requestAnimationFrame(syncCategoryScroll);
    if (el) {
      el.addEventListener('scroll', syncCategoryScroll, { passive: true });
    }
    window.addEventListener('resize', syncCategoryScroll);
    return () => {
      cancelAnimationFrame(rafId);
      if (el) {
        el.removeEventListener('scroll', syncCategoryScroll);
      }
      window.removeEventListener('resize', syncCategoryScroll);
    };
  }, [syncCategoryScroll, categories.length, bootstrapping]);

  const scrollCategories = useCallback((direction: 'left' | 'right') => {
    const el = categoryScrollRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction === 'left' ? -340 : 340,
      behavior: 'smooth',
    });
  }, []);

  const handleRefreshFeed = useCallback(async () => {
    if (refreshingFeed) return;
    setRefreshingFeed(true);
    setVisibleCount(20);
    try {
      await Promise.all([
        refreshCatalog(),
        new Promise((resolve) => setTimeout(resolve, 350)),
      ]);
    } finally {
      setRefreshingFeed(false);
    }
  }, [refreshingFeed, refreshCatalog]);

  const scrollToCategoryBar = useCallback(() => {
    const heroEl = heroSectionRef.current;
    if (!heroEl) return;
    const isMd = window.innerWidth >= 768;
    const headerHeight =
      document
        .querySelector<HTMLElement>('header[data-kova-header="true"]')
        ?.getBoundingClientRect().height ?? (isMd ? 57 : 53);
    const gapPx = isMd ? 10 : 6;
    const heroBottom = heroEl.getBoundingClientRect().bottom + window.scrollY;
    const stickyBarHeight = isMd
      ? 0
      : (categoryBarWrapperRef.current?.getBoundingClientRect().height ?? 52);
    const targetTop = Math.max(
      0,
      Math.round(heroBottom + gapPx - headerHeight - stickyBarHeight),
    );
    window.scrollTo({
      top: targetTop,
      behavior: 'smooth',
    });
  }, []);

  const handleSelectCategory = useCallback(
    (slug: string) => {
      setSelectedCategorySlug((prev) =>
        slug === '' ? '' : prev === slug ? '' : slug,
      );
      setVisibleCount(20);
      requestAnimationFrame(() => {
        scrollToCategoryBar();
      });
    },
    [scrollToCategoryBar],
  );

  const filteredProducts = useMemo(() => {
    if (selectedCategorySlug) {
      return products.filter((p) =>
        matchesSelectedCategory(p, selectedCategorySlug, categories),
      );
    }

    if (!privacyPrefs.personalized_recs) {
      return products;
    }

    const interestCategoryIds = new Set<number>();
    const interestStoreIds = new Set<number>(followedStoreIds);
    const viewedSet = new Set<number>(recentlyViewedIds);
    const wishlistSet = new Set<number>(wishlistIds);

    for (const p of products) {
      if (viewedSet.has(p.id) || wishlistSet.has(p.id)) {
        if (p.category_id) interestCategoryIds.add(p.category_id);
        interestStoreIds.add(p.store_id);
      }
    }

    if (interestCategoryIds.size === 0 && interestStoreIds.size === 0) {
      return products;
    }

    return [...products].sort((a, b) => {
      const score = (p: (typeof products)[number]) => {
        let s = 0;
        if (p.category_id && interestCategoryIds.has(p.category_id)) s += 2;
        if (interestStoreIds.has(p.store_id)) s += 1;
        return s;
      };
      return score(b) - score(a);
    });
  }, [
    products,
    selectedCategorySlug,
    categories,
    privacyPrefs.personalized_recs,
    followedStoreIds,
    wishlistIds,
    recentlyViewedIds,
  ]);

  // const flashProducts = useMemo(
  //   () => filteredProducts.filter((p) => p.discount_percent > 0).slice(0, 5),
  //   [filteredProducts],
  // );

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount],
  );

  const { toPay, toShip, toReceive, completed } = useMemo(() => {
    let pay = 0;
    let ship = 0;
    let receive = 0;
    let done = 0;
    for (const o of orders) {
      if (o.payment_status === 'pending') pay += 1;
      if (o.status === 'processing' || o.status === 'confirmed') ship += 1;
      if (o.status === 'shipped') receive += 1;
      if (o.status === 'delivered') done += 1;
    }
    return { toPay: pay, toShip: ship, toReceive: receive, completed: done };
  }, [orders]);

  const initials = (user?.name || 'G')
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="kova-container px-1.5 md:px-[10px] pt-0 md:pt-2.5 pb-7 flex flex-col gap-1.5 md:gap-2.5">
      <section
        ref={heroSectionRef}
        className="order-2 md:order-1 grid grid-cols-1 lg:grid-cols-[216px_minmax(0,1fr)_258px] xl:grid-cols-[240px_minmax(0,1fr)_286px] gap-1.5 md:gap-2.5 items-stretch"
      >
        <aside className="hidden md:flex bg-[var(--client-primary)] p-2.5 flex-col gap-2 h-auto lg:h-[520px] rounded-[24px] md:order-1 order-2">
          <p className="text-[15px] font-bold text-white leading-[1.35] px-1.5 pt-0.5">
            Categories
          </p>
          {bootstrapping && categories.length === 0 ? (
            <HomeCategoryListSkeleton />
          ) : categories.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-3 gap-1">
              <p className="text-[13px] font-medium text-white">
                No categories yet
              </p>
              <p className="text-[11.5px] text-[#ddd]">
                Categories added by admin will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 content-start pl-1 gap-x-3 gap-y-1 flex-1 overflow-y-auto no-scrollbar">
              {categories.map((cat) => {
                const lineIconUrl = `url("${getCategoryLineIcon(cat.slug, cat.name)}")`;
                return (
                  <Link
                    key={cat.id}
                    to={`/products?category=${encodeURIComponent(cat.slug)}`}
                    className="w-full flex items-center justify-between gap-2 text-[13px] font-medium text-white hover:text-black hover:bg-white px-2 -mx-1 py-[5px] transition-colors group rounded-[12px]"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        style={{
                          backgroundColor: 'currentColor',
                          WebkitMaskImage: lineIconUrl,
                          maskImage: lineIconUrl,
                          WebkitMaskRepeat: 'no-repeat',
                          maskRepeat: 'no-repeat',
                          WebkitMaskPosition: 'center',
                          maskPosition: 'center',
                          WebkitMaskSize: 'contain',
                          maskSize: 'contain',
                        }}
                        className="inline-block w-[24px] h-[24px] shrink-0 text-white group-hover:text-black transition-colors"
                      />
                      <span className="truncate">{cat.name}</span>
                    </span>
                    <FigmaIcon
                      name="chevron-right"
                      className="w-3.5 h-3.5 text-white group-hover:text-black shrink-0"
                    />
                  </Link>
                );
              })}
            </div>
          )}
        </aside>

        <div className="flex flex-col gap-1.5 md:gap-2.5 lg:h-[520px] min-w-0 md:order-2 order-3">
          <Link
            to="/products?promo=1"
            className="block relative w-full h-[220px] sm:h-[280px] lg:h-[314px] rounded-[14px] md:rounded-[24px] overflow-hidden"
          >
            <SkeletonImage
              src="/images/kova-hero-main.webp"
              srcSet="/images/kova-hero-main-720.webp 720w, /images/kova-hero-main.webp 1200w"
              sizes="(min-width: 1024px) 840px, 100vw"
              width={1200}
              height={675}
              alt="Shop Official Brands on Kova"
              priority
              wrapperClassName="absolute inset-0"
              className="w-full h-full object-cover object-[center_58%]"
            />
          </Link>

          <div className="grid grid-cols-3 gap-1.5 md:gap-2.5 h-[110px] sm:h-[calc(520px-280px)] lg:h-[calc(520px-314px)]">
            <Link
              to="/products?promo=1"
              className="block rounded-[14px] md:rounded-[24px] overflow-hidden relative col-span-1"
            >
              <SkeletonImage
                src="/images/kova-promo-flash.webp"
                srcSet="/images/kova-promo-flash-256.webp 256w, /images/kova-promo-flash.webp 512w"
                sizes="(min-width: 1024px) 280px, 33vw"
                width={512}
                height={512}
                alt="Flash Sale — Up to 70% Off"
                fetchPriority="low"
                wrapperClassName="absolute inset-0"
                className="w-full h-full object-cover"
              />
            </Link>
            <Link
              to="/products?promo=1"
              className="block rounded-[14px] md:rounded-[24px] overflow-hidden relative col-span-1"
            >
              <SkeletonImage
                src="/images/kova-promo-vouchers.webp"
                srcSet="/images/kova-promo-vouchers-256.webp 256w, /images/kova-promo-vouchers.webp 512w"
                sizes="(min-width: 1024px) 280px, 33vw"
                width={512}
                height={512}
                alt="Store Vouchers — Extra Savings"
                fetchPriority="low"
                wrapperClassName="absolute inset-0"
                className="w-full h-full object-cover"
              />
            </Link>
            <Link
              to="/products?free_delivery=1"
              className="block rounded-[14px] md:rounded-[24px] overflow-hidden relative col-span-1"
            >
              <SkeletonImage
                src="/images/kova-promo-freedelivery.webp"
                srcSet="/images/kova-promo-freedelivery-256.webp 256w, /images/kova-promo-freedelivery.webp 512w"
                sizes="(min-width: 1024px) 280px, 33vw"
                width={512}
                height={512}
                alt="Free Delivery — 25 Provinces"
                fetchPriority="low"
                wrapperClassName="absolute inset-0"
                className="w-full h-full object-cover"
              />
            </Link>
          </div>
        </div>

        <aside className="hidden md:flex bg-[var(--client-bg)] p-2.5 flex-col gap-3 lg:h-[520px] min-w-0 rounded-[24px] md:order-3 order-1">
          {bootstrapping && products.length === 0 ? (
            <HomeUserHubSkeleton />
          ) : (
            <>
              <div className="flex items-center gap-2.5">
                <Link
                  to={isSignedIn ? '/account/profile' : '/login'}
                  className="shrink-0"
                >
                  {user?.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="w-[46px] h-[46px] rounded-full object-cover"
                    />
                  ) : (
                    <span className="w-[46px] h-[46px] rounded-full bg-[#ffdecb] text-[#ff6e20] text-[15px] font-bold flex items-center justify-center">
                      {isSignedIn ? initials : 'K'}
                    </span>
                  )}
                </Link>
                <div className="min-w-0 leading-[1.35]">
                  <p className="text-[15px] font-bold text-black truncate">
                    {isSignedIn && user
                      ? `Hi, ${user.name}`
                      : 'Welcome to Kova'}
                  </p>
                  {!(isSignedIn && user) && (
                    <p className="text-[12px] font-medium text-[#767676] truncate">
                      Sign in to manage orders
                    </p>
                  )}
                </div>
              </div>

              {isSignedIn ? (
                <div className="bg-[#ffe9dc] px-2 py-2.5 grid grid-cols-4 text-center rounded-[14px]">
                  {[
                    { count: toPay, label: 'To Pay', to: '/account/orders' },
                    { count: toShip, label: 'To Ship', to: '/account/orders' },
                    {
                      count: toReceive,
                      label: 'Receive',
                      to: '/account/orders',
                    },
                    { count: completed, label: 'Done', to: '/account/orders' },
                  ].map((s) => (
                    <Link
                      key={s.label}
                      to={s.to}
                      className="flex flex-col items-center gap-0.5 hover:opacity-80 transition-opacity"
                    >
                      <span className="text-[18px] font-bold text-[#ff6e20] leading-tight">
                        {s.count}
                      </span>
                      <span className="text-[11px] font-medium text-[#767676]">
                        {s.label}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/login"
                    className="text-center bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12.5px] font-semibold py-2.5 rounded-full"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/register"
                    className="text-center bg-[#ffe9dc] hover:bg-[#fcd5be] text-[#ff6e20] text-[12.5px] font-semibold py-2.5 rounded-full"
                  >
                    Register
                  </Link>
                </div>
              )}

              <div className="kova-gradient kova-floor-banner px-3.5 py-3 flex flex-col gap-1.5 rounded-[14px]">
                <p className="text-[13px] font-bold text-white leading-[1.35]">
                  {promotions[0] ? promotions[0].name : '🎁 Daily KHQR Voucher'}
                </p>
                <p className="text-[11.5px] text-[#fff0e6] leading-[1.35]">
                  {promotions[0]
                    ? `Use code ${promotions[0].code} at checkout.`
                    : 'Pay official Cambodia stores directly via Bakong KHQR.'}
                </p>
                <Link
                  to="/products?promo=1"
                  className="mt-0.5 self-start bg-white hover:bg-[var(--client-primary)] text-[#ff6e20] hover:text-white text-[12px] font-bold px-3.5 py-[7px] rounded-full transition-colors"
                >
                  View promotions
                </Link>
              </div>

              <div className="flex flex-col gap-2 mt-auto">
                <p className="text-[12.5px] font-bold text-black">
                  Latest items
                </p>
                {products.length === 0 ? (
                  <p className="text-[12px] text-[#767676] py-4 text-center bg-[#f7f7f7] rounded-[14px]">
                    No products published yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {products.slice(0, 6).map((product) => (
                      <Link
                        key={product.id}
                        to={`/product/${product.slug}`}
                        className="flex flex-col items-center gap-1 group"
                      >
                        <div className="w-full h-[74px] overflow-hidden bg-[#f7f7f7] flex items-center justify-center rounded-[14px]">
                          {product.image ? (
                            <img
                              src={optimizeImageUrl(product.image, 200)}
                              srcSet={buildImageSrcSet(
                                product.image,
                                [160, 320],
                              )}
                              sizes="80px"
                              width={80}
                              height={74}
                              alt={product.name}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <FigmaIcon
                              name="package"
                              className="w-5 h-5 text-[#979797]"
                            />
                          )}
                        </div>
                        <span className="text-[12px] font-bold text-[#ff6e20]">
                          ${product.price.toFixed(2)}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      </section>

      <div
        ref={categoryBarWrapperRef}
        className="order-1 md:order-2 sticky top-[50px] md:top-[54px] z-30 md:-mx-[10px] px-1.5 md:px-[10px] py-2 bg-white backdrop-blur-[10px]"
      >
        <div className="relative flex items-center">
          {canScrollLeft && (
            <div className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 z-10 items-center bg-gradient-to-r from-white via-white via-65% to-transparent pr-6 py-1">
              <button
                type="button"
                aria-label="Scroll categories left"
                onClick={() => scrollCategories('left')}
                className="w-8 h-8 rounded-[10px] border border-[#e8e8e8] bg-white hover:border-[#ff6e20] text-[#333333] hover:text-[#ff6e20] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          )}

          <nav
            ref={categoryScrollRef}
            aria-label="Browse by category"
            className={`w-full flex items-center gap-3 md:gap-5 overflow-x-auto no-scrollbar py-0.5 pr-0 ${
              canScrollRight ? 'md:pr-[84px]' : 'md:pr-[44px]'
            }`}
          >
            <button
              type="button"
              onClick={() => handleSelectCategory('')}
              aria-pressed={selectedCategorySlug === ''}
              className={`h-[36px] px-3 rounded-[10px] inline-flex items-center gap-1.5 text-[13.5px] md:text-[14px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategorySlug === ''
                  ? 'bg-[#ffefe6] text-[#ff6e20]'
                  : 'text-[#333333] hover:text-[#ff6e20] hover:bg-[#f7f7f7]'
              }`}
            >
              <img
                src={GUESS_YOU_LIKE_ICON}
                alt=""
                width={24}
                height={24}
                className="w-[22px] h-[22px] md:w-[24px] md:h-[24px] object-contain shrink-0"
              />
              <span>Guess you like</span>
            </button>

            {bootstrapping && categories.length === 0
              ? [
                  'w-24',
                  'w-28',
                  'w-32',
                  'w-28',
                  'w-24',
                  'w-32',
                  'w-28',
                  'w-24',
                ].map((w, idx) => (
                  <Skeleton
                    key={idx}
                    className={`h-[36px] rounded-[10px] shrink-0 ${w}`}
                  />
                ))
              : categories.map((cat) => {
                  const active = selectedCategorySlug === cat.slug;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleSelectCategory(cat.slug)}
                      aria-pressed={active}
                      className={`h-[36px] px-3 rounded-[10px] inline-flex items-center gap-1.5 text-[13.5px] md:text-[14px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#ffefe6] text-[#ff6e20]'
                          : 'text-[#333333] hover:text-[#ff6e20] hover:bg-[#f7f7f7]'
                      }`}
                    >
                      <img
                        src={getCategoryIcon(cat.slug, cat.name)}
                        alt=""
                        width={24}
                        height={24}
                        loading="lazy"
                        decoding="async"
                        className="w-[22px] h-[22px] md:w-[24px] md:h-[24px] object-contain shrink-0"
                      />
                      <span>{cat.name}</span>
                    </button>
                  );
                })}
          </nav>

          <div className="hidden md:flex absolute right-0 top-1/2 -translate-y-1/2 z-10 items-center gap-1.5 bg-gradient-to-l from-white via-white via-75% to-transparent pl-7 py-1">
            {canScrollRight && (
              <button
                type="button"
                aria-label="Scroll categories right"
                onClick={() => scrollCategories('right')}
                className="w-8 h-8 rounded-[10px] border border-[#e8e8e8] bg-white hover:border-[#ff6e20] text-[#333333] hover:text-[#ff6e20] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
              </button>
            )}
            <button
              type="button"
              disabled={refreshingFeed}
              aria-label="Refresh products"
              title="Refresh products"
              onClick={handleRefreshFeed}
              className="w-8 h-8 rounded-[10px] border border-[#e8e8e8] bg-white hover:border-[#ff6e20] text-[#333333] hover:text-[#ff6e20] flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RotateCw
                className={`w-4 h-4 ${refreshingFeed ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
              />
            </button>
          </div>
        </div>
      </div>

      {/* {flashProducts.length > 0 && (
        <section className="order-3 border-[1.5px] border-[#ff6e20] p-1.5 md:p-2.5 flex flex-col gap-1.5 md:gap-2.5 rounded-[24px]">
          <div className="kova-gradient kova-floor-banner px-4 lg:px-[18px] py-3 flex flex-wrap items-center justify-between gap-3 rounded-[14px]">
            <h2 className="text-[18px] sm:text-[20px] font-bold text-white leading-[1.35]">
              KOVA PROMOTIONS
            </h2>
            <Link
              to="/products?promo=1"
              className="text-[13px] font-semibold text-white hover:underline whitespace-nowrap"
            >
              See all deals
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-1.5 md:gap-2.5">
            {flashProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )} */}

      <section className="order-4 flex flex-col gap-1.5 md:gap-2.5">
        {bootstrapping && products.length === 0 ? (
          <ProductGridSkeleton count={10} />
        ) : filteredProducts.length === 0 ? (
          <div className="bg-[var(--client-bg)] w-full min-h-[50dvh] py-14 px-6 text-center flex flex-col items-center justify-center gap-3 rounded-[24px]">
            <FigmaIcon name="package" className="w-9 h-9 text-[#979797]" />
            <h3 className="text-[18px] font-semibold text-black">
              {selectedCategorySlug
                ? 'No products in this category yet'
                : 'No products available yet'}
            </h3>
            <p className="text-[13.5px] text-[#767676] max-w-[440px]">
              {selectedCategorySlug
                ? 'Try picking another category or view all products in Guess you like.'
                : 'Products published by approved Kova stores will appear here live.'}
            </p>
            {selectedCategorySlug ? (
              <button
                type="button"
                onClick={() => handleSelectCategory('')}
                className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13.5px] font-semibold px-5 py-2.5 rounded-full cursor-pointer"
              >
                Back to Guess you like
              </button>
            ) : (
              <Link
                to="/become-a-seller"
                className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13.5px] font-semibold px-5 py-2.5 rounded-full"
              >
                Open a store
              </Link>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-1.5 md:gap-2.5">
              {visibleProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
            {filteredProducts.length > visibleProducts.length && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 20)}
                  className="bg-[var(--client-bg)] hover:border-[#ff6e20] hover:text-[#ff6e20] text-[13px] font-semibold text-black px-6 py-2.5 rounded-full transition-colors cursor-pointer"
                >
                  Show more products (
                  {filteredProducts.length - visibleProducts.length} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
