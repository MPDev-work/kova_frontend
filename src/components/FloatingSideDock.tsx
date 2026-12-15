import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpToLine, Store } from 'lucide-react';
import { useClientDrawer } from '../context/ClientDrawerContext';
import { useStore } from '../context/StoreContext';
import { getAuthToken } from '../services/api';
import {
  FigmaIcon,
  ICON_STROKE_WIDTH,
  type FigmaIconName,
} from './FigmaIcon';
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
  'group w-full flex items-center justify-between gap-3 px-3 py-2 rounded-[14px] text-[13.5px] font-medium transition-colors text-left';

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

function DockTooltip({ label }: { label: string }) {
  return (
    <span className="t-tt-dock pointer-events-none absolute right-[calc(100%+12px)] top-1/2 z-50">
      <span className="inline-flex items-center bg-[#1c1c1c] text-white text-[12px] font-medium px-3 py-1.5 rounded-[10px] whitespace-nowrap shadow-[0_8px_20px_rgba(0,0,0,0.18)]">
        {label}
      </span>
    </span>
  );
}

function DockBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="t-badge-pop absolute top-0 right-0 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#ff6e20] text-white text-[9px] leading-none font-semibold flex items-center justify-center border border-white">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export function FloatingSideDock() {
  const {
    bootstrapping,
    isSignedIn,
    user,
    cartCount,
    wishlistIds,
    followedStores,
    orders,
    addresses,
    notifications,
    unreadNotificationsCount,
    signOut,
  } = useStore();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const {
    activeDrawer,
    openWishlist,
    openCart,
    openMessages,
    openNotifications,
  } = useClientDrawer();

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  const openProfileMenu = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setProfileMenuOpen(true);
  };

  const scheduleCloseProfileMenu = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setProfileMenuOpen(false);
    }, 120);
  };

  const closeProfileMenuNow = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setProfileMenuOpen(false);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeProfileMenuNow();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const unreadMessagesCount = useMemo(
    () =>
      notifications.filter((n) => !n.read_at && n.type === 'message').length,
    [notifications],
  );
  const wishlistCount = wishlistIds.length;
  const activeOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) => !['delivered', 'cancelled', 'refunded'].includes(o.status),
      ).length,
    [orders],
  );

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

  const deliveryLabel =
    isSignedIn && addresses.length > 0
      ? (addresses.find((a) => a.is_default) ?? addresses[0])?.province ||
        'Cambodia'
      : 'Cambodia';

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
    {
      key: 'addresses',
      label: 'Addresses',
      icon: 'map-pin',
      to: '/account/addresses',
      rightSlot: (
        <span className="bg-[#f4f4f4] group-hover:bg-white text-[#555555] text-[11px] font-medium px-2 py-0.5 rounded-full max-w-[92px] truncate shrink-0">
          {deliveryLabel}
        </span>
      ),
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

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const itemBase =
    'group relative w-8 h-8 rounded-[10px] flex items-center justify-center transition-colors';

  const profileTarget = isSignedIn && user ? '/account/profile' : '/login';
  const followingTarget = isSignedIn && user ? '/account/following' : '/login';
  const isHomeActive = pathname === '/';
  const isMessengerActive = pathname.startsWith('/help/tickets');
  const isCartActive = pathname === '/cart' || pathname === '/checkout';
  const isWishlistActive = pathname === '/wishlist';
  const isFollowingActive = pathname.startsWith('/account/following');
  const isProfileActive =
    (pathname.startsWith('/account') && !isFollowingActive) ||
    pathname === '/login' ||
    pathname === '/register';

  return (
    <>
      <aside
        aria-label="Quick navigation"
        className="hidden md:flex fixed right-0 top-[calc(50%+28px)] -translate-y-1/2 z-40 flex-col gap-2 select-none"
      >
        <div className="relative w-[40px] sm:w-[42px] bg-white border border-r-0 border-[#ececec] rounded-l-[14px] py-1 flex flex-col items-center gap-1">
          <div
            className="mb-0.5"
            onMouseEnter={openProfileMenu}
            onMouseLeave={scheduleCloseProfileMenu}
            onFocus={openProfileMenu}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                closeProfileMenuNow();
              }
            }}
          >
            {bootstrapping && (isSignedIn || Boolean(getAuthToken())) ? (
              <div className="w-8 h-8 rounded-[10px] bg-[#ececec] animate-pulse" />
            ) : (
              <Link
                to={profileTarget}
                onClick={closeProfileMenuNow}
                aria-label={isSignedIn && user ? 'Account menu' : 'Sign in'}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                className={`w-8 h-8 rounded-[10px] overflow-hidden flex items-center justify-center transition-[box-shadow,border-color,background-color] duration-150 ${
                  isSignedIn && user
                    ? `border border-[#ececec] ${
                        profileMenuOpen || isProfileActive
                          ? 'ring-2 ring-[#ff6e20]'
                          : 'hover:ring-2 hover:ring-[#ff6e20]/60'
                      }`
                    : `${
                        profileMenuOpen || isProfileActive
                          ? 'bg-[#ff6e20] text-white'
                          : 'bg-[#ffefe6] hover:bg-[#ffdfcd] text-[#ff6e20]'
                      }`
                }`}
              >
                {isSignedIn && user ? (
                  user.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="w-full h-full bg-[#ff6e20] text-white text-[11.5px] font-bold flex items-center justify-center">
                      {initials}
                    </span>
                  )
                ) : (
                  <FigmaIcon name="user" className="w-[17px] h-[17px]" />
                )}
              </Link>
            )}

            <div
              className={`absolute right-full pr-3 z-50 ${
                isSignedIn && user ? 'top-1/2 -translate-y-1/2' : 'top-0'
              } ${profileMenuOpen ? 'pointer-events-auto' : 'pointer-events-none'}`}
            >
              <TransitionDropdown
                open={profileMenuOpen}
                origin="top-right"
                ariaLabel="Account menu"
                className="w-[264px] max-h-[calc(100vh-80px)] overflow-y-auto kova-thin-scrollbar bg-white border border-[#ececec] rounded-[24px] shadow-[0_12px_36px_rgba(0,0,0,0.10)]"
              >
                {isSignedIn && user ? (
                  <>
                    <div className="px-3.5 py-2.5 border-b border-[#f0f0f0] flex items-center gap-2.5">
                      {user.avatar ? (
                        <img
                          src={user.avatar}
                          alt={user.name}
                          className="w-9 h-9 rounded-full object-cover shrink-0 border border-[#ececec]"
                        />
                      ) : (
                        <span className="w-9 h-9 rounded-full bg-[#ff6e20] text-white text-[12px] font-bold flex items-center justify-center shrink-0">
                          {initials}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-[14.5px] font-semibold text-[#171717] flex items-center gap-1.5 leading-snug">
                          <span className="truncate">{user.name}</span>
                          {user.email_verified_at && (
                            <VerifiedBadge size="sm" />
                          )}
                        </p>
                        {(user.email || user.phone) && (
                          <p className="text-[12px] text-[#767676] truncate mt-0.5">
                            {user.email || user.phone}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="p-1.5 flex flex-col gap-0.5">
                      {activityMenuItems.map((item) => (
                        <ProfileMenuItem
                          key={item.key}
                          item={item}
                          onClose={closeProfileMenuNow}
                        />
                      ))}
                    </div>

                    <div className="border-t border-[#f0f0f0]" />

                    <div className="p-1.5 flex flex-col gap-0.5">
                      {workspaceMenuItems.map((item) => (
                        <ProfileMenuItem
                          key={item.key}
                          item={item}
                          onClose={closeProfileMenuNow}
                        />
                      ))}
                    </div>

                    <div className="border-t border-[#f0f0f0]" />

                    <div className="p-1.5 flex flex-col gap-0.5">
                      <ProfileMenuItem
                        item={dangerMenuItem}
                        onClose={closeProfileMenuNow}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="px-4 pt-3.5 pb-3 border-b border-[#f0f0f0]">
                      <p className="text-[14.5px] font-semibold text-[#171717] leading-snug">
                        Welcome to Kova
                      </p>
                      <p className="text-[12px] text-[#767676] mt-0.5">
                        Sign in to manage orders &amp; wishlist
                      </p>
                      <div className="grid grid-cols-2 gap-2 mt-3">
                        <Link
                          to="/login"
                          role="menuitem"
                          onClick={closeProfileMenuNow}
                          className="text-center bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12.5px] font-semibold py-2 rounded-full transition-colors"
                        >
                          Sign in
                        </Link>
                        <Link
                          to="/register"
                          role="menuitem"
                          onClick={closeProfileMenuNow}
                          className="text-center bg-[#ffefe6] hover:bg-[#ffdfcd] text-[#ff6e20] text-[12.5px] font-semibold py-2 rounded-full transition-colors"
                        >
                          Register
                        </Link>
                      </div>
                    </div>

                    <div className="p-2 flex flex-col gap-0.5">
                      <ProfileMenuItem
                        item={{
                          key: 'guest-sell',
                          label: 'Become a Seller',
                          icon: 'shopping-bag',
                          to: '/become-a-seller',
                        }}
                        onClose={closeProfileMenuNow}
                      />
                      <ProfileMenuItem
                        item={{
                          key: 'guest-help',
                          label: 'Help center',
                          icon: 'help-circle',
                          to: '/help',
                        }}
                        onClose={closeProfileMenuNow}
                      />
                    </div>
                  </>
                )}
              </TransitionDropdown>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openWishlist({ toggle: true })}
            aria-label="Wishlist"
            className={`${itemBase} ${
              activeDrawer === 'wishlist' || pathname === '/wishlist'
                ? 'bg-[#ffefe6] text-[#ff6e20]'
                : 'text-[#222222] hover:bg-[#ffefe6] hover:text-[#ff6e20]'
            }`}
          >
            <FigmaIcon name="heart" className="w-[17px] h-[17px]" />
            {!bootstrapping && isSignedIn && (
              <DockBadge count={wishlistIds.length} />
            )}
            <DockTooltip label="Wishlist" />
          </button>

          <button
            type="button"
            onClick={() => openCart({ toggle: true })}
            aria-label="Cart"
            className={`${itemBase} ${
              activeDrawer === 'cart' ||
              activeDrawer === 'checkout' ||
              pathname === '/cart' ||
              pathname === '/checkout'
                ? 'bg-[#ffefe6] text-[#ff6e20]'
                : 'text-[#222222] hover:bg-[#ffefe6] hover:text-[#ff6e20]'
            }`}
          >
            <FigmaIcon name="shopping-cart" className="w-[17px] h-[17px]" />
            {!bootstrapping && <DockBadge count={cartCount} />}
            <DockTooltip label="Cart" />
          </button>

          <button
            type="button"
            onClick={() => openMessages({ toggle: true })}
            aria-label="Messenger"
            className={`${itemBase} ${
              activeDrawer === 'messages' ||
              pathname.startsWith('/help/tickets')
                ? 'bg-[#ffefe6] text-[#ff6e20]'
                : 'text-[#222222] hover:bg-[#ffefe6] hover:text-[#ff6e20]'
            }`}
          >
            <FigmaIcon name="message-square" className="w-[17px] h-[17px]" />
            {!bootstrapping && isSignedIn && (
              <DockBadge count={unreadMessagesCount} />
            )}
            <DockTooltip label="Messenger" />
          </button>

          <button
            type="button"
            onClick={() => openNotifications({ toggle: true })}
            aria-label="Notifications"
            className={`${itemBase} ${
              activeDrawer === 'notifications' || pathname === '/notifications'
                ? 'bg-[#ffefe6] text-[#ff6e20]'
                : 'text-[#222222] hover:bg-[#ffefe6] hover:text-[#ff6e20]'
            }`}
          >
            <FigmaIcon name="bell" className="w-[17px] h-[17px]" />
            {!bootstrapping && isSignedIn && (
              <DockBadge count={unreadNotificationsCount} />
            )}
            <DockTooltip label="Notifications" />
          </button>

          <Link
            to="/help"
            aria-label="Support"
            className={`${itemBase} ${
              pathname === '/help'
                ? 'bg-[#ffefe6] text-[#ff6e20]'
                : 'text-[#222222] hover:bg-[#ffefe6] hover:text-[#ff6e20]'
            }`}
          >
            <FigmaIcon name="headphones" className="w-[17px] h-[17px]" />
            <DockTooltip label="Support" />
          </Link>

          <div className="w-5 border-t border-[#f0f0f0] my-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={scrollToTop}
            aria-label="Back to top"
            className={`${itemBase} text-[#222222] hover:bg-[#ffefe6] hover:text-[#ff6e20]`}
          >
            <ArrowUpToLine
              className="w-[17px] h-[17px]"
              strokeWidth={ICON_STROKE_WIDTH}
            />
            <DockTooltip label="Back to top" />
          </button>
        </div>
      </aside>

      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-[12px] border-t border-[#ececec] pb-[env(safe-area-inset-bottom)] select-none"
      >
        <div className="grid grid-cols-6 h-[52px]">
          <Link
            to="/"
            state={{ allowStorefront: true }}
            className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors ${
              isHomeActive ? 'text-[#ff6e20]' : 'text-[#6e6e6e]'
            }`}
          >
            <FigmaIcon
              name={isHomeActive ? 'home-filled' : 'home'}
              className="w-[18px] h-[18px]"
            />
            <span
              className={`text-[9.5px] leading-tight ${
                isHomeActive ? 'font-bold' : 'font-medium'
              }`}
            >
              Home
            </span>
          </Link>

          <Link
            to="/help/tickets"
            className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors ${
              isMessengerActive ? 'text-[#ff6e20]' : 'text-[#6e6e6e]'
            }`}
          >
            <span className="relative inline-flex">
              <FigmaIcon
                name={
                  isMessengerActive ? 'message-square-filled' : 'message-square'
                }
                className="w-[18px] h-[18px]"
              />
              {!bootstrapping && isSignedIn && unreadMessagesCount > 0 && (
                <span className="t-badge-pop absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#ff6e20] text-white text-[9px] leading-none font-bold flex items-center justify-center border border-white">
                  {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
                </span>
              )}
            </span>
            <span
              className={`text-[9.5px] leading-tight ${
                isMessengerActive ? 'font-bold' : 'font-medium'
              }`}
            >
              Messenger
            </span>
          </Link>

          <Link
            to="/cart"
            className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors ${
              isCartActive ? 'text-[#ff6e20]' : 'text-[#6e6e6e]'
            }`}
          >
            <span className="relative inline-flex">
              <FigmaIcon
                name={isCartActive ? 'shopping-cart-filled' : 'shopping-cart'}
                className="w-[18px] h-[18px]"
              />
              {!bootstrapping && cartCount > 0 && (
                <span className="t-badge-pop absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#ff6e20] text-white text-[9px] leading-none font-bold flex items-center justify-center border border-white">
                  {cartCount > 99 ? '99+' : cartCount}
                </span>
              )}
            </span>
            <span
              className={`text-[9.5px] leading-tight ${
                isCartActive ? 'font-bold' : 'font-medium'
              }`}
            >
              Cart
            </span>
          </Link>

          <Link
            to="/wishlist"
            className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors ${
              isWishlistActive ? 'text-[#ff6e20]' : 'text-[#6e6e6e]'
            }`}
          >
            <span className="relative inline-flex">
              <FigmaIcon
                name={isWishlistActive ? 'heart-filled' : 'heart'}
                className="w-[18px] h-[18px]"
              />
              {!bootstrapping && isSignedIn && wishlistIds.length > 0 && (
                <span className="t-badge-pop absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#ff6e20] text-white text-[9px] leading-none font-bold flex items-center justify-center border border-white">
                  {wishlistIds.length > 99 ? '99+' : wishlistIds.length}
                </span>
              )}
            </span>
            <span
              className={`text-[9.5px] leading-tight ${
                isWishlistActive ? 'font-bold' : 'font-medium'
              }`}
            >
              Wishlist
            </span>
          </Link>

          <Link
            to={followingTarget}
            className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors ${
              isFollowingActive ? 'text-[#ff6e20]' : 'text-[#6e6e6e]'
            }`}
          >
            <span className="relative inline-flex">
              <Store
                className="w-[18px] h-[18px]"
                strokeWidth={ICON_STROKE_WIDTH}
              />
              {!bootstrapping && isSignedIn && followedStores.length > 0 && (
                <span className="t-badge-pop absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#ff6e20] text-white text-[9px] leading-none font-bold flex items-center justify-center border border-white">
                  {followedStores.length > 99 ? '99+' : followedStores.length}
                </span>
              )}
            </span>
            <span
              className={`text-[9.5px] leading-tight ${
                isFollowingActive ? 'font-bold' : 'font-medium'
              }`}
            >
              Following
            </span>
          </Link>

          <Link
            to={profileTarget}
            className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors ${
              isProfileActive ? 'text-[#ff6e20]' : 'text-[#6e6e6e]'
            }`}
          >
            {isSignedIn && user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.name}
                className={`w-[19px] h-[19px] rounded-full object-cover ${
                  isProfileActive
                    ? 'ring-2 ring-[#ff6e20]'
                    : 'border border-[#dcdcdc]'
                }`}
              />
            ) : (
              <FigmaIcon
                name={isProfileActive ? 'user-filled' : 'user'}
                className="w-[18px] h-[18px]"
              />
            )}
            <span
              className={`text-[9.5px] leading-tight ${
                isProfileActive ? 'font-bold' : 'font-medium'
              }`}
            >
              Profile
            </span>
          </Link>
        </div>
      </nav>
    </>
  );
}
