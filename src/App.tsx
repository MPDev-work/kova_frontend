import { useEffect } from 'react';
import { FigmaIcon } from './components/FigmaIcon';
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
import { getUserDashboardPath } from './utils/authRedirect';
import { Layout } from './components/Layout';
import { CustomerSettingsLayout } from './components/CustomerSettingsLayout';
import { HomePage } from './pages/client/HomePage';
import { CatalogPage } from './pages/client/CatalogPage';
import { PromotionPage } from './pages/client/PromotionPage';
import { FreeDeliveryPage } from './pages/client/FreeDeliveryPage';
import { ProductDetailPage } from './pages/client/ProductDetailPage';
import { VerifiedStoresPage } from './pages/client/VerifiedStoresPage';
import { StorefrontPage } from './pages/client/StorefrontPage';
import { CartPage } from './pages/client/CartPage';
import { CheckoutPage } from './pages/client/CheckoutPage';
import { WishlistPage } from './pages/client/WishlistPage';
import { NotificationsPage } from './pages/client/NotificationsPage';
import {
  CancelOrderPage,
  MyOrdersPage,
  OrderDetailsPage,
} from './pages/client/OrdersPage';
import {
  AccountSecurityPage,
  AddAddressPage,
  AddressBookPage,
  ChangePasswordPage,
  DeleteAccountPage,
  EditAddressPage,
  MyProfilePage,
  MyReviewsPage,
  NotificationPrefsPage,
  PrivacySettingsPage,
  RecentlyViewedPage,
  WriteReviewPage,
} from './pages/client/AccountPages';
import {
  ContactSupportPage,
  HelpCenterPage,
  SupportTicketsPage,
  TicketDetailPage,
} from './pages/client/SupportPages';
import {
  LoginPage,
  RegisterPage,
  VerificationFlowPage,
} from './pages/client/AuthPages';
import { AboutPage } from './pages/client/AboutPage';
import { PrivacyPolicyPage } from './components/PrivacyPolicyContent';
import { AdminLayout } from './pages/admin/AdminLayout';
import {
  AdminOverviewPage,
  AdminStoresPage,
} from './pages/admin/AdminOverviewAndStoresPages';
import {
  AdminAuditLogsPage,
  AdminBakongPage,
  AdminCatalogPage,
  AdminDisputesPage,
  AdminSettingsPage,
  AdminUsersPage,
} from './pages/admin/AdminManagementPages';
import { AdminShippingPage } from './pages/admin/AdminShippingPage';
import { SellerLayout } from './pages/seller/SellerLayout';
import {
  SellerInventoryPage,
  SellerOverviewPage,
  SellerProductFormPage,
  SellerProductsPage,
} from './pages/seller/SellerOverviewAndCatalogPages';
import {
  SellerBakongPage,
  SellerOrdersPage,
  SellerPayoutsPage,
  SellerPromotionsPage,
  SellerStorefrontPage,
} from './pages/seller/SellerOperationsPages';
import { SellerReviewsPage } from './pages/seller/SellerReviewsPage';
import { SellerFollowersPage } from './pages/seller/SellerFollowersPage';
import { SellerAccountSettingsPage } from './pages/seller/SellerAccountSettingsPage';
import { FollowingStoresPage } from './pages/client/FollowingStoresPage';
import { SellerStorePreviewPage } from './pages/seller/SellerStorePreviewPage';
import { DashboardAccountSettingsPage } from './components/DashboardAccountSettingsPage';
import { TicketInboxPanel } from './components/TicketInboxPanel';

function LegacyOrderRedirect({ suffix = '' }: { suffix?: string }) {
  const { orderId } = useParams<{ orderId: string }>();
  return <Navigate to={`/account/orders/${orderId}${suffix}`} replace />;
}

function RoleNavigationGate() {
  const { bootstrapping, isSignedIn, user } = useStore();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isSignedIn || !user) return;
    const dashboardPath = getUserDashboardPath(user);
    const path = location.pathname;

    // Allow password reset links even if a session is still active
    if (path === '/reset-password') {
      return;
    }

    // Redirect authenticated users away from auth screens to their workspace
    if (path === '/login' || path === '/register') {
      navigate(dashboardPath ?? '/', { replace: true });
      return;
    }

    // Strict isolation for Seller accounts: once converted to a seller,
    // keep them exclusively inside the Seller Dashboard (/seller/*).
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

    // Strict isolation for Root Admin accounts: keep them exclusively
    // inside the Admin Dashboard (/admin/*) — never customer profile or storefront.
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

function GlobalToast() {
  const { toast } = useStore();
  if (!toast) return null;
  return (
    <div
      key={toast}
      role="status"
      aria-live="polite"
      className="kova-toast-in fixed bottom-[68px] md:bottom-6 right-3 md:right-6 z-[80] max-w-[calc(100vw-1.5rem)] sm:max-w-[calc(100vw-2rem)] bg-[#ff6e20] text-white pl-1.5 pr-3.5 py-1.5 sm:pl-2.5 sm:pr-5 sm:py-2.5 rounded-full border border-white/15 text-[12px] sm:text-[13.5px] font-medium flex items-center gap-1.5 sm:gap-2.5"
    >
      <span className="w-5 h-5 sm:w-7 sm:h-7 rounded-full bg-white/20 flex items-center justify-center shrink-0">
        <FigmaIcon
          name="message-circle"
          className="w-3 h-3 sm:w-4 sm:h-4 text-white"
        />
      </span>
      <span className="leading-snug">{toast}</span>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <StoreProvider>
        <ConfirmDeleteProvider>
          <ClientDrawerProvider>
            <RoleNavigationGate />
            <Routes>
          {/* Storefront Shell */}
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/products" element={<CatalogPage mode="all" />} />
            <Route path="/promotion" element={<PromotionPage />} />
            <Route path="/free-delivery" element={<FreeDeliveryPage />} />
            <Route path="/product/:slug" element={<ProductDetailPage />} />
            <Route path="/stores" element={<VerifiedStoresPage />} />
            <Route path="/store/:slug" element={<StorefrontPage />} />

            {/* Standalone Cart, Checkout, Wishlist & Notifications */}
            <Route path="/cart" element={<CartPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/wishlist" element={<WishlistPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />

            {/* Help & Support */}
            <Route path="/help" element={<HelpCenterPage />} />

            {/* Info & Seller Application */}
            <Route path="/about" element={<AboutPage mode="about" />} />
            <Route path="/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
            <Route
              path="/become-a-seller"
              element={<AboutPage mode="seller" />}
            />
          </Route>

          {/* Standalone Full-Screen Message Portal (no storefront header or footer) */}
          <Route path="/help/contact" element={<ContactSupportPage />} />
          <Route path="/help/tickets" element={<SupportTicketsPage />} />
          <Route
            path="/help/tickets/:ticketId"
            element={<TicketDetailPage />}
          />

          {/* Standalone Authentication Pages (no navbar or footer) */}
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

          {/* Persistent Customer Settings Workspace (only <Outlet /> swaps on navigation) */}
          <Route path="/account" element={<CustomerSettingsLayout />}>
            <Route
              index
              element={<Navigate to="/account/profile" replace />}
            />
            <Route path="profile" element={<MyProfilePage />} />
            <Route path="orders" element={<MyOrdersPage />} />
            <Route path="orders/:orderId" element={<OrderDetailsPage />} />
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
            <Route path="recently-viewed" element={<RecentlyViewedPage />} />
            <Route path="reviews" element={<MyReviewsPage />} />
            <Route path="reviews/write" element={<WriteReviewPage />} />
            <Route
              path="notification-preferences"
              element={<NotificationPrefsPage />}
            />
            <Route path="privacy" element={<PrivacySettingsPage />} />
            <Route path="security" element={<AccountSecurityPage />} />
            <Route path="password" element={<ChangePasswordPage />} />
            <Route path="delete" element={<DeleteAccountPage />} />
          </Route>

          {/* Persistent Root Admin Dashboard (only <Outlet /> swaps) */}
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminOverviewPage />} />
            <Route path="stores" element={<AdminStoresPage />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="catalog" element={<AdminCatalogPage />} />
            <Route path="bakong" element={<AdminBakongPage />} />
            <Route path="shipping" element={<AdminShippingPage />} />
            <Route path="tickets" element={<TicketInboxPanel mode="admin" />} />
            <Route path="disputes" element={<AdminDisputesPage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
            <Route
              path="account"
              element={<DashboardAccountSettingsPage workspace="admin" />}
            />
            <Route path="audit-logs" element={<AdminAuditLogsPage />} />
          </Route>

          {/* Persistent Store Owner Dashboard (only <Outlet /> swaps) */}
          <Route path="/seller" element={<SellerLayout />}>
            <Route index element={<SellerOverviewPage />} />
            <Route path="products" element={<SellerProductsPage />} />
            <Route path="products/new" element={<SellerProductFormPage />} />
            <Route
              path="products/:productId/edit"
              element={<SellerProductFormPage />}
            />
            <Route path="inventory" element={<SellerInventoryPage />} />
            <Route path="orders" element={<SellerOrdersPage />} />
            <Route path="reviews" element={<SellerReviewsPage />} />
            <Route path="followers" element={<SellerFollowersPage />} />
            <Route path="messages" element={<TicketInboxPanel mode="seller" />} />
            <Route
              path="shipping"
              element={<Navigate to="/seller/orders" replace />}
            />
            <Route path="promotions" element={<SellerPromotionsPage />} />
            <Route path="bakong" element={<SellerBakongPage />} />
            <Route path="payouts" element={<SellerPayoutsPage />} />
            <Route path="storefront" element={<SellerStorefrontPage />} />
            <Route path="preview" element={<SellerStorePreviewPage />} />
            <Route path="settings" element={<SellerAccountSettingsPage />} />
          </Route>

          {/* Legacy Redirects */}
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
            element={<Navigate to="/account/orders" replace />}
          />
          <Route path="/orders/:orderId" element={<LegacyOrderRedirect />} />
          <Route
            path="/orders/:orderId/cancel"
            element={<LegacyOrderRedirect suffix="/cancel" />}
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <GlobalToast />
          </ClientDrawerProvider>
        </ConfirmDeleteProvider>
      </StoreProvider>
    </BrowserRouter>
  );
}
