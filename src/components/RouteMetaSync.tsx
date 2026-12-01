import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { applyPageMeta, type PageMetaInput } from '../utils/seo';

const DEFAULT_META: PageMetaInput = {
  title: 'KOVA — Cambodia Marketplace & Global Store',
  description:
    'Shop electronics, fashion, beauty, lifestyle, and daily essentials from verified local stores across Cambodia with instant Bakong KHQR checkout and nationwide delivery.',
  keywords:
    'Kova, Cambodia marketplace, online shopping Cambodia, Bakong KHQR, verified stores Cambodia',
  robots: 'index, follow',
};

const PRIVATE_PREFIXES = [
  '/admin',
  '/seller',
  '/account',
  '/cart',
  '/checkout',
  '/wishlist',
  '/notifications',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/help/contact',
  '/help/tickets',
];

export function RouteMetaSync() {
  const { pathname, search } = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(search);

    if (PRIVATE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
      const sectionLabel = pathname.startsWith('/admin')
        ? 'Admin Console'
        : pathname.startsWith('/seller')
          ? 'Seller Center'
          : pathname.startsWith('/account')
            ? 'My Account'
            : pathname.startsWith('/checkout')
              ? 'Checkout'
              : pathname.startsWith('/cart')
                ? 'Shopping Cart'
                : pathname.startsWith('/wishlist')
                  ? 'Saved Wishlist'
                  : pathname.startsWith('/notifications')
                    ? 'Notifications'
                    : pathname.startsWith('/help/')
                      ? 'Support Messages'
                      : pathname === '/register'
                        ? 'Create Account'
                        : pathname === '/forgot-password' || pathname === '/reset-password'
                          ? 'Reset Password'
                          : 'Sign In';

      applyPageMeta({
        title: `${sectionLabel} | KOVA`,
        description: DEFAULT_META.description,
        canonicalPath: pathname,
        robots: 'noindex, nofollow',
      });
      return;
    }

    if (pathname === '/') {
      applyPageMeta({
        ...DEFAULT_META,
        canonicalPath: '/',
      });
      return;
    }

    if (pathname === '/products') {
      const q = params.get('q')?.trim();
      const cat = params.get('category')?.trim();
      const title = q
        ? `Search "${q}" — Products | KOVA`
        : cat
          ? `${cat.replace(/-/g, ' ')} — Products | KOVA`
          : 'Browse All Products | KOVA';
      const description = q
        ? `Browse "${q}" products from verified stores on KOVA Cambodia with transparent pricing and Bakong KHQR checkout.`
        : 'Explore all published products across electronics, fashion, beauty, home, and lifestyle from verified stores on KOVA.';
      applyPageMeta({
        title,
        description,
        keywords: q
          ? `${q}, Kova products, online shopping Cambodia`
          : 'Kova catalog, buy online Cambodia, Bakong KHQR shopping',
        canonicalPath: '/products',
      });
      return;
    }

    if (pathname === '/promotion') {
      applyPageMeta({
        title: 'Promotions, Flash Deals & Store Vouchers | KOVA',
        description:
          'Save on discounted items and claim exclusive store vouchers across verified sellers on KOVA Cambodia.',
        keywords: 'Kova deals, Cambodia promo codes, discounts, store vouchers',
        canonicalPath: '/promotion',
      });
      return;
    }

    if (pathname === '/free-delivery') {
      applyPageMeta({
        title: 'Free Delivery Across All 25 Provinces | KOVA',
        description:
          'Shop products eligible for free delivery across Phnom Penh and all 25 provinces of Cambodia on KOVA.',
        keywords: 'free delivery Cambodia, Phnom Penh free shipping, Kova delivery',
        canonicalPath: '/free-delivery',
      });
      return;
    }

    if (pathname === '/stores') {
      applyPageMeta({
        title: 'Verified Stores Directory | KOVA',
        description:
          'Discover verified local merchants and official brand stores selling on KOVA Cambodia.',
        keywords: 'Kova stores, verified sellers Cambodia, official stores',
        canonicalPath: '/stores',
      });
      return;
    }

    if (pathname === '/about') {
      applyPageMeta({
        title: 'About KOVA — Cambodia Online Marketplace',
        description:
          'Learn how KOVA connects Cambodian shoppers and verified local businesses with instant Bakong KHQR payments and nationwide logistics.',
        canonicalPath: '/about',
      });
      return;
    }

    if (pathname === '/become-a-seller') {
      applyPageMeta({
        title: 'Sell on KOVA — Open Your Online Store in Cambodia',
        description:
          'Apply to open a verified store on KOVA, manage inventory, accept instant Bakong KHQR payouts, and reach shoppers across all 25 provinces.',
        keywords: 'sell on Kova, Cambodia seller center, Bakong KHQR merchant',
        canonicalPath: '/become-a-seller',
      });
      return;
    }

    if (pathname === '/help') {
      applyPageMeta({
        title: 'Help Center & Buyer Support | KOVA',
        description:
          'Get help with KOVA orders, Bakong KHQR payments, shipping tracking, refunds, and seller support.',
        canonicalPath: '/help',
      });
      return;
    }

    if (pathname.startsWith('/product/')) {
      applyPageMeta({
        title: 'Product Details | KOVA',
        description: DEFAULT_META.description,
        canonicalPath: pathname,
        type: 'product',
      });
      return;
    }

    if (pathname.startsWith('/store/')) {
      applyPageMeta({
        title: 'Storefront | KOVA',
        description: DEFAULT_META.description,
        canonicalPath: pathname,
        type: 'profile',
      });
      return;
    }

    applyPageMeta({
      ...DEFAULT_META,
      canonicalPath: pathname,
    });
  }, [pathname, search]);

  return null;
}
