import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { FigmaIcon, type FigmaIconName } from '../../components/FigmaIcon';
import { ProductCard } from '../../components/ProductCard';
import { ProductGridSkeleton } from '../../components/Skeleton';
import { useStore } from '../../context/StoreContext';
import type { Category } from '../../types/marketplace';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';

const PER_PAGE = 20;

const PRICE_RANGES = [
  { id: 'any', label: 'Any Price', min: undefined, max: undefined, exclusiveMax: false },
  { id: 'under15', label: 'Under $15', min: undefined, max: 15, exclusiveMax: true },
  { id: '15to50', label: '$15 – $50', min: 15, max: 50, exclusiveMax: false },
  { id: '50to150', label: '$50 – $150', min: 50, max: 150, exclusiveMax: false },
] as const;

const SORT_OPTIONS = [
  { id: 'newest', label: 'Newest' },
  { id: 'price_low_to_high', label: 'Price: Low to High' },
  { id: 'price_high_to_low', label: 'Price: High to Low' },
  { id: 'name_asc', label: 'Name A–Z' },
] as const;

function findCategoryBySlug(cats: Category[], slug: string): Category | undefined {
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
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const [desktopFilterOpen, setDesktopFilterOpen] = useState(true);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [lastLocationKey, setLastLocationKey] = useState(location.key);

  const fromFilterBar = Boolean(
    (location.state as { fromFilterBar?: boolean } | null)?.fromFilterBar,
  );

  if (location.key !== lastLocationKey) {
    setLastLocationKey(location.key);
    if (!fromFilterBar) {
      setDesktopFilterOpen(true);
      setMobileFilterOpen(false);
    }
  }

  useBodyScrollLock(mobileFilterOpen);

  useEffect(() => {
    if (!mobileFilterOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileFilterOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileFilterOpen]);

  const initialQuery = searchParams.get('q') || '';
  const selectedCategory = searchParams.get('category') || '';
  const rawPrice = searchParams.get('price') || 'any';
  const priceRange = PRICE_RANGES.some((r) => r.id === rawPrice)
    ? rawPrice
    : 'any';
  const onlyVerified = searchParams.get('verified') === '1';
  const onlyPromo =
    searchParams.get('promo') === '1' || mode === 'promotion';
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

  const updateParams = (
    updater: (next: URLSearchParams) => void,
    resetPage = true,
  ) => {
    const next = new URLSearchParams(searchParams);
    updater(next);
    if (resetPage) {
      next.delete('page');
    }
    setSearchParams(next, { state: { fromFilterBar: true } });
  };

  const clearAllFilters = () => {
    setSearchParams({}, { state: { fromFilterBar: true } });
  };

  const verifiedStoreIds = useMemo(
    () => new Set(stores.filter((s) => s.is_verified).map((s) => s.id)),
    [stores],
  );

  const matchedCategory = useMemo(
    () =>
      selectedCategory
        ? findCategoryBySlug(categories, selectedCategory)
        : undefined,
    [categories, selectedCategory],
  );

  const categoryFilterSets = useMemo(() => {
    if (!selectedCategory) return null;
    const slugs = new Set<string>([selectedCategory]);
    const ids = new Set<number>();
    if (matchedCategory) {
      collectCategorySlugsAndIds(matchedCategory, slugs, ids);
    }
    return { slugs, ids };
  }, [selectedCategory, matchedCategory]);

  const filteredProducts = useMemo(() => {
    const q = initialQuery.trim().toLowerCase();
    const activePrice = PRICE_RANGES.find((r) => r.id === priceRange);

    const matched = products.filter((p) => {
      if (q) {
        const matchesQuery =
          p.name.toLowerCase().includes(q) ||
          (p.short_description && p.short_description.toLowerCase().includes(q)) ||
          (p.description && p.description.toLowerCase().includes(q)) ||
          p.category_name.toLowerCase().includes(q) ||
          p.store_name.toLowerCase().includes(q) ||
          (p.sku && p.sku.toLowerCase().includes(q));
        if (!matchesQuery) return false;
      }

      if (categoryFilterSets) {
        const matchesCat =
          categoryFilterSets.slugs.has(p.category_slug) ||
          (p.category_id !== null && categoryFilterSets.ids.has(p.category_id));
        if (!matchesCat) return false;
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
    } else {
      sorted.sort((a, b) => b.id - a.id);
    }

    return sorted;
  }, [
    products,
    initialQuery,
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
    (selectedCategory ? 1 : 0) +
    (onlyVerified ? 1 : 0) +
    (onlyPromo ? 1 : 0) +
    (onlyFreeDelivery ? 1 : 0) +
    (onlyInStock ? 1 : 0) +
    (priceRange !== 'any' ? 1 : 0);

  const hasActiveFilters = activeFilterCount > 0 || sortBy !== 'newest';
  const isInitialLoading = bootstrapping && products.length === 0;

  const categoryHeading = matchedCategory
    ? matchedCategory.name
    : selectedCategory
        .split('-')
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');

  const title = (() => {
    if (initialQuery.trim()) {
      return `Search results for “${initialQuery.trim()}”`;
    }
    if (selectedCategory) {
      return `Category: ${categoryHeading}`;
    }
    const collectionLabels: string[] = [];
    if (onlyVerified) collectionLabels.push('Verified Stores');
    if (onlyPromo) collectionLabels.push('Promotions & Deals');
    if (onlyFreeDelivery) collectionLabels.push('Free Delivery');
    if (collectionLabels.length > 0) {
      return collectionLabels.join(' · ');
    }
    return 'All Products · Kova Marketplace';
  })();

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

  const activePriceLabel =
    PRICE_RANGES.find((r) => r.id === priceRange)?.label ?? '';

  const activeChips: { key: string; label: string; onRemove: () => void }[] =
    [];
  if (initialQuery.trim()) {
    activeChips.push({
      key: 'q',
      label: `“${initialQuery.trim()}”`,
      onRemove: () => updateParams((next) => next.delete('q')),
    });
  }
  if (onlyVerified) {
    activeChips.push({
      key: 'verified',
      label: 'Verified Stores',
      onRemove: () => updateParams((next) => next.delete('verified')),
    });
  }
  if (onlyPromo) {
    activeChips.push({
      key: 'promo',
      label: 'Promotions',
      onRemove: () => updateParams((next) => next.delete('promo')),
    });
  }
  if (onlyFreeDelivery) {
    activeChips.push({
      key: 'free_delivery',
      label: 'Free Delivery',
      onRemove: () => updateParams((next) => next.delete('free_delivery')),
    });
  }
  if (onlyInStock) {
    activeChips.push({
      key: 'in_stock',
      label: 'In Stock Only',
      onRemove: () => updateParams((next) => next.delete('in_stock')),
    });
  }
  if (selectedCategory) {
    activeChips.push({
      key: 'category',
      label: categoryHeading,
      onRemove: () => updateParams((next) => next.delete('category')),
    });
  }
  if (priceRange !== 'any' && activePriceLabel) {
    activeChips.push({
      key: 'price',
      label: activePriceLabel,
      onRemove: () => updateParams((next) => next.delete('price')),
    });
  }

  const renderFilterSections = (isMobileDrawer = false) => (
    <>
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#f0f0f0]">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[15px] font-bold text-black">Filters</h2>
          {activeFilterCount > 0 && (
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#ff6e20] text-white text-[11px] font-bold inline-flex items-center justify-center">
              {activeFilterCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-[12px] font-semibold text-[#ff6e20] hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileFilterOpen(false)}
              aria-label="Close filters"
              className="w-8 h-8 rounded-full bg-[#f7f7f7] hover:bg-[#ffefe6] text-[#555555] hover:text-[#ff6e20] flex items-center justify-center transition-colors cursor-pointer"
            >
              <FigmaIcon name="x" className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setDesktopFilterOpen(false)}
              aria-label="Hide filters"
              className="w-7 h-7 rounded-full bg-[#f7f7f7] hover:bg-[#ffefe6] text-[#555555] hover:text-[#ff6e20] flex items-center justify-center transition-colors cursor-pointer"
            >
              <FigmaIcon name="chevron-left" className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-[11.5px] font-bold uppercase tracking-[0.04em] text-[#767676]">
          Collections
        </p>
        <div className="flex flex-col gap-1.5">
          {quickCollections.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.onToggle}
              className={`w-full px-3 py-2 rounded-full text-[12.5px] flex items-center gap-2 text-left transition-colors cursor-pointer ${
                item.active
                  ? item.activeClass
                  : 'bg-[#f7f7f7] text-black border border-transparent font-medium hover:bg-[#ffefe6] hover:text-[#ff6e20]'
              }`}
            >
              <FigmaIcon name={item.icon} className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {categories.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-[#f0f0f0] pt-3">
          <p className="text-[11.5px] font-bold uppercase tracking-[0.04em] text-[#767676]">
            Categories
          </p>
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() =>
                updateParams((next) => {
                  next.delete('category');
                })
              }
              className={`w-full px-3 py-1.5 rounded-full text-[12.5px] text-left transition-colors cursor-pointer ${
                selectedCategory === ''
                  ? 'bg-[#ff6e20] text-white font-semibold'
                  : 'bg-[#f7f7f7] text-black font-medium hover:bg-[#ffefe6] hover:text-[#ff6e20]'
              }`}
            >
              All
            </button>
            {categories.map((cat) => {
              const isExact = selectedCategory === cat.slug;
              const isAncestor =
                !isExact &&
                Boolean(selectedCategory && hasCategorySlug(cat, selectedCategory));

              return (
                <div key={cat.id} className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateParams((next) => {
                        next.set('category', cat.slug);
                      })
                    }
                    className={`w-full px-3 py-1.5 rounded-full text-[12.5px] text-left truncate transition-colors cursor-pointer ${
                      isExact
                        ? 'bg-[#ff6e20] text-white font-semibold'
                        : isAncestor
                          ? 'bg-[#ffefe6] text-[#ff6e20] font-semibold'
                          : 'bg-[#f7f7f7] text-black font-medium hover:bg-[#ffefe6] hover:text-[#ff6e20]'
                    }`}
                  >
                    {cat.name}
                  </button>
                  {cat.children &&
                    cat.children.length > 0 &&
                    (isExact || isAncestor) && (
                      <div className="pl-3 flex flex-col gap-1">
                        {cat.children.map((child) => (
                          <button
                            key={child.id}
                            type="button"
                            onClick={() =>
                              updateParams((next) => {
                                next.set('category', child.slug);
                              })
                            }
                            className={`w-full px-3 py-1 rounded-full text-[12px] text-left truncate transition-colors cursor-pointer ${
                              selectedCategory === child.slug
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
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 border-t border-[#f0f0f0] pt-3">
        <p className="text-[11.5px] font-bold uppercase tracking-[0.04em] text-[#767676]">
          Price Range
        </p>
        <div className="flex flex-wrap gap-1.5">
          {PRICE_RANGES.map((pr) => (
            <button
              key={pr.id}
              type="button"
              onClick={() =>
                updateParams((next) => {
                  if (pr.id === 'any') next.delete('price');
                  else next.set('price', pr.id);
                })
              }
              className={`px-3 py-1.5 rounded-full text-[12px] transition-colors cursor-pointer ${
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
        <p className="text-[11.5px] font-bold uppercase tracking-[0.04em] text-[#767676]">
          Sort By
        </p>
        <div className="flex flex-col gap-1">
          {SORT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() =>
                updateParams((next) => {
                  if (opt.id === 'newest') next.delete('sort');
                  else next.set('sort', opt.id);
                })
              }
              className={`w-full px-3 py-1.5 rounded-full text-[12.5px] text-left transition-colors cursor-pointer ${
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
    </>
  );

  const renderPaginationControls = () => (
    <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#ff6e20] shrink-0 whitespace-nowrap">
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
          className="px-3 py-1 rounded-full bg-[#f7f7f7] disabled:opacity-40 hover:bg-[#ffefe6] text-black hover:text-[#ff6e20] transition-colors cursor-pointer disabled:cursor-default"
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
          className="px-3 py-1 rounded-full bg-[#f7f7f7] disabled:opacity-40 hover:bg-[#ffefe6] text-black hover:text-[#ff6e20] transition-colors cursor-pointer disabled:cursor-default"
        >
          Next
        </button>
      </div>
    </div>
  );

  return (
    <div className="kova-container px-2.5 lg:px-[10px] pt-[14px] pb-7">
      {!desktopFilterOpen && (
        <button
          type="button"
          onClick={() => setDesktopFilterOpen(true)}
          aria-label="Open filters"
          className="hidden lg:flex fixed left-0 top-[calc(50%+50px)] -translate-y-1/2 z-40 bg-white border border-l-0 border-[#ececec] rounded-r-[17px] shadow-[0_8px_28px_rgba(0,0,0,0.08)] py-3 px-2.5 flex-col items-center gap-1.5 text-[#222222] hover:bg-[#ffefe6] hover:text-[#ff6e20] transition-colors cursor-pointer"
        >
          <FigmaIcon name="chevron-right" className="w-5 h-5" />
          {activeFilterCount > 0 && (
            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#ff6e20] text-white text-[10.5px] font-bold inline-flex items-center justify-center leading-none">
              {activeFilterCount}
            </span>
          )}
        </button>
      )}

      {mobileFilterOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Catalog filters"
        >
          <div
            onClick={() => setMobileFilterOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px] touch-none"
          />
          <aside className="relative z-10 w-[min(300px,86vw)] h-full bg-white border-r border-[#ececec] rounded-r-[24px] p-4 shadow-[0_12px_36px_rgba(0,0,0,0.16)] overflow-y-auto overscroll-contain no-scrollbar flex flex-col gap-4">
            {renderFilterSections(true)}
          </aside>
        </div>
      )}

      <div className="flex items-start gap-4">
        {desktopFilterOpen && (
          <aside
            aria-label="Catalog filters"
            className="hidden lg:flex w-[264px] shrink-0 sticky top-[114px] self-start max-h-[calc(100vh-132px)] overflow-y-auto no-scrollbar bg-white border border-[#ececec] rounded-[24px] p-4 shadow-[0_8px_28px_rgba(0,0,0,0.06)] flex-col gap-4"
          >
            {renderFilterSections(false)}
          </aside>
        )}

        <div className="flex-1 min-w-0 flex flex-col gap-3.5">
          <section className="bg-white border border-[#ececec] rounded-[24px] px-4 py-3.5 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0">
                <h1 className="text-[19px] sm:text-[20px] font-bold text-black leading-[1.35] break-words">
                  {title}
                </h1>
                <p className="text-[12.5px] text-[#767676]">
                  {isInitialLoading
                    ? 'Loading products...'
                    : `${total} matching product${total === 1 ? '' : 's'}`}
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(true)}
                  className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#f7f7f7] hover:bg-[#ffefe6] text-black hover:text-[#ff6e20] text-[12.5px] font-semibold transition-colors cursor-pointer"
                >
                  <FigmaIcon name="sliders" className="w-3.5 h-3.5" />
                  <span>Filters</span>
                  {activeFilterCount > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#ff6e20] text-white text-[10.5px] font-bold inline-flex items-center justify-center leading-none">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
                {renderPaginationControls()}
              </div>
            </div>

            {activeChips.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-[#f0f0f0]">
                {activeChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.onRemove}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ffefe6] text-[#ff6e20] text-[11.5px] font-semibold hover:bg-[#ffdfcd] transition-colors cursor-pointer"
                  >
                    <span>{chip.label}</span>
                    <FigmaIcon name="x" className="w-3 h-3" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-[12px] font-semibold text-[#ff6e20] hover:underline px-1.5 py-1 cursor-pointer"
                >
                  Reset
                </button>
              </div>
            )}
          </section>

          {isInitialLoading ? (
            <ProductGridSkeleton
              count={desktopFilterOpen ? 8 : 10}
              columnsClass={gridColsClass}
            />
          ) : paginatedProducts.length > 0 ? (
            <div className={`grid ${gridColsClass} gap-2.5`}>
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
        </div>
      </div>
    </div>
  );
}
