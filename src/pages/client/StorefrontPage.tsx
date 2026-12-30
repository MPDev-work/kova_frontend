import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  // MapPin,
  Percent,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Truck,
} from 'lucide-react';
import { FigmaIcon } from '../../components/FigmaIcon';
import { ProductCard } from '../../components/ProductCard';
import { StorefrontSkeleton } from '../../components/Skeleton';
import { TransitionDropdown } from '../../components/TransitionPrimitives';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { VoucherCard } from '../../components/VoucherCard';
import { useClientDrawer } from '../../context/ClientDrawerContext';
import { useStore } from '../../context/StoreContext';
import { catalogApi } from '../../services/api';
import type {
  Category,
  Product,
  Promotion,
  Store,
} from '../../types/marketplace';
import {
  GUESS_YOU_LIKE_ICON,
  getCategoryIcon,
} from '../../utils/categoryIcons';
import { truncateDescription, usePageMeta } from '../../utils/seo';
import { getStoreGoogleMapsHref } from '../../utils/storeLocation';

type StoreSortOption =
  | 'newest'
  | 'oldest'
  | 'price_low_to_high'
  | 'price_high_to_low'
  | 'discount_low_to_high'
  | 'discount_high_to_low';

const STORE_SORT_OPTIONS: {
  id: StoreSortOption;
  label: string;
  icon: ComponentType<{
    className?: string;
    size?: number;
    strokeWidth?: number;
    absoluteStrokeWidth?: boolean;
  }>;
}[] = [
  { id: 'newest', label: 'Newest First', icon: Sparkles },
  { id: 'oldest', label: 'Oldest First', icon: Clock },
  {
    id: 'price_low_to_high',
    label: 'Price: Low to High',
    icon: ArrowUpNarrowWide,
  },
  {
    id: 'price_high_to_low',
    label: 'Price: High to Low',
    icon: ArrowDownWideNarrow,
  },
  {
    id: 'discount_low_to_high',
    label: 'Discount: Low to High',
    icon: Percent,
  },
  {
    id: 'discount_high_to_low',
    label: 'Discount: High to Low',
    icon: Percent,
  },
];

const MENU_ROW_BASE =
  'group w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-[14px] text-[13.5px] font-medium transition-colors text-left cursor-pointer';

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

function collectCategorySlugsAndIds(
  cat: Category,
  slugs: Set<string>,
  ids: Set<number>,
): void {
  slugs.add(cat.slug);
  ids.add(cat.id);
  if (cat.children && cat.children.length > 0) {
    for (const child of cat.children) {
      collectCategorySlugsAndIds(child, slugs, ids);
    }
  }
}

function StoreInfoMetaBar({
  followersCount,
  productsCount,
  address,
}: {
  followersCount: number;
  productsCount: number;
  address?: string | null;
}) {
  return (
    <div className="px-2.5 flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#555555]">
        <span className="font-medium text-[#ff6e20] tabular-nums">
          {followersCount.toLocaleString()}{' '}
          {followersCount === 1 ? 'Follower' : 'Followers'}
        </span>
        <span aria-hidden="true" className="text-[#c8c8c8]">
          ·
        </span>
        <span className="tabular-nums">
          {productsCount.toLocaleString()}{' '}
          {productsCount === 1 ? 'product' : 'products'}
        </span>
      </div>
      {address && (
        <p className="flex items-start gap-1.5 text-[12.5px] sm:text-[13px] text-[#767676] leading-snug break-words">
          {/* <MapPin
            size={15}
            strokeWidth={1}
            absoluteStrokeWidth
            className="w-[15px] h-[15px] text-[#767676] shrink-0 mt-0.5"
          /> */}
          <span>{address}</span>
        </p>
      )}
    </div>
  );
}

export function StorefrontPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { openMessages } = useClientDrawer();
  const {
    categories,
    isSignedIn,
    followedStoreIds,
    toggleFollowStore,
    showToast,
    appliedCoupon,
    applyCoupon,
    removeCoupon,
  } = useStore();
  const [store, setStore] = useState<Store | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [storeVouchers, setStoreVouchers] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);

  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [onlyFreeDelivery, setOnlyFreeDelivery] = useState(false);
  const [sortBy, setSortBy] = useState<StoreSortOption>('newest');

  const categoryScrollRef = useRef<HTMLDivElement>(null);
  const storeHeaderRef = useRef<HTMLDivElement>(null);
  const filterMenuRef = useRef<HTMLDivElement>(null);
  const filterCloseTimerRef = useRef<number | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  usePageMeta(
    store
      ? {
          title: `${store.name}${store.is_verified ? ' (Official Store)' : ''} | KOVA`,
          description:
            truncateDescription(store.description) ||
            `Shop products from ${store.name}${store.province ? ` in ${store.province}` : ''} on KOVA Cambodia with instant Bakong KHQR checkout.`,
          keywords: `${store.name}, ${store.province || 'Cambodia'}, KOVA store`,
          canonicalPath: `/store/${store.slug}`,
          image: store.banner || store.logo || undefined,
          type: 'profile',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'Store',
            name: store.name,
            description:
              truncateDescription(store.description) ||
              `Official storefront of ${store.name} on KOVA.`,
            ...(store.logo ? { logo: store.logo } : {}),
            ...(store.banner || store.logo
              ? { image: store.banner || store.logo }
              : {}),
            url:
              typeof window !== 'undefined'
                ? `${window.location.origin}/store/${store.slug}`
                : `/store/${store.slug}`,
            ...(store.address || store.province
              ? {
                  address: {
                    '@type': 'PostalAddress',
                    streetAddress: store.address || undefined,
                    addressRegion: store.province || undefined,
                    addressCountry: 'KH',
                  },
                }
              : {}),
          },
        }
      : null,
  );

  const clearFilterCloseTimer = useCallback(() => {
    if (filterCloseTimerRef.current !== null) {
      window.clearTimeout(filterCloseTimerRef.current);
      filterCloseTimerRef.current = null;
    }
  }, []);

  const openFilterMenu = useCallback(() => {
    clearFilterCloseTimer();
    setFilterOpen(true);
  }, [clearFilterCloseTimer]);

  const scheduleCloseFilterMenu = useCallback(() => {
    clearFilterCloseTimer();
    filterCloseTimerRef.current = window.setTimeout(() => {
      filterCloseTimerRef.current = null;
      setFilterOpen(false);
    }, 120);
  }, [clearFilterCloseTimer]);

  const closeFilterMenuNow = useCallback(() => {
    clearFilterCloseTimer();
    setFilterOpen(false);
  }, [clearFilterCloseTimer]);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setNotFound(false);
      closeFilterMenuNow();
      setSelectedCategory('');
      setOnlyFreeDelivery(false);
      setSortBy('newest');
      try {
        const [storeRes, prodRes] = await Promise.all([
          catalogApi.getStore(slug),
          catalogApi.getStoreProducts(slug, 40),
        ]);
        const vouchers = await catalogApi
          .getPromotions(storeRes.data.id)
          .catch(() => [] as Promotion[]);
        if (active) {
          setStore(storeRes.data);
          setProducts(prodRes.products.filter((p) => p.in_stock));
          setStoreVouchers(vouchers);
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
  }, [slug, closeFilterMenuNow]);

  useEffect(() => {
    return () => {
      clearFilterCloseTimer();
    };
  }, [clearFilterCloseTimer]);

  useEffect(() => {
    if (!filterOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeFilterMenuNow();
      }
    };
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        filterMenuRef.current &&
        !filterMenuRef.current.contains(e.target as Node)
      ) {
        closeFilterMenuNow();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [filterOpen, closeFilterMenuNow]);

  const storeCategories = useMemo(() => {
    const prodSlugs = new Set<string>();
    const prodIds = new Set<number>();
    for (const p of products) {
      if (p.category_slug) prodSlugs.add(p.category_slug);
      if (p.category_id !== null) prodIds.add(p.category_id);
    }

    const result: { slug: string; name: string }[] = [];
    const includedSlugs = new Set<string>();

    for (const cat of categories) {
      const slugs = new Set<string>();
      const ids = new Set<number>();
      collectCategorySlugsAndIds(cat, slugs, ids);
      const hasProduct =
        Array.from(slugs).some((s) => prodSlugs.has(s)) ||
        Array.from(ids).some((id) => prodIds.has(id));
      if (hasProduct) {
        result.push({ slug: cat.slug, name: cat.name });
        for (const s of slugs) includedSlugs.add(s);
      }
    }

    for (const p of products) {
      if (
        p.category_slug &&
        !includedSlugs.has(p.category_slug) &&
        p.category_name
      ) {
        includedSlugs.add(p.category_slug);
        result.push({ slug: p.category_slug, name: p.category_name });
      }
    }

    return result;
  }, [categories, products]);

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
  }, [syncCategoryScroll, storeCategories.length, loading]);

  const scrollCategories = useCallback((direction: 'left' | 'right') => {
    const el = categoryScrollRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction === 'left' ? -320 : 320,
      behavior: 'smooth',
    });
  }, []);

  const scrollToCategoryBarIfPast = useCallback(() => {
    const headerEl = storeHeaderRef.current;
    if (!headerEl) return;
    const isMd = window.innerWidth >= 768;
    const navbarHeight =
      document
        .querySelector<HTMLElement>('header[data-kova-header="true"]')
        ?.getBoundingClientRect().height ?? (isMd ? 57 : 53);
    const gapPx = isMd ? 10 : 6;
    const barNaturalTop =
      headerEl.getBoundingClientRect().bottom + window.scrollY + gapPx;
    const targetTop = Math.max(0, Math.round(barNaturalTop - navbarHeight));
    if (window.scrollY > targetTop) {
      window.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
  }, []);

  const selectSingleBarCategory = useCallback(
    (categorySlug: string) => {
      setSelectedCategory((prev) =>
        categorySlug === '' || prev === categorySlug ? '' : categorySlug,
      );
      requestAnimationFrame(scrollToCategoryBarIfPast);
    },
    [scrollToCategoryBarIfPast],
  );

  const clearAllFilters = useCallback(() => {
    setSelectedCategory('');
    setOnlyFreeDelivery(false);
    setSortBy('newest');
  }, []);

  const categoryFilterSets = useMemo(() => {
    if (!selectedCategory) return null;
    const slugs = new Set<string>([selectedCategory]);
    const ids = new Set<number>();
    const found = findCategoryBySlug(categories, selectedCategory);
    if (found) {
      collectCategorySlugsAndIds(found, slugs, ids);
    }
    return { slugs, ids };
  }, [selectedCategory, categories]);

  const filteredProducts = useMemo(() => {
    const matched = products.filter((p) => {
      if (categoryFilterSets) {
        const matchesCat =
          categoryFilterSets.slugs.has(p.category_slug) ||
          (p.category_id !== null && categoryFilterSets.ids.has(p.category_id));
        if (!matchesCat) return false;
      }

      if (onlyFreeDelivery && !(p.has_free_delivery || p.free_shipping)) {
        return false;
      }

      return true;
    });

    const sorted = [...matched];
    if (sortBy === 'oldest') {
      sorted.sort((a, b) => a.id - b.id);
    } else if (sortBy === 'price_low_to_high') {
      sorted.sort((a, b) => a.price - b.price || b.id - a.id);
    } else if (sortBy === 'price_high_to_low') {
      sorted.sort((a, b) => b.price - a.price || b.id - a.id);
    } else if (sortBy === 'discount_low_to_high') {
      sorted.sort((a, b) => {
        const aHas = a.discount_percent > 0 ? 0 : 1;
        const bHas = b.discount_percent > 0 ? 0 : 1;
        if (aHas !== bHas) return aHas - bHas;
        return a.discount_percent - b.discount_percent || b.id - a.id;
      });
    } else if (sortBy === 'discount_high_to_low') {
      sorted.sort(
        (a, b) => b.discount_percent - a.discount_percent || b.id - a.id,
      );
    } else {
      sorted.sort((a, b) => b.id - a.id);
    }

    return sorted;
  }, [products, categoryFilterSets, onlyFreeDelivery, sortBy]);

  const activeFilterCount =
    (sortBy !== 'newest' ? 1 : 0) + (onlyFreeDelivery ? 1 : 0);
  const hasActiveFilters = activeFilterCount > 0 || selectedCategory !== '';

  if (loading) {
    return <StorefrontSkeleton />;
  }

  if (notFound || !store) {
    return (
      <div className="kova-container px-1.5 md:px-[10px] pt-1.5 md:pt-2.5 pb-7 min-h-[calc(100dvh-67px)] flex flex-col">
        <div className="bg-white border border-[#ececec] w-full flex-1 min-h-[calc(100dvh-104px)] p-10 sm:p-12 text-center flex flex-col items-center justify-center gap-2.5 sm:gap-3 rounded-[24px]">
          <FigmaIcon name="home" className="w-10 h-10 text-[#979797]" />
          <h1 className="text-[24px] font-semibold text-black">
            Store not found
          </h1>
          <p className="text-[14px] text-[#767676] max-w-[420px]">
            This store may not be approved yet or does not exist.
          </p>
          <Link
            to="/products?verified=1"
            className="bg-[#ff6e20] text-white text-[14px] font-semibold px-6 py-3 rounded-full"
          >
            Browse stores
          </Link>
        </div>
      </div>
    );
  }

  const handleShareStore = async () => {
    const storeUrl = `${window.location.origin}/store/${encodeURIComponent(store.slug)}`;
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function'
    ) {
      try {
        await navigator.share({
          title: store.name,
          text: `Check out ${store.name} on Kova Marketplace`,
          url: storeUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(storeUrl);
      showToast('Store link copied.');
    } catch {
      showToast('Unable to share store link.');
    }
  };

  const bannerOverlayBtnClass =
    'w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-sm text-white hover:text-[#ff6e20] flex items-center justify-center transition-colors cursor-pointer';

  return (
    <div className="kova-container px-1.5 md:px-[10px] pt-1.5 md:pt-2.5 pb-10 flex flex-col gap-1.5 md:gap-2.5">
      <div ref={storeHeaderRef} className="flex flex-col gap-1.5 md:gap-2.5">
        <section className="bg-[#f5f5f5] pb-4 flex flex-col gap-3 rounded-[14px] sm:rounded-[24px] overflow-hidden">
          <div className="relative h-[200px] sm:h-[280px] w-full overflow-hidden bg-[#f7f7f7] flex items-center justify-center">
            <button
              type="button"
              onClick={() =>
                window.history.length > 1 ? navigate(-1) : navigate('/')
              }
              aria-label="Go back"
              title="Go back"
              className={`md:hidden absolute top-3 left-3 z-10 ${bannerOverlayBtnClass}`}
            >
              <ChevronLeft
                size={20}
                strokeWidth={1}
                absoluteStrokeWidth
                className="w-5 h-5"
              />
            </button>

            <div className="flex md:hidden absolute top-3 right-3 z-10 items-center gap-2">
              <a
                href={getStoreGoogleMapsHref(store)}
                target="_blank"
                rel="noopener noreferrer"
                title="View store location on Maps"
                aria-label="Open store location on Maps"
                className={bannerOverlayBtnClass}
              >
                <FigmaIcon name="map" className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => void handleShareStore()}
                title="Share store"
                aria-label={`Share ${store.name}`}
                className={bannerOverlayBtnClass}
              >
                <Share2
                  size={16}
                  strokeWidth={1}
                  absoluteStrokeWidth
                  className="w-4 h-4"
                />
              </button>
            </div>

            {store.banner ? (
              <img
                src={store.banner}
                alt={store.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <FigmaIcon name="home" className="w-12 h-12 text-[#979797]" />
            )}
          </div>

          <div className="flex flex-nowrap items-center justify-between gap-2.5 sm:gap-4 px-2.5">
            <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
              <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-full border border-[#ececec] bg-white overflow-hidden shrink-0 flex items-center justify-center">
                {store.logo ? (
                  <img
                    src={store.logo}
                    alt={store.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <FigmaIcon name="home" className="w-6 h-6 text-[#ff6e20]" />
                )}
              </span>
              <div className="flex flex-col gap-0.5 min-w-0">
                <h1 className="text-[18px] sm:text-[22px] font-bold text-black inline-flex items-center gap-1.5 min-w-0 max-w-full">
                  <span className="truncate">{store.name}</span>
                  {store.is_verified && (
                    <VerifiedBadge size="md" label="Official store" />
                  )}
                </h1>
                {store.is_verified && (
                  <p className="text-[12.5px] sm:text-[13px] font-medium text-[#1877F2] leading-tight">
                    Official store
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 min-[1580px]:mr-0">
              <button
                type="button"
                disabled={followBusy}
                onClick={async () => {
                  if (!isSignedIn) {
                    showToast('Please sign in to follow stores.');
                    navigate('/login');
                    return;
                  }
                  setFollowBusy(true);
                  try {
                    const res = await toggleFollowStore(store.id);
                    if (res) {
                      setStore((prev) =>
                        prev
                          ? {
                              ...prev,
                              is_following: res.is_following,
                              followers_count: res.followers_count,
                            }
                          : prev,
                      );
                    }
                  } finally {
                    setFollowBusy(false);
                  }
                }}
                className={`h-9 px-3.5 sm:px-4 rounded-full text-[12.5px] sm:text-[13px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                  followedStoreIds.includes(store.id) ||
                  (isSignedIn && store.is_following)
                    ? 'bg-[#ffefe6] hover:bg-[#ffe1d0] text-[#ff6e20]'
                    : 'bg-[#ff6e20] hover:bg-[#e85d12] text-white'
                }`}
              >
                {(followedStoreIds.includes(store.id) ||
                  (isSignedIn && store.is_following)) && (
                  <FigmaIcon name="check" className="w-3.5 h-3.5" />
                )}
                <span>
                  {followedStoreIds.includes(store.id) ||
                  (isSignedIn && store.is_following)
                    ? 'Following'
                    : 'Follow'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => openMessages({ storeId: store.id })}
                title="Contact store"
                aria-label={`Contact ${store.name}`}
                className="inline-flex items-center justify-center gap-1.5 w-9 md:w-auto h-9 md:px-4 rounded-full bg-[#ffefe6] hover:bg-[#ff6e20] text-[#ff6e20] hover:text-white text-[13px] font-medium transition-colors shrink-0 cursor-pointer"
              >
                <FigmaIcon name="message-circle" className="w-4 h-4" />
                <span className="hidden md:inline">Contact</span>
              </button>
              <a
                href={getStoreGoogleMapsHref(store)}
                target="_blank"
                rel="noopener noreferrer"
                title="View store location on Maps"
                aria-label="Open store location on Maps"
                className="hidden md:flex w-9 h-9 rounded-full bg-white hover:bg-[#ffefe6] text-[#333333] hover:text-[#ff6e20] items-center justify-center transition-colors shrink-0"
              >
                <FigmaIcon name="map" className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => void handleShareStore()}
                title="Share store"
                aria-label={`Share ${store.name}`}
                className="hidden md:flex w-9 h-9 rounded-full bg-white hover:bg-[#ffefe6] text-[#333333] hover:text-[#ff6e20] items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <Share2
                  size={16}
                  strokeWidth={1}
                  absoluteStrokeWidth
                  className="w-4 h-4"
                />
              </button>
            </div>
          </div>

          <StoreInfoMetaBar
            followersCount={store.followers_count ?? 0}
            productsCount={store.products_count ?? products.length}
            address={store.address}
          />

          {store.description && (
            <p className="text-[14px] px-2.5 text-[#767676] leading-[1.6]">
              {store.description}
            </p>
          )}
        </section>

        {storeVouchers.length > 0 && (
          <section className="flex flex-col gap-1.5 md:gap-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="text-[17px] font-bold text-black">
                Store Vouchers ({storeVouchers.length})
              </h2>
              <span className="text-[12px] text-[#767676]">
                Applies to {store.name} products only
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 md:gap-2.5">
              {storeVouchers.map((promo) => (
                <VoucherCard
                  key={promo.id}
                  promo={promo}
                  isApplied={appliedCoupon?.code === promo.code}
                  onApply={(code) => void applyCoupon(code)}
                  onRemove={removeCoupon}
                  showStoreHeader={false}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      {products.length > 0 && (
        <div className="sticky top-[50px] md:top-[54px] z-30 -mx-1.5 md:-mx-[10px] px-1.5 md:px-[10px] py-2 bg-white backdrop-blur-[10px]">
          <div className="relative flex items-center">
            {canScrollLeft && (
              <div className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 z-10 items-center bg-gradient-to-r from-white via-white via-65% to-transparent pr-6 py-1">
                <button
                  type="button"
                  aria-label="Scroll categories left"
                  onClick={() => scrollCategories('left')}
                  className="w-8 h-8 rounded-[10px] border border-[#e8e8e8] bg-white hover:border-[#ff6e20] text-[#333333] hover:text-[#ff6e20] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <ChevronLeft
                    size={16}
                    strokeWidth={1}
                    absoluteStrokeWidth
                    className="w-4 h-4"
                  />
                </button>
              </div>
            )}

            <nav
              ref={categoryScrollRef}
              aria-label="Filter store by category"
              className={`w-full flex items-center gap-3 md:gap-5 overflow-x-auto no-scrollbar py-0.5 pr-[48px] ${
                canScrollRight ? 'md:pr-[84px]' : 'md:pr-[44px]'
              }`}
            >
              <button
                type="button"
                onClick={() => selectSingleBarCategory('')}
                aria-pressed={selectedCategory === ''}
                className={`h-[36px] px-3 rounded-[10px] inline-flex items-center gap-1.5 text-[13.5px] md:text-[14px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedCategory === ''
                    ? 'bg-[#ffefe6] text-[#ff6e20]'
                    : 'text-[#333333] hover:text-[#ff6e20] hover:bg-[#f7f7f7]'
                }`}
              >
                <img
                  src={GUESS_YOU_LIKE_ICON}
                  alt=""
                  className="w-[22px] h-[22px] md:w-[24px] md:h-[24px] object-contain shrink-0"
                />
                <span>All Products</span>
              </button>

              {storeCategories.map((cat) => {
                const active = selectedCategory === cat.slug;
                return (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => selectSingleBarCategory(cat.slug)}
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
                      loading="lazy"
                      decoding="async"
                      className="w-[22px] h-[22px] md:w-[24px] md:h-[24px] object-contain shrink-0"
                    />
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </nav>

            <div className="absolute right-0 top-1/2 -translate-y-1/2 z-20 flex items-center gap-1.5 bg-gradient-to-l from-white via-white via-75% to-transparent pl-7 py-1">
              {canScrollRight && (
                <button
                  type="button"
                  aria-label="Scroll categories right"
                  onClick={() => scrollCategories('right')}
                  className="hidden md:flex w-8 h-8 rounded-[10px] border border-[#e8e8e8] bg-white hover:border-[#ff6e20] text-[#333333] hover:text-[#ff6e20] items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <ChevronRight
                    size={16}
                    strokeWidth={1}
                    absoluteStrokeWidth
                    className="w-4 h-4"
                  />
                </button>
              )}

              <div
                ref={filterMenuRef}
                className="relative"
                onMouseEnter={openFilterMenu}
                onMouseLeave={scheduleCloseFilterMenu}
              >
                <button
                  type="button"
                  onClick={() =>
                    filterOpen ? closeFilterMenuNow() : openFilterMenu()
                  }
                  aria-expanded={filterOpen}
                  aria-haspopup="menu"
                  aria-label="Sort and filter products"
                  title="Sort & filter products"
                  className={`relative w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    filterOpen || activeFilterCount > 0
                      ? 'bg-[#ffefe6] text-[#ff6e20]'
                      : 'bg-[#f5f5f5] hover:bg-[#ffefe6] text-[#333333] hover:text-[#ff6e20]'
                  }`}
                >
                  <SlidersHorizontal
                    size={16}
                    strokeWidth={1}
                    absoluteStrokeWidth
                    className="w-4 h-4"
                  />
                  {activeFilterCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#ff6e20] text-white text-[9.5px] font-bold leading-none flex items-center justify-center border border-white">
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                <div
                  className={`absolute right-0 top-full pt-2 z-50 ${
                    filterOpen ? 'pointer-events-auto' : 'pointer-events-none'
                  }`}
                >
                  <TransitionDropdown
                    open={filterOpen}
                    origin="top-right"
                    ariaLabel="Sort and filter products"
                    className="w-[248px] bg-white border border-[#ececec] rounded-[24px] shadow-[0_12px_36px_rgba(0,0,0,0.10)]"
                  >
                    <div className="px-3.5 py-2.5 border-b border-[#f0f0f0] flex items-center justify-between gap-2">
                      <p className="text-[13.5px] font-semibold text-[#171717]">
                        Sort &amp; Filter
                      </p>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={clearAllFilters}
                          className="text-[12px] font-medium text-[#ff6e20] hover:underline cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>

                    <div className="p-1.5 flex flex-col gap-0.5">
                      {STORE_SORT_OPTIONS.map((opt) => {
                        const active = sortBy === opt.id;
                        const Icon = opt.icon;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="menuitem"
                            onClick={() =>
                              setSortBy((prev) =>
                                opt.id === 'newest' || prev === opt.id
                                  ? 'newest'
                                  : opt.id,
                              )
                            }
                            className={`${MENU_ROW_BASE} ${
                              active
                                ? 'bg-[#ffefe6] text-[#ff6e20]'
                                : 'text-[#171717] hover:bg-[#f4f4f4]'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2.5 min-w-0">
                              <Icon
                                size={17}
                                strokeWidth={1}
                                absoluteStrokeWidth
                                className={`w-[17px] h-[17px] shrink-0 transition-colors ${
                                  active ? 'text-[#ff6e20]' : 'text-[#222222]'
                                }`}
                              />
                              <span className="truncate">{opt.label}</span>
                            </span>
                            {active && (
                              <Check
                                size={16}
                                strokeWidth={1}
                                absoluteStrokeWidth
                                className="w-4 h-4 text-[#ff6e20] shrink-0"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="border-t border-[#f0f0f0]" />

                    <div className="p-1.5 flex flex-col gap-0.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => setOnlyFreeDelivery((v) => !v)}
                        className={`${MENU_ROW_BASE} ${
                          onlyFreeDelivery
                            ? 'bg-[#ffefe6] text-[#ff6e20]'
                            : 'text-[#171717] hover:bg-[#f4f4f4]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5 min-w-0">
                          <Truck
                            size={17}
                            strokeWidth={1}
                            absoluteStrokeWidth
                            className={`w-[17px] h-[17px] shrink-0 transition-colors ${
                              onlyFreeDelivery
                                ? 'text-[#ff6e20]'
                                : 'text-[#222222]'
                            }`}
                          />
                          <span className="truncate">Free Delivery</span>
                        </span>
                        {onlyFreeDelivery && (
                          <Check
                            size={16}
                            strokeWidth={1}
                            absoluteStrokeWidth
                            className="w-4 h-4 text-[#ff6e20] shrink-0"
                          />
                        )}
                      </button>
                    </div>
                  </TransitionDropdown>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {products.length === 0 ? (
        <div className="bg-white border border-[#ececec] w-full min-h-[55dvh] py-14 px-6 flex flex-col items-center justify-center text-center gap-3 rounded-[24px]">
          <FigmaIcon name="package" className="w-9 h-9 text-[#979797]" />
          <p className="text-[16px] font-semibold text-black">
            No products listed in this store yet
          </p>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white border border-[#ececec] w-full min-h-[55dvh] py-14 px-6 flex flex-col items-center justify-center text-center gap-3 rounded-[24px]">
          <FigmaIcon name="search" className="w-9 h-9 text-[#979797]" />
          <p className="text-[16px] font-semibold text-black">
            No matching products in {store.name}
          </p>
          <p className="text-[13.5px] text-[#767676] max-w-[380px]">
            Try clearing or adjusting your active category or delivery filters.
          </p>
          <button
            type="button"
            onClick={clearAllFilters}
            className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13.5px] font-semibold px-5 py-2.5 rounded-full transition-colors cursor-pointer"
          >
            Clear all filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-1.5 md:gap-2.5">
          {filteredProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
