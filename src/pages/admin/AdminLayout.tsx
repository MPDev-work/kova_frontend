import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { useDashboardTheme } from '../../utils/useDashboardTheme';
import { adminApi } from '../../services/dashboardApi';
import {
  HelpCircle,
  Home,
  Lock,
  LogOut,
  Mail,
  PanelLeft,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Tag,
  Truck,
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
  'shopping-bag': ShoppingBag,
  user: User,
  tag: Tag,
  zap: Zap,
  truck: Truck,
  mail: Mail,
  'help-circle': HelpCircle,
  sliders: SlidersHorizontal,
  shield: Shield,
  lock: Lock,
};

interface AdminNavItem {
  label: string;
  to: string;
  icon: FigmaIconName;
  badge?: string | number;
  badgeTone?: 'orange' | 'red' | 'neutral';
  exact?: boolean;
}

interface AdminNavSection {
  title: string;
  items: AdminNavItem[];
}

interface AdminHeaderMeta {
  title: string;
  crumb?: string;
  parentTo?: string;
}

function getAdminHeaderMeta(pathname: string): AdminHeaderMeta {
  if (pathname === '/admin' || pathname === '/admin/') {
    return { title: 'Overview' };
  }
  if (pathname.startsWith('/admin/stores')) {
    return { title: 'Stores' };
  }
  if (pathname.startsWith('/admin/users')) {
    return { title: 'Users & Roles' };
  }
  if (pathname.startsWith('/admin/catalog')) {
    return { title: 'Categories' };
  }
  if (pathname.startsWith('/admin/bakong')) {
    return { title: 'Payments & Bakong' };
  }
  if (pathname.startsWith('/admin/shipping')) {
    return { title: 'Shipping & Logistics' };
  }
  if (pathname.startsWith('/admin/disputes')) {
    return { title: 'Support & Disputes' };
  }
  if (pathname.startsWith('/admin/tickets')) {
    return { title: 'Support Tickets' };
  }
  if (pathname.startsWith('/admin/settings')) {
    return { title: 'Settings', crumb: 'Platform Config' };
  }
  if (pathname.startsWith('/admin/account')) {
    return { title: 'Account Settings' };
  }
  if (pathname.startsWith('/admin/audit-logs')) {
    return { title: 'Audit Logs' };
  }
  return { title: 'Root Admin' };
}

export function AdminLayout() {
  const { bootstrapping, isSignedIn, user, unreadNotificationsCount, signOut } =
    useStore();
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
  const { isDark, toggleTheme } = useDashboardTheme('admin');
  const [pendingAppsCount, setPendingAppsCount] = useState(0);
  const [openDisputesCount, setOpenDisputesCount] = useState(0);
  const [openTicketsCount, setOpenTicketsCount] = useState(0);
  const [pendingPaymentsCount, setPendingPaymentsCount] = useState(0);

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

  const isAdmin = Boolean(
    user?.roles?.some((r) => r === 'admin' || r === 'root_admin'),
  );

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
    if (!isAdmin) return;
    let active = true;
    const isOverview =
      location.pathname === '/admin' || location.pathname === '/admin/';
    const calls = isOverview
      ? [adminApi.getTickets({ status: 'open', per_page: 1 })]
      : [
          adminApi.getDashboard({ range: '30d' }),
          adminApi.getDisputes({ status: 'open', page: 1 }),
          adminApi.getTickets({ status: 'open', per_page: 1 }),
        ];

    Promise.allSettled(calls).then((results) => {
      if (!active) return;
      if (isOverview) {
        const ticketRes = results[0];
        if (ticketRes && ticketRes.status === 'fulfilled') {
          const val = ticketRes.value as { stats?: { open?: number } };
          setOpenTicketsCount(val.stats?.open ?? 0);
        }
        return;
      }
      const [dashRes, dispRes, ticketRes] = results;
      if (dashRes && dashRes.status === 'fulfilled') {
        const dashVal = dashRes.value as {
          metrics: {
            pending_store_applications: number;
            pending_payments_count: number;
          };
        };
        setPendingAppsCount(dashVal.metrics.pending_store_applications);
        setPendingPaymentsCount(dashVal.metrics.pending_payments_count);
      }
      if (dispRes && dispRes.status === 'fulfilled') {
        const dispVal = dispRes.value as { total: number };
        setOpenDisputesCount(dispVal.total);
      }
      if (ticketRes && ticketRes.status === 'fulfilled') {
        const ticketVal = ticketRes.value as { stats?: { open?: number } };
        setOpenTicketsCount(ticketVal.stats?.open ?? 0);
      }
    });
    return () => {
      active = false;
    };
  }, [isAdmin, location.pathname]);

  if (bootstrapping && (!isSignedIn || !user)) {
    return <SellerShellSkeleton pathname={location.pathname} />;
  }

  if (!isSignedIn || !user) {
    return (
      <div className="min-h-screen w-full bg-[#f7f7f7] flex items-center justify-center p-4">
        <div className="bg-white border border-[#ececec] p-6 sm:p-8 max-w-[440px] w-full text-center flex flex-col items-center gap-2.5 sm:gap-3 rounded-[24px]">
          <KovaLogo size="sm" />
          <h1 className="text-[22px] font-bold text-black">
            Sign in as Root Administrator
          </h1>
          <p className="text-[13.5px] text-[#767676]">
            Authenticate with a Kova Root Admin account to manage stores, users,
            Bakong payments, and platform settings.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <Link
              to="/login"
              className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13.5px] font-semibold px-6 py-2.5 rounded-full transition-colors"
            >
              Sign in
            </Link>
            <Link
              to="/"
              className="bg-white border border-[#ececec] hover:border-black text-black text-[13.5px] font-semibold px-6 py-2.5 rounded-full transition-colors"
            >
              Back to marketplace
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen w-full bg-[#f7f7f7] flex items-center justify-center p-4">
        <div className="bg-white border border-[#ececec] p-6 sm:p-8 max-w-[460px] w-full text-center flex flex-col items-center gap-2.5 sm:gap-3 rounded-[24px]">
          <KovaLogo size="sm" />
          <h1 className="text-[22px] font-bold text-black">
            Root Admin access required
          </h1>
          <p className="text-[13.5px] text-[#767676]">
            Your account ({user.email}) does not have Root Administrator
            permissions.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <Link
              to="/"
              className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13.5px] font-semibold px-6 py-2.5 rounded-full transition-colors"
            >
              Back to marketplace
            </Link>
            <Link
              to="/account/profile"
              className="bg-white border border-[#ececec] hover:border-black text-black text-[13.5px] font-semibold px-6 py-2.5 rounded-full transition-colors"
            >
              Account settings
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const totalAlerts =
    unreadNotificationsCount > 0
      ? unreadNotificationsCount
      : openTicketsCount + openDisputesCount;

  const navSections: AdminNavSection[] = [
    {
      title: 'Platform',
      items: [
        { label: 'Overview', to: '/admin', icon: 'home', exact: true },
        {
          label: 'Stores',
          to: '/admin/stores',
          icon: 'shopping-bag',
          badge: pendingAppsCount > 0 ? pendingAppsCount : undefined,
          badgeTone: 'orange',
        },
        { label: 'Users & Roles', to: '/admin/users', icon: 'user' },
      ],
    },
    {
      title: 'Commerce',
      items: [
        {
          label: 'Categories',
          to: '/admin/catalog',
          icon: 'tag',
        },
        {
          label: 'Payments & Bakong',
          to: '/admin/bakong',
          icon: 'zap',
          badge: pendingPaymentsCount > 0 ? pendingPaymentsCount : undefined,
          badgeTone: 'neutral',
        },
        {
          label: 'Shipping & Logistics',
          to: '/admin/shipping',
          icon: 'truck',
        },
      ],
    },
    {
      title: 'Trust & system',
      items: [
        {
          label: 'Support Tickets',
          to: '/admin/tickets',
          icon: 'mail',
          badge: openTicketsCount > 0 ? openTicketsCount : undefined,
          badgeTone: 'orange',
        },
        {
          label: 'Support & Disputes',
          to: '/admin/disputes',
          icon: 'help-circle',
          badge: openDisputesCount > 0 ? openDisputesCount : undefined,
          badgeTone: 'red',
        },
        {
          label: 'Security & Settings',
          to: '/admin/settings',
          icon: 'sliders',
        },
        {
          label: 'Audit Logs',
          to: '/admin/audit-logs',
          icon: 'shield',
        },
      ],
    },
  ];

  const isNavActive = (item: AdminNavItem) =>
    item.exact
      ? location.pathname === item.to || location.pathname === `${item.to}/`
      : location.pathname.startsWith(item.to);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) return;
    if (q.includes('@')) {
      navigate(`/admin/users?search=${encodeURIComponent(q)}`);
    } else {
      navigate(`/admin/stores?search=${encodeURIComponent(q)}`);
    }
    setMobileSidebarOpen(false);
  };

  const headerMeta = getAdminHeaderMeta(location.pathname);
  const isFullBleedPage = location.pathname.startsWith('/admin/tickets');
  const isMobileActiveChat =
    isFullBleedPage && Boolean(new URLSearchParams(location.search).get('chat'));

  const renderNavLink = (
    item: AdminNavItem,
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
              to="/admin"
              onClick={() => {
                if (isMobile) setMobileSidebarOpen(false);
              }}
              className="flex items-center gap-2.5 min-w-0 flex-1"
            >
              <span className="kova-seller-store-avatar w-8 h-8 rounded-[8px] bg-[#18181B] text-white text-[11.5px] font-bold flex items-center justify-center shrink-0">
                K
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 min-w-0">
                  <p className="text-[13px] font-semibold text-[#111111] truncate leading-tight">
                    Kova Admin
                  </p>
                  <VerifiedBadge size="xs" />
                </div>
                <p className="text-[11px] text-[#71717A] truncate leading-tight mt-0.5">
                  Admin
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
              aria-label="Quick search stores or users"
              className="flex-1 bg-transparent text-[12.5px] text-[#111111] placeholder:text-[#9CA3AF] outline-none min-w-0"
            />
          </form>
        )}

        <nav
          aria-label="Admin navigation"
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
          { label: 'Account Settings', to: '/admin/account', icon: 'lock' },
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
                aria-label="Quick search stores or users"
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
              {totalAlerts > 0 && (
                <span className="t-badge-pop bg-[#FF6E20] text-white text-[10px] font-bold px-1.5 py-[1px] rounded-[6px] leading-tight tabular-nums">
                  {totalAlerts}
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
              : 'kova-seller-main flex-1 min-w-0 lg:min-h-0 w-full px-2.5 sm:px-4 lg:px-6 py-4 lg:py-5 lg:rounded-tl-[20px] flex flex-col overflow-x-hidden lg:overflow-y-auto lg:overscroll-contain'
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
