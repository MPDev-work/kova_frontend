export const SITE_URL = 'https://www.kovashops.store';
export const SITE_NAME = 'KOVA';
export const ORG_NAME = 'KOVA Marketplace';
export const OG_IMAGE = `${SITE_URL}/og-image.jpeg`;
export const OG_IMAGE_TYPE = 'image/jpeg';
export const OG_IMAGE_WIDTH = '1200';
export const OG_IMAGE_HEIGHT = '630';
export const OG_IMAGE_ALT =
  'KOVA Marketplace — Shop Official Stores in Cambodia with Instant Bakong KHQR';

export const SEO_KEYWORDS = [
  'KOVA',
  'Kova Marketplace',
  'kovashops.store',
  'Cambodia marketplace',
  'online shopping Cambodia',
  'Phnom Penh shopping',
  'Bakong KHQR',
  'official stores Cambodia',
  'free delivery Cambodia',
  '25 provinces delivery',
  'electronics Cambodia',
  'fashion Cambodia',
  'sell on Kova',
];

export const PRIVATE_ROUTE_PREFIXES = [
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
  '/orders',
];

export interface RouteSeo {
  path: string;
  label: string;
  title: string;
  description: string;
  keywords?: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: number;
}

export const ROUTE_SEO: RouteSeo[] = [
  {
    path: '/',
    label: 'Home',
    title: 'KOVA — Cambodia Marketplace & Official Stores',
    description:
      'Shop electronics, fashion, beauty, lifestyle, and daily essentials from official local stores across Cambodia with instant Bakong KHQR checkout and nationwide delivery.',
    keywords: SEO_KEYWORDS.join(', '),
    changefreq: 'daily',
    priority: 1.0,
  },
  {
    path: '/products',
    label: 'Products',
    title: 'Browse All Products | KOVA',
    description:
      'Explore all published products across electronics, fashion, beauty, home, and lifestyle from official stores on KOVA Cambodia.',
    keywords: 'Kova catalog, buy online Cambodia, Bakong KHQR shopping',
    changefreq: 'daily',
    priority: 0.9,
  },
  {
    path: '/promotion',
    label: 'Promotions',
    title: 'Promotions, Flash Deals & Store Vouchers | KOVA',
    description:
      'Save on discounted items and claim exclusive store vouchers across official stores on KOVA Cambodia.',
    keywords: 'Kova deals, Cambodia promo codes, discounts, store vouchers',
    changefreq: 'daily',
    priority: 0.8,
  },
  {
    path: '/free-delivery',
    label: 'Free Delivery',
    title: 'Free Delivery Across All 25 Provinces | KOVA',
    description:
      'Shop products eligible for free delivery across Phnom Penh and all 25 provinces of Cambodia on KOVA.',
    keywords: 'free delivery Cambodia, Phnom Penh free shipping, Kova delivery',
    changefreq: 'daily',
    priority: 0.8,
  },
  {
    path: '/stores',
    label: 'Official Stores',
    title: 'Official Stores Directory | KOVA',
    description:
      'Discover official local merchants and brand stores selling on KOVA Cambodia.',
    keywords: 'Kova stores, official stores Cambodia, official brand stores',
    changefreq: 'daily',
    priority: 0.8,
  },
  {
    path: '/become-a-seller',
    label: 'Become a Seller',
    title: 'Sell on KOVA — Open Your Online Store in Cambodia',
    description:
      'Apply to open an official store on KOVA, manage inventory, accept instant Bakong KHQR payments, and reach shoppers across all 25 provinces.',
    keywords: 'sell on Kova, Cambodia seller center, Bakong KHQR merchant',
    changefreq: 'monthly',
    priority: 0.6,
  },
  {
    path: '/about',
    label: 'About',
    title: 'About KOVA — Cambodia Online Marketplace',
    description:
      'Learn how KOVA connects Cambodian shoppers and official local stores with instant Bakong KHQR payments and nationwide logistics.',
    changefreq: 'monthly',
    priority: 0.5,
  },
  {
    path: '/help',
    label: 'Help Center',
    title: 'Help Center & Buyer Support | KOVA',
    description:
      'Get help with KOVA orders, Bakong KHQR payments, shipping tracking, refunds, and seller support.',
    changefreq: 'monthly',
    priority: 0.5,
  },
  {
    path: '/privacy',
    label: 'Privacy Policy',
    title: 'Privacy Policy | KOVA',
    description:
      'Read how KOVA Marketplace collects, uses, and protects your account, order, and payment data across Cambodia.',
    changefreq: 'monthly',
    priority: 0.4,
  },
];

export function findRouteSeo(pathname: string): RouteSeo | undefined {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return ROUTE_SEO.find((route) => route.path === normalized);
}

export function canonicalUrl(path: string): string {
  return path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildJsonLd(route: RouteSeo): Record<string, unknown> {
  const organizationId = `${SITE_URL}/#organization`;
  const websiteId = `${SITE_URL}/#website`;
  const url = canonicalUrl(route.path);

  const graph: Array<Record<string, unknown>> = [
    {
      '@type': 'Organization',
      '@id': organizationId,
      name: ORG_NAME,
      alternateName: ['KOVA', 'Kova Marketplace', 'kovashops.store'],
      url: `${SITE_URL}/`,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_URL}/favicon.png`,
        width: 512,
        height: 512,
        caption: 'Kova Marketplace',
      },
      image: OG_IMAGE,
      description: ROUTE_SEO[0].description,
      address: { '@type': 'PostalAddress', addressCountry: 'KH' },
      areaServed: { '@type': 'Country', name: 'Cambodia' },
    },
    {
      '@type': 'WebSite',
      '@id': websiteId,
      url: `${SITE_URL}/`,
      name: SITE_NAME,
      alternateName: ['KOVA Marketplace', 'kovashops.store'],
      inLanguage: 'en',
      publisher: { '@id': organizationId },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${SITE_URL}/products?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@type':
        route.path === '/products' ||
        route.path === '/promotion' ||
        route.path === '/free-delivery' ||
        route.path === '/stores'
          ? 'CollectionPage'
          : 'WebPage',
      '@id': `${url}#webpage`,
      url,
      name: route.title,
      description: route.description,
      isPartOf: { '@id': websiteId },
      about: { '@id': organizationId },
      primaryImageOfPage: OG_IMAGE,
      inLanguage: 'en',
    },
  ];

  if (route.path !== '/') {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: SITE_NAME,
          item: `${SITE_URL}/`,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: route.label,
          item: url,
        },
      ],
    });
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

export function renderSeoHead(route: RouteSeo): string {
  const url = canonicalUrl(route.path);
  const title = escapeHtml(route.title);
  const description = escapeHtml(route.description);
  const keywords = escapeHtml(route.keywords || SEO_KEYWORDS.join(', '));
  const jsonLd = JSON.stringify(buildJsonLd(route)).replace(/</g, '\\u003c');

  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta name="keywords" content="${keywords}" />`,
    `<meta name="author" content="${ORG_NAME}" />`,
    `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${OG_IMAGE}" />`,
    `<meta property="og:image:secure_url" content="${OG_IMAGE}" />`,
    `<meta property="og:image:type" content="${OG_IMAGE_TYPE}" />`,
    `<meta property="og:image:width" content="${OG_IMAGE_WIDTH}" />`,
    `<meta property="og:image:height" content="${OG_IMAGE_HEIGHT}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(OG_IMAGE_ALT)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${OG_IMAGE}" />`,
    `<meta name="twitter:image:alt" content="${escapeHtml(OG_IMAGE_ALT)}" />`,
    `<script type="application/ld+json" id="kova-page-jsonld">${jsonLd}</script>`,
  ]
    .map((line) => `    ${line}`)
    .join('\n');
}

export function renderSitemapXml(): string {
  const urls = ROUTE_SEO.map(
    (route) =>
      `  <url>\n    <loc>${canonicalUrl(route.path)}</loc>\n    <changefreq>${route.changefreq}</changefreq>\n    <priority>${route.priority.toFixed(1)}</priority>\n  </url>`,
  ).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function renderRobotsTxt(): string {
  const disallows = PRIVATE_ROUTE_PREFIXES.map(
    (prefix) => `Disallow: ${prefix}`,
  ).join('\n');
  return `User-agent: *\nAllow: /\n${disallows}\n\nSitemap: ${SITE_URL}/sitemap.xml\n`;
}
