import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { FigmaIcon, type FigmaIconName } from '../../components/FigmaIcon';
import { useClientDrawer } from '../../context/ClientDrawerContext';
import { useStore } from '../../context/StoreContext';
import { catalogApi } from '../../services/api';
import { ProductCard } from '../../components/ProductCard';
import { StorefrontSkeleton } from '../../components/Skeleton';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { VoucherCard } from '../../components/VoucherCard';
import {
  GUESS_YOU_LIKE_ICON,
  getCategoryIcon,
} from '../../utils/categoryIcons';
import { getStoreGoogleMapsHref } from '../../utils/storeLocation';
import { truncateDescription, usePageMeta } from '../../utils/seo';
import type {
  Category,
  Product,
  Promotion,
  Store,
} from '../../types/marketplace';

const STORE_PRICE_RANGES = [
  {
    id: 'any',
    label: 'Any Price',
    min: undefined,
    max: undefined,
    exclusiveMax: false,
  },
  {
    id: 'under15',
    label: 'Under $15',
    min: undefined,
    max: 15,
    exclusiveMax: true,
  },
  {
    id: '15to50',
    label: '$15 – $50',
    min: 15,
    max: 50,
    exclusiveMax: false,
  },
  {
    id: '50to150',
    label: '$50 – $150',
    min: 50,
    max: 150,
    exclusiveMax: false,
  },
  {
    id: 'over150',
    label: 'Over $150',
    min: 150,
    max: undefined,
    exclusiveMax: false,
  },
] as const;

const STORE_SORT_OPTIONS = [
  { id: 'newest', label: 'Newest' },
  { id: 'price_low_to_high', label: 'Price: Low to High' },
  { id: 'price_high_to_low', label: 'Price: High to Low' },
  { id: 'name_asc', label: 'Name A–Z' },
] as const;

type StorePriceId = (typeof STORE_PRICE_RANGES)[number]['id'];
type StoreSortId = (typeof STORE_SORT_OPTIONS)[number]['id'];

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
  const [storeSearch, setStoreSearch] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [onlyPromo, setOnlyPromo] = useState(false);
  const [onlyFreeDelivery, setOnlyFreeDelivery] = useState(false);
  const [priceRange, setPriceRange] = useState<StorePriceId>('any');
  const [sortBy, setSortBy] = useState<StoreSortId>('newest');

  const categoryScrollRef = useRef<HTMLDivElement>(null);
  const storeHeaderRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [mobileHeaderBottom, setMobileHeaderBottom] = useState(53);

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

  useEffect(() => {
    if (!slug) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setNotFound(false);
      setFilterOpen(false);
      setStoreSearch('');
      setSelectedCategories([]);
      setOnlyPromo(false);
      setOnlyFreeDelivery(false);
      setPriceRange('any');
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
  }, [slug]);

  useEffect(() => {
    const syncHeaderBottom = () => {
      const headerEl = document.querySelector<HTMLElement>(
        'header[data-kova-header="true"]',
      );
      if (!headerEl) return;
      const bottom = Math.max(
        0,
        Math.round(headerEl.getBoundingClientRect().bottom),
      );
      setMobileHeaderBottom(bottom);
    };
    syncHeaderBottom();
    const rafId = requestAnimationFrame(syncHeaderBottom);
    window.addEventListener('scroll', syncHeaderBottom, { passive: true });
    window.addEventListener('resize', syncHeaderBottom, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', syncHeaderBottom);
      window.removeEventListener('resize', syncHeaderBottom);
    };
  }, [filterOpen, slug]);

  useEffect(() => {
    if (!filterOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFilterOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filterOpen]);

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
      setSelectedCategories((prev) =>
        categorySlug === ''
          ? []
          : prev.length === 1 && prev[0] === categorySlug
            ? []
            : [categorySlug],
      );
      requestAnimationFrame(scrollToCategoryBarIfPast);
    },
    [scrollToCategoryBarIfPast],
  );

  const toggleFilterCategory = useCallback((categorySlug: string) => {
    setSelectedCategories((prev) =>
      prev.includes(categorySlug)
        ? prev.filter((s) => s !== categorySlug)
        : [...prev, categorySlug],
    );
  }, []);

  const clearAllFilters = useCallback(() => {
    setStoreSearch('');
    setSelectedCategories([]);
    setOnlyPromo(false);
    setOnlyFreeDelivery(false);
    setPriceRange('any');
    setSortBy('newest');
  }, []);

  const categoryFilterSets = useMemo(() => {
    if (selectedCategories.length === 0) return null;
    const slugs = new Set<string>();
    const ids = new Set<number>();
    for (const s of selectedCategories) {
      slugs.add(s);
      const found = findCategoryBySlug(categories, s);
      if (found) {
        collectCategorySlugsAndIds(found, slugs, ids);
      }
    }
    return { slugs, ids };
  }, [selectedCategories, categories]);

  const filteredProducts = useMemo(() => {
    const q = storeSearch.trim().toLowerCase();
    const activePrice = STORE_PRICE_RANGES.find((r) => r.id === priceRange);

    const matched = products.filter((p) => {
      if (q) {
        const matchesQuery =
          p.name.toLowerCase().includes(q) ||
          (p.description && p.description.toLowerCase().includes(q)) ||
          p.category_name.toLowerCase().includes(q) ||
          (p.sku && p.sku.toLowerCase().includes(q));
        if (!matchesQuery) return false;
      }

      if (categoryFilterSets) {
        const matchesCat =
          categoryFilterSets.slugs.has(p.category_slug) ||
          (p.category_id !== null && categoryFilterSets.ids.has(p.category_id));
        if (!matchesCat) return false;
      }

      if (onlyPromo && !(p.discount_percent > 0)) {
        return false;
      }

      if (onlyFreeDelivery && !(p.has_free_delivery || p.free_shipping)) {
        return false;
      }

      if (activePrice) {
        if (activePrice.min !== undefined && p.price < activePrice.min) {
          return false;
        }
        if (activePrice.max !== undefined) {
          if (activePrice.exclusiveMax) {
            if (!(p.price < activePrice.max)) return false;
          } else if (!(p.price <= activePrice.max)) {
            return false;
          }
        }
      }

      return true;
    });

    const sorted = [...matched];
    if (sortBy === 'price_low_to_high') {
      sorted.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price_high_to_low') {
      sorted.sort((a, b) => b.price - a.price);
    } else if (sortBy === 'name_asc') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      sorted.sort((a, b) => b.id - a.id);
    }

    return sorted;
  }, [
    products,
    storeSearch,
    categoryFilterSets,
    onlyPromo,
    onlyFreeDelivery,
    priceRange,
    sortBy,
  ]);

  const activeFilterCount =
    (storeSearch.trim() ? 1 : 0) +
    selectedCategories.length +
    (onlyPromo ? 1 : 0) +
    (onlyFreeDelivery ? 1 : 0) +
    (priceRange !== 'any' ? 1 : 0);

  const hasActiveFilters = activeFilterCount > 0 || sortBy !== 'newest';

  const activeFilterChips = useMemo(() => {
    const chips: { id: string; label: string; onRemove: () => void }[] = [];

    if (onlyPromo) {
      chips.push({
        id: 'promo',
        label: 'Promotions',
        onRemove: () => setOnlyPromo(false),
      });
    }
    if (onlyFreeDelivery) {
      chips.push({
        id: 'free_delivery',
        label: 'Free Delivery',
        onRemove: () => setOnlyFreeDelivery(false),
      });
    }
    for (const s of selectedCategories) {
      const catLabel =
        storeCategories.find((c) => c.slug === s)?.name ||
        findCategoryBySlug(categories, s)?.name ||
        s;
      chips.push({
        id: `category:${s}`,
        label: catLabel,
        onRemove: () => toggleFilterCategory(s),
      });
    }
    if (priceRange !== 'any') {
      const priceLabel =
        STORE_PRICE_RANGES.find((pr) => pr.id === priceRange)?.label ||
        priceRange;
      chips.push({
        id: 'price',
        label: priceLabel,
        onRemove: () => setPriceRange('any'),
      });
    }
    if (storeSearch.trim()) {
      chips.push({
        id: 'q',
        label: `Search: "${storeSearch.trim()}"`,
        onRemove: () => setStoreSearch(''),
      });
    }
    if (sortBy !== 'newest') {
      const sortLabel =
        STORE_SORT_OPTIONS.find((opt) => opt.id === sortBy)?.label || sortBy;
      chips.push({
        id: 'sort',
        label: `Sort: ${sortLabel}`,
        onRemove: () => setSortBy('newest'),
      });
    }

    return chips;
  }, [
    onlyPromo,
    onlyFreeDelivery,
    selectedCategories,
    storeCategories,
    categories,
    toggleFilterCategory,
    priceRange,
    storeSearch,
    sortBy,
  ]);

  const selectedCategorySet = useMemo(
    () => new Set(selectedCategories),
    [selectedCategories],
  );

  if (loading) {
    return <StorefrontSkeleton />;
  }

  if (notFound || !store) {
    return (
      <div className="kova-container px-4 py-16">
        <div className="bg-white border border-[#ececec] p-12 text-center max-w-[540px] mx-auto flex flex-col items-center gap-2.5 sm:gap-3 rounded-[24px]">
          <FigmaIcon name="home" className="w-10 h-10 text-[#979797]" />
          <h1 className="text-[24px] font-semibold text-black">
            Store not found
          </h1>
          <p className="text-[14px] text-[#767676]">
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

  const gridColsClass = filterOpen
    ? 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
    : 'grid-cols-2 md:grid-cols-3 lg:grid-cols-5';

  const quickCollections: {
    id: string;
    label: string;
    icon: FigmaIconName;
    active: boolean;
    onToggle: () => void;
  }[] = [
    {
      id: 'promo',
      label: 'Promotions',
      icon: 'zap',
      active: onlyPromo,
      onToggle: () => setOnlyPromo((v) => !v),
    },
    {
      id: 'free_delivery',
      label: 'Free Delivery',
      icon: 'truck',
      active: onlyFreeDelivery,
      onToggle: () => setOnlyFreeDelivery((v) => !v),
    },
  ];

  const renderFilterSections = () => (
    <>
      <div className="shrink-0 px-4 sm:px-5 pt-4 sm:pt-5 pb-3 border-b border-[#f0f0f0] flex items-center justify-between gap-2">
        <h2 className="text-[16px] font-bold text-black tabular-nums">
          Filter ({filteredProducts.length})
        </h2>
        <div className="flex items-center gap-2.5 shrink-0">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline cursor-pointer"
            >
              Clear all
            </button>
          )}
          <button
            type="button"
            onClick={() => setFilterOpen(false)}
            aria-label="Hide filters"
            className="w-7 h-7 rounded-full bg-[#f7f7f7] hover:bg-[#ffefe6] text-[#555555] hover:text-[#ff6e20] flex items-center justify-center transition-colors cursor-pointer"
          >
            <FigmaIcon name="chevron-left" className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto kova-thin-scrollbar px-4 sm:px-5 py-4 flex flex-col gap-4">
        {activeFilterChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pb-2.5 border-b border-[#f0f0f0]">
            {activeFilterChips.map((chip) => (
              <span
                key={chip.id}
                className="inline-flex items-center gap-2 pl-3 pr-1.5 py-1.5 rounded-full bg-[#171717] text-white text-[12px] font-medium leading-none"
              >
                <span className="max-w-[210px] truncate">{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.onRemove}
                  aria-label={`Remove ${chip.label} filter`}
                  className="w-[18px] h-[18px] rounded-full bg-white text-[#171717] hover:bg-[#ffefe6] hover:text-[#ff6e20] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                >
                  <FigmaIcon name="x" className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-[#767676]">
            Search in store
          </p>
          <div className="flex items-center h-[36px] rounded-[12px] border border-[#e5e5e5] bg-[#fafafa] px-2.5 gap-2 focus-within:border-[#ff6e20] focus-within:bg-white transition-colors">
            <FigmaIcon
              name="search"
              className="w-3.5 h-3.5 text-[#979797] shrink-0"
            />
            <input
              type="text"
              value={storeSearch}
              onChange={(e) => setStoreSearch(e.target.value)}
              placeholder={`Search in ${store.name}...`}
              className="flex-1 min-w-0 bg-transparent text-[12.5px] text-black placeholder:text-[#979797] outline-none"
            />
            {storeSearch && (
              <button
                type="button"
                onClick={() => setStoreSearch('')}
                aria-label="Clear store search"
                className="text-[#979797] hover:text-black cursor-pointer shrink-0"
              >
                <FigmaIcon name="x" className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-[#f0f0f0] pt-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-[#767676]">
            Collections
          </p>
          <div className="flex flex-wrap gap-1.5">
            {quickCollections.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onToggle}
                className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  item.active
                    ? 'bg-[#ffefe6] text-[#ff6e20] border-[#ff6e20]'
                    : 'bg-[#f7f7f7] text-black border-transparent hover:bg-[#ffefe6] hover:text-[#ff6e20]'
                }`}
              >
                <FigmaIcon name={item.icon} className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        {storeCategories.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-[#f0f0f0] pt-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-[#767676]">
              Categories
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategories([])}
                className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors cursor-pointer ${
                  selectedCategories.length === 0
                    ? 'bg-[#ff6e20] text-white'
                    : 'bg-[#f7f7f7] text-black hover:bg-[#ffefe6] hover:text-[#ff6e20]'
                }`}
              >
                All
              </button>
              {storeCategories.map((cat) => {
                const active = selectedCategorySet.has(cat.slug);
                return (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => toggleFilterCategory(cat.slug)}
                    className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#ff6e20] text-white'
                        : 'bg-[#f7f7f7] text-black hover:bg-[#ffefe6] hover:text-[#ff6e20]'
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2 border-t border-[#f0f0f0] pt-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-[#767676]">
            Price Range
          </p>
          <div className="flex flex-wrap gap-1.5">
            {STORE_PRICE_RANGES.map((pr) => (
              <button
                key={pr.id}
                type="button"
                onClick={() =>
                  setPriceRange((prev) =>
                    pr.id === 'any' || prev === pr.id ? 'any' : pr.id,
                  )
                }
                className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors cursor-pointer ${
                  priceRange === pr.id
                    ? 'bg-[#ff6e20] text-white'
                    : 'bg-[#f7f7f7] text-black hover:bg-[#ffefe6] hover:text-[#ff6e20]'
                }`}
              >
                {pr.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-[#f0f0f0] pt-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-[#767676]">
            Sort By
          </p>
          <div className="flex flex-wrap gap-1.5">
            {STORE_SORT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  setSortBy((prev) =>
                    opt.id === 'newest' || prev === opt.id ? 'newest' : opt.id,
                  )
                }
                className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors cursor-pointer ${
                  sortBy === opt.id
                    ? 'bg-[#ff6e20] text-white'
                    : 'bg-[#f7f7f7] text-black hover:bg-[#ffefe6] hover:text-[#ff6e20]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div className="kova-container px-1.5 md:px-[10px] pt-1.5 md:pt-2.5 pb-10 overflow-x-clip">
      <aside
        aria-label="Store filters"
        aria-hidden={!filterOpen}
        style={
          {
            '--kova-header-bottom': `${mobileHeaderBottom}px`,
          } as CSSProperties
        }
        className={`t-catalog-panel lg:hidden fixed left-0 top-[var(--kova-header-bottom,53px)] z-30 w-[min(292px,82vw)] h-[calc(100dvh-var(--kova-header-bottom,53px)-53px-env(safe-area-inset-bottom))] md:h-[calc(100dvh-var(--kova-header-bottom,57px))] overflow-hidden bg-white border border-l-0 border-[#ececec] rounded-r-[24px] shadow-[0_8px_28px_rgba(0,0,0,0.08)] flex flex-col ${
          filterOpen
            ? 'is-open translate-x-0 opacity-100 pointer-events-auto'
            : '-translate-x-full opacity-0 pointer-events-none'
        }`}
      >
        {renderFilterSections()}
      </aside>

      <aside
        aria-label="Store filters"
        aria-hidden={!filterOpen}
        className={`t-catalog-panel hidden lg:flex fixed left-0 top-[67px] z-40 w-[320px] max-h-[calc(100vh-77px)] overflow-hidden bg-white border border-l-0 border-[#ececec] rounded-r-[24px] shadow-[0_8px_28px_rgba(0,0,0,0.08)] flex-col ${
          filterOpen
            ? 'is-open translate-x-0 opacity-100 pointer-events-auto'
            : '-translate-x-full opacity-0 pointer-events-none'
        }`}
      >
        {renderFilterSections()}
      </aside>

      <div
        className={`t-catalog-push relative w-full flex flex-col gap-1.5 md:gap-2.5 ${
          filterOpen
            ? 'is-open translate-x-[min(300px,calc(82vw+8px))] lg:translate-x-0 lg:pl-[274px]'
            : 'translate-x-0 lg:pl-0'
        }`}
      >
        {filterOpen && (
          <div
            aria-hidden="true"
            onClick={() => setFilterOpen(false)}
            className="lg:hidden absolute inset-0 z-20 cursor-pointer"
          />
        )}

        <div ref={storeHeaderRef} className="flex flex-col gap-1.5 md:gap-2.5">
          <section className="bg-[#f5f5f5] pb-4 flex flex-col gap-3 rounded-[24px]">
            <div className="h-[200px] sm:h-[280px] w-full overflow-hidden bg-[#f7f7f7] flex items-center justify-center rounded-t-[24px]">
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

            <div className="flex flex-wrap items-center justify-between gap-4 px-2.5">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-14 h-14 rounded-full border border-[#ececec] bg-white overflow-hidden shrink-0 flex items-center justify-center">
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
                  <h1 className="text-[22px] font-bold text-black inline-flex items-center gap-1.5">
                    <span className="truncate">{store.name}</span>
                    {store.is_verified && (
                      <VerifiedBadge size="md" label="Official store" />
                    )}
                  </h1>
                  <p className="text-[13px] text-[#767676]">
                    <span className="font-medium text-[#ff6e20]">
                      {store.followers_count ?? 0}{' '}
                      {(store.followers_count ?? 0) === 1
                        ? 'Follower'
                        : 'Followers'}
                    </span>
                    {' · '}
                    {store.products_count ?? products.length} products
                    {store.address ? ` · ${store.address}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 min-[1580px]:mr-0">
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
                  className={`h-9 px-4 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                    followedStoreIds.includes(store.id) ||
                    (isSignedIn && store.is_following)
                      ? 'bg-[#ffefe6] hover:bg-[#ffe1d0] border border-[#ff6e20] text-[#ff6e20]'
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
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#ffefe6] hover:bg-[#ff6e20] text-[#ff6e20] hover:text-white text-[13px] font-semibold transition-colors shrink-0 cursor-pointer"
                >
                  <FigmaIcon name="message-circle" className="w-4 h-4" />
                  <span>Contact</span>
                </button>
                <a
                  href={getStoreGoogleMapsHref(store)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="View store location on Maps"
                  aria-label="Open store location on Maps"
                  className="w-9 h-9 rounded-full bg-white hover:bg-[#ffefe6] border border-[#ececec] hover:border-[#ff6e20]/50 text-[#333333] hover:text-[#ff6e20] flex items-center justify-center transition-colors shrink-0"
                >
                  <FigmaIcon name="map" className="w-4 h-4" />
                </a>
              </div>
            </div>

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
                    <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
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
                  aria-pressed={selectedCategories.length === 0}
                  className={`h-[36px] px-3 rounded-[10px] inline-flex items-center gap-1.5 text-[13.5px] md:text-[14px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedCategories.length === 0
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
                  const active = selectedCategorySet.has(cat.slug);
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

              <div className="absolute right-0 top-1/2 -translate-y-1/2 z-10 flex items-center gap-1.5 bg-gradient-to-l from-white via-white via-75% to-transparent pl-7 py-1">
                {canScrollRight && (
                  <button
                    type="button"
                    aria-label="Scroll categories right"
                    onClick={() => scrollCategories('right')}
                    className="hidden md:flex w-8 h-8 rounded-[10px] border border-[#e8e8e8] bg-white hover:border-[#ff6e20] text-[#333333] hover:text-[#ff6e20] items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFilterOpen((v) => !v)}
                  aria-expanded={filterOpen}
                  aria-label="Toggle filters"
                  title="Filter products"
                  className={`relative w-8 h-8 rounded-[10px] border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    filterOpen || activeFilterCount > 0
                      ? 'border-[#ff6e20] bg-[#ffefe6] text-[#ff6e20]'
                      : 'border-[#e8e8e8] bg-white hover:border-[#ff6e20] text-[#333333] hover:text-[#ff6e20]'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" strokeWidth={1.75} />
                  {activeFilterCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#ff6e20] text-white text-[9.5px] font-bold leading-none flex items-center justify-center border border-white">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {products.length === 0 ? (
          <div className="bg-white border border-[#ececec] py-14 px-6 flex flex-col items-center text-center gap-3 rounded-[24px]">
            <FigmaIcon name="package" className="w-9 h-9 text-[#979797]" />
            <p className="text-[16px] font-semibold text-black">
              No products listed in this store yet
            </p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white border border-[#ececec] py-14 px-6 flex flex-col items-center text-center gap-3 rounded-[24px]">
            <FigmaIcon name="search" className="w-9 h-9 text-[#979797]" />
            <p className="text-[16px] font-semibold text-black">
              No matching products in {store.name}
            </p>
            <p className="text-[13.5px] text-[#767676] max-w-[380px]">
              Try clearing or adjusting your active category or price filters.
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
          <div className={`grid ${gridColsClass} gap-1.5 md:gap-2.5`}>
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
