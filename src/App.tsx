import {
  Suspense,
  lazy,
  useEffect,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import {
  isInMessageView,
  subscribeActiveMessengerChange,
} from './utils/messengerSync';
import { FigmaIcon } from './components/FigmaIcon';
import {
  useLastNonNull,
  usePresenceTransition,
} from './components/TransitionPrimitives';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { StoreProvider, useStore } from './context/StoreContext';
import { ConfirmDeleteProvider } from './context/ConfirmDeleteContext';
import { ClientDrawerProvider } from './context/ClientDrawerContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RouteMetaSync } from './components/RouteMetaSync';
import {
  checkServerHealth,
  registerServerStatusHandler,
  type ServerOutageDetail,
} from './services/api';
import { getUserDashboardPath } from './utils/authRedirect';
import { Layout } from './components/Layout';
import {
  AuthPageSkeleton,
  CustomerSettingsSkeleton,
  SellerShellSkeleton,
  StorefrontRouteSkeleton,
} from './components/Skeleton';
import { HomePage } from './pages/client/HomePage';

function lazyPage<TProps>(loader: () => Promise<ComponentType<TProps>>) {
  return lazy(() => loader().then((Component) => ({ default: Component })));
}

const CustomerSettingsLayout = lazyPage(() =>
  import('./components/CustomerSettingsLayout').then(
    (m) => m.CustomerSettingsLayout,
  ),
);
const CatalogPage = lazyPage(() =>
  import('./pages/client/CatalogPage').then((m) => m.CatalogPage),
);
const ProductDetailPage = lazyPage(() =>
  import('./pages/client/ProductDetailPage').then((m) => m.ProductDetailPage),
);
const StorefrontPage = lazyPage(() =>
  import('./pages/client/StorefrontPage').then((m) => m.StorefrontPage),
);
const CartPage = lazyPage(() =>
  import('./pages/client/CartPage').then((m) => m.CartPage),
);
const CheckoutPage = lazyPage(() =>
  import('./pages/client/CheckoutPage').then((m) => m.CheckoutPage),
);
const WishlistPage = lazyPage(() =>
  import('./pages/client/WishlistPage').then((m) => m.WishlistPage),
);
const NotificationsPage = lazyPage(() =>
  import('./pages/client/NotificationsPage').then((m) => m.NotificationsPage),
);
const CancelOrderPage = lazyPage(() =>
  import('./pages/client/OrdersPage').then((m) => m.CancelOrderPage),
);
const MyOrdersPage = lazyPage(() =>
  import('./pages/client/OrdersPage').then((m) => m.MyOrdersPage),
);
const OrderDetailsPage = lazyPage(() =>
  import('./pages/client/OrdersPage').then((m) => m.OrderDetailsPage),
);
const AccountSecurityPage = lazyPage(() =>
  import('./pages/client/AccountPages').then((m) => m.AccountSecurityPage),
);
const AddAddressPage = lazyPage(() =>
  import('./pages/client/AccountPages').then((m) => m.AddAddressPage),
);
const AddressBookPage = lazyPage(() =>
  import('./pages/client/AccountPages').then((m) => m.AddressBookPage),
);
const ChangePasswordPage = lazyPage(() =>
  import('./pages/client/AccountPages').then((m) => m.ChangePasswordPage),
);
const DeactivateAccountPage = lazyPage(() =>
  import('./pages/client/AccountPages').then((m) => m.DeactivateAccountPage),
);
const DeleteAccountPage = lazyPage(() =>
  import('./pages/client/AccountPages').then((m) => m.DeleteAccountPage),
);
const EditAddressPage = lazyPage(() =>
  import('./pages/client/AccountPages').then((m) => m.EditAddressPage),
);
const MyProfilePage = lazyPage(() =>
  import('./pages/client/AccountPages').then((m) => m.MyProfilePage),
);
const MyReviewsPage = lazyPage(() =>
  import('./pages/client/AccountPages').then((m) => m.MyReviewsPage),
);
const NotificationPrefsPage = lazyPage(() =>
  import('./pages/client/AccountPages').then((m) => m.NotificationPrefsPage),
);
const PrivacySettingsPage = lazyPage(() =>
  import('./pages/client/AccountPages').then((m) => m.PrivacySettingsPage),
);
const RecentlyViewedPage = lazyPage(() =>
  import('./pages/client/AccountPages').then((m) => m.RecentlyViewedPage),
);
const WriteReviewPage = lazyPage(() =>
  import('./pages/client/AccountPages').then((m) => m.WriteReviewPage),
);
const ContactSupportPage = lazyPage(() =>
  import('./pages/client/SupportPages').then((m) => m.ContactSupportPage),
);
const HelpCenterPage = lazyPage(() =>
  import('./pages/client/SupportPages').then((m) => m.HelpCenterPage),
);
const SupportTicketsPage = lazyPage(() =>
  import('./pages/client/SupportPages').then((m) => m.SupportTicketsPage),
);
const TicketDetailPage = lazyPage(() =>
  import('./pages/client/SupportPages').then((m) => m.TicketDetailPage),
);
const LoginPage = lazyPage(() =>
  import('./pages/client/AuthPages').then((m) => m.LoginPage),
);
const RegisterPage = lazyPage(() =>
  import('./pages/client/AuthPages').then((m) => m.RegisterPage),
);
const VerificationFlowPage = lazyPage(() =>
  import('./pages/client/AuthPages').then((m) => m.VerificationFlowPage),
);
const AboutPage = lazyPage(() =>
  import('./pages/client/AboutPage').then((m) => m.AboutPage),
);
const NotFoundPage = lazyPage(() =>
  import('./pages/client/NotFoundPage').then((m) => m.NotFoundPage),
);
const ServerStatusPage = lazyPage(() =>
  import('./pages/client/ServerStatusPage').then((m) => m.ServerStatusPage),
);
const PrivacyPolicyPage = lazyPage(() =>
  import('./components/PrivacyPolicyContent').then((m) => m.PrivacyPolicyPage),
);
const FollowingStoresPage = lazyPage(() =>
  import('./pages/client/FollowingStoresPage').then(
    (m) => m.FollowingStoresPage,
  ),
);
const AdminLayout = lazyPage(() =>
  import('./pages/admin/AdminLayout').then((m) => m.AdminLayout),
);
const AdminOverviewPage = lazyPage(() =>
  import('./pages/admin/AdminOverviewAndStoresPages').then(
    (m) => m.AdminOverviewPage,
  ),
);
const AdminStoresPage = lazyPage(() =>
  import('./pages/admin/AdminOverviewAndStoresPages').then(
    (m) => m.AdminStoresPage,
  ),
);
const AdminAuditLogsPage = lazyPage(() =>
  import('./pages/admin/AdminManagementPages').then(
    (m) => m.AdminAuditLogsPage,
  ),
);
const AdminBakongPage = lazyPage(() =>
  import('./pages/admin/AdminManagementPages').then((m) => m.AdminBakongPage),
);
const AdminCatalogPage = lazyPage(() =>
  import('./pages/admin/AdminManagementPages').then((m) => m.AdminCatalogPage),
);
const AdminDisputesPage = lazyPage(() =>
  import('./pages/admin/AdminManagementPages').then((m) => m.AdminDisputesPage),
);
const AdminSettingsPage = lazyPage(() =>
  import('./pages/admin/AdminManagementPages').then((m) => m.AdminSettingsPage),
);
const AdminUsersPage = lazyPage(() =>
  import('./pages/admin/AdminManagementPages').then((m) => m.AdminUsersPage),
);
const AdminShippingPage = lazyPage(() =>
  import('./pages/admin/AdminShippingPage').then((m) => m.AdminShippingPage),
);
const SellerLayout = lazyPage(() =>
  import('./pages/seller/SellerLayout').then((m) => m.SellerLayout),
);
const SellerInventoryPage = lazyPage(() =>
  import('./pages/seller/SellerOverviewAndCatalogPages').then(
    (m) => m.SellerInventoryPage,
  ),
);
const SellerOverviewPage = lazyPage(() =>
  import('./pages/seller/SellerOverviewAndCatalogPages').then(
    (m) => m.SellerOverviewPage,
  ),
);
const SellerProductFormPage = lazyPage(() =>
  import('./pages/seller/SellerProductFormPage').then(
    (m) => m.SellerProductFormPage,
  ),
);
const SellerProductsPage = lazyPage(() =>
  import('./pages/seller/SellerOverviewAndCatalogPages').then(
    (m) => m.SellerProductsPage,
  ),
);
const SellerBakongPage = lazyPage(() =>
  import('./pages/seller/SellerOperationsPages').then(
    (m) => m.SellerBakongPage,
  ),
);
const SellerOrdersPage = lazyPage(() =>
  import('./pages/seller/SellerOperationsPages').then(
    (m) => m.SellerOrdersPage,
  ),
);
const SellerPromotionsPage = lazyPage(() =>
  import('./pages/seller/SellerOperationsPages').then(
    (m) => m.SellerPromotionsPage,
  ),
);
const SellerStorefrontPage = lazyPage(() =>
  import('./pages/seller/SellerOperationsPages').then(
    (m) => m.SellerStorefrontPage,
  ),
);
const SellerReviewsPage = lazyPage(() =>
  import('./pages/seller/SellerReviewsPage').then((m) => m.SellerReviewsPage),
);
const SellerFollowersPage = lazyPage(() =>
  import('./pages/seller/SellerFollowersPage').then(
    (m) => m.SellerFollowersPage,
  ),
);
const SellerAccountSettingsPage = lazyPage(() =>
  import('./pages/seller/SellerAccountSettingsPage').then(
    (m) => m.SellerAccountSettingsPage,
  ),
);
const SellerStorePreviewPage = lazyPage(() =>
  import('./pages/seller/SellerStorePreviewPage').then(
    (m) => m.SellerStorePreviewPage,
  ),
);
const DashboardAccountSettingsPage = lazyPage(() =>
  import('./components/DashboardAccountSettingsPage').then(
    (m) => m.DashboardAccountSettingsPage,
  ),
);
const TicketInboxPanel = lazyPage(() =>
  import('./components/TicketInboxPanel').then((m) => m.TicketInboxPanel),
);

function RouteLoadingFallback() {
  const { pathname } = useLocation();

  if (pathname.startsWith('/admin') || pathname.startsWith('/seller')) {
    return <SellerShellSkeleton pathname={pathname} />;
  }

  if (pathname.startsWith('/account') || pathname.startsWith('/orders')) {
    return <CustomerSettingsSkeleton />;
  }

  if (
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password'
  ) {
    return <AuthPageSkeleton />;
  }

  return <StorefrontRouteSkeleton pathname={pathname} />;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { bootstrapping, isSignedIn, user } = useStore();
  const location = useLocation();

  if (bootstrapping && (!isSignedIn || !user)) {
    return <RouteLoadingFallback />;
  }

  if (!isSignedIn || !user) {
    return (
      <Navigate
        to="/login"
        state={{ from: `${location.pathname}${location.search}` }}
        replace
      />
    );
  }

  return <>{children}</>;
}

type AppRole = 'admin' | 'seller' | 'customer';

function RequireRole({
  allowedRoles,
  children,
}: {
  allowedRoles: AppRole[];
  children: ReactNode;
}) {
  const { bootstrapping, isSignedIn, user } = useStore();
  const location = useLocation();

  if (bootstrapping && (!isSignedIn || !user)) {
    return <RouteLoadingFallback />;
  }

  if (!isSignedIn || !user) {
    return (
      <Navigate
        to="/login"
        state={{ from: `${location.pathname}${location.search}` }}
        replace
      />
    );
  }

  const roles = Array.isArray(user.roles) ? user.roles : [];
  const isAdmin = roles.includes('admin') || roles.includes('root_admin');
  const isSellerOrPending =
    roles.includes('store_owner') || Boolean(user.store);
  const dashboardPath = getUserDashboardPath(user);
  const path = location.pathname;

  if (isAdmin) {
    if (allowedRoles.includes('admin')) {
      return <>{children}</>;
    }
    if (path.startsWith('/account')) {
      return <Navigate to="/admin/account" replace />;
    }
    if (path.startsWith('/help/tickets')) {
      return <Navigate to="/admin/tickets" replace />;
    }
    return <Navigate to="/admin" replace />;
  }

  if (dashboardPath === '/seller') {
    if (allowedRoles.includes('seller')) {
      return <>{children}</>;
    }
    if (path.startsWith('/account')) {
      return <Navigate to="/seller/settings" replace />;
    }
    if (path.startsWith('/help/tickets')) {
      return <Navigate to="/seller/messages" replace />;
    }
    if (path.startsWith('/store/')) {
      return <Navigate to="/seller/preview" replace />;
    }
    return <Navigate to="/seller" replace />;
  }

  if (isSellerOrPending) {
    if (allowedRoles.includes('seller') || allowedRoles.includes('customer')) {
      return <>{children}</>;
    }
    return <Navigate to="/" replace />;
  }

  if (allowedRoles.includes('customer')) {
    return <>{children}</>;
  }

  if (allowedRoles.includes('seller')) {
    return <Navigate to="/become-a-seller" replace />;
  }

  return <Navigate to="/" replace />;
}

function LegacyOrderRedirect({ suffix = '' }: { suffix?: string }) {
  const { orderId } = useParams<{ orderId: string }>();
  if (!orderId) {
    return <Navigate to="/account/orders" replace />;
  }
  return <Navigate to={`/account/orders/${orderId}${suffix}`} replace />;
}

function RoleNavigationGate() {
  const { bootstrapping, isSignedIn, user } = useStore();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (bootstrapping || !isSignedIn || !user) return;
    const dashboardPath = getUserDashboardPath(user);
    const path = location.pathname;

    if (path === '/reset-password') {
      return;
    }

    if (path === '/login' || path === '/register') {
      navigate(dashboardPath ?? '/', { replace: true });
      return;
    }

    if (dashboardPath === '/seller' && !path.startsWith('/seller')) {
      if (path.startsWith('/account')) {
        navigate('/seller/settings', { replace: true });
      } else if (path.startsWith('/store/')) {
        navigate('/seller/preview', { replace: true });
      } else if (path.startsWith('/help/tickets')) {
        navigate('/seller/messages', { replace: true });
      } else {
        navigate('/seller', { replace: true });
      }
      return;
    }

    if (dashboardPath === '/admin' && !path.startsWith('/admin')) {
      if (path.startsWith('/account')) {
        navigate('/admin/account', { replace: true });
      } else if (path.startsWith('/help/tickets')) {
        navigate('/admin/tickets', { replace: true });
      } else {
        navigate('/admin', { replace: true });
      }
    }
  }, [
    bootstrapping,
    isSignedIn,
    user,
    location.pathname,
    location.search,
    location.state,
    navigate,
  ]);

  return null;
}

function splitToastMessage(msg: string): {
  title: string;
  subtitle: string | null;
} {
  const colonIdx = msg.indexOf(': ');
  if (colonIdx > 0 && colonIdx < 60 && msg.slice(colonIdx + 2).trim()) {
    return {
      title: msg.slice(0, colonIdx).trim(),
      subtitle: msg.slice(colonIdx + 2).trim(),
    };
  }
  const periodIdx = msg.indexOf('. ');
  if (periodIdx > 0 && periodIdx < 60 && msg.slice(periodIdx + 2).trim()) {
    return {
      title: msg.slice(0, periodIdx + 1).trim(),
      subtitle: msg.slice(periodIdx + 2).trim(),
    };
  }
  return { title: msg, subtitle: null };
}

function inferToastTone(message: string): 'success' | 'error' | 'warning' | 'info' {
  if (
    /\b(error|fail(?:ed|ure)?|unable|could not|couldn't|cannot|can't|not found|went wrong|invalid|expired|denied|unauthorized|forbidden|blocked|rejected|incorrect|unavailable|not available|no permission|don't have permission|do not have permission|timed out|timeout|network error|sorry)\b/i.test(
      message,
    )
  ) {
    return 'error';
  }
  if (
    /\b(please|sign in|log in|required|must|enter a|select a|choose a|at least|maximum|limit reached|too large|too many|exceeds|out of stock|low stock|already|duplicate|offline|unsaved|missing|wait a minute|try again|warning)\b/i.test(
      message,
    )
  ) {
    return 'warning';
  }
  if (
    /(\.\.\.$|\b(updating|loading|syncing|processing|queued|reconnecting|no changes|nothing to|no in-stock|no items|already up to date|switched to)\b)/i.test(
      message,
    )
  ) {
    return 'info';
  }
  return 'success';
}

function GlobalToast() {
  const { toast, toastTone, toastDismissReason, dismissToast } = useStore();
  const location = useLocation();
  const [hasActiveMessenger, setHasActiveMessenger] = useState(() =>
    isInMessageView(),
  );

  useEffect(() => {
    return subscribeActiveMessengerChange((active) => {
      setHasActiveMessenger(active);
    });
  }, []);

  const canShow =
    Boolean(toast) &&
    !hasActiveMessenger &&
    !isInMessageView(location.pathname);
  const displayToast = useLastNonNull(canShow ? toast : null);
  const activeTone = toast ? (toastTone ?? inferToastTone(toast)) : null;
  const displayTone = useLastNonNull(canShow ? activeTone : null) ?? 'success';
  const { shouldRender, isOpen, isClosing } = usePresenceTransition(
    canShow,
    220,
  );

  if (!shouldRender || !displayToast) {
    return null;
  }

  const { title, subtitle } = splitToastMessage(displayToast);
  const iconBgClass =
    displayTone === 'error'
      ? 'bg-[#e5322d]'
      : displayTone === 'warning'
        ? 'bg-[#ff9500]'
        : displayTone === 'info'
          ? 'bg-[#007aff]'
          : 'bg-[#34c759]';

  return (
    <div
      role={displayTone === 'error' ? 'alert' : 'status'}
      aria-live={displayTone === 'error' ? 'assertive' : 'polite'}
      className={`t-toast kova-toast-card ${isOpen ? 'is-open' : ''} ${
        isClosing ? 'is-closing pointer-events-none' : ''
      } ${
        isClosing && toastDismissReason === 'manual' ? 'is-eliminating' : ''
      } fixed top-[calc(60px+env(safe-area-inset-top))] inset-x-5 w-[calc(100vw-40px)] max-w-none md:top-auto md:inset-x-auto md:bottom-20 md:right-10 md:w-auto md:max-w-[360px] z-[80] rounded-[14px] px-3.5 py-2.5 md:py-2 flex items-center gap-2.5`}
    >
      <span
        key={`${displayTone}:${displayToast}`}
        aria-hidden="true"
        className={`t-toast-icon w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
          subtitle ? 'self-start mt-0.5' : ''
        } ${iconBgClass}`}
      >
        {displayTone === 'error' ? (
          <svg viewBox="0 0 20 20" className="w-3 h-3" fill="none">
            <path
              d="M6.5 6.5l7 7M13.5 6.5l-7 7"
              stroke="#ffffff"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </svg>
        ) : displayTone === 'warning' ? (
          <svg viewBox="0 0 20 20" className="w-3 h-3" fill="none">
            <path
              d="M10 6v4.5M10 13.75h.01"
              stroke="#ffffff"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </svg>
        ) : displayTone === 'info' ? (
          <svg viewBox="0 0 20 20" className="w-3 h-3" fill="none">
            <path
              d="M10 9.25v4.5M10 6.25h.01"
              stroke="#ffffff"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 20 20" className="w-3 h-3" fill="none">
            <path
              className="t-toast-check-path"
              d="M5 10.5l3.2 3.2L15 7"
              stroke="#ffffff"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-medium leading-snug break-words">
          {title}
        </p>
        {subtitle && (
          <p className="kova-toast-subtitle text-[11.5px] leading-snug mt-0.5 break-words">
            {subtitle}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={dismissToast}
        aria-label="Close notification"
        className="kova-toast-close w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer"
      >
        <FigmaIcon name="x" className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function ServerStatusGate({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [outage, setOutage] = useState<ServerOutageDetail | null>(null);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    return registerServerStatusHandler((detail) => {
      setOutage(detail);
    });
  }, []);

  const isStatusRoute =
    location.pathname === '/maintenance' ||
    location.pathname === '/server-error';

  const handleRetry = async () => {
    setRetrying(true);
    try {
      const res = await checkServerHealth();
      if (res.ok) {
        setOutage(null);
        window.location.reload();
      } else {
        setOutage({
          mode: res.mode ?? 'error',
          statusCode: res.statusCode,
          path: location.pathname,
        });
      }
    } finally {
      setRetrying(false);
    }
  };

  if (outage && !isStatusRoute) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <ServerStatusPage
          mode={outage.mode}
          statusCode={outage.statusCode}
          retrying={retrying}
          onRetry={() => void handleRetry()}
          onNavigate={(path) => {
            setOutage(null);
            navigate(path);
          }}
        />
      </Suspense>
    );
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <StoreProvider>
        <ConfirmDeleteProvider>
          <ClientDrawerProvider>
            <RouteMetaSync />
            <RoleNavigationGate />
            <ErrorBoundary scope="router">
              <ServerStatusGate>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <Routes>
                  <Route element={<Layout />}>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/products" element={<CatalogPage />} />
                    <Route
                      path="/promotion"
                      element={<Navigate to="/products?promo=1" replace />}
                    />
                    <Route
                      path="/free-delivery"
                      element={
                        <Navigate to="/products?free_delivery=1" replace />
                      }
                    />
                    <Route
                      path="/product/:slug"
                      element={<ProductDetailPage />}
                    />
                    <Route
                      path="/stores"
                      element={<Navigate to="/products?verified=1" replace />}
                    />
                    <Route path="/store/:slug" element={<StorefrontPage />} />

                    <Route path="/cart" element={<CartPage />} />
                    <Route
                      path="/checkout"
                      element={
                        <ErrorBoundary scope="checkout">
                          <RequireRole allowedRoles={['customer']}>
                            <CheckoutPage />
                          </RequireRole>
                        </ErrorBoundary>
                      }
                    />
                    <Route path="/wishlist" element={<WishlistPage />} />
                    <Route
                      path="/notifications"
                      element={<NotificationsPage />}
                    />

                    <Route path="/help" element={<HelpCenterPage />} />

                    <Route path="/about" element={<AboutPage mode="about" />} />
                    <Route path="/privacy" element={<PrivacyPolicyPage />} />
                    <Route
                      path="/privacy-policy"
                      element={<PrivacyPolicyPage />}
                    />
                    <Route
                      path="/become-a-seller"
                      element={<AboutPage mode="seller" />}
                    />
                  </Route>

                  <Route
                    path="/help/contact"
                    element={<ContactSupportPage />}
                  />
                  <Route
                    path="/help/tickets"
                    element={
                      <RequireRole allowedRoles={['customer']}>
                        <SupportTicketsPage />
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/help/tickets/:ticketId"
                    element={
                      <RequireRole allowedRoles={['customer']}>
                        <TicketDetailPage />
                      </RequireRole>
                    }
                  />

                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route
                    path="/forgot-password"
                    element={<VerificationFlowPage mode="forgot" />}
                  />
                  <Route
                    path="/reset-password"
                    element={<VerificationFlowPage mode="reset" />}
                  />

                  <Route
                    path="/account"
                    element={
                      <RequireRole allowedRoles={['customer']}>
                        <CustomerSettingsLayout />
                      </RequireRole>
                    }
                  >
                    <Route
                      index
                      element={<Navigate to="/account/profile" replace />}
                    />
                    <Route path="profile" element={<MyProfilePage />} />
                    <Route path="orders" element={<MyOrdersPage />} />
                    <Route
                      path="orders/:orderId"
                      element={<OrderDetailsPage />}
                    />
                    <Route
                      path="orders/:orderId/cancel"
                      element={<CancelOrderPage />}
                    />
                    <Route path="addresses" element={<AddressBookPage />} />
                    <Route path="addresses/new" element={<AddAddressPage />} />
                    <Route
                      path="addresses/:addressId/edit"
                      element={<EditAddressPage />}
                    />
                    <Route path="following" element={<FollowingStoresPage />} />
                    <Route
                      path="recently-viewed"
                      element={<RecentlyViewedPage />}
                    />
                    <Route path="reviews" element={<MyReviewsPage />} />
                    <Route path="reviews/write" element={<WriteReviewPage />} />
                    <Route
                      path="notification-preferences"
                      element={<NotificationPrefsPage />}
                    />
                    <Route path="privacy" element={<PrivacySettingsPage />} />
                    <Route path="security" element={<AccountSecurityPage />} />
                    <Route path="password" element={<ChangePasswordPage />} />
                    <Route
                      path="deactivate"
                      element={<DeactivateAccountPage />}
                    />
                    <Route path="delete" element={<DeleteAccountPage />} />
                    <Route path="*" element={<NotFoundPage embedded />} />
                  </Route>

                  <Route
                    path="/admin"
                    element={
                      <ErrorBoundary scope="admin">
                        <RequireRole allowedRoles={['admin']}>
                          <AdminLayout />
                        </RequireRole>
                      </ErrorBoundary>
                    }
                  >
                    <Route index element={<AdminOverviewPage />} />
                    <Route path="stores" element={<AdminStoresPage />} />
                    <Route path="users" element={<AdminUsersPage />} />
                    <Route path="catalog" element={<AdminCatalogPage />} />
                    <Route path="bakong" element={<AdminBakongPage />} />
                    <Route path="shipping" element={<AdminShippingPage />} />
                    <Route
                      path="tickets"
                      element={<TicketInboxPanel mode="admin" />}
                    />
                    <Route path="disputes" element={<AdminDisputesPage />} />
                    <Route path="settings" element={<AdminSettingsPage />} />
                    <Route
                      path="account"
                      element={
                        <DashboardAccountSettingsPage workspace="admin" />
                      }
                    />
                    <Route path="audit-logs" element={<AdminAuditLogsPage />} />
                    <Route path="*" element={<NotFoundPage embedded />} />
                  </Route>

                  <Route
                    path="/seller"
                    element={
                      <ErrorBoundary scope="seller">
                        <RequireRole allowedRoles={['seller']}>
                          <SellerLayout />
                        </RequireRole>
                      </ErrorBoundary>
                    }
                  >
                    <Route index element={<SellerOverviewPage />} />
                    <Route path="products" element={<SellerProductsPage />} />
                    <Route
                      path="products/new"
                      element={<SellerProductFormPage />}
                    />
                    <Route
                      path="products/:productId/edit"
                      element={<SellerProductFormPage />}
                    />
                    <Route path="inventory" element={<SellerInventoryPage />} />
                    <Route path="orders" element={<SellerOrdersPage />} />
                    <Route path="reviews" element={<SellerReviewsPage />} />
                    <Route path="followers" element={<SellerFollowersPage />} />
                    <Route
                      path="messages"
                      element={<TicketInboxPanel mode="seller" />}
                    />
                    <Route
                      path="shipping"
                      element={<Navigate to="/seller/orders" replace />}
                    />
                    <Route
                      path="promotions"
                      element={<SellerPromotionsPage />}
                    />
                    <Route path="bakong" element={<SellerBakongPage />} />
                    <Route
                      path="storefront"
                      element={<SellerStorefrontPage />}
                    />
                    <Route
                      path="preview"
                      element={<SellerStorePreviewPage />}
                    />
                    <Route
                      path="settings"
                      element={<SellerAccountSettingsPage />}
                    />
                    <Route path="*" element={<NotFoundPage embedded />} />
                  </Route>

                  <Route
                    path="/account/wishlist"
                    element={<Navigate to="/wishlist" replace />}
                  />
                  <Route
                    path="/account/notifications"
                    element={<Navigate to="/notifications" replace />}
                  />
                  <Route
                    path="/orders"
                    element={
                      <RequireAuth>
                        <Navigate to="/account/orders" replace />
                      </RequireAuth>
                    }
                  />
                  <Route
                    path="/orders/:orderId"
                    element={
                      <RequireAuth>
                        <LegacyOrderRedirect />
                      </RequireAuth>
                    }
                  />
                  <Route
                    path="/orders/:orderId/cancel"
                    element={
                      <RequireAuth>
                        <LegacyOrderRedirect suffix="/cancel" />
                      </RequireAuth>
                    }
                  />
                  <Route
                    path="/maintenance"
                    element={<ServerStatusPage mode="maintenance" />}
                  />
                  <Route
                    path="/server-error"
                    element={<ServerStatusPage mode="error" />}
                  />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
              </ServerStatusGate>
            </ErrorBoundary>
            <GlobalToast />
          </ClientDrawerProvider>
        </ConfirmDeleteProvider>
      </StoreProvider>
    </BrowserRouter>
  );
}
