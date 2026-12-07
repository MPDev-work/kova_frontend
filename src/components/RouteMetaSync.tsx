import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { applyPageMeta } from '../utils/seo';
import {
  PRIVATE_ROUTE_PREFIXES,
  ROUTE_SEO,
  SEO_KEYWORDS,
  buildJsonLd,
  findRouteSeo,
} from '../utils/seoConfig';

const HOME_SEO = ROUTE_SEO[0];

export function RouteMetaSync() {
  const { pathname, search } = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(search);

    if (PRIVATE_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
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
                      : pathname.startsWith('/orders')
                        ? 'My Orders'
                        : pathname === '/register'
                          ? 'Create Account'
                          : pathname === '/forgot-password' ||
                              pathname === '/reset-password'
                            ? 'Reset Password'
                            : 'Sign In';

      applyPageMeta({
        title: `${sectionLabel} | KOVA`,
        description: HOME_SEO.description,
        canonicalPath: pathname,
        robots: 'noindex, nofollow',
      });
      return;
    }

    if (pathname === '/products') {
      const q = params.get('q')?.trim();
      const cat = params.get('category')?.trim();
      const productsRoute = findRouteSeo('/products') ?? HOME_SEO;
      const title = q
        ? `Search "${q}" — Products | KOVA`
        : cat
          ? `${cat.replace(/-/g, ' ')} — Products | KOVA`
          : productsRoute.title;
      const description = q
        ? `Browse "${q}" products from official stores on KOVA Cambodia with transparent pricing and Bakong KHQR checkout.`
        : productsRoute.description;
      applyPageMeta({
        title,
        description,
        keywords: q
          ? `${q}, Kova products, online shopping Cambodia`
          : productsRoute.keywords || SEO_KEYWORDS.join(', '),
        canonicalPath: '/products',
        jsonLd: buildJsonLd(productsRoute),
      });
      return;
    }

    if (pathname === '/privacy' || pathname === '/privacy-policy') {
      const privacyRoute = findRouteSeo('/privacy') ?? HOME_SEO;
      applyPageMeta({
        title: privacyRoute.title,
        description: privacyRoute.description,
        keywords: privacyRoute.keywords || SEO_KEYWORDS.join(', '),
        canonicalPath: '/privacy',
        jsonLd: buildJsonLd(privacyRoute),
      });
      return;
    }

    const matchedRoute = findRouteSeo(pathname);
    if (matchedRoute) {
      applyPageMeta({
        title: matchedRoute.title,
        description: matchedRoute.description,
        keywords: matchedRoute.keywords || SEO_KEYWORDS.join(', '),
        canonicalPath: matchedRoute.path,
        jsonLd: buildJsonLd(matchedRoute),
      });
      return;
    }

    if (pathname.startsWith('/product/')) {
      applyPageMeta({
        title: 'Product Details | KOVA',
        description: HOME_SEO.description,
        canonicalPath: pathname,
        type: 'product',
      });
      return;
    }

    if (pathname.startsWith('/store/')) {
      applyPageMeta({
        title: 'Storefront | KOVA',
        description: HOME_SEO.description,
        canonicalPath: pathname,
        type: 'profile',
      });
      return;
    }

    applyPageMeta({
      title: 'Page Not Found | KOVA',
      description:
        'The page you requested could not be found on KOVA Marketplace.',
      canonicalPath: pathname,
      robots: 'noindex, nofollow',
      jsonLd: null,
    });
  }, [pathname, search]);

  return null;
}
