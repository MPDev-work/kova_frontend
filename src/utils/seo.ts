import { useEffect } from 'react';

export interface PageMetaInput {
  title: string;
  description: string;
  keywords?: string | null;
  canonicalPath?: string;
  image?: string | null;
  type?: 'website' | 'product' | 'profile';
  robots?: string;
  jsonLd?: Record<string, unknown> | null;
}

const DEFAULT_OG_IMAGE = '/assets/banners/hero-main.png';
const JSON_LD_ELEMENT_ID = 'kova-page-jsonld';

function upsertMeta(
  attrName: 'name' | 'property',
  attrValue: string,
  content: string,
): void {
  if (typeof document === 'undefined') return;
  const selector = `meta[${attrName}="${attrValue}"]`;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function removeMeta(attrName: 'name' | 'property', attrValue: string): void {
  if (typeof document === 'undefined') return;
  document.head.querySelector(`meta[${attrName}="${attrValue}"]`)?.remove();
}

function upsertCanonical(url: string): void {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

function toAbsoluteUrl(rawPathOrUrl: string): string {
  if (typeof window === 'undefined') return rawPathOrUrl;
  if (/^https?:\/\//i.test(rawPathOrUrl)) return rawPathOrUrl;
  const normalized = rawPathOrUrl.startsWith('/') ? rawPathOrUrl : `/${rawPathOrUrl}`;
  return `${window.location.origin}${normalized}`;
}

export function truncateDescription(raw: string | null | undefined, maxLen = 160): string {
  const cleaned = (raw || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

export function applyPageMeta(meta: PageMetaInput): void {
  if (typeof document === 'undefined') return;

  const cleanTitle = meta.title.trim();
  const cleanDescription = truncateDescription(meta.description, 165);
  const canonical = toAbsoluteUrl(
    meta.canonicalPath ??
      (typeof window !== 'undefined' ? window.location.pathname : '/'),
  );
  const resolvedImage = toAbsoluteUrl(meta.image || DEFAULT_OG_IMAGE);
  const ogType = meta.type || 'website';
  const robots = meta.robots || 'index, follow';

  document.title = cleanTitle;
  upsertMeta('name', 'description', cleanDescription);
  upsertMeta('name', 'robots', robots);

  if (meta.keywords && meta.keywords.trim()) {
    upsertMeta('name', 'keywords', meta.keywords.trim());
  } else {
    removeMeta('name', 'keywords');
  }

  upsertCanonical(canonical);

  upsertMeta('property', 'og:type', ogType);
  upsertMeta('property', 'og:site_name', 'KOVA');
  upsertMeta('property', 'og:title', cleanTitle);
  upsertMeta('property', 'og:description', cleanDescription);
  upsertMeta('property', 'og:url', canonical);
  upsertMeta('property', 'og:image', resolvedImage);

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', cleanTitle);
  upsertMeta('name', 'twitter:description', cleanDescription);
  upsertMeta('name', 'twitter:image', resolvedImage);

  const existingJsonLd = document.getElementById(JSON_LD_ELEMENT_ID);
  if (meta.jsonLd) {
    const script = existingJsonLd || document.createElement('script');
    script.id = JSON_LD_ELEMENT_ID;
    script.setAttribute('type', 'application/ld+json');
    script.textContent = JSON.stringify(meta.jsonLd);
    if (!existingJsonLd) {
      document.head.appendChild(script);
    }
  } else if (existingJsonLd) {
    existingJsonLd.remove();
  }
}

export function usePageMeta(meta: PageMetaInput | null): void {
  const serialized = meta ? JSON.stringify(meta) : '';
  useEffect(() => {
    if (!serialized) return;
    applyPageMeta(JSON.parse(serialized) as PageMetaInput);
  }, [serialized]);
}
