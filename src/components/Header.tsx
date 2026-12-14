import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useClientDrawer } from '../context/ClientDrawerContext';
import { useStore } from '../context/StoreContext';
import { getAuthToken } from '../services/api';
import { optimizeImageUrl } from '../utils/imageOptimization';
import { useDebouncedValue } from '../utils/useDebouncedValue';
import { FigmaIcon, type FigmaIconName } from './FigmaIcon';
import { KovaLogo } from './KovaLogo';
import { ProfilePillSkeleton } from './Skeleton';
import { TransitionDropdown } from './TransitionPrimitives';
import { VerifiedBadge } from './VerifiedBadge';

interface ProfileMenuEntry {
  key: string;
  label: string;
  icon: FigmaIconName;
  to?: string;
  onSelect?: () => void;
  rightSlot?: ReactNode;
  danger?: boolean;
}

const MENU_ROW_BASE =
  'group w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-[16px] text-[14.5px] font-medium transition-colors text-left';

function ProfileMenuItem({
  item,
  onClose,
}: {
  item: ProfileMenuEntry;
  onClose: () => void;
}) {
  const rowTone = item.danger
    ? 'text-[#171717] hover:bg-[#fdecec] hover:text-[#e5322d]'
    : 'text-[#171717] hover:bg-[#f4f4f4]';
  const iconTone = item.danger
    ? 'text-[#222222] group-hover:text-[#e5322d]'
    : 'text-[#222222]';

  const content = (
    <>
      <span className="inline-flex items-center gap-3 min-w-0">
        <FigmaIcon
          name={item.icon}
          className={`w-[18px] h-[18px] shrink-0 transition-colors ${iconTone}`}
        />
        <span className="truncate">{item.label}</span>
      </span>
      {item.rightSlot}
    </>
  );

  if (item.to) {
    return (
      <Link
        to={item.to}
        role="menuitem"
        onClick={onClose}
        className={`${MENU_ROW_BASE} ${rowTone}`}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        onClose();
        item.onSelect?.();
      }}
      className={`${MENU_ROW_BASE} ${rowTone}`}
    >
      {content}
    </button>
  );
}

function formatBadgeCount(count: number): string {
  return count > 99 ? '99+' : String(count);
}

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
    addresses,
    orders,
    wishlistIds,
    notifications,
    unreadNotificationsCount,
    signOut,
    showToast,
  } = useStore();
  const {
    activeDrawer,
    mobileCatalogFilterOpen,
    toggleMobileCatalogFilter,
    openWishlist,
    openMessages,
    openNotifications,
  } = useClientDrawer();
  const { pathname } = useLocation();
  const isCatalogPage = pathname === '/products';
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [language, setLanguage] = useState<'English' | 'ខ្មែរ'>('English');
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [currency, setCurrency] = useState<'USD' | 'KHR'>('USD');
  const [showCurrencyMenu, setShowCurrencyMenu] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const langRef = useRef<HTMLDivElement>(null);
  const currencyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) {
        setShowSuggestions(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setShowProfileMenu(false);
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
        setShowProfileMenu(false);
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

  const handleSearch = (term?: string) => {
    const value = (term ?? query).trim();
    setShowSuggestions(false);
    if (value) {
      setQuery(value);
      navigate(`/products?q=${encodeURIComponent(value)}`);
    } else {
      navigate('/products');
    }
  };

  const initials = (user?.name || 'U')
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isAdmin = Boolean(
    user?.roles?.includes('admin') || user?.roles?.includes('root_admin'),
  );
  const isApprovedSeller = Boolean(user?.store?.status === 'approved');
  const isSellerOrPending = Boolean(
    user &&
    (user.roles?.includes('store_owner') ||
      (user.store && user.store.status !== 'rejected')),
  );

  const activeOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) => !['delivered', 'cancelled', 'refunded'].includes(o.status),
      ).length,
    [orders],
  );
  const unreadMessagesCount = useMemo(
    () =>
      notifications.filter((n) => !n.read_at && n.type === 'message').length,
    [notifications],
  );
  const wishlistCount = wishlistIds.length;

  const activityMenuItems: ProfileMenuEntry[] = [
    {
      key: 'profile',
      label: 'Profile',
      icon: 'user',
      to: '/account/profile',
    },
    {
      key: 'orders',
      label: 'Orders',
      icon: 'package',
      to: '/account/orders',
      rightSlot:
        activeOrdersCount > 0 ? (
          <span className="bg-[#ffefe6] text-[#ff6e20] text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0">
            {formatBadgeCount(activeOrdersCount)}
          </span>
        ) : undefined,
    },
    {
      key: 'wishlist',
      label: 'Wishlist',
      icon: 'heart',
      onSelect: () => openWishlist(),
      rightSlot:
        wishlistCount > 0 ? (
          <span className="bg-[#f4f4f4] group-hover:bg-white text-[#555555] text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0">
            {formatBadgeCount(wishlistCount)}
          </span>
        ) : undefined,
    },
    {
      key: 'messages',
      label: 'Messages',
      icon: 'message-square',
      onSelect: () => openMessages(),
      rightSlot:
        unreadMessagesCount > 0 ? (
          <span className="bg-[#ffefe6] text-[#ff6e20] text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0">
            {formatBadgeCount(unreadMessagesCount)}
          </span>
        ) : undefined,
    },
    {
      key: 'notifications',
      label: 'Notifications',
      icon: 'bell',
      onSelect: () => openNotifications(),
      rightSlot:
        unreadNotificationsCount > 0 ? (
          <span className="bg-[#ffefe6] text-[#ff6e20] text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0">
            {formatBadgeCount(unreadNotificationsCount)}
          </span>
        ) : undefined,
    },
  ];

  const workspaceMenuItems: ProfileMenuEntry[] = [
    ...(isAdmin
      ? [
          {
            key: 'admin',
            label: 'Admin Console',
            icon: 'shield' as const,
            to: '/admin',
            rightSlot: (
              <span className="bg-[#171717] text-white text-[10.5px] font-bold tracking-[0.03em] px-2 py-0.5 rounded-[7px] inline-flex items-center gap-1 shrink-0">
                <FigmaIcon name="zap" className="w-3 h-3 text-[#ff6e20]" />
                ADMIN
              </span>
            ),
          },
        ]
      : []),
    ...(isApprovedSeller
      ? [
          {
            key: 'seller-center',
            label: 'Seller Center',
            icon: 'shopping-bag' as const,
            to: '/seller',
            rightSlot: (
              <span className="bg-[#ffefe6] border border-[#ffdfcd] text-[#ff6e20] text-[10.5px] font-bold tracking-[0.03em] px-2 py-0.5 rounded-[7px] inline-flex items-center gap-1 shrink-0">
                <FigmaIcon name="zap" className="w-3 h-3" />
                SELLER
              </span>
            ),
          },
        ]
      : []),
    ...(!isAdmin && !isApprovedSeller
      ? [
          {
            key: 'sell-on-kova',
            label: 'Sell on Kova',
            icon: 'shopping-bag' as const,
            to: isSellerOrPending ? '/seller' : '/become-a-seller',
            rightSlot: (
              <span className="bg-[#ffefe6] border border-[#ffdfcd] text-[#ff6e20] text-[10.5px] font-bold tracking-[0.03em] px-2 py-0.5 rounded-[7px] inline-flex items-center gap-1 shrink-0">
                <FigmaIcon name="zap" className="w-3 h-3" />
                {isSellerOrPending ? 'PENDING' : 'SELLER'}
              </span>
            ),
          },
        ]
      : []),
    {
      key: 'settings',
      label: 'Settings',
      icon: 'sliders',
      to: '/account/security',
    },
    {
      key: 'help-center',
      label: 'Help center',
      icon: 'help-circle',
      to: '/help',
    },
  ];

  const dangerMenuItem: ProfileMenuEntry = {
    key: 'sign-out',
    label: 'Sign out',
    icon: 'log-out',
    danger: true,
    onSelect: () => {
      void signOut()
        .catch(() => {})
        .finally(() => navigate('/login'));
    },
  };

  const deliveryLabel =
    isSignedIn && addresses.length > 0
      ? (addresses.find((a) => a.is_default) ?? addresses[0])?.province ||
        'Cambodia'
      : 'Cambodia';

  return (
    <header
      data-kova-header="true"
      className="sticky top-0 z-50 w-full bg-white/95 backdrop-blur-[12px] border-b border-[#ececec]"
    >
      <div className="relative w-full bg-gradient-to-r from-[#d74012] via-[#eb5316] to-[#ff6e20] text-white">
        <div aria-hidden="true" className="kova-floor-layer" />
        <div className="relative z-10 kova-container px-3.5 md:px-5 h-[34px] md:h-[40px] flex items-center justify-center md:justify-between gap-4">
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
                className="inline-flex items-center gap-[6px] text-[14px] font-normal tracking-[-0.28px] text-white hover:opacity-90 transition-opacity cursor-pointer"
              >
                <LocaleFlag code={language === 'English' ? 'gb' : 'kh'} />
                <span>{language}</span>
                <FigmaIcon
                  name="chevron-down"
                  className="w-[14px] h-[14px] text-white"
                />
              </button>

              <TransitionDropdown
                open={showLangMenu}
                origin="top-left"
                className="absolute left-0 top-[30px] w-[164px] bg-white border border-[#ececec] rounded-[14px] shadow-xl p-1.5 z-50 text-black flex flex-col gap-0.5"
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
                className="inline-flex items-center gap-[5px] text-[14px] font-normal tracking-[-0.28px] text-white hover:opacity-90 transition-opacity cursor-pointer"
              >
                <span>{currency === 'USD' ? '$ USD' : '៛ KHR'}</span>
                <FigmaIcon
                  name="chevron-down"
                  className="w-[14px] h-[14px] text-white"
                />
              </button>

              <TransitionDropdown
                open={showCurrencyMenu}
                origin="top-left"
                className="absolute left-0 top-[30px] w-[164px] bg-white border border-[#ececec] rounded-[14px] shadow-xl p-1.5 z-50 text-black flex flex-col gap-0.5"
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
            className="text-[12px] md:text-[14px] font-normal tracking-[-0.28px] text-white hover:opacity-90 transition-opacity whitespace-nowrap truncate md:hidden lg:inline-flex items-center"
          >
            🎫 Get 20% off voucher for new user 🔥
          </Link>

          <nav
            aria-label="Utility links"
            className="hidden md:flex items-center gap-5 lg:gap-[24px] text-[14px] font-normal tracking-[-0.28px] text-white whitespace-nowrap shrink-0"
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

      <div className="kova-container px-3.5 md:px-5 h-[60px] flex items-center justify-between gap-2.5 md:gap-5">
        <div className="hidden md:block shrink-0">
          <KovaLogo size="md" linkState={{ allowStorefront: true }} />
        </div>

        <div ref={searchRef} className="relative flex-1 min-w-0 max-w-[767px]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSearch();
            }}
            className="flex items-center h-[42px] rounded-full border border-[#ff6e20] bg-white pl-4 md:pl-[23px] pr-[3px] gap-2 md:gap-3 focus-within:ring-2 focus-within:ring-[#ff6e20]/20"
          >
            <input
              type="text"
              maxLength={120}
              value={query}
              onFocus={() => setShowSuggestions(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowSuggestions(true);
              }}
              placeholder="T-shirt, Phone case, Pants ..."
              className="flex-1 bg-transparent text-[13px] md:text-[14px] text-black placeholder:text-[#ababab] tracking-[-0.28px] outline-none min-w-0"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="p-1 text-[#979797] hover:text-black shrink-0"
                aria-label="Clear search"
              >
                <FigmaIcon name="x" className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                showToast(
                  'Visual search is coming soon — try searching by keyword!',
                )
              }
              aria-label="Visual search"
              title="Visual search"
              className="p-1 text-[#ff6e20] hover:text-[#e85d12] transition-colors shrink-0"
            >
              <FigmaIcon
                name="camera"
                className="w-[22px] h-[22px] md:w-[24px] md:h-[24px]"
              />
            </button>
            {isCatalogPage ? (
              <>
                <button
                  type="button"
                  onClick={toggleMobileCatalogFilter}
                  aria-expanded={mobileCatalogFilterOpen}
                  aria-label="Toggle filters"
                  className="lg:hidden h-[36px] w-[64px] md:w-[76px] rounded-full bg-[#ff6e20] hover:bg-[#e85d12] transition-colors flex items-center justify-center shrink-0 text-white cursor-pointer"
                >
                  <FigmaIcon name="sliders" className="w-4 h-4 text-white" />
                </button>
                <button
                  type="submit"
                  aria-label="Search"
                  className="hidden lg:flex h-[36px] w-[76px] rounded-full bg-[#ff6e20] hover:bg-[#e85d12] transition-colors items-center justify-center shrink-0 text-white"
                >
                  <FigmaIcon name="search" className="w-4 h-4 text-white" />
                </button>
              </>
            ) : (
              <button
                type="submit"
                aria-label="Search"
                className="h-[36px] w-[64px] md:w-[76px] rounded-full bg-[#ff6e20] hover:bg-[#e85d12] transition-colors flex items-center justify-center shrink-0 text-white"
              >
                <FigmaIcon name="search" className="w-4 h-4 text-white" />
              </button>
            )}
          </form>

          <TransitionDropdown
            open={showSuggestions && query.trim().length > 0}
            origin="top-center"
            role="region"
            ariaLabel="Search suggestions"
            className="absolute left-0 right-0 top-[48px] bg-white border border-[#ececec] rounded-[24px] shadow-xl p-3.5 z-50"
          >
            {matchedProducts.length > 0 ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-[12px] text-[#767676] px-2">
                  <span>Matching products</span>
                  <button
                    type="button"
                    onClick={() => handleSearch()}
                    className="text-[#ff6e20] font-semibold hover:underline"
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
                    className="flex items-center gap-3 p-2 rounded-[14px] hover:bg-[#f7f7f7] text-left transition-colors"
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

        <div className="flex items-center gap-2.5 md:gap-5 lg:gap-[24px] shrink-0">
          <button
            type="button"
            onClick={() => openNotifications({ toggle: true })}
            aria-label="Notifications"
            title="Notifications"
            className={`md:hidden relative w-[42px] h-[42px] rounded-full border flex items-center justify-center shrink-0 transition-colors ${
              activeDrawer === 'notifications'
                ? 'bg-[#ffefe6] border-[#ffdfcd] text-[#ff6e20]'
                : 'bg-[#f7f7f7] border-[#ececec] hover:bg-[#ffefe6] hover:text-[#ff6e20] text-[#222222]'
            }`}
          >
            <FigmaIcon name="bell" className="w-[18px] h-[18px]" />
            {!bootstrapping && isSignedIn && unreadNotificationsCount > 0 && (
              <span className="t-badge-pop absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#ff6e20] text-white text-[10px] leading-none font-bold flex items-center justify-center border border-white">
                {unreadNotificationsCount > 99
                  ? '99+'
                  : unreadNotificationsCount}
              </span>
            )}
          </button>

          <Link
            to={isSignedIn ? '/account/addresses' : '/products?free_delivery=1'}
            className="group hidden lg:flex flex-col items-center justify-center shrink-0 min-w-[100px]"
            aria-label={`Delivery to ${deliveryLabel}`}
          >
            <span className="text-[12px] font-normal leading-tight text-black text-center whitespace-nowrap">
              Delivery to
            </span>
            <span className="inline-flex items-center gap-[2px] text-[#ff6e20] group-hover:text-[#e85d12] transition-colors">
              <FigmaIcon
                name="map-pin"
                className="w-[14px] h-[14px] shrink-0"
              />
              <span className="text-[16px] font-medium leading-tight whitespace-nowrap max-w-[120px] truncate">
                {deliveryLabel}
              </span>
            </span>
          </Link>

          <div className="hidden md:flex items-center shrink-0">
            {bootstrapping && (isSignedIn || Boolean(getAuthToken())) ? (
              <ProfilePillSkeleton />
            ) : isSignedIn && user ? (
              <div ref={profileRef} className="relative">
                <button
                  type="button"
                  onClick={() => setShowProfileMenu((v) => !v)}
                  aria-label="Account menu"
                  aria-expanded={showProfileMenu}
                  aria-haspopup="menu"
                  className={`w-[42px] h-[42px] rounded-full overflow-hidden border border-[#ececec] transition-[box-shadow,border-color] duration-150 flex items-center justify-center shrink-0 ${
                    showProfileMenu
                      ? 'ring-2 ring-[#ff6e20] ring-offset-2'
                      : 'hover:ring-2 hover:ring-[#ff6e20]/50 hover:ring-offset-2'
                  }`}
                >
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="w-full h-full bg-[#ff6e20] text-white text-[13px] font-bold flex items-center justify-center">
                      {initials}
                    </span>
                  )}
                </button>

                <TransitionDropdown
                  open={showProfileMenu}
                  origin="top-right"
                  ariaLabel="Account menu"
                  className="absolute right-[32px] top-[54px] w-[264px] bg-white border border-[#ececec] rounded-[24px] shadow-[0_12px_36px_rgba(0,0,0,0.10)] z-50 overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-[#f0f0f0]">
                    <p className="text-[14.5px] font-semibold text-[#171717] flex items-center gap-1.5 leading-snug">
                      <span className="truncate">{user.name}</span>
                      {user.email_verified_at && <VerifiedBadge size="sm" />}
                    </p>
                    {(user.email || user.phone) && (
                      <p className="text-[12px] text-[#767676] truncate mt-0.5">
                        {user.email || user.phone}
                      </p>
                    )}
                  </div>

                  <div className="p-2 flex flex-col gap-0.5">
                    {activityMenuItems.map((item) => (
                      <ProfileMenuItem
                        key={item.key}
                        item={item}
                        onClose={() => setShowProfileMenu(false)}
                      />
                    ))}
                  </div>

                  <div className="border-t border-[#f0f0f0]" />

                  <div className="p-2 flex flex-col gap-0.5">
                    {workspaceMenuItems.map((item) => (
                      <ProfileMenuItem
                        key={item.key}
                        item={item}
                        onClose={() => setShowProfileMenu(false)}
                      />
                    ))}
                  </div>

                  <div className="border-t border-[#f0f0f0]" />

                  <div className="p-2 flex flex-col gap-0.5">
                    <ProfileMenuItem
                      item={dangerMenuItem}
                      onClose={() => setShowProfileMenu(false)}
                    />
                  </div>
                </TransitionDropdown>
              </div>
            ) : (
              <Link
                to="/login"
                className="h-[42px] px-[22px] rounded-full bg-[#ffefe6] hover:bg-[#ffdfcd] text-[#ff6e20] text-[14px] font-medium inline-flex items-center justify-center transition-colors whitespace-nowrap"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
