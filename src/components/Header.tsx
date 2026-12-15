import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useClientDrawer } from '../context/ClientDrawerContext';
import { useStore } from '../context/StoreContext';
import { optimizeImageUrl } from '../utils/imageOptimization';
import { useDebouncedValue } from '../utils/useDebouncedValue';
import { FigmaIcon } from './FigmaIcon';
import { KovaLogo } from './KovaLogo';
import { TransitionDropdown } from './TransitionPrimitives';
import { VerifiedBadge } from './VerifiedBadge';

const DEFAULT_PRODUCT_PLACEHOLDERS = [
  'T-shirt, Phone case, Pants ...',
  'Wireless Earbuds & Audio',
  'Skincare & Daily Essentials',
  'Sneakers & Casual Shoes',
  'Laptops & Accessories',
  'Smart Home Appliances',
];

const DEFAULT_STORE_PLACEHOLDERS = [
  'Search official stores...',
  'Search verified Cambodia stores...',
  'Search electronics & fashion shops...',
];

function LocaleFlag({ code }: { code: 'gb' | 'kh' }) {
  if (code === 'kh') {
    return (
      <svg
        viewBox="0 0 24 16"
        aria-hidden="true"
        className="w-[18px] h-[12px] rounded-[2px] shrink-0 overflow-hidden shadow-[0_0_0_0.5px_rgba(0,0,0,0.12)]"
      >
        <rect width="24" height="16" fill="#032EA1" />
        <rect y="4" width="24" height="8" fill="#E00025" />
        <path
          d="M7.2 11.2V9.8h1.1V8.1l.9-.9.9.9v1.7h.9V7.3l1-1.3 1 1.3v2.5h.9V8.1l.9-.9.9.9v1.7h1.1v1.4H7.2z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 16"
      aria-hidden="true"
      className="w-[18px] h-[12px] rounded-[2px] shrink-0 overflow-hidden shadow-[0_0_0_0.5px_rgba(0,0,0,0.12)]"
    >
      <rect width="24" height="16" fill="#012169" />
      <path d="M0 0L24 16M24 0L0 16" stroke="#FFFFFF" strokeWidth="3.2" />
      <path d="M0 0L24 16M24 0L0 16" stroke="#C8102E" strokeWidth="1.6" />
      <path d="M12 0V16M0 8H24" stroke="#FFFFFF" strokeWidth="5.2" />
      <path d="M12 0V16M0 8H24" stroke="#C8102E" strokeWidth="3.0" />
    </svg>
  );
}

export function Header() {
  const {
    bootstrapping,
    isSignedIn,
    user,
    products,
    stores,
    unreadNotificationsCount,
    showToast,
  } = useStore();
  const {
    activeDrawer,
    mobileCatalogFilterOpen,
    toggleMobileCatalogFilter,
    openNotifications,
  } = useClientDrawer();
  const { pathname } = useLocation();
  const isCatalogPage = pathname === '/products';
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [searchScope, setSearchScope] = useState<'product' | 'store'>(
    'product',
  );
  const [showScopeMenu, setShowScopeMenu] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [placeholderTick, setPlaceholderTick] = useState(0);
  const [language, setLanguage] = useState<'English' | 'ខ្មែរ'>('English');
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [currency, setCurrency] = useState<'USD' | 'KHR'>('USD');
  const [showCurrencyMenu, setShowCurrencyMenu] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const scopeRef = useRef<HTMLDivElement>(null);
  const langRef = useRef<HTMLDivElement>(null);
  const currencyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) {
        setShowSuggestions(false);
      }
      if (scopeRef.current && !scopeRef.current.contains(target)) {
        setShowScopeMenu(false);
      }
      if (langRef.current && !langRef.current.contains(target)) {
        setShowLangMenu(false);
      }
      if (currencyRef.current && !currencyRef.current.contains(target)) {
        setShowCurrencyMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSuggestions(false);
        setShowScopeMenu(false);
        setShowLangMenu(false);
        setShowCurrencyMenu(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const debouncedQuery = useDebouncedValue(query, 180);

  const placeholders = useMemo(() => {
    if (searchScope === 'store') {
      const seen = new Set<string>();
      const storeSuggestions: string[] = [];
      const sortedStores = [...stores].sort(
        (a, b) => Number(b.is_verified) - Number(a.is_verified),
      );
      for (const s of sortedStores) {
        const clean = s.name.trim();
        if (!clean) continue;
        const prompt = `Search ${clean}...`;
        if (!seen.has(prompt.toLowerCase())) {
          seen.add(prompt.toLowerCase());
          storeSuggestions.push(prompt);
          if (storeSuggestions.length >= 5) break;
        }
      }
      return storeSuggestions.length >= 2
        ? storeSuggestions
        : DEFAULT_STORE_PLACEHOLDERS;
    }

    const seen = new Set<string>(['t-shirt, phone case, pants ...']);
    const productSuggestions: string[] = ['T-shirt, Phone case, Pants ...'];
    for (const p of products) {
      if (!p.in_stock) continue;
      const raw = p.name.trim();
      if (!raw) continue;
      const label = raw.length > 36 ? `${raw.slice(0, 35).trimEnd()}…` : raw;
      if (!seen.has(label.toLowerCase())) {
        seen.add(label.toLowerCase());
        productSuggestions.push(label);
        if (productSuggestions.length >= 6) break;
      }
    }
    return productSuggestions.length >= 2
      ? productSuggestions
      : DEFAULT_PRODUCT_PLACEHOLDERS;
  }, [searchScope, products, stores]);

  useEffect(() => {
    if (query.length > 0 || placeholders.length <= 1) return;
    const id = window.setInterval(() => {
      setPlaceholderTick((t) => t + 1);
    }, 3000);
    return () => window.clearInterval(id);
  }, [placeholders.length, query.length]);

  const currentPlaceholder =
    placeholders[placeholderTick % placeholders.length] ?? '';
  const previousPlaceholder =
    placeholders[
      (placeholderTick - 1 + placeholders.length) % placeholders.length
    ] ?? '';

  const matchedProducts = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category_name.toLowerCase().includes(q),
      )
      .slice(0, 5);
  }, [debouncedQuery, products]);

  const matchedStores = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return [];
    return stores.filter((s) => s.name.toLowerCase().includes(q)).slice(0, 5);
  }, [debouncedQuery, stores]);

  const handleSearch = (term?: string) => {
    const value = (term ?? query).trim();
    setShowSuggestions(false);
    setShowScopeMenu(false);
    if (searchScope === 'store') {
      if (value) {
        setQuery(value);
        navigate(`/products?verified=1&q=${encodeURIComponent(value)}`);
      } else {
        navigate('/products?verified=1');
      }
      return;
    }
    if (value) {
      setQuery(value);
      navigate(`/products?q=${encodeURIComponent(value)}`);
    } else {
      navigate('/products');
    }
  };

  const isSellerOrPending = Boolean(
    user &&
    (user.roles?.includes('store_owner') ||
      (user.store && user.store.status !== 'rejected')),
  );

  return (
    <>
      {!isCatalogPage && (
        <div className="relative z-[55] w-full bg-gradient-to-r from-[#d74012] via-[#eb5316] to-[#ff6e20] text-white">
          <div aria-hidden="true" className="kova-floor-layer" />
          <div className="hidden relative z-10 kova-container px-3.5 md:px-[64px] h-[28px] md:h-[32px] items-center justify-center md:justify-between gap-4">
            <div className="hidden md:flex items-center gap-5 shrink-0">
              <div ref={langRef} className="flex items-center relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowCurrencyMenu(false);
                    setShowLangMenu((v) => !v);
                  }}
                  aria-expanded={showLangMenu}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-[5px] text-[12.5px] font-normal tracking-[-0.2px] text-white hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <LocaleFlag code={language === 'English' ? 'gb' : 'kh'} />
                  <span>{language}</span>
                  <FigmaIcon
                    name="chevron-down"
                    className="w-[13px] h-[13px] text-white"
                  />
                </button>

                <TransitionDropdown
                  open={showLangMenu}
                  origin="top-left"
                  className="absolute left-0 top-[26px] w-[164px] bg-white border border-[#ececec] rounded-[14px] shadow-xl p-1.5 z-50 text-black flex flex-col gap-0.5"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setLanguage('English');
                      setShowLangMenu(false);
                    }}
                    className={`w-full px-3 py-2 rounded-[10px] text-left text-[13px] transition-colors inline-flex items-center gap-2 ${
                      language === 'English'
                        ? 'bg-[#ffefe6] text-[#ff6e20] font-medium'
                        : 'hover:bg-[#f7f7f7] text-black'
                    }`}
                  >
                    <LocaleFlag code="gb" />
                    <span>English</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setLanguage('ខ្មែរ');
                      setShowLangMenu(false);
                      showToast(
                        'Khmer translation is coming soon — English remains available.',
                      );
                    }}
                    className={`w-full px-3 py-2 rounded-[10px] text-left text-[13px] transition-colors inline-flex items-center gap-2 ${
                      language === 'ខ្មែរ'
                        ? 'bg-[#ffefe6] text-[#ff6e20] font-medium'
                        : 'hover:bg-[#f7f7f7] text-black'
                    }`}
                  >
                    <LocaleFlag code="kh" />
                    <span>ខ្មែរ (Khmer)</span>
                  </button>
                </TransitionDropdown>
              </div>

              <div ref={currencyRef} className="flex items-center relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowLangMenu(false);
                    setShowCurrencyMenu((v) => !v);
                  }}
                  aria-expanded={showCurrencyMenu}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-[4px] text-[12.5px] font-normal tracking-[-0.2px] text-white hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <span>{currency === 'USD' ? '$ USD' : '៛ KHR'}</span>
                  <FigmaIcon
                    name="chevron-down"
                    className="w-[13px] h-[13px] text-white"
                  />
                </button>

                <TransitionDropdown
                  open={showCurrencyMenu}
                  origin="top-left"
                  className="absolute left-0 top-[26px] w-[164px] bg-white border border-[#ececec] rounded-[14px] shadow-xl p-1.5 z-50 text-black flex flex-col gap-0.5"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setCurrency('USD');
                      setShowCurrencyMenu(false);
                    }}
                    className={`w-full px-3 py-2 rounded-[10px] text-left text-[13px] transition-colors ${
                      currency === 'USD'
                        ? 'bg-[#ffefe6] text-[#ff6e20] font-medium'
                        : 'hover:bg-[#f7f7f7] text-black'
                    }`}
                  >
                    $ USD
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setCurrency('KHR');
                      setShowCurrencyMenu(false);
                      showToast(
                        'KHR storefront display is coming soon — checkout supports Bakong KHQR in KHR.',
                      );
                    }}
                    className={`w-full px-3 py-2 rounded-[10px] text-left text-[13px] transition-colors ${
                      currency === 'KHR'
                        ? 'bg-[#ffefe6] text-[#ff6e20] font-medium'
                        : 'hover:bg-[#f7f7f7] text-black'
                    }`}
                  >
                    ៛ KHR
                  </button>
                </TransitionDropdown>
              </div>
            </div>

            <Link
              to="/products?promo=1"
              className="text-[11.5px] md:text-[12.5px] font-normal tracking-[-0.2px] text-white hover:opacity-90 transition-opacity whitespace-nowrap truncate md:hidden lg:inline-flex items-center"
            >
              🎫 Get 20% off voucher for new user 🔥
            </Link>

            <nav
              aria-label="Utility links"
              className="hidden md:flex items-center gap-4 lg:gap-5 text-[12.5px] font-normal tracking-[-0.2px] text-white whitespace-nowrap shrink-0"
            >
              <Link to="/about" className="hover:opacity-85 transition-opacity">
                About
              </Link>
              <Link to="/help" className="hover:opacity-85 transition-opacity">
                Help
              </Link>
              <Link
                to="/help#faq"
                className="hover:opacity-85 transition-opacity"
              >
                FAQ
              </Link>
              <Link
                to={isSellerOrPending ? '/seller' : '/become-a-seller'}
                className="hover:opacity-85 transition-opacity"
              >
                {isSellerOrPending ? 'Seller Center' : 'Become a Seller'}
              </Link>
            </nav>
          </div>
        </div>
      )}

      <header
        data-kova-header="true"
        className="sticky top-0 z-50 w-full bg-white backdrop-blur-[12px]"
      >
        <div className="kova-container px-3 md:px-[56px] h-[52px] md:h-[56px] flex items-center justify-between gap-2 md:gap-4">
          <div className="hidden md:block shrink-0">
            <KovaLogo size="sm" linkState={{ allowStorefront: true }} />
          </div>

          <div
            ref={searchRef}
            className="relative flex-1 min-w-0 max-w-[740px] md:mx-auto"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSearch();
              }}
              className="flex items-center h-[38px] md:h-[40px] rounded-[12px] border-[1.5px] border-[#ff6e20] bg-white p-[2.5px] md:p-[3px] gap-1.5 md:gap-2 focus-within:ring-2 focus-within:ring-[#ff6e20]/15"
            >
              <div
                ref={scopeRef}
                className="relative flex items-center h-full shrink-0"
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowSuggestions(false);
                    setShowScopeMenu((v) => !v);
                  }}
                  aria-expanded={showScopeMenu}
                  aria-haspopup="menu"
                  className="h-full pl-2.5 pr-1.5 md:pl-3 md:pr-2 inline-flex items-center gap-1 text-[12.5px] md:text-[13px] font-medium text-[#111111] hover:text-[#ff6e20] transition-colors cursor-pointer"
                >
                  <span>{searchScope === 'store' ? 'Store' : 'Product'}</span>
                  <FigmaIcon
                    name="chevron-down"
                    className="w-3.5 h-3.5 text-[#555555]"
                  />
                </button>

                <TransitionDropdown
                  open={showScopeMenu}
                  origin="top-left"
                  className="absolute left-0 top-[40px] w-[124px] bg-white border border-[#ececec] rounded-[12px] shadow-xl p-1 z-50 text-black flex flex-col gap-0.5"
                >
                  {(
                    [
                      { id: 'product' as const, label: 'Product' },
                      { id: 'store' as const, label: 'Store' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setSearchScope(opt.id);
                        setPlaceholderTick(0);
                        setShowScopeMenu(false);
                      }}
                      className={`w-full px-3 py-1.5 rounded-[8px] text-left text-[12.5px] transition-colors cursor-pointer ${
                        searchScope === opt.id
                          ? 'bg-[#ffefe6] text-[#ff6e20] font-semibold'
                          : 'hover:bg-[#f7f7f7] text-black'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </TransitionDropdown>
              </div>

              <span
                aria-hidden="true"
                className="w-px h-4 bg-[#e5e5e5] shrink-0"
              />

              <div className="relative flex-1 min-w-0 h-full flex items-center overflow-hidden">
                <input
                  type="text"
                  maxLength={120}
                  value={query}
                  aria-label={
                    searchScope === 'store'
                      ? 'Search stores'
                      : 'Search products'
                  }
                  onFocus={() => setShowSuggestions(true)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setShowSuggestions(true);
                  }}
                  className="w-full h-full bg-transparent px-1 text-[12.5px] md:text-[13.5px] text-black tracking-[-0.22px] outline-none min-w-0"
                />
                {query.length === 0 && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute inset-0 px-1 flex items-center overflow-hidden text-[12.5px] md:text-[13.5px] text-[#ababab] tracking-[-0.22px]"
                  >
                    {placeholderTick > 0 ? (
                      <>
                        <span
                          key={`out-${searchScope}-${placeholderTick}`}
                          className="t-placeholder-out absolute inset-x-1 truncate"
                        >
                          {previousPlaceholder}
                        </span>
                        <span
                          key={`in-${searchScope}-${placeholderTick}`}
                          className="t-placeholder-in absolute inset-x-1 truncate"
                        >
                          {currentPlaceholder}
                        </span>
                      </>
                    ) : (
                      <span className="truncate w-full">
                        {currentPlaceholder}
                      </span>
                    )}
                  </span>
                )}
              </div>
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="p-1 text-[#979797] hover:text-black shrink-0 cursor-pointer"
                  aria-label="Clear search"
                >
                  <FigmaIcon name="x" className="w-3.5 h-3.5" />
                </button>
              )}
              {isCatalogPage ? (
                <>
                  <button
                    type="button"
                    onClick={toggleMobileCatalogFilter}
                    aria-expanded={mobileCatalogFilterOpen}
                    aria-label="Toggle filters"
                    className="lg:hidden h-full px-3 rounded-[9px] bg-[#ff6e20] hover:bg-[#e85d12] transition-colors flex items-center justify-center shrink-0 text-white cursor-pointer"
                  >
                    <FigmaIcon name="sliders" className="w-4 h-4 text-white" />
                  </button>
                  <button
                    type="submit"
                    className="hidden lg:flex h-full px-4 md:px-5 rounded-[9px] bg-[#ff6e20] hover:bg-[#e85d12] transition-colors items-center justify-center shrink-0 text-white text-[13px] md:text-[13.5px] font-semibold cursor-pointer"
                  >
                    Search
                  </button>
                </>
              ) : (
                <button
                  type="submit"
                  className="h-full px-3.5 md:px-5 rounded-[9px] bg-[#ff6e20] hover:bg-[#e85d12] transition-colors flex items-center justify-center shrink-0 text-white text-[13px] md:text-[13.5px] font-semibold cursor-pointer"
                >
                  Search
                </button>
              )}
            </form>

            <TransitionDropdown
              open={showSuggestions && query.trim().length > 0}
              origin="top-center"
              role="region"
              ariaLabel="Search suggestions"
              className="absolute left-0 right-0 top-[44px] md:top-[46px] bg-white border border-[#ececec] rounded-[14px] shadow-xl p-3 z-50"
            >
              {searchScope === 'store' ? (
                matchedStores.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-[12px] text-[#767676] px-2">
                      <span>Matching stores</span>
                      <button
                        type="button"
                        onClick={() => handleSearch()}
                        className="text-[#ff6e20] font-semibold hover:underline cursor-pointer"
                      >
                        View all results
                      </button>
                    </div>
                    {matchedStores.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setShowSuggestions(false);
                          navigate(`/store/${s.slug}`);
                        }}
                        className="flex items-center gap-3 p-2 rounded-[10px] hover:bg-[#f7f7f7] text-left transition-colors cursor-pointer"
                      >
                        {s.logo ? (
                          <img
                            src={optimizeImageUrl(s.logo, 120)}
                            alt={s.name}
                            loading="lazy"
                            decoding="async"
                            className="w-9 h-9 rounded-full object-cover shrink-0 border border-[#ececec]"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center shrink-0 border border-[#ececec]">
                            <FigmaIcon name="home" className="w-4 h-4" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0 flex items-center gap-1.5">
                          <p className="text-[13.5px] font-medium text-black truncate">
                            {s.name}
                          </p>
                          {s.is_verified && <VerifiedBadge size="xs" />}
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-[13px] text-[#767676] px-2 py-1">
                    Press Enter to search stores for “{query}”
                  </p>
                )
              ) : matchedProducts.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[12px] text-[#767676] px-2">
                    <span>Matching products</span>
                    <button
                      type="button"
                      onClick={() => handleSearch()}
                      className="text-[#ff6e20] font-semibold hover:underline cursor-pointer"
                    >
                      View all results
                    </button>
                  </div>
                  {matchedProducts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setShowSuggestions(false);
                        navigate(`/product/${p.slug}`);
                      }}
                      className="flex items-center gap-3 p-2 rounded-[10px] hover:bg-[#f7f7f7] text-left transition-colors cursor-pointer"
                    >
                      {p.image ? (
                        <img
                          src={optimizeImageUrl(p.image, 120)}
                          alt={p.name}
                          loading="lazy"
                          decoding="async"
                          className="w-10 h-10 rounded-[10px] object-cover shrink-0 border border-[#ececec]"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-[10px] bg-[#f7f7f7] border border-[#ececec] shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-[13.5px] font-medium text-black truncate">
                          {p.name}
                        </p>
                        <p className="text-[11.5px] text-[#767676] truncate">
                          {p.store_name}
                        </p>
                      </div>
                      <span className="text-[14px] font-bold text-[#ff6e20] shrink-0">
                        ${p.price.toFixed(2)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-[#767676] px-2 py-1">
                  Press Enter to search “{query}”
                </p>
              )}
            </TransitionDropdown>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openNotifications({ toggle: true })}
              aria-label="Notifications"
              title="Notifications"
              className={`md:hidden relative w-[36px] h-[36px] rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                activeDrawer === 'notifications'
                  ? 'bg-[#ffefe6] border-[#ffdfcd] text-[#ff6e20]'
                  : 'bg-[#f7f7f7] border-[#ececec] hover:bg-[#ffefe6] hover:text-[#ff6e20] text-[#222222]'
              }`}
            >
              <FigmaIcon name="bell" className="w-[17px] h-[17px]" />
              {!bootstrapping && isSignedIn && unreadNotificationsCount > 0 && (
                <span className="t-badge-pop absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#ff6e20] text-white text-[9.5px] leading-none font-bold flex items-center justify-center border border-white">
                  {unreadNotificationsCount > 99
                    ? '99+'
                    : unreadNotificationsCount}
                </span>
              )}
            </button>
            <div
              className="hidden md:block w-[104px] shrink-0"
              aria-hidden="true"
            />
          </div>
        </div>
      </header>
    </>
  );
}
