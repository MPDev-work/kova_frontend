import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { FigmaIcon, type FigmaIconName } from '../../components/FigmaIcon';
import { ProductCard } from '../../components/ProductCard';
import { ProductGridSkeleton, Skeleton } from '../../components/Skeleton';
import { useClientDrawer } from '../../context/ClientDrawerContext';
import { useStore } from '../../context/StoreContext';
import type { Category } from '../../types/marketplace';

const PER_PAGE = 20;

const PRICE_RANGES = [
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
] as const;

const SORT_OPTIONS = [
  { id: 'newest', label: 'Newest' },
  { id: 'price_low_to_high', label: 'Price: Low to High' },
  { id: 'price_high_to_low', label: 'Price: High to Low' },
  { id: 'name_asc', label: 'Name A–Z' },
] as const;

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

function hasCategorySlug(cat: Category, slug: string): boolean {
  if (cat.slug === slug) return true;
  return Boolean(cat.children?.some((child) => hasCategorySlug(child, slug)));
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

interface CatalogPageProps {
  mode?: 'all' | 'promotion' | 'free-delivery';
}

export function CatalogPage({ mode }: CatalogPageProps) {
  const { bootstrapping, products, categories, stores } = useStore();
  const { mobileCatalogFilterOpen, setMobileCatalogFilterOpen } =
    useClientDrawer();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const [desktopFilterOpen, setDesktopFilterOpen] = useState(true);
  const [lastLocationKey, setLastLocationKey] = useState(location.key);
  const [mobileHeaderBottom, setMobileHeaderBottom] = useState(53);

  useEffect(() => {
    const syncHeaderBottom = () => {
      const headerEl = document.querySelector<HTMLElement>(
        'header[data-kova-header="true"]',
      );
      if (!headerEl) return;
      const bottom = Math.max(0, Math.round(headerEl.getBoundingClientRect().bottom));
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
  }, [mobileCatalogFilterOpen, location.pathname]);

  const fromFilterBar = Boolean(
    (location.state as { fromFilterBar?: boolean } | null)?.fromFilterBar,
  );

  if (location.key !== lastLocationKey) {
    setLastLocationKey(location.key);
    if (!fromFilterBar) {
      setDesktopFilterOpen(true);
    }
  }

  useEffect(() => {
    if (!mobileCatalogFilterOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileCatalogFilterOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileCatalogFilterOpen, setMobileCatalogFilterOpen]);

  const initialQuery = searchParams.get('q') || '';
  const similarQuery = (searchParams.get('similar') || '').trim();
  const selectedCategories = useMemo(
    () =>
      Array.from(
        new Set(
          searchParams
            .getAll('category')
            .flatMap((v) => v.split(','))
            .map((s) => s.trim())
            .filter(Boolean),
        ),
      ),
    [searchParams],
  );
  const selectedCategorySet = useMemo(
    () => new Set(selectedCategories),
    [selectedCategories],
  );
  const rawPrice = searchParams.get('price') || 'any';
  const priceRange = PRICE_RANGES.some((r) => r.id === rawPrice)
    ? rawPrice
    : 'any';
  const onlyVerified = searchParams.get('verified') === '1';
  const onlyPromo = searchParams.get('promo') === '1' || mode === 'promotion';
  const onlyFreeDelivery =
    searchParams.get('free_delivery') === '1' || mode === 'free-delivery';
  const onlyInStock = searchParams.get('in_stock') === '1';
  const rawSort = searchParams.get('sort') || 'newest';
  const sortBy = SORT_OPTIONS.some((o) => o.id === rawSort)
    ? rawSort
    : 'newest';
  const parsedPage = Number(searchParams.get('page'));
  const requestedPage =
    Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;

  const updateParams = useCallback(
    (updater: (next: URLSearchParams) => void, resetPage = true) => {
      const next = new URLSearchParams(searchParams);
      updater(next);
      if (resetPage) {
        next.delete('page');
      }
      setSearchParams(next, { state: { fromFilterBar: true } });
    },
    [searchParams, setSearchParams],
  );

  const toggleCategory = useCallback(
    (slug: string) => {
      updateParams((next) => {
        const nextSet = new Set(selectedCategories);
        if (nextSet.has(slug)) {
          nextSet.delete(slug);
        } else {
          nextSet.add(slug);
        }
        next.delete('category');
        if (nextSet.size > 0) {
          next.set('category', Array.from(nextSet).join(','));
        }
      });
    },
    [selectedCategories, updateParams],
  );

  const clearAllFilters = () => {
    setSearchParams({}, { state: { fromFilterBar: true } });
  };

  const verifiedStoreIds = useMemo(
    () => new Set(stores.filter((s) => s.is_verified).map((s) => s.id)),
    [stores],
  );

  const categoryFilterSets = useMemo(() => {
    if (selectedCategories.length === 0) return null;
    const slugs = new Set<string>();
    const ids = new Set<number>();
    for (const slug of selectedCategories) {
      slugs.add(slug);
      const found = findCategoryBySlug(categories, slug);
      if (found) {
        collectCategorySlugsAndIds(found, slugs, ids);
      }
    }
    return { slugs, ids };
  }, [selectedCategories, categories]);

  const filteredProducts = useMemo(() => {
    const q = initialQuery.trim().toLowerCase();
    const similarLower = similarQuery.toLowerCase();
    const similarTokens = similarLower
      .split(/[^a-z0-9\u1780-\u17ff]+/i)
      .filter((t) => t.length >= 2);
    const activePrice = PRICE_RANGES.find((r) => r.id === priceRange);

    const scoreMap = new Map<number, number>();

    const matched = products.filter((p) => {
      if (!p.in_stock) return false;

      if (q) {
        const matchesQuery =
          p.name.toLowerCase().includes(q) ||
          (p.description && p.description.toLowerCase().includes(q)) ||
          p.category_name.toLowerCase().includes(q) ||
          p.store_name.toLowerCase().includes(q) ||
          (p.sku && p.sku.toLowerCase().includes(q));
        if (!matchesQuery) return false;
      }

      const matchesCat = categoryFilterSets
        ? categoryFilterSets.slugs.has(p.category_slug) ||
          (p.category_id !== null && categoryFilterSets.ids.has(p.category_id))
        : false;

      if (similarLower) {
        let score = 0;
        const nameLower = p.name.toLowerCase();
        const descLower = (p.description || '').toLowerCase();

        if (nameLower.includes(similarLower)) {
          score += 100;
        }
        for (const token of similarTokens) {
          if (nameLower.includes(token)) score += 15;
          else if (descLower.includes(token)) score += 6;
        }
        if (matchesCat) {
          score += 20;
        }
        if (score <= 0) return false;
        scoreMap.set(p.id, score);
      } else if (categoryFilterSets && !matchesCat) {
        return false;
      }

      if (
        onlyVerified &&
        !(p.store_verified || verifiedStoreIds.has(p.store_id))
      ) {
        return false;
      }

      if (onlyPromo && !(p.discount_percent > 0)) {
        return false;
      }

      if (onlyFreeDelivery && !(p.has_free_delivery || p.free_shipping)) {
        return false;
      }

      if (onlyInStock && !p.in_stock) {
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
    } else if (similarLower) {
      sorted.sort((a, b) => {
        const diff = (scoreMap.get(b.id) ?? 0) - (scoreMap.get(a.id) ?? 0);
        return diff !== 0 ? diff : b.id - a.id;
      });
    } else {
      sorted.sort((a, b) => b.id - a.id);
    }

    return sorted;
  }, [
    products,
    initialQuery,
    similarQuery,
    categoryFilterSets,
    onlyVerified,
    verifiedStoreIds,
    onlyPromo,
    onlyFreeDelivery,
    onlyInStock,
    priceRange,
    sortBy,
  ]);

  const total = filteredProducts.length;
  const lastPage = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(Math.max(1, requestedPage), lastPage);

  const paginatedProducts = useMemo(() => {
    const start = (page - 1) * PER_PAGE;
    return filteredProducts.slice(start, start + PER_PAGE);
  }, [filteredProducts, page]);

  const activeFilterCount =
    (initialQuery.trim() ? 1 : 0) +
    (similarQuery ? 1 : 0) +
    selectedCategories.length +
    (onlyVerified ? 1 : 0) +
    (onlyPromo ? 1 : 0) +
    (onlyFreeDelivery ? 1 : 0) +
    (onlyInStock ? 1 : 0) +
    (priceRange !== 'any' ? 1 : 0);

  const hasActiveFilters = activeFilterCount > 0 || sortBy !== 'newest';
  const isInitialLoading = bootstrapping && products.length === 0;

  const gridColsClass = desktopFilterOpen
    ? 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
    : 'grid-cols-2 md:grid-cols-3 lg:grid-cols-5';

  const quickCollections: {
    id: string;
    label: string;
    icon: FigmaIconName;
    active: boolean;
    activeClass: string;
    onToggle: () => void;
  }[] = [
    {
      id: 'verified',
      label: 'Verified Stores',
      icon: 'check-stamp',
      active: onlyVerified,
      activeClass:
        'bg-[#ffefe6] text-[#ff6e20] border border-[#ff6e20] font-semibold',
      onToggle: () =>
        updateParams((next) => {
          if (onlyVerified) next.delete('verified');
          else next.set('verified', '1');
        }),
    },
    {
      id: 'promo',
      label: 'Promotions',
      icon: 'zap',
      active: onlyPromo,
      activeClass:
        'bg-[#ffefe6] text-[#ff6e20] border border-[#ff6e20] font-semibold',
      onToggle: () =>
        updateParams((next) => {
          if (onlyPromo) next.delete('promo');
          else next.set('promo', '1');
        }),
    },
    {
      id: 'free_delivery',
      label: 'Free Delivery',
      icon: 'truck',
      active: onlyFreeDelivery,
      activeClass:
        'bg-[#ffefe6] text-[#ff6e20] border border-[#ff6e20] font-semibold',
      onToggle: () =>
        updateParams((next) => {
          if (onlyFreeDelivery) next.delete('free_delivery');
          else next.set('free_delivery', '1');
        }),
    },
    {
      id: 'in_stock',
      label: 'In Stock Only',
      icon: 'check-circle',
      active: onlyInStock,
      activeClass:
        'bg-[#e7f6e7] text-[#029500] border border-[#029500]/30 font-semibold',
      onToggle: () =>
        updateParams((next) => {
          if (onlyInStock) next.delete('in_stock');
          else next.set('in_stock', '1');
        }),
    },
  ];

  const activeSubcategories = useMemo(() => {
    if (selectedCategories.length === 0) return [];
    const seenIds = new Set<number>();
    const result: Category[] = [];
    for (const cat of categories) {
      const matches = selectedCategories.some(
        (slug) => cat.slug === slug || hasCategorySlug(cat, slug),
      );
      if (matches && cat.children && cat.children.length > 0) {
        for (const child of cat.children) {
          if (!seenIds.has(child.id)) {
            seenIds.add(child.id);
            result.push(child);
          }
        }
      }
    }
    return result;
  }, [categories, selectedCategories]);

  const activeFilterChips = useMemo(() => {
    const chips: { id: string; label: string; onRemove: () => void }[] = [];

    if (onlyVerified) {
      chips.push({
        id: 'verified',
        label: 'Verified Stores',
        onRemove: () => updateParams((next) => next.delete('verified')),
      });
    }
    if (onlyPromo) {
      chips.push({
        id: 'promo',
        label: 'Promotions',
        onRemove: () => updateParams((next) => next.delete('promo')),
      });
    }
    if (onlyFreeDelivery) {
      chips.push({
        id: 'free_delivery',
        label: 'Free Delivery',
        onRemove: () => updateParams((next) => next.delete('free_delivery')),
      });
    }
    if (onlyInStock) {
      chips.push({
        id: 'in_stock',
        label: 'In Stock Only',
        onRemove: () => updateParams((next) => next.delete('in_stock')),
      });
    }
    for (const slug of selectedCategories) {
      const catLabel = findCategoryBySlug(categories, slug)?.name || slug;
      chips.push({
        id: `category:${slug}`,
        label: catLabel,
        onRemove: () => toggleCategory(slug),
      });
    }
    if (priceRange !== 'any') {
      const priceLabel =
        PRICE_RANGES.find((pr) => pr.id === priceRange)?.label || priceRange;
      chips.push({
        id: 'price',
        label: priceLabel,
        onRemove: () => updateParams((next) => next.delete('price')),
      });
    }
    if (initialQuery.trim()) {
      chips.push({
        id: 'q',
        label: `Search: "${initialQuery.trim()}"`,
        onRemove: () => updateParams((next) => next.delete('q')),
      });
    }
    if (similarQuery) {
      chips.push({
        id: 'similar',
        label: `Similar: "${similarQuery}"`,
        onRemove: () => updateParams((next) => next.delete('similar')),
      });
    }
    if (sortBy !== 'newest') {
      const sortLabel =
        SORT_OPTIONS.find((opt) => opt.id === sortBy)?.label || sortBy;
      chips.push({
        id: 'sort',
        label: `Sort: ${sortLabel}`,
        onRemove: () => updateParams((next) => next.delete('sort')),
      });
    }

    return chips;
  }, [
    onlyVerified,
    onlyPromo,
    onlyFreeDelivery,
    onlyInStock,
    selectedCategories,
    categories,
    toggleCategory,
    priceRange,
    initialQuery,
    similarQuery,
    sortBy,
    updateParams,
  ]);

  const renderFilterSections = (isMobileDrawer = false) => (
    <>
      <div className="shrink-0 px-4 sm:px-5 pt-4 sm:pt-5 pb-3 border-b border-[#f0f0f0] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[16px] font-bold text-black tabular-nums">
            Filter ({total})
          </h2>
        </div>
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
            onClick={() =>
              isMobileDrawer
                ? setMobileCatalogFilterOpen(false)
                : setDesktopFilterOpen(false)
            }
            aria-label={isMobileDrawer ? 'Close filters' : 'Hide filters'}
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
            Collections
          </p>
          <div className="flex flex-wrap gap-1.5">
            {quickCollections.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onToggle}
                className={`px-3.5 py-1.5 rounded-full text-[12.5px] inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  item.active
                    ? item.activeClass
                    : 'bg-[#f7f7f7] text-black border border-transparent font-medium hover:bg-[#ffefe6] hover:text-[#ff6e20]'
                }`}
              >
                <FigmaIcon name={item.icon} className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        {(categories.length > 0 || bootstrapping) && (
          <div className="flex flex-col gap-2 border-t border-[#f0f0f0] pt-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-[#767676]">
              Categories
            </p>
            <div className="flex flex-wrap gap-1.5">
              {bootstrapping && categories.length === 0 ? (
                [
                  'w-12',
                  'w-20',
                  'w-24',
                  'w-16',
                  'w-28',
                  'w-20',
                  'w-24',
                  'w-16',
                  'w-20',
                  'w-14',
                ].map((w, idx) => (
                  <Skeleton key={idx} className={`h-[30px] rounded-full ${w}`} />
                ))
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      updateParams((next) => {
                        next.delete('category');
                      })
                    }
                    className={`px-3.5 py-1.5 rounded-full text-[12.5px] transition-colors cursor-pointer ${
                      selectedCategories.length === 0
                        ? 'bg-[#ff6e20] text-white font-semibold'
                        : 'bg-[#f7f7f7] text-black font-medium hover:bg-[#ffefe6] hover:text-[#ff6e20]'
                    }`}
                  >
                    All
                  </button>
                  {categories.map((cat) => {
                    const isExact = selectedCategorySet.has(cat.slug);
                    const isAncestor =
                      !isExact &&
                      selectedCategories.some((slug) =>
                        hasCategorySlug(cat, slug),
                      );

                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleCategory(cat.slug)}
                        className={`px-3.5 py-1.5 rounded-full text-[12.5px] transition-colors cursor-pointer ${
                          isExact
                            ? 'bg-[#ff6e20] text-white font-semibold'
                            : isAncestor
                              ? 'bg-[#ffefe6] text-[#ff6e20] font-semibold'
                              : 'bg-[#f7f7f7] text-black font-medium hover:bg-[#ffefe6] hover:text-[#ff6e20]'
                        }`}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </>
              )}
            </div>
            {activeSubcategories.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {activeSubcategories.map((child) => (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => toggleCategory(child.slug)}
                    className={`px-3 py-1 rounded-full text-[12px] transition-colors cursor-pointer ${
                      selectedCategorySet.has(child.slug)
                        ? 'bg-[#ff6e20] text-white font-semibold'
                        : 'bg-[#f7f7f7] text-[#444444] font-medium hover:bg-[#ffefe6] hover:text-[#ff6e20]'
                    }`}
                  >
                    {child.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2 border-t border-[#f0f0f0] pt-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-[#767676]">
            Price Range
          </p>
          <div className="flex flex-wrap gap-1.5">
            {PRICE_RANGES.map((pr) => (
              <button
                key={pr.id}
                type="button"
                onClick={() =>
                  updateParams((next) => {
                    if (pr.id === 'any' || priceRange === pr.id) {
                      next.delete('price');
                    } else {
                      next.set('price', pr.id);
                    }
                  })
                }
                className={`px-3.5 py-1.5 rounded-full text-[12.5px] transition-colors cursor-pointer ${
                  priceRange === pr.id
                    ? 'bg-[#ff6e20] text-white font-semibold'
                    : 'bg-[#f7f7f7] text-black font-medium hover:bg-[#ffefe6] hover:text-[#ff6e20]'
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
            {SORT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  updateParams((next) => {
                    if (opt.id === 'newest' || sortBy === opt.id) {
                      next.delete('sort');
                    } else {
                      next.set('sort', opt.id);
                    }
                  })
                }
                className={`px-3.5 py-1.5 rounded-full text-[12.5px] transition-colors cursor-pointer ${
                  sortBy === opt.id
                    ? 'bg-[#ff6e20] text-white font-semibold'
                    : 'bg-[#f7f7f7] text-black font-medium hover:bg-[#ffefe6] hover:text-[#ff6e20]'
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
    <div className="kova-container px-1.5 md:px-[10px] pt-1.5 md:pt-2.5 pb-7 overflow-x-hidden">
      <button
        type="button"
        onClick={() => setDesktopFilterOpen(true)}
        aria-label="Open filters"
        aria-hidden={desktopFilterOpen}
        tabIndex={desktopFilterOpen ? -1 : 0}
        className={`t-catalog-panel hidden lg:flex fixed left-0 top-[calc(50%+28px)] -translate-y-1/2 z-40 bg-white border border-l-0 border-[#ececec] rounded-r-[17px] shadow-[0_8px_28px_rgba(0,0,0,0.08)] py-3 px-2.5 flex-col items-center gap-1.5 text-[#222222] hover:bg-[#ffefe6] hover:text-[#ff6e20] cursor-pointer ${
          !desktopFilterOpen
            ? 'is-open translate-x-0 opacity-100 pointer-events-auto'
            : '-translate-x-full opacity-0 pointer-events-none'
        }`}
      >
        <FigmaIcon name="chevron-right" className="w-5 h-5" />
        {activeFilterCount > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#ff6e20] text-white text-[10.5px] font-bold inline-flex items-center justify-center leading-none">
            {activeFilterCount}
          </span>
        )}
      </button>

      <aside
        aria-label="Catalog filters"
        aria-hidden={!mobileCatalogFilterOpen}
        style={
          {
            '--kova-header-bottom': `${mobileHeaderBottom}px`,
          } as CSSProperties
        }
        className={`t-catalog-panel lg:hidden fixed left-0 top-[var(--kova-header-bottom,53px)] z-30 w-[min(292px,82vw)] h-[calc(100dvh-var(--kova-header-bottom,53px)-53px-env(safe-area-inset-bottom))] md:h-[calc(100dvh-var(--kova-header-bottom,57px))] overflow-hidden bg-white border border-l-0 border-[#ececec] rounded-r-[24px] shadow-[0_8px_28px_rgba(0,0,0,0.08)] flex flex-col ${
          mobileCatalogFilterOpen
            ? 'is-open translate-x-0 opacity-100 pointer-events-auto'
            : '-translate-x-full opacity-0 pointer-events-none'
        }`}
      >
        {renderFilterSections(true)}
      </aside>

      <aside
        aria-label="Catalog filters"
        aria-hidden={!desktopFilterOpen}
        className={`t-catalog-panel hidden lg:flex fixed left-0 top-[67px] z-40 w-[320px] max-h-[calc(100vh-77px)] overflow-hidden bg-white border border-l-0 border-[#ececec] rounded-r-[24px] shadow-[0_8px_28px_rgba(0,0,0,0.08)] flex-col ${
          desktopFilterOpen
            ? 'is-open translate-x-0 opacity-100 pointer-events-auto'
            : '-translate-x-full opacity-0 pointer-events-none'
        }`}
      >
        {renderFilterSections(false)}
      </aside>

      <div
        className={`t-catalog-push relative w-full ${
          mobileCatalogFilterOpen || desktopFilterOpen ? 'is-open' : ''
        } ${
          mobileCatalogFilterOpen
            ? 'translate-x-[min(300px,calc(82vw+8px))] lg:translate-x-0'
            : 'translate-x-0'
        } ${desktopFilterOpen ? 'lg:pl-[274px]' : 'lg:pl-0'}`}
      >
        {mobileCatalogFilterOpen && (
          <div
            aria-hidden="true"
            onClick={() => setMobileCatalogFilterOpen(false)}
            className="lg:hidden absolute inset-0 z-10 cursor-pointer"
          />
        )}
        <div className="flex-1 min-w-0 flex flex-col gap-1.5 md:gap-2.5">
          {isInitialLoading ? (
            <ProductGridSkeleton
              count={desktopFilterOpen ? 8 : 10}
              columnsClass={gridColsClass}
            />
          ) : paginatedProducts.length > 0 ? (
            <div className={`grid ${gridColsClass} gap-1.5 md:gap-2.5`}>
              {paginatedProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="bg-white border border-[#ececec] py-16 px-6 flex flex-col items-center text-center gap-2.5 sm:gap-3 rounded-[24px]">
              <div className="w-16 h-16 rounded-full bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center">
                <FigmaIcon name="search" className="w-8 h-8" />
              </div>
              <h2 className="text-[24px] font-semibold text-black">
                No matching products found
              </h2>
              <p className="text-[14.5px] text-[#767676] max-w-[440px]">
                Try adjusting or clearing your active filters to explore more
                products on Kova Marketplace.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[14px] font-semibold px-6 py-3 rounded-full transition-colors cursor-pointer"
                >
                  Clear all filters
                </button>
                <Link
                  to="/"
                  className="bg-white border border-[#ececec] hover:bg-[#f7f7f7] text-black text-[14px] font-semibold px-6 py-3 rounded-full transition-colors"
                >
                  Back to home
                </Link>
              </div>
            </div>
          )}

          {!isInitialLoading && lastPage > 1 && (
            <div className="flex items-center justify-center sm:justify-end gap-2 text-[12.5px] font-semibold text-[#ff6e20]">
              <span>
                Page {page} / {lastPage}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() =>
                    updateParams((next) => {
                      const prevPage = Math.max(1, page - 1);
                      if (prevPage <= 1) next.delete('page');
                      else next.set('page', String(prevPage));
                    }, false)
                  }
                  className="px-3 py-1 rounded-full bg-white border border-[#ececec] disabled:opacity-40 hover:bg-[#ffefe6] text-black hover:text-[#ff6e20] transition-colors cursor-pointer disabled:cursor-default"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={page >= lastPage}
                  onClick={() =>
                    updateParams((next) => {
                      const nextPage = Math.min(lastPage, page + 1);
                      next.set('page', String(nextPage));
                    }, false)
                  }
                  className="px-3 py-1 rounded-full bg-white border border-[#ececec] disabled:opacity-40 hover:bg-[#ffefe6] text-black hover:text-[#ff6e20] transition-colors cursor-pointer disabled:cursor-default"
                >
                  Next
                </button>
              </div>
            </div>
          )}

          {!isInitialLoading &&
            paginatedProducts.length > 0 &&
            page >= lastPage && (
              <p className="py-6 text-center text-[12.5px] font-medium text-[#979797] tracking-[0.02em]">
                -That all for now-
              </p>
            )}
        </div>
      </div>
    </div>
  );
}
