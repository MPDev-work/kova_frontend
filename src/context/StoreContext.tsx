import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation } from 'react-router-dom';
import { scheduleWhenIdle } from '../utils/idleSchedule';
import {
  ApiError,
  authApi,
  cartApi,
  catalogApi,
  checkoutApi,
  customerApi,
  getAuthToken,
  getCachedUser,
  orderApi,
  registerUnauthorizedHandler,
  setAuthToken,
  setCachedUser,
  toFriendlyErrorMessage,
  wishlistApi,
} from '../services/api';
import { DEFAULT_KHR_RATE } from '../utils/currency';
import { getUserDashboardPath } from '../utils/authRedirect';
import {
  clearOfflineQueue,
  registerSyncToastHandler,
  runOptimisticMutation,
  setOfflineQueueUserId,
  subscribeSyncReconcile,
} from '../utils/optimisticSync';
import {
  getOpenMessengerTicketIds,
  isInMessageView,
  notifyIncomingMessageNotifications,
  subscribeActiveMessengerChange,
} from '../utils/messengerSync';
import {
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_PRIVACY_PREFS,
  type Address,
  type AppliedCoupon,
  type CartStoreGroup,
  type CartSummary,
  type Category,
  type ChatMessageMetadata,
  type NotificationPreferences,
  type OrderRecord,
  type PlatformSettings,
  type PrivacyPreferences,
  type Product,
  type Promotion,
  type Province,
  type ReviewItem,
  type Store,
  type SupportTicket,
  type UserNotificationItem,
  type UserProfile,
} from '../types/marketplace';

type NotificationPrefs = NotificationPreferences;
type PrivacyPrefs = PrivacyPreferences;

export interface LoginChallenge {
  requires_verification: true;
  challenge_token: string;
  channel: 'email' | 'phone';
  masked_target: string;
  available_channels: ('email' | 'phone')[];
  expires_in_seconds: number;
}

export type LoginResult =
  | LoginChallenge
  | {
      requires_verification: false;
      user: UserProfile;
    };

interface StoreContextValue {
  bootstrapping: boolean;
  settings: PlatformSettings;
  khrRate: number;

  categories: Category[];
  stores: Store[];
  products: Product[];
  promotions: Promotion[];
  provinces: Province[];
  refreshCatalog: () => Promise<void>;

  isSignedIn: boolean;
  user: UserProfile | null;
  login: (identifier: string, password: string) => Promise<LoginResult>;
  verifyLoginOtp: (
    challengeToken: string,
    code: string,
  ) => Promise<UserProfile>;
  resendLoginOtp: (
    challengeToken: string,
    channel?: 'email' | 'phone',
  ) => Promise<LoginChallenge>;
  register: (payload: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    password_confirmation: string;
    role?: 'customer' | 'store_owner';
    store_name?: string;
    store_description?: string;
    store_address?: string;
    province?: string;
    district?: string;
    commune?: string;
    google_maps_url?: string;
  }) => Promise<void>;
  refreshUser: () => Promise<void>;
  completeGoogleAuth: (token: string) => Promise<void>;
  completeFacebookAuth: (token: string) => Promise<void>;
  signOut: (options?: { silent?: boolean }) => Promise<void>;
  updateProfile: (patch: {
    name?: string;
    phone?: string | null;
  }) => Promise<void>;
  uploadAvatar: (file: File) => Promise<void>;
  changePassword: (payload: {
    current_password: string;
    password: string;
    password_confirmation: string;
  }) => Promise<void>;
  deactivateAccount: (code: string) => Promise<void>;
  deleteAccount: (code: string) => Promise<void>;

  cart: CartSummary;
  cartCount: number;
  addToCart: (
    productId: number,
    variantId?: number | null,
    quantity?: number,
  ) => Promise<boolean>;
  updateCartQty: (cartItemId: number, quantity: number) => Promise<void>;
  removeFromCart: (cartItemId: number) => Promise<void>;
  removeMultipleFromCart: (cartItemIds: number[]) => Promise<void>;
  clearCart: () => Promise<void>;
  refreshCart: () => Promise<void>;
  appliedCoupon: AppliedCoupon | null;
  couponDiscount: number;
  applyCoupon: (
    code: string,
    overrideTotals?: {
      totalAmount: number;
      storeSubtotals: Record<number, number>;
    },
  ) => Promise<{ ok: boolean; message: string }>;
  removeCoupon: () => void;

  wishlist: Product[];
  wishlistIds: number[];
  refreshWishlist: () => Promise<void>;
  toggleWishlist: (productId: number, productHint?: Product) => Promise<void>;
  moveAllWishlistToCart: () => Promise<number>;
  followedStores: Store[];
  followedStoreIds: number[];
  refreshFollowing: () => Promise<void>;
  toggleFollowStore: (
    storeId: number,
  ) => Promise<{ is_following: boolean; followers_count: number } | null>;
  recentlyViewedIds: number[];
  trackProductView: (productId: number) => void;
  clearRecentlyViewed: () => void;

  orders: OrderRecord[];
  refreshOrders: () => Promise<void>;
  submitCheckout: (payload: {
    shipping_address: {
      full_name: string;
      phone: string;
      address_line_1: string;
      address_line_2?: string | null;
      province: string;
      district?: string | null;
      commune?: string | null;
      postal_code?: string | null;
    };
    payment_method: 'bakong_khqr' | 'cod';
    shipping_method_id?: number | null;
    shipping_methods?: Record<number, number>;
    notes?: string;
    coupon_code?: string | null;
    cart_item_ids?: number[];
    buy_now_item?: {
      product_id: number;
      variant_id?: number | null;
      quantity: number;
    };
  }) => Promise<OrderRecord>;
  cancelOrder: (
    orderId: number,
    reason: string,
    restoreToCart?: boolean,
  ) => Promise<void>;

  addresses: Address[];
  addAddress: (addr: Omit<Address, 'id' | 'shipping_method'>) => Promise<Address>;
  updateAddress: (
    id: number,
    addr: Omit<Address, 'id' | 'shipping_method'>,
  ) => Promise<Address>;
  setDefaultAddress: (id: number) => Promise<void>;
  deleteAddress: (id: number) => Promise<void>;

  reviews: ReviewItem[];
  refreshReviews: () => Promise<void>;
  addReview: (payload: {
    product_id: number;
    order_item_id?: number | null;
    rating: number;
    title?: string;
    comment: string;
  }) => Promise<void>;
  deleteReview: (reviewId: number) => Promise<void>;

  tickets: SupportTicket[];
  refreshTickets: () => Promise<void>;
  createTicket: (payload: {
    subject?: string;
    message?: string;
    attachments?: string[];
    priority?: 'low' | 'medium' | 'high';
    store_id?: number | null;
    order_id?: number | null;
  }) => Promise<SupportTicket>;
  replyTicket: (
    ticketId: number,
    message: string,
    attachments?: string[],
    metadata?: ChatMessageMetadata | null,
  ) => Promise<void>;

  notifications: UserNotificationItem[];
  unreadNotificationsCount: number;
  refreshNotifications: (silent?: boolean) => Promise<void>;
  markNotificationRead: (id: number) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  deleteNotification: (ids: number | number[]) => Promise<void>;
  clearAllNotifications: () => Promise<void>;

  notifPrefs: NotificationPrefs;
  updateNotifPrefs: (patch: Partial<NotificationPrefs>) => Promise<void>;
  privacyPrefs: PrivacyPrefs;
  updatePrivacyPrefs: (patch: Partial<PrivacyPrefs>) => Promise<void>;

  toast: string | null;
  toastTone: ToastTone | null;
  toastDismissReason: 'auto' | 'manual';
  showToast: (msg: string, tone?: ToastTone) => void;
  dismissToast: () => void;
}

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

const EMPTY_CART: CartSummary = {
  cart_id: null,
  total_items: 0,
  total_amount: 0,
  stores: [],
};

const StoreContext = createContext<StoreContextValue | null>(null);

type OAuthProvider = 'google' | 'facebook';

const OAUTH_PENDING_KEY = 'kova_oauth_pending';
const OAUTH_PENDING_MAX_AGE_MS = 15 * 60 * 1000;

let consumedOAuthProvider: OAuthProvider | null = null;

function readPendingOAuthProvider(): OAuthProvider | null {
  try {
    const raw = window.sessionStorage.getItem(OAUTH_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      provider?: unknown;
      ts?: unknown;
    };
    const ts = Number(parsed?.ts);
    if (!Number.isFinite(ts) || Date.now() - ts > OAUTH_PENDING_MAX_AGE_MS) {
      window.sessionStorage.removeItem(OAUTH_PENDING_KEY);
      return null;
    }
    if (parsed.provider === 'google' || parsed.provider === 'facebook') {
      return parsed.provider;
    }
    return null;
  } catch {
    return null;
  }
}

function clearPendingOAuthProvider(): void {
  try {
    window.sessionStorage.removeItem(OAUTH_PENDING_KEY);
  } catch {
  }
}

function consumeUrlAuthToken(): OAuthProvider | null {
  if (consumedOAuthProvider) return consumedOAuthProvider;
  try {
    const url = new URL(window.location.href);
    const isGoogleCallback = url.pathname === '/auth/google/callback';
    const isFacebookCallback = url.pathname === '/auth/facebook/callback';
    const isCallbackRoute = isGoogleCallback || isFacebookCallback;
    const token =
      url.searchParams.get('auth_token') ||
      (isCallbackRoute ? url.searchParams.get('token') : null);
    if (!token) return null;

    const rawProvider = url.searchParams.get('auth_provider');
    const pendingProvider = readPendingOAuthProvider();
    const provider: OAuthProvider =
      rawProvider === 'facebook' || isFacebookCallback ? 'facebook' : 'google';

    if (!isCallbackRoute) {
      const matchesPending =
        pendingProvider !== null &&
        (!rawProvider || rawProvider === pendingProvider);
      if (!matchesPending) {
        url.searchParams.delete('auth_token');
        url.searchParams.delete('auth_provider');
        const cleanQuery = url.searchParams.toString();
        window.history.replaceState(
          {},
          '',
          cleanQuery
            ? `${url.pathname || '/'}?${cleanQuery}`
            : url.pathname || '/',
        );
        clearPendingOAuthProvider();
        return null;
      }
    }

    clearPendingOAuthProvider();
    consumedOAuthProvider = provider;
    setAuthToken(token);
    url.searchParams.delete('auth_token');
    url.searchParams.delete('token');
    url.searchParams.delete('auth_provider');
    const cleanPath = isCallbackRoute ? '/' : url.pathname || '/';
    const cleanQuery = url.searchParams.toString();
    window.history.replaceState(
      {},
      '',
      cleanQuery ? `${cleanPath}?${cleanQuery}` : cleanPath,
    );
    return provider;
  } catch {
    return null;
  }
}

function loadJsonPref<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? ({ ...fallback, ...JSON.parse(raw) } as T) : fallback;
  } catch {
    return fallback;
  }
}

const CATALOG_CACHE_KEY = 'kova_catalog_cache_v1';
const CATALOG_CACHE_MAX_AGE_MS = 30 * 60 * 1000;

interface CachedCatalogSnapshot {
  ts: number;
  settings: PlatformSettings;
  categories: Category[];
  stores: Store[];
  products: Product[];
  promotions: Promotion[];
}

function readCachedCatalog(): CachedCatalogSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedCatalogSnapshot>;
    const ts = Number(parsed?.ts);
    if (!Number.isFinite(ts) || Date.now() - ts > CATALOG_CACHE_MAX_AGE_MS) {
      window.localStorage.removeItem(CATALOG_CACHE_KEY);
      return null;
    }
    const categories = Array.isArray(parsed.categories)
      ? parsed.categories
      : [];
    const stores = Array.isArray(parsed.stores) ? parsed.stores : [];
    const products = Array.isArray(parsed.products) ? parsed.products : [];
    const promotions = Array.isArray(parsed.promotions)
      ? parsed.promotions
      : [];
    const settings =
      parsed.settings && typeof parsed.settings === 'object'
        ? parsed.settings
        : {};
    if (categories.length === 0 && products.length === 0) return null;
    return { ts, settings, categories, stores, products, promotions };
  } catch {
    return null;
  }
}

function writeCachedCatalog(
  patch: Partial<Omit<CachedCatalogSnapshot, 'ts'>>,
): void {
  if (typeof window === 'undefined') return;
  try {
    const prev = readCachedCatalog();
    const next: CachedCatalogSnapshot = {
      ts: Date.now(),
      settings: patch.settings ?? prev?.settings ?? {},
      categories: patch.categories ?? prev?.categories ?? [],
      stores: patch.stores ?? prev?.stores ?? [],
      products: patch.products ?? prev?.products ?? [],
      promotions: patch.promotions ?? prev?.promotions ?? [],
    };
    window.localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(next));
  } catch {
  }
}

function isSessionBlockingRoute(pathname: string): boolean {
  return (
    pathname.startsWith('/seller') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/account') ||
    pathname === '/cart' ||
    pathname === '/checkout' ||
    pathname === '/wishlist' ||
    pathname === '/notifications' ||
    pathname.startsWith('/help')
  );
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const pathnameRef = useRef(location.pathname);

  const [initialCatalog] = useState<CachedCatalogSnapshot | null>(() =>
    readCachedCatalog(),
  );
  const hasCachedCatalogRef = useRef(Boolean(initialCatalog));

  const [bootstrapping, setBootstrapping] = useState(
    () => !initialCatalog || isSessionBlockingRoute(location.pathname),
  );
  const [settings, setSettings] = useState<PlatformSettings>(
    () => initialCatalog?.settings ?? {},
  );
  const [categories, setCategories] = useState<Category[]>(
    () => initialCatalog?.categories ?? [],
  );
  const [stores, setStores] = useState<Store[]>(
    () => initialCatalog?.stores ?? [],
  );
  const [products, setProducts] = useState<Product[]>(
    () => initialCatalog?.products ?? [],
  );
  const [promotions, setPromotions] = useState<Promotion[]>(
    () => initialCatalog?.promotions ?? [],
  );
  const [provinces, setProvinces] = useState<Province[]>([]);

  const [oauthProvider] = useState<OAuthProvider | null>(() =>
    consumeUrlAuthToken(),
  );
  const [user, setUser] = useState<UserProfile | null>(() => getCachedUser());
  const [cart, setCart] = useState<CartSummary>(EMPTY_CART);
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(
    null,
  );
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [wishlistOverrides, setWishlistOverrides] = useState<
    Record<number, boolean>
  >({});
  const wishlistRef = useRef<Product[]>([]);
  const wishlistOverridesRef = useRef<Record<number, boolean>>({});
  const wishlistPendingProductsRef = useRef<Map<number, Product>>(new Map());
  const wishlistRollbackRef = useRef<
    Map<number, { wasSaved: boolean; item: Product | null }>
  >(new Map());
  const wishlistInFlightRef = useRef<Set<number>>(new Set());
  const wishlistFetchSeqRef = useRef(0);
  const wishlistMutationSeqRef = useRef(0);
  const wishlistUserEpochRef = useRef(0);
  const [followedStores, setFollowedStores] = useState<Store[]>([]);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<number[]>(() => {
    try {
      const raw = window.localStorage.getItem('kova_recently_viewed');
      return raw ? (JSON.parse(raw) as number[]) : [];
    } catch {
      return [];
    }
  });

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  const [localNotifPrefs, setLocalNotifPrefs] = useState<NotificationPrefs>(() =>
    loadJsonPref('kova_notif_prefs_v2', DEFAULT_NOTIFICATION_PREFS),
  );

  const [localPrivacyPrefs, setLocalPrivacyPrefs] = useState<PrivacyPrefs>(() =>
    loadJsonPref('kova_privacy_prefs_v2', DEFAULT_PRIVACY_PREFS),
  );

  const userNotifPrefs = user?.notification_preferences;
  const userPrivacyPrefs = user?.privacy_preferences;

  const notifPrefs = useMemo<NotificationPrefs>(
    () =>
      userNotifPrefs
        ? { ...DEFAULT_NOTIFICATION_PREFS, ...userNotifPrefs }
        : localNotifPrefs,
    [userNotifPrefs, localNotifPrefs],
  );

  const privacyPrefs = useMemo<PrivacyPrefs>(
    () =>
      userPrivacyPrefs
        ? { ...DEFAULT_PRIVACY_PREFS, ...userPrivacyPrefs }
        : localPrivacyPrefs,
    [userPrivacyPrefs, localPrivacyPrefs],
  );

  const notifPrefsRef = useRef(notifPrefs);
  const privacyPrefsRef = useRef(privacyPrefs);

  useEffect(() => {
    notifPrefsRef.current = notifPrefs;
  }, [notifPrefs]);

  useEffect(() => {
    privacyPrefsRef.current = privacyPrefs;
  }, [privacyPrefs]);

  const [toast, setToast] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<ToastTone | null>(null);
  const [toastDismissReason, setToastDismissReason] = useState<'auto' | 'manual'>(
    'auto',
  );
  const toastTimerRef = useRef<number | null>(null);
  const [notifications, setNotifications] = useState<UserNotificationItem[]>(
    [],
  );
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const lastSeenNotifIdRef = useRef<number | null>(null);
  const notifInFlightRef = useRef<Promise<void> | null>(null);
  const addToCartInFlightRef = useRef<Set<string>>(new Set());
  const cartSeqRef = useRef(0);
  const userRef = useRef<UserProfile | null>(user);
  const catalogBootedRef = useRef(false);
  const sessionBootedRef = useRef(false);
  const customerDataBootedRef = useRef(false);

  const isCustomerAccount = useCallback((u: UserProfile | null): boolean => {
    return Boolean(u && getUserDashboardPath(u) === null);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastDismissReason('manual');
    setToast(null);
    setToastTone(null);
  }, []);

  const showToast = useCallback((msg: string, tone?: ToastTone) => {
    if (!msg || !msg.trim()) return;
    const friendly = toFriendlyErrorMessage(msg, 0);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastDismissReason('auto');
    setToastTone(tone ?? null);
    setToast(friendly);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToastDismissReason('auto');
      setToast((prev) => {
        if (prev === friendly) {
          setToastTone(null);
          return null;
        }
        return prev;
      });
    }, 5000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    pathnameRef.current = location.pathname;
    if (isInMessageView(location.pathname)) {
      const t = window.setTimeout(() => {
        setToast(null);
        setToastTone(null);
      }, 0);
      return () => window.clearTimeout(t);
    }
  }, [location.pathname]);

  useEffect(() => {
    return subscribeActiveMessengerChange((active) => {
      if (active) {
        setToast(null);
        setToastTone(null);
      }
    });
  }, []);

  useEffect(() => {
    return registerSyncToastHandler((msg) => {
      if (!isInMessageView(pathnameRef.current)) {
        showToast(msg);
      }
    });
  }, [showToast]);

  const refreshNotifications = useCallback(
    async (silent = false) => {
      if (!getAuthToken()) {
        setNotifications([]);
        setUnreadNotificationsCount(0);
        lastSeenNotifIdRef.current = null;
        return;
      }
      if (notifInFlightRef.current) {
        return notifInFlightRef.current;
      }
      const req = (async () => {
        try {
          const res = await customerApi.getNotifications(30);
          const prevLastSeen = lastSeenNotifIdRef.current;
          const maxId = res.notifications.reduce(
            (acc, n) => Math.max(acc, n.id),
            prevLastSeen ?? 0,
          );
          const newlyArrivedUnread =
            prevLastSeen !== null
              ? res.notifications.filter(
                  (n) => n.id > prevLastSeen && !n.read_at,
                )
              : [];
          const newMessageNotifs = newlyArrivedUnread.filter(
            (n) => n.type === 'message' || Boolean(n.data?.ticket_id),
          );

          lastSeenNotifIdRef.current = maxId;

          const openTicketIds = getOpenMessengerTicketIds();
          const autoReadIds = new Set<number>();
          for (const item of res.notifications) {
            const tid = item.data?.ticket_id;
            if (
              !item.read_at &&
              typeof tid === 'number' &&
              openTicketIds.has(tid)
            ) {
              autoReadIds.add(item.id);
            }
          }

          if (autoReadIds.size > 0) {
            const nowIso = new Date().toISOString();
            const patched = res.notifications.map((n) =>
              autoReadIds.has(n.id) ? { ...n, read_at: nowIso } : n,
            );
            setNotifications(patched);
            setUnreadNotificationsCount(
              Math.max(0, res.unread_count - autoReadIds.size),
            );
            autoReadIds.forEach((id) => {
              void customerApi.markNotificationRead(id).catch(() => {});
            });
          } else {
            setNotifications(res.notifications);
            setUnreadNotificationsCount(res.unread_count);
          }

          if (newMessageNotifs.length > 0) {
            notifyIncomingMessageNotifications(newMessageNotifs);
          }

          const newest = res.notifications[0];
          if (
            silent &&
            newest &&
            newlyArrivedUnread.length > 0 &&
            notifPrefsRef.current.live_toast_alerts &&
            !isInMessageView(pathnameRef.current)
          ) {
            showToast(
              newest.body
                ? `${newest.title}: ${newest.body}`
                : newest.title,
            );
          }
        } catch {
        } finally {
          notifInFlightRef.current = null;
        }
      })();
      notifInFlightRef.current = req;
      return req;
    },
    [showToast],
  );

  const markNotificationRead = useCallback(
    async (id: number) => {
      let wasUnread = false;
      const res = await runOptimisticMutation({
        label: 'Mark notification read',
        applyOptimistic: () => {
          setNotifications((prev) =>
            prev.map((n) => {
              if (n.id === id && !n.read_at) {
                wasUnread = true;
                return { ...n, read_at: new Date().toISOString() };
              }
              return n;
            }),
          );
          if (wasUnread) {
            setUnreadNotificationsCount((prev) => Math.max(0, prev - 1));
          }
        },
        commit: () => customerApi.markNotificationRead(id),
        rollback: () => {
          if (!wasUnread) return;
          setNotifications((prev) => {
            const next = prev.map((n) =>
              n.id === id ? { ...n, read_at: null } : n,
            );
            setUnreadNotificationsCount(next.filter((n) => !n.read_at).length);
            return next;
          });
        },
        offlineRequest: {
          path: `/notifications/${id}/read`,
          method: 'POST',
          dedupeKey: `notif-read-${id}`,
        },
      });
      if (res.status === 'failed') {
        throw res.error;
      }
    },
    [],
  );

  const markAllNotificationsRead = useCallback(async () => {
    let markedIds = new Set<number>();
    const res = await runOptimisticMutation({
      label: 'Mark all notifications read',
      applyOptimistic: () => {
        const nowIso = new Date().toISOString();
        setNotifications((prev) => {
          markedIds = new Set(prev.filter((n) => !n.read_at).map((n) => n.id));
          return prev.map((n) => (n.read_at ? n : { ...n, read_at: nowIso }));
        });
        setUnreadNotificationsCount(0);
      },
      commit: () => customerApi.markAllNotificationsRead(),
      rollback: () => {
        setNotifications((prev) => {
          const next = prev.map((n) =>
            markedIds.has(n.id) ? { ...n, read_at: null } : n,
          );
          setUnreadNotificationsCount(next.filter((n) => !n.read_at).length);
          return next;
        });
      },
      offlineRequest: {
        path: '/notifications/read-all',
        method: 'POST',
        dedupeKey: 'notif-read-all',
      },
    });
    if (res.status === 'failed') {
      throw res.error;
    }
  }, []);

  const deleteNotification = useCallback(
    async (ids: number | number[]) => {
      const idList = Array.isArray(ids) ? ids : [ids];
      if (idList.length === 0) return;
      const idSet = new Set(idList);
      let removedItems: UserNotificationItem[] = [];
      const res = await runOptimisticMutation({
        label: 'Delete notification',
        applyOptimistic: () => {
          setNotifications((prev) => {
            removedItems = prev.filter((n) => idSet.has(n.id));
            const next = prev.filter((n) => !idSet.has(n.id));
            setUnreadNotificationsCount(next.filter((n) => !n.read_at).length);
            return next;
          });
        },
        commit: () =>
          Promise.all(idList.map((id) => customerApi.deleteNotification(id))),
        rollback: () => {
          if (removedItems.length > 0) {
            setNotifications((prev) => {
              const existingIds = new Set(prev.map((n) => n.id));
              const restored = removedItems.filter(
                (n) => !existingIds.has(n.id),
              );
              const next = [...restored, ...prev].sort((a, b) => b.id - a.id);
              setUnreadNotificationsCount(
                next.filter((n) => !n.read_at).length,
              );
              return next;
            });
          }
          void refreshNotifications(false);
        },
        offlineRequest:
          idList.length === 1
            ? {
                path: `/notifications/${idList[0]}`,
                method: 'DELETE',
              }
            : undefined,
      });
      if (res.status === 'failed') {
        throw res.error;
      }
    },
    [refreshNotifications],
  );

  const clearAllNotifications = useCallback(async () => {
    let removedItems: UserNotificationItem[] = [];
    const res = await runOptimisticMutation({
      label: 'Clear notifications',
      applyOptimistic: () => {
        setNotifications((prev) => {
          removedItems = prev;
          return [];
        });
        setUnreadNotificationsCount(0);
      },
      commit: () => customerApi.clearAllNotifications(),
      rollback: () => {
        if (removedItems.length > 0) {
          setNotifications((prev) => {
            const existingIds = new Set(prev.map((n) => n.id));
            const restored = removedItems.filter((n) => !existingIds.has(n.id));
            const next = [...restored, ...prev].sort((a, b) => b.id - a.id);
            setUnreadNotificationsCount(next.filter((n) => !n.read_at).length);
            return next;
          });
        }
        void refreshNotifications(false);
      },
      offlineRequest: {
        path: '/notifications/clear',
        method: 'DELETE',
        dedupeKey: 'notif-clear-all',
      },
    });
    if (res.status === 'failed') {
      throw res.error;
    }
  }, [refreshNotifications]);

  const refreshCatalog = useCallback(async () => {
    const [
      settingsRes,
      catRes,
      storeRes,
      prodRes,
      promoRes,
    ] = await Promise.allSettled([
      catalogApi.getSettings(),
      catalogApi.getCategories(),
      catalogApi.getStores({ per_page: 50 }),
      catalogApi.getProducts({ per_page: 50 }),
      catalogApi.getPromotions(),
    ]);

    const cachePatch: Partial<Omit<CachedCatalogSnapshot, 'ts'>> = {};
    if (settingsRes.status === 'fulfilled') {
      setSettings(settingsRes.value.data);
      cachePatch.settings = settingsRes.value.data;
    }
    if (catRes.status === 'fulfilled') {
      const nextCategories = Array.isArray(catRes.value.data)
        ? catRes.value.data
        : [];
      setCategories(nextCategories);
      cachePatch.categories = nextCategories;
    }
    if (storeRes.status === 'fulfilled') {
      setStores(storeRes.value);
      cachePatch.stores = storeRes.value;
    }
    if (prodRes.status === 'fulfilled') {
      const nextProducts = prodRes.value.products.filter((p) => p.in_stock);
      setProducts(nextProducts);
      cachePatch.products = nextProducts;
    }
    if (promoRes.status === 'fulfilled') {
      setPromotions(promoRes.value);
      cachePatch.promotions = promoRes.value;
    }
    if (Object.keys(cachePatch).length > 0) {
      hasCachedCatalogRef.current = true;
      writeCachedCatalog(cachePatch);
    }

    scheduleWhenIdle(() => {
      void catalogApi
        .getProvinces()
        .then((provRes) => {
          setProvinces(Array.isArray(provRes.data) ? provRes.data : []);
        })
        .catch(() => {});
    });
  }, []);

  const refreshCart = useCallback(async () => {
    const reqSeq = ++cartSeqRef.current;
    try {
      const summary = await cartApi.getCart();
      if (reqSeq === cartSeqRef.current) {
        setCart(summary);
      }
    } catch {
      if (reqSeq === cartSeqRef.current) {
        setCart(EMPTY_CART);
      }
    }
  }, []);

  const refreshOrders = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const list = await orderApi.getOrders(30);
      setOrders(list);
    } catch {
      setOrders([]);
    }
  }, []);

  const refreshReviews = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const list = await customerApi.getMyReviews();
      setReviews(list);
    } catch {
      setReviews([]);
    }
  }, []);

  const refreshTickets = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const list = await customerApi.getTickets();
      setTickets(list);
    } catch {
      setTickets([]);
    }
  }, []);

  const refreshFollowing = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const list = await customerApi.getFollowingStores();
      setFollowedStores(list);
    } catch {
      setFollowedStores([]);
    }
  }, []);

  const resetWishlistState = useCallback(() => {
    wishlistUserEpochRef.current += 1;
    wishlistFetchSeqRef.current += 1;
    wishlistMutationSeqRef.current += 1;
    wishlistRef.current = [];
    wishlistOverridesRef.current = {};
    wishlistPendingProductsRef.current.clear();
    wishlistRollbackRef.current.clear();
    wishlistInFlightRef.current.clear();
    setWishlist([]);
    setWishlistOverrides({});
  }, []);

  const applyServerWishlist = useCallback((serverList: Product[]) => {
    const overrides = wishlistOverridesRef.current;
    const entries = Object.entries(overrides);
    if (entries.length === 0) {
      wishlistRef.current = serverList;
      setWishlist(serverList);
      return;
    }

    let merged = serverList.filter((item) => overrides[item.id] !== false);
    const mergedIds = new Set(merged.map((item) => item.id));
    for (const [idStr, saved] of entries) {
      const id = Number(idStr);
      if (saved && !mergedIds.has(id)) {
        const hint =
          wishlistPendingProductsRef.current.get(id) ??
          wishlistRef.current.find((p) => p.id === id);
        if (hint) {
          merged = [hint, ...merged];
          mergedIds.add(id);
        }
      }
    }

    wishlistRef.current = merged;
    setWishlist(merged);
  }, []);

  const refreshWishlist = useCallback(async () => {
    if (!getAuthToken() || !isCustomerAccount(userRef.current)) return;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const fetchSeq = ++wishlistFetchSeqRef.current;
      const mutationSeqAtStart = wishlistMutationSeqRef.current;
      const epochAtStart = wishlistUserEpochRef.current;
      try {
        const list = await wishlistApi.getWishlist();
        if (
          epochAtStart !== wishlistUserEpochRef.current ||
          fetchSeq !== wishlistFetchSeqRef.current
        ) {
          return;
        }
        if (
          mutationSeqAtStart !== wishlistMutationSeqRef.current &&
          wishlistInFlightRef.current.size === 0 &&
          attempt === 0
        ) {
          continue;
        }
        applyServerWishlist(list);
        return;
      } catch {
        return;
      }
    }
  }, [isCustomerAccount, applyServerWishlist]);

  const loadAuthenticatedData = useCallback(async () => {
    const [, ordRes, followRes] = await Promise.allSettled([
      refreshWishlist(),
      orderApi.getOrders(30),
      customerApi.getFollowingStores(),
    ]);
    if (ordRes.status === 'fulfilled') setOrders(ordRes.value);
    if (followRes.status === 'fulfilled') setFollowedStores(followRes.value);

    scheduleWhenIdle(() => {
      void Promise.allSettled([
        customerApi.getAddresses(),
        customerApi.getMyReviews(),
        customerApi.getTickets(),
      ]).then(([addrRes, revRes, tckRes]) => {
        if (addrRes.status === 'fulfilled') setAddresses(addrRes.value);
        if (revRes.status === 'fulfilled') setReviews(revRes.value);
        if (tckRes.status === 'fulfilled') setTickets(tckRes.value);
      });
    });
  }, [refreshWishlist]);

  const resetUserSessionState = useCallback(
    (options?: { clearStorageToken?: boolean }) => {
      if (options?.clearStorageToken !== false) {
        setAuthToken(null);
      }
      clearOfflineQueue();
      setOfflineQueueUserId(null);
      sessionBootedRef.current = false;
      customerDataBootedRef.current = false;
      lastSeenNotifIdRef.current = null;
      notifInFlightRef.current = null;
      userRef.current = null;
      setUser(null);
      setCart(EMPTY_CART);
      resetWishlistState();
      setFollowedStores([]);
      setOrders([]);
      setAddresses([]);
      setReviews([]);
      setTickets([]);
      setNotifications([]);
      setUnreadNotificationsCount(0);
      setAppliedCoupon(null);
    },
    [resetWishlistState],
  );

  useEffect(() => {
    userRef.current = user;
    setCachedUser(user);
    if (user) {
      setOfflineQueueUserId(user.id);
      if (user.notification_preferences) {
        try {
          window.localStorage.setItem(
            'kova_notif_prefs_v2',
            JSON.stringify({
              ...DEFAULT_NOTIFICATION_PREFS,
              ...user.notification_preferences,
            }),
          );
        } catch {
        }
      }
      if (user.privacy_preferences) {
        try {
          window.localStorage.setItem(
            'kova_privacy_prefs_v2',
            JSON.stringify({
              ...DEFAULT_PRIVACY_PREFS,
              ...user.privacy_preferences,
            }),
          );
        } catch {
        }
      }
    } else if (!getAuthToken()) {
      setOfflineQueueUserId(null);
    }
  }, [user]);

  useEffect(() => {
    return registerUnauthorizedHandler(() => {
      if (!getAuthToken() && !userRef.current) return;
      resetUserSessionState();
      void refreshCart();
      showToast('Session expired. Sign in again.');
    });
  }, [resetUserSessionState, refreshCart, showToast]);

  const activeUserId = user?.id ?? null;

  const lastFocusNotifCheckRef = useRef(0);

  useEffect(() => {
    if (!activeUserId) {
      lastSeenNotifIdRef.current = null;
      return;
    }
    const initTimer = window.setTimeout(() => {
      void refreshNotifications(false);
    }, 0);
    const onFocusOrVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastFocusNotifCheckRef.current < 2000) return;
      lastFocusNotifCheckRef.current = now;
      void refreshNotifications(true);
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshNotifications(true);
      }
    }, 8000);
    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.clearInterval(interval);
    };
  }, [activeUserId, refreshNotifications]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (
        e.key !== null &&
        e.key !== 'kova_auth_token' &&
        e.key !== 'kova_auth_user'
      ) {
        return;
      }

      const token = getAuthToken();
      if (!token) {
        resetUserSessionState({ clearStorageToken: false });
        void refreshCart();
        return;
      }

      const nextUser = getCachedUser();
      const prevUserId = userRef.current?.id ?? null;
      const nextUserId = nextUser?.id ?? null;
      if (nextUserId !== prevUserId) {
        clearOfflineQueue();
        setOfflineQueueUserId(nextUserId);
        lastSeenNotifIdRef.current = null;
        sessionBootedRef.current = Boolean(nextUser);
        customerDataBootedRef.current = false;
        userRef.current = nextUser;
        setUser(nextUser);
        setCart(EMPTY_CART);
        resetWishlistState();
        setFollowedStores([]);
        setOrders([]);
        setAddresses([]);
        setReviews([]);
        setTickets([]);
        setNotifications([]);
        setUnreadNotificationsCount(0);
        setAppliedCoupon(null);

        if (nextUser) {
          void refreshNotifications(false);
          if (isCustomerAccount(nextUser)) {
            void refreshCart();
            void loadAuthenticatedData().then(() => {
              customerDataBootedRef.current = true;
            });
          }
        }
      } else {
        setUser(nextUser);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [
    resetUserSessionState,
    resetWishlistState,
    refreshCart,
    refreshNotifications,
    loadAuthenticatedData,
    isCustomerAccount,
  ]);

  const isAuthRoute =
    location.pathname === '/login' ||
    location.pathname === '/register' ||
    location.pathname === '/forgot-password' ||
    location.pathname === '/reset-password';
  const needsBlockingSession = isSessionBlockingRoute(location.pathname);

  // Layout effect so entering a blocking route can show its loading state
  // before paint instead of flashing an empty cart/account view.
  useLayoutEffect(() => {
    let mounted = true;
    let cancelIdle: (() => void) | undefined;
    const init = async () => {
      const token = getAuthToken();

      if (isAuthRoute) {
        try {
          if (token && !sessionBootedRef.current) {
            try {
              const meRes = await authApi.me();
              if (mounted) {
                setUser(meRes.data);
                userRef.current = meRes.data;
                setOfflineQueueUserId(meRes.data.id);
                sessionBootedRef.current = true;
              }
            } catch (err) {
              if (
                err instanceof ApiError &&
                (err.status === 401 || err.status === 403)
              ) {
                if (mounted) {
                  resetUserSessionState();
                } else {
                  setAuthToken(null);
                  setOfflineQueueUserId(null);
                }
              }
            }
          } else if (!token) {
            setOfflineQueueUserId(null);
          }
        } finally {
          if (mounted) setBootstrapping(false);
        }
        return;
      }

      const isDashboardRoute =
        pathnameRef.current.startsWith('/seller') ||
        pathnameRef.current.startsWith('/admin');
      const tasks: Promise<void>[] = [];

      if (!catalogBootedRef.current) {
        const catalogPromise = refreshCatalog()
          .then(() => {
            if (mounted) catalogBootedRef.current = true;
          })
          .catch(() => {});
        if (!isDashboardRoute && !hasCachedCatalogRef.current) {
          tasks.push(catalogPromise);
        }
      }

      if (
        !sessionBootedRef.current ||
        (token &&
          isCustomerAccount(userRef.current) &&
          !customerDataBootedRef.current)
      ) {
        const restoreSession = async () => {
          if (!token) {
            setOfflineQueueUserId(null);
            await refreshCart();
            if (mounted) sessionBootedRef.current = true;
            return;
          }
          try {
            let activeUser = userRef.current;
            if (!sessionBootedRef.current || !activeUser) {
              const meRes = await authApi.me();
              activeUser = meRes.data;
              if (mounted) {
                setUser(meRes.data);
                userRef.current = meRes.data;
                setOfflineQueueUserId(meRes.data.id);
              }
            }
            if (mounted && activeUser) {
              if (isCustomerAccount(activeUser)) {
                if (oauthProvider) {
                  const cartSeq = ++cartSeqRef.current;
                  try {
                    const syncedCart = await cartApi.syncGuestCart();
                    if (mounted && cartSeq === cartSeqRef.current) {
                      setCart(syncedCart);
                    }
                  } catch {
                    await refreshCart();
                  }
                  await loadAuthenticatedData();
                  if (mounted) {
                    sessionBootedRef.current = true;
                    customerDataBootedRef.current = true;
                  }
                } else {
                  await Promise.all([refreshCart(), loadAuthenticatedData()]);
                  if (mounted) {
                    sessionBootedRef.current = true;
                    customerDataBootedRef.current = true;
                  }
                }
              } else {
                sessionBootedRef.current = true;
              }
            }
          } catch (err) {
            if (
              err instanceof ApiError &&
              (err.status === 401 || err.status === 403)
            ) {
              if (mounted) {
                resetUserSessionState();
                await refreshCart();
                sessionBootedRef.current = true;
              } else {
                setAuthToken(null);
                setOfflineQueueUserId(null);
              }
            }
          }
        };

        if (needsBlockingSession) {
          tasks.push(restoreSession());
        } else if (!token) {
          cancelIdle = scheduleWhenIdle(() => {
            if (!mounted || sessionBootedRef.current || getAuthToken()) return;
            void restoreSession();
          });
        } else {
          void restoreSession();
        }
      }

      if (needsBlockingSession && tasks.length > 0) {
        setBootstrapping(true);
      }

      try {
        if (tasks.length > 0) {
          await Promise.allSettled(tasks);
        }
      } finally {
        if (mounted) setBootstrapping(false);
      }
    };
    void init();
    return () => {
      mounted = false;
      cancelIdle?.();
    };
  }, [
    isAuthRoute,
    needsBlockingSession,
    refreshCatalog,
    refreshCart,
    loadAuthenticatedData,
    isCustomerAccount,
    resetUserSessionState,
    oauthProvider,
  ]);

  const afterAuthSuccess = useCallback(
    async (authedUser: UserProfile, token: string, message?: string) => {
      setAuthToken(token);
      setOfflineQueueUserId(authedUser.id);
      setUser(authedUser);
      userRef.current = authedUser;
      sessionBootedRef.current = true;
      if (isCustomerAccount(authedUser)) {
        const cartSeq = ++cartSeqRef.current;
        try {
          const syncedCart = await cartApi.syncGuestCart();
          if (cartSeq === cartSeqRef.current) {
            setCart(syncedCart);
          }
        } catch {
          await refreshCart();
        }
        await loadAuthenticatedData();
        customerDataBootedRef.current = true;
      } else {
        customerDataBootedRef.current = false;
      }
      if (message) {
        showToast(message);
      }
    },
    [refreshCart, loadAuthenticatedData, isCustomerAccount, showToast],
  );

  const login: StoreContextValue['login'] = async (identifier, password) => {
    const res = await authApi.login({ identifier, password });
    if ('requires_verification' in res.data && res.data.requires_verification) {
      return res.data;
    }
    const authData = res.data as { user: UserProfile; token: string };
    await afterAuthSuccess(authData.user, authData.token);
    return { requires_verification: false, user: authData.user };
  };

  const verifyLoginOtp: StoreContextValue['verifyLoginOtp'] = async (
    challengeToken,
    code,
  ) => {
    const res = await authApi.verifyLoginOtp({
      challenge_token: challengeToken,
      code,
    });
    await afterAuthSuccess(res.data.user, res.data.token);
    return res.data.user;
  };

  const resendLoginOtp: StoreContextValue['resendLoginOtp'] = async (
    challengeToken,
    channel,
  ) => {
    const res = await authApi.resendLoginOtp({
      challenge_token: challengeToken,
      channel,
    });
    showToast(res.message || 'Verification code sent.');
    return res.data;
  };

  const register: StoreContextValue['register'] = async (payload) => {
    const res = await authApi.register({
      ...payload,
      role: payload.role || 'customer',
    });
    await afterAuthSuccess(
      res.data.user,
      res.data.token,
      payload.role === 'store_owner'
        ? `Seller account created! Store "${payload.store_name}" submitted for review.`
        : undefined,
    );
  };

  const refreshUser = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const meRes = await authApi.me();
      setUser(meRes.data);
      setOfflineQueueUserId(meRes.data.id);
    } catch {
    }
  }, []);

  const hasPendingStore = user?.store?.status === 'pending';
  useEffect(() => {
    if (!hasPendingStore) return;
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshUser();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshUser();
      }
    }, 15000);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.clearInterval(interval);
    };
  }, [hasPendingStore, refreshUser]);

  const completeGoogleAuth = useCallback(
    async (token: string) => {
      setAuthToken(token);
      const meRes = await authApi.me();
      await afterAuthSuccess(meRes.data, token);
    },
    [afterAuthSuccess],
  );

  const completeFacebookAuth = useCallback(
    async (token: string) => {
      setAuthToken(token);
      const meRes = await authApi.me();
      await afterAuthSuccess(meRes.data, token);
    },
    [afterAuthSuccess],
  );

  const signOut: StoreContextValue['signOut'] = async () => {
    const tokenBeforeLogout = getAuthToken();
    try {
      if (tokenBeforeLogout) {
        await authApi.logout();
      }
    } catch {
    }
    resetUserSessionState();
    await refreshCart();
  };

  const recalculateCart = (
    groups: CartStoreGroup[],
    cartId: number | null,
  ): CartSummary => {
    const cleaned = groups
      .map((g) => {
        const nextItems = g.items.filter((i) => i.quantity > 0);
        const storeSubtotal = nextItems.reduce(
          (sum, i) => sum + Number(i.subtotal || i.unit_price * i.quantity),
          0,
        );
        return {
          ...g,
          items: nextItems,
          store_subtotal: Number(storeSubtotal.toFixed(2)),
          all_free_shipping:
            nextItems.length > 0 &&
            nextItems.every((i) => Boolean(i.free_shipping)),
        };
      })
      .filter((g) => g.items.length > 0);

    const totalItems = cleaned.reduce(
      (sum, g) => sum + g.items.reduce((s, i) => s + i.quantity, 0),
      0,
    );
    const totalAmount = cleaned.reduce((sum, g) => sum + g.store_subtotal, 0);
    return {
      cart_id: cartId,
      total_items: totalItems,
      total_amount: Number(totalAmount.toFixed(2)),
      stores: cleaned,
    };
  };

  useEffect(() => {
    return subscribeSyncReconcile(() => {
      const currentUser = userRef.current;
      if (!currentUser || isCustomerAccount(currentUser)) {
        void refreshCart();
      }
      if (getAuthToken()) {
        void refreshUser();
        void refreshNotifications(false);
        if (isCustomerAccount(currentUser)) {
          void refreshFollowing();
          void customerApi
            .getAddresses()
            .then(setAddresses)
            .catch(() => {});
          void refreshWishlist();
        }
      }
    });
  }, [
    refreshCart,
    refreshUser,
    refreshFollowing,
    refreshWishlist,
    refreshNotifications,
    isCustomerAccount,
  ]);

  const updateProfile: StoreContextValue['updateProfile'] = async (patch) => {
    const res = await customerApi.updateProfile(patch);
    setUser((prev) => (prev ? { ...prev, ...res.data } : res.data));
    showToast('Profile updated.');
  };

  const uploadAvatar = async (file: File) => {
    const prevAvatar = user?.avatar ?? null;
    const localPreviewUrl = URL.createObjectURL(file);
    showToast('Updating avatar...');
    const res = await runOptimisticMutation({
      label: 'Upload avatar',
      applyOptimistic: () => {
        setUser((prev) => (prev ? { ...prev, avatar: localPreviewUrl } : prev));
      },
      commit: () => customerApi.uploadAvatar(file),
      onSuccess: (uploadRes) => {
        URL.revokeObjectURL(localPreviewUrl);
        setUser((prev) =>
          prev ? { ...prev, avatar: uploadRes.data.avatar_url } : prev,
        );
      },
      rollback: () => {
        URL.revokeObjectURL(localPreviewUrl);
        setUser((prev) => (prev ? { ...prev, avatar: prevAvatar } : prev));
      },
      onToast: showToast,
      successToast: 'Image uploaded.',
      errorToast: (err) =>
        err instanceof ApiError
          ? err.message
          : 'Image upload failed. Please try again.',
    });
    if (res.status === 'failed') {
      throw res.error;
    }
  };

  const changePassword: StoreContextValue['changePassword'] = async (
    payload,
  ) => {
    await customerApi.changePassword(payload);
    showToast('Password updated.');
  };

  const deactivateAccount = async (code: string) => {
    const res = await customerApi.deactivateAccount(code);
    resetUserSessionState();
    showToast(
      res.message ||
        'Account deactivated. Sign in anytime to reactivate.',
    );
  };

  const deleteAccount = async (code: string) => {
    const res = await customerApi.deleteAccount(code);
    resetUserSessionState();
    showToast(
      res.message ||
        'Your account is scheduled for permanent deletion in 30 days. Sign back in within 30 days to cancel.',
    );
  };

  const addToCart = async (
    productId: number,
    variantId?: number | null,
    quantity = 1,
  ): Promise<boolean> => {
    const normalizedVariantId = variantId ?? null;
    const skuKey = `${productId}:${normalizedVariantId ?? 'base'}`;
    if (addToCartInFlightRef.current.has(skuKey)) {
      return false;
    }

    const catalogProduct = products.find((p) => p.id === productId) ?? null;
    const variant = normalizedVariantId && catalogProduct
      ? catalogProduct.variants.find((v) => v.id === normalizedVariantId)
      : null;

    const existingItems = cart.stores.flatMap((g) => g.items).filter(
      (item) =>
        item.product_id === productId &&
        (item.variant_id ?? null) === normalizedVariantId,
    );
    const existingQty = existingItems.reduce((sum, i) => sum + i.quantity, 0);
    const knownStock =
      existingItems[0]?.stock_available ??
      variant?.stock_quantity ??
      catalogProduct?.stock_quantity ??
      null;

    if (knownStock !== null && existingQty + quantity > knownStock) {
      showToast(
        knownStock <= 0
          ? 'This product is currently out of stock.'
          : `Only ${knownStock} available in stock.`,
      );
      return false;
    }

    addToCartInFlightRef.current.add(skuKey);
    const reqSeq = ++cartSeqRef.current;
    try {
      const updated = await cartApi.addItem({
        product_id: productId,
        variant_id: normalizedVariantId,
        quantity,
      });
      if (reqSeq === cartSeqRef.current) {
        setCart(updated);
      }
      showToast('Added to cart.');
      return true;
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to add item to cart.',
      );
      return false;
    } finally {
      addToCartInFlightRef.current.delete(skuKey);
    }
  };

  const updateCartQty = async (cartItemId: number, quantity: number) => {
    const prevItem = cart.stores
      .flatMap((g) => g.items)
      .find((item) => item.id === cartItemId);
    const reqSeq = ++cartSeqRef.current;
    await runOptimisticMutation({
      label: 'Update cart quantity',
      applyOptimistic: () => {
        setCart((curr) => {
          const nextStores = curr.stores.map((group) => ({
            ...group,
            items: group.items.map((item) =>
              item.id === cartItemId
                ? {
                    ...item,
                    quantity,
                    subtotal: Number((item.unit_price * quantity).toFixed(2)),
                  }
                : item,
            ),
          }));
          return recalculateCart(nextStores, curr.cart_id);
        });
      },
      commit: () => cartApi.updateItem(cartItemId, quantity),
      onSuccess: (updated) => {
        if (reqSeq === cartSeqRef.current) {
          setCart(updated);
        }
      },
      rollback: () => {
        if (!prevItem) {
          void refreshCart();
          return;
        }
        setCart((curr) => {
          const nextStores = curr.stores.map((group) => ({
            ...group,
            items: group.items.map((item) =>
              item.id === cartItemId ? { ...item, ...prevItem } : item,
            ),
          }));
          return recalculateCart(nextStores, curr.cart_id);
        });
      },
      offlineRequest:
        cartItemId > 0
          ? {
              path: `/cart/items/${cartItemId}`,
              method: 'PUT',
              body: { quantity },
              dedupeKey: `cart-qty-${cartItemId}`,
            }
          : undefined,
      onReconcileAfterOffline: () => {
        void refreshCart();
      },
      onToast: showToast,
      errorToast: (err) =>
        err instanceof ApiError ? err.message : 'Unable to update quantity.',
    });
  };

  const removeFromCart = async (cartItemId: number) => {
    const removedGroup = cart.stores.find((g) =>
      g.items.some((item) => item.id === cartItemId),
    );
    const removedItem = removedGroup?.items.find(
      (item) => item.id === cartItemId,
    );
    const reqSeq = ++cartSeqRef.current;
    showToast('Item removed from cart.');
    const res = await runOptimisticMutation({
      label: 'Remove cart item',
      applyOptimistic: () => {
        setCart((curr) => {
          const nextStores = curr.stores.map((group) => ({
            ...group,
            items: group.items.filter((item) => item.id !== cartItemId),
          }));
          return recalculateCart(nextStores, curr.cart_id);
        });
      },
      commit: async () => {
        try {
          return await cartApi.removeItem(cartItemId);
        } catch (err) {
          if (err instanceof ApiError && err.status === 404) {
            return cartApi.getCart();
          }
          throw err;
        }
      },
      onSuccess: (updated) => {
        if (reqSeq === cartSeqRef.current) {
          setCart(updated);
        }
      },
      rollback: () => {
        if (!removedGroup || !removedItem) {
          void refreshCart();
          return;
        }
        setCart((curr) => {
          const exists = curr.stores.some((g) =>
            g.items.some((i) => i.id === cartItemId),
          );
          if (exists) return curr;
          const hasGroup = curr.stores.some(
            (g) => g.store.id === removedGroup.store.id,
          );
          const nextStores = hasGroup
            ? curr.stores.map((g) =>
                g.store.id === removedGroup.store.id
                  ? { ...g, items: [...g.items, removedItem] }
                  : g,
              )
            : [...curr.stores, { ...removedGroup, items: [removedItem] }];
          return recalculateCart(nextStores, curr.cart_id);
        });
      },
      offlineRequest:
        cartItemId > 0
          ? {
              path: `/cart/items/${cartItemId}`,
              method: 'DELETE',
            }
          : undefined,
      onReconcileAfterOffline: () => {
        void refreshCart();
      },
      onToast: showToast,
      errorToast: (err) =>
        err instanceof ApiError ? err.message : 'Unable to remove item.',
    });
    if (res.status === 'failed') {
      throw res.error;
    }
  };

  const removeMultipleFromCart = async (cartItemIds: number[]) => {
    if (cartItemIds.length === 0) return;
    const idSet = new Set(cartItemIds);
    const removedGroups = cart.stores
      .map((g) => ({
        group: g,
        items: g.items.filter((i) => idSet.has(i.id)),
      }))
      .filter((entry) => entry.items.length > 0);
    const reqSeq = ++cartSeqRef.current;
    showToast(
      cartItemIds.length === 1
        ? '1 item removed from cart.'
        : `${cartItemIds.length} items removed from cart.`,
    );
    await runOptimisticMutation({
      label: 'Remove selected cart items',
      applyOptimistic: () => {
        setCart((curr) => {
          const nextStores = curr.stores.map((group) => ({
            ...group,
            items: group.items.filter((item) => !idSet.has(item.id)),
          }));
          return recalculateCart(nextStores, curr.cart_id);
        });
      },
      commit: async () => {
        try {
          return await cartApi.removeItems(cartItemIds);
        } catch (err) {
          if (err instanceof ApiError && err.status === 404) {
            return cartApi.getCart();
          }
          throw err;
        }
      },
      onSuccess: (updated) => {
        if (reqSeq === cartSeqRef.current) {
          setCart(updated);
        }
      },
      rollback: () => {
        if (removedGroups.length === 0) {
          void refreshCart();
          return;
        }
        setCart((curr) => {
          let nextStores = [...curr.stores];
          removedGroups.forEach(({ group, items }) => {
            const idx = nextStores.findIndex(
              (g) => g.store.id === group.store.id,
            );
            if (idx >= 0) {
              const existingIds = new Set(
                nextStores[idx].items.map((i) => i.id),
              );
              const missing = items.filter((i) => !existingIds.has(i.id));
              nextStores[idx] = {
                ...nextStores[idx],
                items: [...nextStores[idx].items, ...missing],
              };
            } else {
              nextStores = [...nextStores, { ...group, items }];
            }
          });
          return recalculateCart(nextStores, curr.cart_id);
        });
      },
      offlineRequest: {
        path: '/cart/items/bulk-delete',
        method: 'POST',
        body: { item_ids: cartItemIds },
      },
      onReconcileAfterOffline: () => {
        void refreshCart();
      },
      onToast: showToast,
      errorToast: (err) =>
        err instanceof ApiError
          ? err.message
          : 'Unable to remove selected items.',
    });
  };

  const clearCart = async () => {
    const prevStores = cart.stores;
    const prevCartId = cart.cart_id;
    cartSeqRef.current += 1;
    await runOptimisticMutation({
      label: 'Clear cart',
      applyOptimistic: () => {
        setCart(EMPTY_CART);
      },
      commit: () => cartApi.clearCart(),
      rollback: () => {
        setCart((curr) =>
          curr.stores.length === 0
            ? recalculateCart(prevStores, prevCartId)
            : curr,
        );
      },
      offlineRequest: {
        path: '/cart/clear',
        method: 'DELETE',
        dedupeKey: 'cart-clear',
      },
      onReconcileAfterOffline: () => {
        void refreshCart();
      },
      onToast: showToast,
      errorToast: (err) =>
        err instanceof ApiError ? err.message : 'Unable to clear cart.',
    });
  };

  const applyCoupon: StoreContextValue['applyCoupon'] = async (
    code,
    overrideTotals,
  ) => {
    try {
      let totalAmount: number | undefined;
      let storeSubtotals: Record<number, number> | undefined;

      if (overrideTotals) {
        totalAmount = overrideTotals.totalAmount;
        storeSubtotals = overrideTotals.storeSubtotals;
      } else if (cart.stores.length > 0) {
        const subMap: Record<number, number> = {};
        cart.stores.forEach((g) => {
          subMap[g.store.id] = g.store_subtotal;
        });
        totalAmount = cart.total_amount;
        storeSubtotals = subMap;
      }

      const res = await catalogApi.validateCoupon(
        code,
        totalAmount,
        storeSubtotals,
      );
      setAppliedCoupon(res.data);
      showToast(res.message || `Voucher ${res.data.code} applied.`);
      return { ok: true, message: res.message || 'Voucher applied.' };
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Invalid voucher code.';
      showToast(msg);
      return { ok: false, message: msg };
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    showToast('Voucher removed.');
  };

  const couponEligibleSubtotal = (() => {
    if (!appliedCoupon) return 0;
    if (appliedCoupon.store_id) {
      const targetGroup = cart.stores.find(
        (g) => g.store.id === appliedCoupon.store_id,
      );
      return targetGroup ? Number(targetGroup.store_subtotal || 0) : 0;
    }
    return Number(cart.total_amount || 0);
  })();

  const isCouponEligibleForCart = (() => {
    if (!appliedCoupon) return false;
    if (appliedCoupon.store_id) {
      const targetGroup = cart.stores.find(
        (g) => g.store.id === appliedCoupon.store_id,
      );
      if (!targetGroup) return false;
      if (
        appliedCoupon.min_order_amount &&
        targetGroup.store_subtotal < appliedCoupon.min_order_amount
      ) {
        return false;
      }
      return true;
    }
    if (cart.stores.length === 0) return false;
    if (
      appliedCoupon.min_order_amount &&
      cart.total_amount < appliedCoupon.min_order_amount
    ) {
      return false;
    }
    return true;
  })();

  const couponDiscount = (() => {
    if (!appliedCoupon || !isCouponEligibleForCart) return 0;
    if (appliedCoupon.discount_type === 'free_shipping') return 0;
    let d = 0;
    if (appliedCoupon.discount_type === 'percentage') {
      d = (couponEligibleSubtotal * appliedCoupon.discount_value) / 100;
    } else if (appliedCoupon.discount_type === 'fixed_amount') {
      d = appliedCoupon.discount_value;
    }
    if (
      appliedCoupon.max_discount_amount &&
      appliedCoupon.max_discount_amount > 0
    ) {
      d = Math.min(d, appliedCoupon.max_discount_amount);
    }
    return Math.round(Math.min(d, couponEligibleSubtotal) * 100) / 100;
  })();

  const toggleFollowStore = async (storeId: number) => {
    if (!user) {
      showToast('Please sign in to follow stores.');
      return null;
    }
    const prevStoreEntry = stores.find((s) => s.id === storeId) ?? null;
    const prevFollowedEntry = followedStores.find((s) => s.id === storeId) ?? null;
    const currentlyFollowing = Boolean(prevFollowedEntry);
    const nextFollowing = !currentlyFollowing;
    const targetStore = prevStoreEntry || prevFollowedEntry;
    const currentCount = Number(targetStore?.followers_count ?? 0);
    const optimisticCount = Math.max(0, currentCount + (nextFollowing ? 1 : -1));

    void runOptimisticMutation({
      label: nextFollowing ? 'Follow store' : 'Unfollow store',
      applyOptimistic: () => {
        setStores((prev) =>
          prev.map((s) =>
            s.id === storeId
              ? {
                  ...s,
                  is_following: nextFollowing,
                  followers_count: optimisticCount,
                }
              : s,
          ),
        );
        setFollowedStores((prev) => {
          if (!nextFollowing) {
            return prev.filter((s) => s.id !== storeId);
          }
          if (prev.some((s) => s.id === storeId)) {
            return prev.map((s) =>
              s.id === storeId
                ? {
                    ...s,
                    is_following: true,
                    followers_count: optimisticCount,
                  }
                : s,
            );
          }
          return targetStore
            ? [
                {
                  ...targetStore,
                  is_following: true,
                  followers_count: optimisticCount,
                },
                ...prev,
              ]
            : prev;
        });
      },
      commit: () =>
        nextFollowing
          ? customerApi.followStore(storeId)
          : customerApi.unfollowStore(storeId),
      onSuccess: (res) => {
        const { is_following, followers_count } = res.data;
        setStores((prev) =>
          prev.map((s) =>
            s.id === storeId ? { ...s, is_following, followers_count } : s,
          ),
        );
        void customerApi
          .getFollowingStores()
          .then((fresh) => {
            setFollowedStores(fresh);
          })
          .catch(() => {
            if (!is_following) {
              setFollowedStores((prev) => prev.filter((s) => s.id !== storeId));
            }
          });
      },
      rollback: () => {
        setStores((prev) =>
          prev.map((s) =>
            s.id === storeId && prevStoreEntry ? prevStoreEntry : s,
          ),
        );
        setFollowedStores((prev) => {
          if (currentlyFollowing) {
            if (prev.some((s) => s.id === storeId)) {
              return prev.map((s) =>
                s.id === storeId && prevFollowedEntry ? prevFollowedEntry : s,
              );
            }
            return prevFollowedEntry ? [prevFollowedEntry, ...prev] : prev;
          }
          return prev.filter((s) => s.id !== storeId);
        });
      },
      offlineRequest: {
        path: `/stores/${storeId}/follow`,
        method: nextFollowing ? 'POST' : 'DELETE',
        dedupeKey: `follow-store-${storeId}`,
      },
      onReconcileAfterOffline: () => {
        void refreshFollowing();
      },
      onToast: showToast,
      errorToast: (err) =>
        err instanceof ApiError
          ? err.message
          : 'Unable to update follow status.',
    });

    return { is_following: nextFollowing, followers_count: optimisticCount };
  };

  const syncWishlistItem = useCallback(
    async (productId: number, epochAtStart: number) => {
      wishlistInFlightRef.current.add(productId);
      let needsServerRefresh = false;
      const MAX_SYNC_ATTEMPTS = 4;

      try {
        for (let attempt = 0; attempt < MAX_SYNC_ATTEMPTS; attempt += 1) {
          if (epochAtStart !== wishlistUserEpochRef.current) {
            return;
          }

          const desired = wishlistOverridesRef.current[productId];
          if (desired === undefined) {
            return;
          }

          const rollbackInfo = wishlistRollbackRef.current.get(productId);
          const confirmedSaved = rollbackInfo?.wasSaved ?? !desired;

          if (desired === confirmedSaved) {
            break;
          }

          const result = await runOptimisticMutation({
            label: desired ? 'Save to wishlist' : 'Remove from wishlist',
            applyOptimistic: () => {},
            commit: () => wishlistApi.toggle(productId),
            offlineRequest: {
              path: '/wishlist/toggle',
              method: 'POST',
              body: { product_id: productId },
            },
            onReconcileAfterOffline: () => {
              if (epochAtStart !== wishlistUserEpochRef.current) return;
              const nextOverrides = { ...wishlistOverridesRef.current };
              delete nextOverrides[productId];
              wishlistOverridesRef.current = nextOverrides;
              setWishlistOverrides(nextOverrides);
              wishlistPendingProductsRef.current.delete(productId);
              wishlistRollbackRef.current.delete(productId);
              void refreshWishlist();
            },
            onToast: showToast,
            errorToast: (err) =>
              err instanceof ApiError
                ? err.message
                : 'Unable to update wishlist.',
          });

          if (epochAtStart !== wishlistUserEpochRef.current) {
            return;
          }

          if (result.status === 'synced') {
            const serverSaved =
              typeof result.data?.data?.is_in_wishlist === 'boolean'
                ? result.data.data.is_in_wishlist
                : desired;

            const knownProduct =
              wishlistPendingProductsRef.current.get(productId) ??
              wishlistRef.current.find((p) => p.id === productId) ??
              rollbackInfo?.item ??
              null;

            wishlistRollbackRef.current.set(productId, {
              wasSaved: serverSaved,
              item: knownProduct,
            });

            if (serverSaved && !knownProduct) {
              needsServerRefresh = true;
            }

            const latestDesired = wishlistOverridesRef.current[productId];
            if (
              latestDesired === undefined ||
              latestDesired === serverSaved ||
              attempt === MAX_SYNC_ATTEMPTS - 1
            ) {
              if (serverSaved) {
                if (
                  knownProduct &&
                  !wishlistRef.current.some((p) => p.id === productId)
                ) {
                  const nextList = [knownProduct, ...wishlistRef.current];
                  wishlistRef.current = nextList;
                  setWishlist(nextList);
                }
              } else if (
                wishlistRef.current.some((p) => p.id === productId)
              ) {
                const nextList = wishlistRef.current.filter(
                  (p) => p.id !== productId,
                );
                wishlistRef.current = nextList;
                setWishlist(nextList);
              }
              break;
            }
            continue;
          }

          if (result.status === 'queued') {
            const hasInList = wishlistRef.current.some(
              (p) => p.id === productId,
            );
            if (hasInList === desired) {
              const nextOverrides = { ...wishlistOverridesRef.current };
              delete nextOverrides[productId];
              wishlistOverridesRef.current = nextOverrides;
              setWishlistOverrides(nextOverrides);
            }
            wishlistRollbackRef.current.delete(productId);
            return;
          }

          // Failed -> roll back to last confirmed server state
          const fallbackSaved = confirmedSaved;
          const fallbackItem =
            rollbackInfo?.item ??
            wishlistPendingProductsRef.current.get(productId) ??
            null;
          const nextOverrides = { ...wishlistOverridesRef.current };
          delete nextOverrides[productId];
          wishlistOverridesRef.current = nextOverrides;
          setWishlistOverrides(nextOverrides);

          if (fallbackSaved) {
            if (
              fallbackItem &&
              !wishlistRef.current.some((p) => p.id === productId)
            ) {
              const nextList = [fallbackItem, ...wishlistRef.current];
              wishlistRef.current = nextList;
              setWishlist(nextList);
            }
          } else {
            const nextList = wishlistRef.current.filter(
              (p) => p.id !== productId,
            );
            wishlistRef.current = nextList;
            setWishlist(nextList);
          }
          wishlistPendingProductsRef.current.delete(productId);
          wishlistRollbackRef.current.delete(productId);
          return;
        }

        if (epochAtStart === wishlistUserEpochRef.current) {
          const finalSaved =
            wishlistRollbackRef.current.get(productId)?.wasSaved;
          const hasInList = wishlistRef.current.some(
            (p) => p.id === productId,
          );
          if (!needsServerRefresh || hasInList === Boolean(finalSaved)) {
            const nextOverrides = { ...wishlistOverridesRef.current };
            delete nextOverrides[productId];
            wishlistOverridesRef.current = nextOverrides;
            setWishlistOverrides(nextOverrides);
          }
          wishlistPendingProductsRef.current.delete(productId);
          wishlistRollbackRef.current.delete(productId);
        }
      } finally {
        wishlistInFlightRef.current.delete(productId);
        if (
          needsServerRefresh &&
          epochAtStart === wishlistUserEpochRef.current &&
          wishlistInFlightRef.current.size === 0
        ) {
          const seqBeforeRefresh = wishlistMutationSeqRef.current;
          void refreshWishlist().then(() => {
            if (
              epochAtStart !== wishlistUserEpochRef.current ||
              seqBeforeRefresh !== wishlistMutationSeqRef.current ||
              wishlistInFlightRef.current.has(productId)
            ) {
              return;
            }
            if (wishlistOverridesRef.current[productId] !== undefined) {
              const nextOverrides = { ...wishlistOverridesRef.current };
              delete nextOverrides[productId];
              wishlistOverridesRef.current = nextOverrides;
              setWishlistOverrides(nextOverrides);
            }
          });
        }
      }
    },
    [refreshWishlist, showToast],
  );

  const toggleWishlist = async (productId: number, productHint?: Product) => {
    if (!userRef.current) {
      showToast('Sign in to save to wishlist.');
      return;
    }

    const currentSaved =
      wishlistOverridesRef.current[productId] !== undefined
        ? wishlistOverridesRef.current[productId]
        : wishlistRef.current.some((p) => p.id === productId);
    const nextSaved = !currentSaved;

    const existingItem =
      wishlistRef.current.find((p) => p.id === productId) ?? null;
    const resolvedProduct =
      productHint ??
      existingItem ??
      wishlistPendingProductsRef.current.get(productId) ??
      products.find((p) => p.id === productId) ??
      null;

    if (!wishlistRollbackRef.current.has(productId)) {
      wishlistRollbackRef.current.set(productId, {
        wasSaved: currentSaved,
        item: existingItem ?? resolvedProduct,
      });
    }
    if (resolvedProduct) {
      wishlistPendingProductsRef.current.set(productId, resolvedProduct);
    }

    const nextOverrides = {
      ...wishlistOverridesRef.current,
      [productId]: nextSaved,
    };
    wishlistOverridesRef.current = nextOverrides;
    setWishlistOverrides(nextOverrides);

    const nextList = nextSaved
      ? resolvedProduct && !wishlistRef.current.some((p) => p.id === productId)
        ? [resolvedProduct, ...wishlistRef.current]
        : wishlistRef.current
      : wishlistRef.current.filter((p) => p.id !== productId);
    wishlistRef.current = nextList;
    setWishlist(nextList);

    wishlistMutationSeqRef.current += 1;
    showToast(nextSaved ? 'Saved to wishlist.' : 'Removed from wishlist.');

    if (wishlistInFlightRef.current.has(productId)) {
      return;
    }

    await syncWishlistItem(productId, wishlistUserEpochRef.current);
  };

  const moveAllWishlistToCart = async (): Promise<number> => {
    if (!user) {
      showToast('Sign in to move items to cart.');
      return 0;
    }
    if (wishlist.length === 0) return 0;

    const eligible = wishlist.filter((p) => p.in_stock);
    if (eligible.length === 0) {
      showToast('No in-stock wishlist items to move to cart.');
      return 0;
    }

    const movedIds: number[] = [];
    let latestCart: CartSummary | null = null;

    for (const product of eligible) {
      const defaultVariant =
        product.variants && product.variants.length > 0
          ? (product.variants.find((v) => v.stock_quantity > 0) ??
            product.variants[0])
          : null;
      try {
        latestCart = await cartApi.addItem({
          product_id: product.id,
          variant_id: defaultVariant?.id ?? null,
          quantity: 1,
        });
        movedIds.push(product.id);
      } catch {
      }
    }

    if (movedIds.length === 0) {
      showToast('Unable to move wishlist items to cart right now.');
      return 0;
    }

    if (latestCart) {
      cartSeqRef.current += 1;
      setCart(latestCart);
    } else {
      await refreshCart();
    }

    const movedSet = new Set(movedIds);
    wishlistMutationSeqRef.current += 1;
    const nextWishlist = wishlistRef.current.filter((p) => !movedSet.has(p.id));
    wishlistRef.current = nextWishlist;
    setWishlist(nextWishlist);

    await Promise.allSettled(movedIds.map((id) => wishlistApi.toggle(id)));
    await refreshWishlist();

    const skippedCount = wishlist.length - movedIds.length;
    showToast(
      skippedCount > 0
        ? `Moved ${movedIds.length} item${movedIds.length > 1 ? 's' : ''} to cart (${skippedCount} unavailable).`
        : `Moved ${movedIds.length} item${movedIds.length > 1 ? 's' : ''} to cart.`,
    );
    return movedIds.length;
  };

  const trackProductView = useCallback((productId: number) => {
    if (!privacyPrefsRef.current.browsing_history) {
      return;
    }
    setRecentlyViewedIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(
        0,
        16,
      );
      try {
        window.localStorage.setItem(
          'kova_recently_viewed',
          JSON.stringify(next),
        );
      } catch {
      }
      return next;
    });
  }, []);

  const clearRecentlyViewed = useCallback(() => {
    setRecentlyViewedIds([]);
    try {
      window.localStorage.removeItem('kova_recently_viewed');
    } catch {
    }
    showToast('Recently viewed history cleared.');
  }, [showToast]);

  const addAddress = async (
    addr: Omit<Address, 'id' | 'shipping_method'>,
  ): Promise<Address> => {
    const created = await customerApi.createAddress(addr);
    try {
      const fresh = await customerApi.getAddresses();
      setAddresses(fresh);
    } catch {
      setAddresses((prev) => {
        const base = addr.is_default
          ? prev.map((a) => ({ ...a, is_default: false }))
          : prev;
        return [created, ...base];
      });
    }
    showToast('Address saved.');
    return created;
  };

  const updateAddress = async (
    id: number,
    addr: Omit<Address, 'id' | 'shipping_method'>,
  ): Promise<Address> => {
    const updated = await customerApi.updateAddress(id, addr);
    try {
      const fresh = await customerApi.getAddresses();
      setAddresses(fresh);
    } catch {
      setAddresses((prev) =>
        prev.map((a) => {
          if (a.id === id) return updated;
          return addr.is_default ? { ...a, is_default: false } : a;
        }),
      );
    }
    showToast('Address updated.');
    return updated;
  };

  const setDefaultAddress = async (id: number) => {
    const prevDefaultId = addresses.find((a) => a.is_default)?.id ?? null;
    showToast('Default address updated.');
    await runOptimisticMutation({
      label: 'Set default address',
      applyOptimistic: () => {
        setAddresses((prev) =>
          prev.map((a) => ({ ...a, is_default: a.id === id })),
        );
      },
      commit: () => customerApi.setDefaultAddress(id),
      onSuccess: () => {
        void customerApi
          .getAddresses()
          .then(setAddresses)
          .catch(() => {});
      },
      rollback: () => {
        setAddresses((prev) =>
          prev.map((a) => ({ ...a, is_default: a.id === prevDefaultId })),
        );
      },
      offlineRequest:
        id > 0
          ? {
              path: `/customer/addresses/${id}/default`,
              method: 'PUT',
              dedupeKey: 'address-default',
            }
          : undefined,
      onReconcileAfterOffline: () => {
        void customerApi
          .getAddresses()
          .then(setAddresses)
          .catch(() => {});
      },
      onToast: showToast,
      errorToast: (err) =>
        err instanceof ApiError
          ? err.message
          : 'Unable to update default address.',
    });
  };

  const deleteAddress = async (id: number) => {
    const removedAddress = addresses.find((a) => a.id === id) ?? null;
    showToast('Address removed.');
    const res = await runOptimisticMutation({
      label: 'Delete address',
      applyOptimistic: () => {
        setAddresses((prev) => prev.filter((a) => a.id !== id));
      },
      commit: () => customerApi.deleteAddress(id),
      rollback: () => {
        if (!removedAddress) return;
        setAddresses((prev) =>
          prev.some((a) => a.id === id) ? prev : [removedAddress, ...prev],
        );
      },
      offlineRequest:
        id > 0
          ? {
              path: `/customer/addresses/${id}`,
              method: 'DELETE',
            }
          : undefined,
      onReconcileAfterOffline: () => {
        void customerApi
          .getAddresses()
          .then(setAddresses)
          .catch(() => {});
      },
      onToast: showToast,
      errorToast: (err) =>
        err instanceof ApiError ? err.message : 'Unable to remove address.',
    });
    if (res.status === 'failed') {
      throw res.error;
    }
  };

  const submitCheckout: StoreContextValue['submitCheckout'] = async (
    payload,
  ) => {
    const resolvedCouponCode =
      payload.coupon_code !== undefined
        ? payload.coupon_code
        : appliedCoupon && isCouponEligibleForCart
          ? appliedCoupon.code
          : null;

    const order = await checkoutApi.checkout({
      ...payload,
      coupon_code: resolvedCouponCode,
    });
    if (payload.payment_method !== 'bakong_khqr') {
      if (payload.buy_now_item || payload.cart_item_ids) {
        await refreshCart();
      } else {
        cartSeqRef.current += 1;
        setCart(EMPTY_CART);
      }
      setAppliedCoupon(null);
    }
    if (order.id > 0) {
      await refreshOrders();
    }
    return order;
  };

  const cancelOrder = async (
    orderId: number,
    reason: string,
    restoreToCart = false,
  ) => {
    const res = await orderApi.cancelOrder(orderId, reason, restoreToCart);
    if (restoreToCart) {
      if (res.data?.cart) {
        cartSeqRef.current += 1;
        setCart(res.data.cart);
      } else {
        await refreshCart();
      }
      await refreshOrders();
      showToast(
        'Payment cancelled. Items returned to cart.',
      );
      return;
    }
    await refreshOrders();
    showToast('Order cancelled.');
  };

  const addReview: StoreContextValue['addReview'] = async (payload) => {
    await customerApi.createReview(payload);
    await refreshReviews();
    showToast('Review published.');
  };

  const deleteReview: StoreContextValue['deleteReview'] = async (reviewId) => {
    const removedReview = reviews.find((r) => r.id === reviewId) ?? null;
    showToast('Review deleted.');
    const res = await runOptimisticMutation({
      label: 'Delete review',
      applyOptimistic: () => {
        setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      },
      commit: () => customerApi.deleteReview(reviewId),
      rollback: () => {
        if (!removedReview) return;
        setReviews((prev) =>
          prev.some((r) => r.id === reviewId) ? prev : [removedReview, ...prev],
        );
      },
      offlineRequest: {
        path: `/reviews/${reviewId}`,
        method: 'DELETE',
      },
      onToast: showToast,
      errorToast: (err) =>
        err instanceof ApiError ? err.message : 'Unable to delete review.',
    });
    if (res.status === 'failed') {
      throw res.error;
    }
  };

  const createTicket: StoreContextValue['createTicket'] = async (payload) => {
    const created = await customerApi.createTicket(payload);
    await refreshTickets();
    if (!isInMessageView(pathnameRef.current)) {
      showToast('Message sent.');
    }
    return created;
  };

  const replyTicket = async (
    ticketId: number,
    message: string,
    attachments?: string[],
    metadata?: ChatMessageMetadata | null,
  ) => {
    await customerApi.replyTicket(ticketId, message, attachments, metadata);
    await refreshTickets();
  };

  const updateNotifPrefs = useCallback(
    async (patch: Partial<NotificationPrefs>) => {
      const prevSnapshot = notifPrefsRef.current;
      const nextSnapshot: NotificationPrefs = { ...prevSnapshot, ...patch };
      notifPrefsRef.current = nextSnapshot;
      setLocalNotifPrefs(nextSnapshot);
      try {
        window.localStorage.setItem(
          'kova_notif_prefs_v2',
          JSON.stringify(nextSnapshot),
        );
      } catch {
      }
      setUser((prev) =>
        prev ? { ...prev, notification_preferences: nextSnapshot } : prev,
      );

      if (!getAuthToken()) return;

      try {
        const res = await customerApi.updatePreferences({
          notification_preferences: patch,
        });
        const confirmed = {
          ...DEFAULT_NOTIFICATION_PREFS,
          ...res.data.notification_preferences,
        };
        notifPrefsRef.current = confirmed;
        setLocalNotifPrefs(confirmed);
        setUser((prev) =>
          prev ? { ...prev, notification_preferences: confirmed } : prev,
        );
        try {
          window.localStorage.setItem(
            'kova_notif_prefs_v2',
            JSON.stringify(confirmed),
          );
        } catch {
        }
      } catch (err) {
        notifPrefsRef.current = prevSnapshot;
        setLocalNotifPrefs(prevSnapshot);
        setUser((prev) =>
          prev ? { ...prev, notification_preferences: prevSnapshot } : prev,
        );
        showToast(
          err instanceof ApiError
            ? err.message
            : 'Unable to save notification preferences.',
          'error',
        );
      }
    },
    [showToast],
  );

  const updatePrivacyPrefs = useCallback(
    async (patch: Partial<PrivacyPrefs>) => {
      const prevSnapshot = privacyPrefsRef.current;
      const nextSnapshot: PrivacyPrefs = { ...prevSnapshot, ...patch };
      privacyPrefsRef.current = nextSnapshot;
      setLocalPrivacyPrefs(nextSnapshot);
      try {
        window.localStorage.setItem(
          'kova_privacy_prefs_v2',
          JSON.stringify(nextSnapshot),
        );
      } catch {
      }
      setUser((prev) =>
        prev ? { ...prev, privacy_preferences: nextSnapshot } : prev,
      );

      if (!getAuthToken()) return;

      try {
        const res = await customerApi.updatePreferences({
          privacy_preferences: patch,
        });
        const confirmed = {
          ...DEFAULT_PRIVACY_PREFS,
          ...res.data.privacy_preferences,
        };
        privacyPrefsRef.current = confirmed;
        setLocalPrivacyPrefs(confirmed);
        setUser((prev) =>
          prev ? { ...prev, privacy_preferences: confirmed } : prev,
        );
        try {
          window.localStorage.setItem(
            'kova_privacy_prefs_v2',
            JSON.stringify(confirmed),
          );
        } catch {
        }
      } catch (err) {
        privacyPrefsRef.current = prevSnapshot;
        setLocalPrivacyPrefs(prevSnapshot);
        setUser((prev) =>
          prev ? { ...prev, privacy_preferences: prevSnapshot } : prev,
        );
        showToast(
          err instanceof ApiError
            ? err.message
            : 'Unable to save privacy settings.',
          'error',
        );
      }
    },
    [showToast],
  );

  const khrRate =
    Number(settings.khr_exchange_rate ?? settings.exchange_rate_khr) ||
    DEFAULT_KHR_RATE;

  const wishlistIds = useMemo(() => {
    const ids = new Set<number>();
    for (const item of wishlist) {
      if (wishlistOverrides[item.id] !== false) {
        ids.add(item.id);
      }
    }
    for (const [idStr, saved] of Object.entries(wishlistOverrides)) {
      if (saved) {
        ids.add(Number(idStr));
      }
    }
    return Array.from(ids);
  }, [wishlist, wishlistOverrides]);
  const followedStoreIds = useMemo(
    () => followedStores.map((s) => s.id),
    [followedStores],
  );
  const visibleNotifications = useMemo(
    () => (user ? notifications : []),
    [user, notifications],
  );
  const visibleUnreadCount = user ? unreadNotificationsCount : 0;

  return (
    <StoreContext.Provider
      value={{
        bootstrapping,
        settings,
        khrRate,
        categories,
        stores,
        products,
        promotions,
        provinces,
        refreshCatalog,
        isSignedIn: Boolean(user),
        user,
        login,
        verifyLoginOtp,
        resendLoginOtp,
        register,
        refreshUser,
        completeGoogleAuth,
        completeFacebookAuth,
        signOut,
        updateProfile,
        uploadAvatar,
        changePassword,
        deactivateAccount,
        deleteAccount,
        cart,
        cartCount: cart.total_items,
        addToCart,
        updateCartQty,
        removeFromCart,
        removeMultipleFromCart,
        clearCart,
        refreshCart,
        appliedCoupon,
        couponDiscount,
        applyCoupon,
        removeCoupon,
        wishlist,
        wishlistIds,
        refreshWishlist,
        toggleWishlist,
        moveAllWishlistToCart,
        followedStores,
        followedStoreIds,
        refreshFollowing,
        toggleFollowStore,
        recentlyViewedIds,
        trackProductView,
        clearRecentlyViewed,
        orders,
        refreshOrders,
        submitCheckout,
        cancelOrder,
        addresses,
        addAddress,
        updateAddress,
        setDefaultAddress,
        deleteAddress,
        reviews,
        refreshReviews,
        addReview,
        deleteReview,
        tickets,
        refreshTickets,
        createTicket,
        replyTicket,
        notifications: visibleNotifications,
        unreadNotificationsCount: visibleUnreadCount,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        deleteNotification,
        clearAllNotifications,
        notifPrefs,
        updateNotifPrefs,
        privacyPrefs,
        updatePrivacyPrefs,
        toast,
        toastTone,
        toastDismissReason,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
