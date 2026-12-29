import { Suspense, useEffect, useRef, useState } from 'react';
import {
  Link,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { getUserDashboardPath } from '../utils/authRedirect';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { useDashboardTheme } from '../utils/useDashboardTheme';
import { FigmaIcon, type FigmaIconName } from './FigmaIcon';
import { KovaLogo } from './KovaLogo';
import { NotificationModal } from './NotificationModal';
import {
  AccountContentSkeleton,
  CustomerSettingsSkeleton,
} from './Skeleton';
import { VerifiedBadge } from './VerifiedBadge';
import { usePresenceTransition } from './TransitionPrimitives';

interface CustomerNavItem {
  label: string;
  to: string;
  icon: FigmaIconName;
  badge?: string | number;
  badgeTone?: 'orange' | 'red' | 'neutral';
  matchPrefixes?: string[];
}

interface CustomerNavSection {
  title: string;
  items: CustomerNavItem[];
}

interface CustomerHeaderMeta {
  title: string;
  crumb?: string;
  parentTo?: string;
}

function getCustomerHeaderMeta(pathname: string): CustomerHeaderMeta {
  if (pathname.startsWith('/account/profile')) {
    return { title: 'Profile' };
  }
  if (pathname.includes('/cancel') && pathname.startsWith('/account/orders/')) {
    return {
      title: 'Orders',
      crumb: 'Cancel order',
      parentTo: '/account/orders',
    };
  }
  if (pathname.startsWith('/account/orders/')) {
    return {
      title: 'Orders',
      crumb: 'Order details',
      parentTo: '/account/orders',
    };
  }
  if (pathname.startsWith('/account/orders')) {
    return { title: 'Orders' };
  }
  if (pathname.startsWith('/account/addresses')) {
    return { title: 'Addresses' };
  }
  if (pathname.startsWith('/account/following')) {
    return { title: 'Following' };
  }
  if (pathname.startsWith('/account/recently-viewed')) {
    return { title: 'Recently Viewed' };
  }
  if (pathname.startsWith('/account/reviews/write')) {
    return {
      title: 'Reviews',
      crumb: 'Write review',
      parentTo: '/account/reviews',
    };
  }
  if (pathname.startsWith('/account/reviews')) {
    return { title: 'Reviews' };
  }
  if (pathname.startsWith('/account/notification-preferences')) {
    return { title: 'Notifications' };
  }
  if (pathname.startsWith('/account/privacy')) {
    return { title: 'Privacy' };
  }
  if (pathname.startsWith('/account/password')) {
    return {
      title: 'Security',
      crumb: 'Change password',
      parentTo: '/account/security',
    };
  }
  if (pathname.startsWith('/account/deactivate')) {
    return {
      title: 'Security',
      crumb: 'Deactivate account',
      parentTo: '/account/security',
    };
  }
  if (pathname.startsWith('/account/delete')) {
    return {
      title: 'Security',
      crumb: 'Delete account',
      parentTo: '/account/security',
    };
  }
  if (pathname.startsWith('/account/security')) {
    return { title: 'Security' };
  }
  return { title: 'Account' };
}

export function CustomerSettingsLayout() {
  const {
    bootstrapping,
    isSignedIn,
    user,
    orders,
    addresses,
    reviews,
    followedStores,
    recentlyViewedIds,
    unreadNotificationsCount,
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
  useDashboardTheme('customer', { allowDark: false });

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

  if (bootstrapping && (!isSignedIn || !user)) {
    return <CustomerSettingsSkeleton />;
  }

  if (!isSignedIn || !user) {
    return (
      <div className="min-h-screen w-full bg-[#f5f5f5] flex items-center justify-center p-4">
        <div className="bg-white p-6 sm:p-8 max-w-[420px] w-full text-center flex flex-col items-center gap-3 rounded-[14px]">
          <KovaLogo size="sm" />
          <h1 className="text-[20px] font-semibold text-[#111111] tracking-[-0.02em]">
            Sign in to your account
          </h1>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link
              to="/login"
              className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13px] font-semibold px-5 py-2 rounded-[10px] transition-colors"
            >
              Sign in
            </Link>
            <Link
              to="/register"
              className="bg-[#f5f5f5] hover:bg-[#e6e6e6] text-[#111111] text-[13px] font-semibold px-5 py-2 rounded-[10px] transition-colors"
            >
              Create account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const dashboardPath = getUserDashboardPath(user);
  if (dashboardPath === '/admin') {
    return <Navigate to="/admin/account" replace />;
  }
  if (dashboardPath === '/seller') {
    return <Navigate to="/seller/settings" replace />;
  }

  const initials = user.name
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const activeOrdersCount = orders.filter(
    (o) => !['delivered', 'completed', 'cancelled', 'refunded'].includes(o.status),
  ).length;

  const navSections: CustomerNavSection[] = [
    {
      title: 'Account',
      items: [
        {
          label: 'Profile',
          to: '/account/profile',
          icon: 'user',
          matchPrefixes: ['/account/profile'],
        },
        {
          label: 'Addresses',
          to: '/account/addresses',
          icon: 'map-pin',
          badge: addresses.length > 0 ? addresses.length : undefined,
          badgeTone: 'neutral',
          matchPrefixes: ['/account/addresses'],
        },
      ],
    },
    {
      title: 'Activity',
      items: [
        {
          label: 'Orders',
          to: '/account/orders',
          icon: 'package',
          badge:
            activeOrdersCount > 0
              ? activeOrdersCount
              : orders.length > 0
                ? orders.length
                : undefined,
          badgeTone: activeOrdersCount > 0 ? 'orange' : 'neutral',
          matchPrefixes: ['/account/orders'],
        },
        {
          label: 'Following',
          to: '/account/following',
          icon: 'heart',
          badge: followedStores.length > 0 ? followedStores.length : undefined,
          badgeTone: 'neutral',
          matchPrefixes: ['/account/following'],
        },
        {
          label: 'Reviews',
          to: '/account/reviews',
          icon: 'star',
          badge: reviews.length > 0 ? reviews.length : undefined,
          badgeTone: 'neutral',
          matchPrefixes: ['/account/reviews'],
        },
        {
          label: 'Recently Viewed',
          to: '/account/recently-viewed',
          icon: 'clock',
          badge:
            recentlyViewedIds.length > 0 ? recentlyViewedIds.length : undefined,
          badgeTone: 'neutral',
          matchPrefixes: ['/account/recently-viewed'],
        },
      ],
    },
    {
      title: 'Preferences',
      items: [
        {
          label: 'Notifications',
          to: '/account/notification-preferences',
          icon: 'bell',
          matchPrefixes: ['/account/notification-preferences'],
        },
        {
          label: 'Privacy',
          to: '/account/privacy',
          icon: 'eye',
          matchPrefixes: ['/account/privacy'],
        },
        {
          label: 'Security',
          to: '/account/security',
          icon: 'shield',
          matchPrefixes: [
            '/account/security',
            '/account/password',
            '/account/deactivate',
            '/account/delete',
          ],
        },
      ],
    },
  ];

  const isNavActive = (item: CustomerNavItem) =>
    (item.matchPrefixes || [item.to]).some((prefix) =>
      location.pathname.startsWith(prefix),
    );

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickQuery.trim();
    const q = raw.toLowerCase();
    if (!q) return;

    if (q.includes('deactiv') || q.includes('pause')) {
      navigate('/account/deactivate');
    } else if (q.includes('delet') || q.includes('close')) {
      navigate('/account/delete');
    } else if (q.includes('pass')) {
      navigate('/account/password');
    } else if (q.includes('sec') || q.includes('email') || q.includes('phone')) {
      navigate('/account/security');
    } else if (q.includes('notif') || q.includes('alert')) {
      navigate('/account/notification-preferences');
    } else if (q.includes('priv') || q.includes('history')) {
      navigate('/account/privacy');
    } else if (q.includes('order') || q.includes('ord-') || q.startsWith('#')) {
      navigate('/account/orders');
    } else if (q.includes('address')) {
      navigate('/account/addresses');
    } else if (q.includes('follow') || q.includes('store')) {
      navigate('/account/following');
    } else if (q.includes('review') || q.includes('rating')) {
      navigate('/account/reviews');
    } else if (q.includes('recent')) {
      navigate('/account/recently-viewed');
    } else {
      navigate(`/products?q=${encodeURIComponent(raw)}`);
    }
    setMobileSidebarOpen(false);
  };

  const headerMeta = getCustomerHeaderMeta(location.pathname);

  const renderNavLink = (
    item: CustomerNavItem,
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
            <FigmaIcon
              name={item.icon}
              className={`w-[17px] h-[17px] shrink-0 ${
                active ? 'text-[#FF6E20]' : 'text-[#71717A]'
              }`}
            />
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
              <FigmaIcon
                name={item.icon}
                className={`w-[15px] h-[15px] shrink-0 ${
                  active ? 'text-[#FF6E20]' : 'text-[#71717A]'
                }`}
              />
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
            <FigmaIcon name="sidebar" className="w-[17px] h-[17px]" />
          </button>
        ) : (
          <div className="kova-seller-store-card rounded-[12px] border border-[#EAEAEA] bg-white px-2.5 py-2 flex items-center justify-between gap-2">
            <Link
              to="/account/profile"
              onClick={() => {
                if (isMobile) setMobileSidebarOpen(false);
              }}
              className="flex items-center gap-2.5 min-w-0 flex-1"
            >
              {user.avatar ? (
                <img
                  src={user.avatar}
                  alt={user.name}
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
                    {user.name}
                  </p>
                  {user.email_verified_at && <VerifiedBadge size="xs" />}
                </div>
                <p className="text-[11px] text-[#71717A] truncate leading-tight mt-0.5">
                  Customer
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
                <FigmaIcon name="sidebar" className="w-[17px] h-[17px]" />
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
              aria-label="Quick search account or products"
              className="flex-1 bg-transparent text-[12.5px] text-[#111111] placeholder:text-[#9CA3AF] outline-none min-w-0"
            />
          </form>
        )}

        <nav
          aria-label="Customer account navigation"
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
        <Link
          to="/"
          state={{ allowStorefront: true }}
          title={collapsed ? 'Back to store' : undefined}
          aria-label={collapsed ? 'Back to store' : undefined}
          onClick={() => {
            if (isMobile) setMobileSidebarOpen(false);
          }}
          className={`kova-seller-nav-link flex items-center rounded-[10px] text-[13px] font-medium text-[#52525B] hover:bg-[#EFEFF1] hover:text-[#111111] transition-colors ${
            collapsed
              ? 'w-10 h-10 mx-auto justify-center px-0'
              : 'gap-2.5 px-2.5 h-[34px] w-full'
          }`}
        >
          <FigmaIcon
            name="home"
            className={
              collapsed
                ? 'w-[17px] h-[17px] shrink-0 text-[#71717A]'
                : 'w-[15px] h-[15px] shrink-0 text-[#71717A]'
            }
          />
          {!collapsed && <span className="truncate">Back to store</span>}
        </Link>

        <button
          type="button"
          title={collapsed ? 'Log out' : undefined}
          aria-label={collapsed ? 'Log out' : undefined}
          onClick={() => {
            setMobileSidebarOpen(false);
            void signOut()
              .catch(() => {})
              .finally(() => navigate('/login'));
          }}
          className={`kova-seller-logout-btn flex items-center rounded-[10px] text-[13px] font-medium text-[#52525B] hover:bg-[#FDECEC] hover:text-[#DC2626] transition-colors cursor-pointer ${
            collapsed
              ? 'w-10 h-10 mx-auto justify-center px-0'
              : 'gap-2.5 px-2.5 h-[34px] w-full text-left'
          }`}
        >
          <FigmaIcon
            name="log-out"
            className={
              collapsed
                ? 'w-[17px] h-[17px] shrink-0'
                : 'w-[15px] h-[15px] shrink-0'
            }
          />
          {!collapsed && <span className="truncate">Log out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="kova-seller-shell relative min-h-screen lg:h-dvh lg:overflow-hidden w-full overflow-x-clip bg-[#F7F7F8] text-[#111111] flex">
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

      <div className="kova-seller-workspace relative flex-1 min-w-0 w-full flex flex-col bg-white border-0 lg:border-l border-[#EAEAEA] min-h-screen lg:min-h-0 lg:h-full lg:overflow-hidden overflow-x-clip">
        <header className="kova-seller-workspace-header flex h-[60px] bg-white border-b border-[#EFEFEF] px-4 lg:px-6 items-center justify-between gap-3 sticky top-0 z-30 shrink-0">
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
                aria-label="Quick search account or products"
                className="flex-1 bg-transparent text-[12.5px] text-[#111111] placeholder:text-[#9CA3AF] outline-none min-w-0"
              />
              <kbd className="kova-seller-search-kbd hidden sm:inline-flex items-center rounded-[5px] px-1 text-[10px] font-medium text-[#71717A] shrink-0">
                Ctrl K
              </kbd>
            </form>

            <button
              type="button"
              onClick={() => setNotifModalOpen(true)}
              aria-label="Notifications"
              title="Notifications"
              className="kova-seller-icon-btn relative h-8 min-w-8 px-2 rounded-[8px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] text-[#52525B] hover:text-[#111111] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <FigmaIcon name="bell" className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="t-badge-pop bg-[#FF6E20] text-white text-[10px] font-bold px-1.5 py-[1px] rounded-[6px] leading-tight tabular-nums">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main
          ref={mainRef}
          className="kova-seller-main flex-1 min-w-0 lg:min-h-0 w-full px-2.5 sm:px-4 lg:px-6 py-4 lg:py-5 lg:rounded-tl-[20px] flex flex-col overflow-x-hidden lg:overflow-y-auto lg:overscroll-contain"
        >
          <Suspense fallback={<AccountContentSkeleton />}>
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
