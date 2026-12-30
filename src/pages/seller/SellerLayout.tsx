import { Suspense, useEffect, useRef, useState } from 'react';
import {
  Link,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { useDashboardTheme } from '../../utils/useDashboardTheme';
import {
  storeOwnerApi,
  type SellerDashboardData,
  type SellerStoreProfile,
} from '../../services/dashboardApi';
import {
  Heart,
  Home,
  Lock,
  LogOut,
  Mail,
  Package,
  PanelLeft,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Tag,
  User,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { FigmaIcon, type FigmaIconName } from '../../components/FigmaIcon';
import { KovaLogo } from '../../components/KovaLogo';
import { NotificationModal } from '../../components/NotificationModal';
import {
  DashboardRouteSkeleton,
  SellerShellSkeleton,
} from '../../components/Skeleton';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { usePresenceTransition } from '../../components/TransitionPrimitives';

const SIDEBAR_ICONS: Partial<Record<FigmaIconName, LucideIcon>> = {
  home: Home,
  package: Package,
  'shopping-bag': ShoppingBag,
  sliders: SlidersHorizontal,
  mail: Mail,
  star: Star,
  heart: Heart,
  tag: Tag,
  user: User,
  zap: Zap,
  lock: Lock,
};

interface SellerNavItem {
  label: string;
  to: string;
  icon: FigmaIconName;
  badge?: string | number;
  badgeTone?: 'orange' | 'red' | 'neutral';
  exact?: boolean;
}

interface SellerNavSection {
  title: string;
  items: SellerNavItem[];
}

interface SellerHeaderMeta {
  title: string;
  crumb?: string;
  parentTo?: string;
}

function getSellerHeaderMeta(pathname: string): SellerHeaderMeta {
  if (pathname === '/seller' || pathname === '/seller/') {
    return { title: 'Overview' };
  }
  if (pathname.startsWith('/seller/products/new')) {
    return {
      title: 'Product',
      crumb: 'Add product',
      parentTo: '/seller/products',
    };
  }
  if (pathname.includes('/seller/products/') && pathname.endsWith('/edit')) {
    return {
      title: 'Product',
      crumb: 'Edit product',
      parentTo: '/seller/products',
    };
  }
  if (pathname.startsWith('/seller/products')) {
    return { title: 'Product' };
  }
  if (pathname.startsWith('/seller/inventory')) {
    return { title: 'Inventory' };
  }
  if (pathname.startsWith('/seller/orders')) {
    return { title: 'Orders' };
  }
  if (pathname.startsWith('/seller/reviews')) {
    return { title: 'Reviews' };
  }
  if (pathname.startsWith('/seller/followers')) {
    return { title: 'Followers' };
  }
  if (pathname.startsWith('/seller/messages')) {
    return { title: 'Messages' };
  }
  if (pathname.startsWith('/seller/promotions')) {
    return { title: 'Discounts' };
  }
  if (pathname.startsWith('/seller/bakong')) {
    return { title: 'Bakong KHQR' };
  }
  if (pathname.startsWith('/seller/storefront')) {
    return { title: 'Storefront' };
  }
  if (pathname.startsWith('/seller/preview')) {
    return { title: 'Store Preview' };
  }
  if (pathname.startsWith('/seller/settings')) {
    return { title: 'Settings' };
  }
  return { title: 'Seller Center' };
}

export function SellerLayout() {
  const {
    bootstrapping,
    isSignedIn,
    user,
    unreadNotificationsCount,
    refreshUser,
    signOut,
  } = useStore();
  const location = useLocation();
  const navigate = useNavigate();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [location.pathname]);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const mobileSidebar = usePresenceTransition(mobileSidebarOpen, 220);
  const [quickQuery, setQuickQuery] = useState('');
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const { isDark, toggleTheme } = useDashboardTheme('seller');
  const [storeProfile, setStoreProfile] = useState<SellerStoreProfile | null>(
    null,
  );
  const [summary, setSummary] = useState<SellerDashboardData | null>(null);
  const [openMessagesCount, setOpenMessagesCount] = useState(0);
  const [followersCount, setFollowersCount] = useState(0);

  useBodyScrollLock(mobileSidebarOpen);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileSidebarOpen(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isStoreOwner = Boolean(
    user?.roles?.includes('store_owner') || user?.store,
  );
  const isApproved = user?.store?.status === 'approved';

  useEffect(() => {
    if (isSignedIn && !isApproved) {
      void refreshUser();
    }
  }, [isSignedIn, isApproved, refreshUser]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth < 768) {
          setMobileSidebarOpen(true);
          requestAnimationFrame(() => {
            mobileSearchInputRef.current?.focus();
          });
        } else {
          searchInputRef.current?.focus();
        }
      } else if (e.key === 'Escape') {
        if (
          document.getElementById('kova-confirm-delete-title') ||
          document.querySelector('[data-khqr-modal="true"]') ||
          document.querySelector('[data-kova-modal="true"]')
        ) {
          return;
        }
        setMobileSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!isStoreOwner || !isApproved) return;
    let active = true;
    Promise.allSettled([
      storeOwnerApi.getProfile(),
      storeOwnerApi.getDashboard(),
      storeOwnerApi.getTickets({ status: 'open', per_page: 1 }),
      storeOwnerApi.getFollowers({ per_page: 1 }),
    ]).then(([profRes, dashRes, ticketRes, followRes]) => {
      if (!active) return;
      if (profRes.status === 'fulfilled') setStoreProfile(profRes.value);
      if (dashRes.status === 'fulfilled') setSummary(dashRes.value);
      if (ticketRes.status === 'fulfilled') {
        setOpenMessagesCount(ticketRes.value.stats?.open ?? 0);
      }
      if (followRes.status === 'fulfilled') {
        setFollowersCount(followRes.value.stats?.total_followers ?? 0);
      }
    });
    return () => {
      active = false;
    };
  }, [isStoreOwner, isApproved]);

  if (bootstrapping && (!isSignedIn || !user)) {
    return <SellerShellSkeleton pathname={location.pathname} />;
  }

  if (!isSignedIn || !user) {
    return (
      <div className="min-h-screen w-full bg-[#f7f7f7] flex items-center justify-center p-4">
        <div className="bg-white border border-[#ececec] p-6 sm:p-8 max-w-[440px] w-full text-center flex flex-col items-center gap-2.5 sm:gap-3 rounded-[14px]">
          <KovaLogo size="sm" />
          <h1 className="text-[22px] font-bold text-black">
            Sign in to your Seller Center
          </h1>
          <p className="text-[13.5px] text-[#767676]">
            Manage products, inventory, customer orders, and Bakong KHQR
            payments.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <Link
              to="/login"
              className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13.5px] font-semibold px-6 py-2.5 rounded-[10px] transition-colors"
            >
              Sign in
            </Link>
            <Link
              to="/become-a-seller"
              className="bg-white border border-[#ececec] hover:border-black text-black text-[13.5px] font-semibold px-6 py-2.5 rounded-[10px] transition-colors"
            >
              Become a seller
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isStoreOwner) {
    return (
      <div className="min-h-screen w-full bg-[#f7f7f7] flex items-center justify-center p-4">
        <div className="bg-white border border-[#ececec] p-6 sm:p-8 max-w-[460px] w-full text-center flex flex-col items-center gap-2.5 sm:gap-3 rounded-[14px]">
          <KovaLogo size="sm" />
          <h1 className="text-[22px] font-bold text-black">
            Open your store on Kova
          </h1>
          <p className="text-[13.5px] text-[#767676]">
            Your account does not have a seller store yet. Apply in minutes and
            start selling across Cambodia.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <Link
              to="/become-a-seller"
              className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13.5px] font-semibold px-6 py-2.5 rounded-[10px] transition-colors"
            >
              Apply for a store
            </Link>
            <Link
              to="/"
              className="bg-white border border-[#ececec] hover:border-black text-black text-[13.5px] font-semibold px-6 py-2.5 rounded-[10px] transition-colors"
            >
              Back to marketplace
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isApproved) {
    const storeStatus = user.store?.status || 'pending';
    if (storeStatus === 'rejected') {
      return <Navigate to="/become-a-seller" replace />;
    }
    return (
      <div className="min-h-screen w-full bg-[#f7f7f7] flex items-center justify-center p-4">
        <div className="bg-white border border-[#ececec] p-6 sm:p-8 max-w-[500px] w-full text-center flex flex-col items-center gap-2.5 sm:gap-3 rounded-[14px]">
          <KovaLogo size="sm" />
          <span
            className={`text-[11px] font-bold px-3.5 py-1 rounded-[8px] capitalize ${
              storeStatus === 'suspended'
                ? 'bg-[#fdecec] text-[#e5322d]'
                : 'bg-[#ffefe6] text-[#ff6e20]'
            }`}
          >
            Store status: {storeStatus}
          </span>
          <h1 className="text-[22px] font-bold text-black">
            {user.store?.name || 'Your Kova Store'}
          </h1>
          <p className="text-[13.5px] text-[#767676] leading-[1.6]">
            {storeStatus === 'pending'
              ? 'Your store application is awaiting Root Administrator approval. Once approved, your full Store Owner Dashboard will unlock automatically.'
              : 'Your store is currently suspended. Contact Kova Support for assistance.'}
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            {storeStatus !== 'suspended' && (
              <Link
                to="/"
                className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13.5px] font-semibold px-6 py-2.5 rounded-[10px] transition-colors"
              >
                Continue shopping
              </Link>
            )}
            <button
              type="button"
              onClick={() => void refreshUser()}
              className="bg-white border border-[#ececec] hover:border-black text-black text-[13.5px] font-semibold px-6 py-2.5 rounded-[10px] transition-colors cursor-pointer"
            >
              Refresh status
            </button>
            <button
              type="button"
              onClick={() => void signOut().then(() => navigate('/login'))}
              className="bg-white border border-[#ececec] hover:border-[#e5322d] hover:text-[#e5322d] text-black text-[13.5px] font-semibold px-6 py-2.5 rounded-[10px] transition-colors cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const storeName = storeProfile?.name || user.store?.name || 'My Store';
  const rawStoreLogo = storeProfile?.logo || user.store?.logo || null;
  const storeLogo =
    typeof rawStoreLogo === 'string' && rawStoreLogo.trim()
      ? rawStoreLogo.trim()
      : null;
  const storeVerified = Boolean(
    storeProfile?.is_verified ?? user.store?.is_verified,
  );

  const initials = storeName
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const navSections: SellerNavSection[] = [
    {
      title: 'Main menu',
      items: [
        { label: 'Overview', to: '/seller', icon: 'home', exact: true },
        {
          label: 'Products',
          to: '/seller/products',
          icon: 'package',
          badge: summary?.inventory.total_products,
          badgeTone: 'neutral',
        },
        {
          label: 'Orders',
          to: '/seller/orders',
          icon: 'shopping-bag',
          badge:
            summary && summary.orders.pending > 0
              ? summary.orders.pending
              : undefined,
          badgeTone: 'orange',
        },
        {
          label: 'Inventory',
          to: '/seller/inventory',
          icon: 'sliders',
          badge:
            summary && summary.inventory.low_stock_count > 0
              ? `${summary.inventory.low_stock_count} low`
              : undefined,
          badgeTone: 'red',
        },
        {
          label: 'Messages',
          to: '/seller/messages',
          icon: 'mail',
          badge: openMessagesCount > 0 ? openMessagesCount : undefined,
          badgeTone: 'neutral',
        },
      ],
    },
    {
      title: 'Store & growth',
      items: [
        { label: 'Reviews', to: '/seller/reviews', icon: 'star' },
        {
          label: 'Followers',
          to: '/seller/followers',
          icon: 'heart',
          badge: followersCount > 0 ? followersCount : undefined,
          badgeTone: 'neutral',
        },
        { label: 'Discounts', to: '/seller/promotions', icon: 'tag' },
        { label: 'Storefront', to: '/seller/storefront', icon: 'user' },
      ],
    },
  ];

  const isNavActive = (item: SellerNavItem) =>
    item.exact
      ? location.pathname === item.to || location.pathname === `${item.to}/`
      : location.pathname.startsWith(item.to);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) return;
    if (q.toLowerCase().startsWith('ord') || q.startsWith('#')) {
      navigate(`/seller/orders?search=${encodeURIComponent(q)}`);
    } else {
      navigate(`/seller/products?search=${encodeURIComponent(q)}`);
    }
    setMobileSidebarOpen(false);
  };

  const headerMeta = getSellerHeaderMeta(location.pathname);
  const bellCount =
    unreadNotificationsCount > 0 ? unreadNotificationsCount : openMessagesCount;
  const isFullBleedPage = location.pathname.startsWith('/seller/messages');
  const isMobileActiveChat =
    isFullBleedPage &&
    Boolean(new URLSearchParams(location.search).get('chat'));

  const renderNavLink = (
    item: SellerNavItem,
    isMobile: boolean,
    collapsed = false,
  ) => {
    const active = isNavActive(item);
    const titleLabel =
      item.badge !== undefined ? `${item.label} (${item.badge})` : item.label;
    return (
      <Link
        key={item.to}
        to={item.to}
        title={collapsed ? titleLabel : undefined}
        aria-label={collapsed ? item.label : undefined}
        onClick={() => {
          if (isMobile) setMobileSidebarOpen(false);
        }}
        className={`relative flex items-center rounded-[10px] text-[13px] transition-[background-color,border-color,color,box-shadow] duration-150 ${
          collapsed
            ? 'w-10 h-10 mx-auto justify-center px-0'
            : 'justify-between gap-2 px-2.5 h-[34px]'
        } ${
          active
            ? 'kova-seller-nav-active bg-[#FFEFE6] border border-transparent font-semibold text-[#FF6E20]'
            : 'kova-seller-nav-link border border-transparent text-[#52525B] font-medium hover:bg-[#EFEFF1] hover:text-[#111111]'
        }`}
      >
        {active && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-[16px] rounded-r-full bg-[#FF6E20]"
          />
        )}
        {collapsed ? (
          <>
            {(() => {
              const Icon = SIDEBAR_ICONS[item.icon];
              const colorClass = active ? 'text-[#FF6E20]' : 'text-[#71717A]';
              return Icon ? (
                <Icon
                  size={18}
                  strokeWidth={active ? 1.8 : 1.6}
                  absoluteStrokeWidth
                  aria-hidden="true"
                  className={`shrink-0 ${colorClass}`}
                />
              ) : (
                <FigmaIcon
                  name={item.icon}
                  className={`w-[17px] h-[17px] shrink-0 ${colorClass}`}
                />
              );
            })()}
            {item.badge !== undefined && (
              <span
                aria-hidden="true"
                className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${
                  item.badgeTone === 'red'
                    ? 'bg-[#DC2626]'
                    : item.badgeTone === 'orange'
                      ? 'bg-[#FF6E20]'
                      : 'bg-[#71717A]'
                }`}
              />
            )}
          </>
        ) : (
          <>
            <span className="flex items-center gap-2.5 min-w-0">
              {(() => {
                const Icon = SIDEBAR_ICONS[item.icon];
                const colorClass = active ? 'text-[#FF6E20]' : 'text-[#71717A]';
                return Icon ? (
                  <Icon
                    size={16}
                    strokeWidth={active ? 1.8 : 1.6}
                    absoluteStrokeWidth
                    aria-hidden="true"
                    className={`shrink-0 ${colorClass}`}
                  />
                ) : (
                  <FigmaIcon
                    name={item.icon}
                    className={`w-[15px] h-[15px] shrink-0 ${colorClass}`}
                  />
                );
              })()}
              <span className="truncate">{item.label}</span>
            </span>
            {item.badge !== undefined && (
              <span
                className={`kova-seller-nav-badge text-[10.5px] font-semibold px-[7px] py-[1px] rounded-[6px] leading-[1.35] shrink-0 tabular-nums ${
                  item.badgeTone === 'red'
                    ? 'kova-seller-nav-badge-red bg-[#FEE2E2] text-[#DC2626]'
                    : item.badgeTone === 'orange'
                      ? 'kova-seller-nav-badge-orange bg-[#FFEFE6] text-[#DF540C]'
                      : 'kova-seller-nav-badge-neutral bg-[#EFEFF2] text-[#52525B]'
                }`}
              >
                {item.badge}
              </span>
            )}
          </>
        )}
      </Link>
    );
  };

  const renderSidebarBody = (isMobile: boolean, collapsed = false) => (
    <div className="flex flex-col h-full gap-3 min-h-0 overflow-y-auto overscroll-contain no-scrollbar">
      <div className="flex flex-col gap-3">
        {collapsed ? (
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="kova-seller-icon-btn w-10 h-10 mx-auto rounded-[10px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] text-[#52525B] hover:text-[#111111] inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <PanelLeft
              size={18}
              strokeWidth={1.6}
              absoluteStrokeWidth
              aria-hidden="true"
              className="shrink-0"
            />
          </button>
        ) : (
          <div className="kova-seller-store-card rounded-[12px] border border-[#EAEAEA] bg-white px-2.5 py-2 flex items-center justify-between gap-2">
            <Link
              to="/seller/storefront"
              onClick={() => {
                if (isMobile) setMobileSidebarOpen(false);
              }}
              className="flex items-center gap-2.5 min-w-0 flex-1"
            >
              {storeLogo ? (
                <img
                  src={storeLogo}
                  alt={storeName}
                  className="w-8 h-8 rounded-[8px] object-cover shrink-0 border border-[#EAEAEA] bg-white"
                />
              ) : (
                <span className="kova-seller-store-avatar w-8 h-8 rounded-[8px] bg-[#18181B] text-white text-[11.5px] font-bold flex items-center justify-center shrink-0">
                  {initials}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 min-w-0">
                  <p className="text-[13px] font-semibold text-[#111111] truncate leading-tight">
                    {storeName}
                  </p>
                  {storeVerified && <VerifiedBadge size="xs" />}
                </div>
                <p className="text-[11px] text-[#71717A] truncate leading-tight mt-0.5">
                  Seller
                </p>
              </div>
            </Link>

            {isMobile ? (
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                aria-label="Close sidebar"
                className="w-7 h-7 rounded-[8px] text-[#71717A] hover:text-[#111111] hover:bg-[#F4F4F5] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <FigmaIcon name="x" className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="w-7 h-7 rounded-[8px] text-[#71717A] hover:text-[#111111] hover:bg-[#F4F4F5] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <PanelLeft
                  size={17}
                  strokeWidth={1.6}
                  absoluteStrokeWidth
                  aria-hidden="true"
                  className="shrink-0"
                />
              </button>
            )}
          </div>
        )}

        {isMobile && (
          <form
            onSubmit={handleQuickSearch}
            className="kova-seller-search-box h-[34px] rounded-[9px] bg-white border border-[#E6E6E8] focus-within:border-[#FF6E20] px-2.5 flex items-center gap-2 transition-colors shrink-0"
          >
            <FigmaIcon
              name="search"
              className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0"
            />
            <input
              ref={mobileSearchInputRef}
              type="text"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder="Search"
              aria-label="Quick search products or orders"
              className="flex-1 bg-transparent text-[12.5px] text-[#111111] placeholder:text-[#9CA3AF] outline-none min-w-0"
            />
          </form>
        )}

        <nav
          aria-label="Seller navigation"
          className="flex flex-col gap-2.5 pb-1"
        >
          {navSections.map((section, idx) => (
            <div
              key={section.title}
              className={
                idx > 0
                  ? collapsed
                    ? 'kova-seller-nav-divider pt-2 border-t border-[#EAEAEA]'
                    : 'kova-seller-nav-divider pt-2.5 border-t border-[#EAEAEA]'
                  : ''
              }
            >
              {!collapsed && (
                <p className="px-2.5 pb-1 text-[11px] font-normal normal-case tracking-normal text-[#8E8E93]">
                  {section.title}
                </p>
              )}
              <div
                className={
                  collapsed
                    ? 'flex flex-col items-center gap-1'
                    : 'flex flex-col gap-0.5'
                }
              >
                {section.items.map((item) =>
                  renderNavLink(item, isMobile, collapsed),
                )}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div
        className={`kova-seller-nav-divider mt-auto pt-2.5 border-t border-[#EAEAEA] flex flex-col shrink-0 ${
          collapsed ? 'items-center gap-1' : 'gap-0.5'
        }`}
      >
        {renderNavLink(
          { label: 'Bakong KHQR', to: '/seller/bakong', icon: 'zap' },
          isMobile,
          collapsed,
        )}
        {renderNavLink(
          { label: 'Settings', to: '/seller/settings', icon: 'lock' },
          isMobile,
          collapsed,
        )}

        <button
          type="button"
          title={collapsed ? 'Log out' : undefined}
          aria-label={collapsed ? 'Log out' : undefined}
          onClick={() => {
            setMobileSidebarOpen(false);
            void signOut().then(() => navigate('/login'));
          }}
          className={`kova-seller-logout-btn flex items-center rounded-[10px] text-[13px] font-medium text-[#52525B] hover:bg-[#FDECEC] hover:text-[#DC2626] transition-colors cursor-pointer ${
            collapsed
              ? 'w-10 h-10 mx-auto justify-center px-0'
              : 'gap-2.5 px-2.5 h-[34px] w-full text-left'
          }`}
        >
          <LogOut
            size={collapsed ? 18 : 16}
            strokeWidth={1.6}
            absoluteStrokeWidth
            aria-hidden="true"
            className="shrink-0"
          />
          {!collapsed && <span className="truncate">Log out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={`kova-seller-shell w-full overflow-x-clip bg-[#F7F7F8] text-[#111111] flex ${
        isFullBleedPage
          ? 'fixed inset-0 h-full overflow-hidden'
          : 'relative min-h-screen lg:h-dvh lg:overflow-hidden'
      }`}
    >
      {mobileSidebar.shouldRender && (
        <div
          role="presentation"
          onClick={() => setMobileSidebarOpen(false)}
          className={`t-panel-backdrop ${
            mobileSidebar.isOpen ? 'is-open' : ''
          } ${
            !mobileSidebarOpen ? 'pointer-events-none' : ''
          } lg:hidden fixed inset-0 z-[60] bg-black/25 backdrop-blur-[1px] touch-none cursor-pointer`}
        />
      )}

      <aside
        aria-hidden={!mobileSidebarOpen}
        className={`kova-seller-sidebar-mobile t-sidebar-mobile ${
          mobileSidebarOpen
            ? 'is-open translate-x-0'
            : '-translate-x-full pointer-events-none'
        } lg:hidden fixed inset-y-0 left-0 z-[61] w-[248px] px-3 py-3 bg-[#F7F7F8] border-r border-[#EAEAEA] overscroll-contain`}
      >
        {mobileSidebar.shouldRender ? renderSidebarBody(true) : null}
      </aside>

      <aside
        className={`kova-seller-sidebar t-sidebar-desktop hidden lg:flex flex-col sticky top-0 h-screen shrink-0 overflow-hidden ${
          sidebarOpen ? 'is-open w-[240px] px-3 py-3' : 'w-[64px] px-2 py-3'
        }`}
      >
        <div className="w-full h-full min-w-0">
          {renderSidebarBody(false, !sidebarOpen)}
        </div>
      </aside>

      <div
        className={`kova-seller-workspace relative flex-1 min-w-0 w-full flex flex-col bg-white border-0 lg:border-l border-[#EAEAEA] ${
          isFullBleedPage
            ? 'h-full min-h-0 overflow-hidden'
            : 'min-h-screen lg:min-h-0 lg:h-full lg:overflow-hidden'
        } overflow-x-clip`}
      >
        <header
          className={`kova-seller-workspace-header ${
            isMobileActiveChat ? 'hidden lg:flex' : 'flex'
          } h-[60px] bg-white border-b border-[#EFEFEF] px-4 lg:px-6 items-center justify-between gap-3 sticky top-0 z-30 shrink-0`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              aria-label="Toggle navigation sidebar"
              aria-expanded={mobileSidebarOpen}
              className="kova-seller-icon-btn lg:hidden w-8 h-8 rounded-[8px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] text-[#52525B] inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <FigmaIcon name="sidebar" className="w-4 h-4" />
            </button>

            <div className="flex items-baseline gap-2 min-w-0">
              {headerMeta.parentTo ? (
                <Link
                  to={headerMeta.parentTo}
                  className="text-[20px] font-semibold tracking-[-0.02em] text-[#111111] hover:text-[#FF6E20] transition-colors truncate"
                >
                  {headerMeta.title}
                </Link>
              ) : (
                <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[#111111] truncate">
                  {headerMeta.title}
                </h1>
              )}
              {headerMeta.crumb && (
                <span className="hidden sm:inline-flex items-center gap-1.5 text-[13px] font-medium text-[#71717A] truncate">
                  <span className="text-[#D4D4D8]">/</span>
                  <span className="truncate">{headerMeta.crumb}</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <form
              onSubmit={handleQuickSearch}
              className="kova-seller-search-box hidden md:flex items-center gap-2 h-[34px] w-[220px] xl:w-[260px] rounded-[10px] bg-white border border-[#E6E6E8] focus-within:border-[#FF6E20] px-2.5 transition-colors shrink-0"
            >
              <FigmaIcon
                name="search"
                className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search"
                aria-label="Quick search products or orders"
                className="flex-1 bg-transparent text-[12.5px] text-[#111111] placeholder:text-[#9CA3AF] outline-none min-w-0"
              />
              <kbd className="kova-seller-search-kbd hidden sm:inline-flex items-center rounded-[5px] px-1 text-[10px] font-medium text-[#71717A] shrink-0">
                Ctrl K
              </kbd>
            </form>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                isDark ? 'Switch to light mode' : 'Switch to dark mode'
              }
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="kova-seller-icon-btn w-8 h-8 rounded-[8px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] text-[#52525B] hover:text-[#111111] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {isDark ? (
                <FigmaIcon name="sun" className="w-4 h-4 text-[#FF6E20]" />
              ) : (
                <FigmaIcon name="moon" className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setNotifModalOpen(true)}
              aria-label="Notifications"
              title="Notifications"
              className="kova-seller-icon-btn relative h-8 min-w-8 px-2 rounded-[8px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] text-[#52525B] hover:text-[#111111] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <FigmaIcon name="bell" className="w-4 h-4" />
              {bellCount > 0 && (
                <span className="t-badge-pop bg-[#FF6E20] text-white text-[10px] font-bold px-1.5 py-[1px] rounded-[6px] leading-tight tabular-nums">
                  {bellCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main
          ref={mainRef}
          className={
            isFullBleedPage
              ? 'flex-1 min-h-0 min-w-0 w-full h-full p-0 lg:rounded-tl-[20px] overflow-hidden flex flex-col'
              : 'kova-seller-main flex-1 min-w-0 lg:min-h-0 w-full p-4 lg:rounded-tl-[20px] flex flex-col overflow-x-hidden lg:overflow-y-auto lg:overscroll-contain'
          }
        >
          <Suspense
            fallback={<DashboardRouteSkeleton pathname={location.pathname} />}
          >
            <Outlet />
          </Suspense>
        </main>
      </div>

      <NotificationModal
        open={notifModalOpen}
        onClose={() => setNotifModalOpen(false)}
      />
    </div>
  );
}
