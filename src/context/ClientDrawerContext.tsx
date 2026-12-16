import {
  Suspense,
  createContext,
  lazy,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { MessengerStartRequest } from '../components/MessengerWorkspace';

const CartDrawer = lazy(() =>
  import('../components/CartDrawer').then((m) => ({ default: m.CartDrawer })),
);
const CheckoutDrawer = lazy(() =>
  import('../components/CheckoutDrawer').then((m) => ({
    default: m.CheckoutDrawer,
  })),
);
const MessagesDrawer = lazy(() =>
  import('../components/MessagesDrawer').then((m) => ({
    default: m.MessagesDrawer,
  })),
);
const NotificationModal = lazy(() =>
  import('../components/NotificationModal').then((m) => ({
    default: m.NotificationModal,
  })),
);
const WishlistDrawer = lazy(() =>
  import('../components/WishlistDrawer').then((m) => ({
    default: m.WishlistDrawer,
  })),
);

export type ClientDrawerType =
  | 'wishlist'
  | 'cart'
  | 'messages'
  | 'checkout'
  | 'notifications'
  | null;

type NonNullDrawer = Exclude<ClientDrawerType, null>;

export interface OpenMessagesOptions {
  chatId?: number | null;
  storeId?: number | null;
  orderId?: number | null;
  target?: 'support';
  toggle?: boolean;
}

interface ClientDrawerContextValue {
  activeDrawer: ClientDrawerType;
  mobileCatalogFilterOpen: boolean;
  setMobileCatalogFilterOpen: (open: boolean) => void;
  toggleMobileCatalogFilter: () => void;
  openWishlist: (options?: { toggle?: boolean }) => void;
  openCart: (options?: { toggle?: boolean }) => void;
  openCheckout: (options?: { mode?: 'cart' | 'buy_now' }) => void;
  openMessages: (options?: OpenMessagesOptions) => void;
  openNotifications: (options?: { toggle?: boolean }) => void;
  closeDrawer: () => void;
}

const ClientDrawerContext = createContext<ClientDrawerContextValue | null>(
  null,
);

const DESKTOP_BREAKPOINT_QUERY = '(min-width: 768px)';

function isDesktopViewport(): boolean {
  if (typeof window === 'undefined') return true;
  return window.matchMedia(DESKTOP_BREAKPOINT_QUERY).matches;
}

export function ClientDrawerProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeDrawer, setActiveDrawer] = useState<ClientDrawerType>(null);
  const [mobileCatalogFilterOpen, setMobileCatalogFilterOpen] = useState(false);
  const [visitedDrawers, setVisitedDrawers] = useState<
    Record<NonNullDrawer, boolean>
  >({
    wishlist: false,
    cart: false,
    messages: false,
    checkout: false,
    notifications: false,
  });
  const [checkoutNonce, setCheckoutNonce] = useState(0);
  const [messageChatId, setMessageChatId] = useState<number | null>(null);
  const [messageStartRequest, setMessageStartRequest] =
    useState<MessengerStartRequest | null>(null);
  const startNonceRef = useRef(0);
  const currentRouteKey = `${location.pathname}${location.search}`;
  const prevRouteRef = useRef(currentRouteKey);

  const markVisited = useCallback((drawer: NonNullDrawer) => {
    setVisitedDrawers((prev) =>
      prev[drawer] ? prev : { ...prev, [drawer]: true },
    );
  }, []);

  const closeDrawer = useCallback(() => {
    setActiveDrawer(null);
  }, []);

  const toggleMobileCatalogFilter = useCallback(() => {
    setMobileCatalogFilterOpen((prev) => !prev);
  }, []);

  useEffect(() => {
    if (prevRouteRef.current !== currentRouteKey) {
      prevRouteRef.current = currentRouteKey;
      const t = window.setTimeout(() => {
        setActiveDrawer(null);
        setMobileCatalogFilterOpen(false);
      }, 0);
      return () => window.clearTimeout(t);
    }
  }, [currentRouteKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(DESKTOP_BREAKPOINT_QUERY);
    const onChange = (event: MediaQueryListEvent) => {
      if (!event.matches) {
        setActiveDrawer((prev) =>
          prev === 'notifications' ? prev : null,
        );
      }
    };
    const lgMq = window.matchMedia('(min-width: 1024px)');
    const onLgChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setMobileCatalogFilterOpen(false);
      }
    };
    mq.addEventListener('change', onChange);
    lgMq.addEventListener('change', onLgChange);
    return () => {
      mq.removeEventListener('change', onChange);
      lgMq.removeEventListener('change', onLgChange);
    };
  }, []);

  const openWishlist = useCallback(
    (options?: { toggle?: boolean }) => {
      if (!isDesktopViewport()) {
        navigate('/wishlist');
        return;
      }
      setActiveDrawer((prev) => {
        const next = options?.toggle && prev === 'wishlist' ? null : 'wishlist';
        if (next === 'wishlist') markVisited('wishlist');
        return next;
      });
    },
    [navigate, markVisited],
  );

  const openCart = useCallback(
    (options?: { toggle?: boolean }) => {
      if (!isDesktopViewport()) {
        navigate('/cart');
        return;
      }
      setActiveDrawer((prev) => {
        const next = options?.toggle && prev === 'cart' ? null : 'cart';
        if (next === 'cart') markVisited('cart');
        return next;
      });
    },
    [navigate, markVisited],
  );

  const openCheckout = useCallback(
    (options?: { mode?: 'cart' | 'buy_now' }) => {
      if (!isDesktopViewport()) {
        navigate(
          options?.mode === 'buy_now' ? '/checkout?mode=buy_now' : '/checkout',
        );
        return;
      }
      markVisited('checkout');
      setCheckoutNonce((n) => n + 1);
      setActiveDrawer('checkout');
    },
    [navigate, markVisited],
  );

  const openMessages = useCallback(
    (options?: OpenMessagesOptions) => {
      const hasStartTarget =
        Boolean(options?.storeId) || options?.target === 'support';

      if (!isDesktopViewport()) {
        if (hasStartTarget) {
          const params = new URLSearchParams();
          if (options?.storeId) params.set('storeId', String(options.storeId));
          if (options?.orderId) params.set('orderId', String(options.orderId));
          if (options?.target === 'support') params.set('target', 'support');
          navigate(`/help/contact?${params.toString()}`);
        } else if (options?.chatId) {
          navigate(`/help/tickets?chat=${options.chatId}`);
        } else {
          navigate('/help/tickets');
        }
        return;
      }

      if (
        options?.toggle &&
        !hasStartTarget &&
        !options?.chatId &&
        activeDrawer === 'messages'
      ) {
        setActiveDrawer(null);
        return;
      }

      if (hasStartTarget) {
        startNonceRef.current += 1;
        setMessageChatId(null);
        setMessageStartRequest({
          storeId: options?.storeId ?? null,
          orderId: options?.orderId ?? null,
          target: options?.target,
          nonce: startNonceRef.current,
        });
      } else {
        setMessageStartRequest(null);
        setMessageChatId(options?.chatId ?? null);
      }

      markVisited('messages');
      setActiveDrawer('messages');
    },
    [navigate, activeDrawer, markVisited],
  );

  const openNotifications = useCallback(
    (options?: { toggle?: boolean }) => {
      setActiveDrawer((prev) => {
        const next =
          options?.toggle && prev === 'notifications' ? null : 'notifications';
        if (next === 'notifications') markVisited('notifications');
        return next;
      });
    },
    [markVisited],
  );

  const contextValue = useMemo<ClientDrawerContextValue>(
    () => ({
      activeDrawer,
      mobileCatalogFilterOpen,
      setMobileCatalogFilterOpen,
      toggleMobileCatalogFilter,
      openWishlist,
      openCart,
      openCheckout,
      openMessages,
      openNotifications,
      closeDrawer,
    }),
    [
      activeDrawer,
      mobileCatalogFilterOpen,
      toggleMobileCatalogFilter,
      openWishlist,
      openCart,
      openCheckout,
      openMessages,
      openNotifications,
      closeDrawer,
    ],
  );

  return (
    <ClientDrawerContext.Provider value={contextValue}>
      {children}

      <Suspense fallback={null}>
        {visitedDrawers.wishlist && (
          <WishlistDrawer
            open={activeDrawer === 'wishlist'}
            onClose={closeDrawer}
            onOpenCart={() => openCart()}
          />
        )}

        {visitedDrawers.cart && (
          <CartDrawer
            open={activeDrawer === 'cart'}
            onClose={closeDrawer}
            onOpenWishlist={() => openWishlist()}
            onProceedToCheckout={() => openCheckout({ mode: 'cart' })}
          />
        )}

        {visitedDrawers.checkout && (
          <CheckoutDrawer
            open={activeDrawer === 'checkout'}
            openNonce={checkoutNonce}
            onClose={closeDrawer}
            onBackToCart={() => openCart()}
          />
        )}

        {visitedDrawers.messages && (
          <MessagesDrawer
            open={activeDrawer === 'messages'}
            onClose={closeDrawer}
            initialChatId={messageChatId}
            startRequest={messageStartRequest}
          />
        )}

        {visitedDrawers.notifications && (
          <NotificationModal
            open={activeDrawer === 'notifications'}
            onClose={closeDrawer}
          />
        )}
      </Suspense>
    </ClientDrawerContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useClientDrawer(): ClientDrawerContextValue {
  const ctx = useContext(ClientDrawerContext);
  if (!ctx) {
    throw new Error(
      'useClientDrawer must be used inside <ClientDrawerProvider>',
    );
  }
  return ctx;
}
