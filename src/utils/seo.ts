import { useEffect } from 'react';
import {
  OG_IMAGE,
  OG_IMAGE_ALT,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_TYPE,
  OG_IMAGE_WIDTH,
  ORG_NAME,
  SITE_NAME,
  SITE_URL,
} from './seoConfig';

export interface PageMetaInput {
  title: string;
  description: string;
  keywords?: string | null;
  canonicalPath?: string;
  image?: string | null;
  imageAlt?: string | null;
  type?: 'website' | 'product' | 'profile';
  robots?: string;
  jsonLd?: Record<string, unknown> | null;
}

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
  let link = document.head.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]',
  );
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

function toAbsoluteUrl(rawPathOrUrl: string): string {
  if (/^https?:\/\//i.test(rawPathOrUrl)) return rawPathOrUrl;
  const origin =
    typeof window !== 'undefined' ? window.location.origin : SITE_URL;
  const normalized = rawPathOrUrl.startsWith('/')
    ? rawPathOrUrl
    : `/${rawPathOrUrl}`;
  return `${origin}${normalized}`;
}

function inferImageMimeType(url: string): string | null {
  try {
    const pathname = new URL(url, SITE_URL).pathname.toLowerCase();
    if (pathname.endsWith('.jpg') || pathname.endsWith('.jpeg')) {
      return 'image/jpeg';
    }
    if (pathname.endsWith('.png')) return 'image/png';
    if (pathname.endsWith('.webp')) return 'image/webp';
    if (pathname.endsWith('.gif')) return 'image/gif';
  } catch {
    // ignore malformed URLs
  }
  return null;
}

export function truncateDescription(
  raw: string | null | undefined,
  maxLen = 160,
): string {
  const cleaned = (raw || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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
  const resolvedImage = toAbsoluteUrl(meta.image || OG_IMAGE);
  const resolvedImageAlt = (meta.imageAlt || OG_IMAGE_ALT).trim();
  const ogType = meta.type || 'website';
  const robots =
    meta.robots ||
    'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

  document.title = cleanTitle;
  upsertMeta('name', 'description', cleanDescription);
  upsertMeta('name', 'author', ORG_NAME);
  upsertMeta('name', 'robots', robots);

  if (meta.keywords && meta.keywords.trim()) {
    upsertMeta('name', 'keywords', meta.keywords.trim());
  } else {
    removeMeta('name', 'keywords');
  }

  upsertCanonical(canonical);

  upsertMeta('property', 'og:type', ogType);
  upsertMeta('property', 'og:site_name', SITE_NAME);
  upsertMeta('property', 'og:locale', 'en_US');
  upsertMeta('property', 'og:title', cleanTitle);
  upsertMeta('property', 'og:description', cleanDescription);
  upsertMeta('property', 'og:url', canonical);
  upsertMeta('property', 'og:image', resolvedImage);
  if (resolvedImage.startsWith('https://')) {
    upsertMeta('property', 'og:image:secure_url', resolvedImage);
  } else {
    removeMeta('property', 'og:image:secure_url');
  }
  const imageType =
    resolvedImage === OG_IMAGE
      ? OG_IMAGE_TYPE
      : inferImageMimeType(resolvedImage);
  if (imageType) {
    upsertMeta('property', 'og:image:type', imageType);
  } else {
    removeMeta('property', 'og:image:type');
  }
  if (resolvedImage === OG_IMAGE) {
    upsertMeta('property', 'og:image:width', OG_IMAGE_WIDTH);
    upsertMeta('property', 'og:image:height', OG_IMAGE_HEIGHT);
  } else {
    removeMeta('property', 'og:image:width');
    removeMeta('property', 'og:image:height');
  }
  upsertMeta('property', 'og:image:alt', resolvedImageAlt);

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', cleanTitle);
  upsertMeta('name', 'twitter:description', cleanDescription);
  upsertMeta('name', 'twitter:image', resolvedImage);
  upsertMeta('name', 'twitter:image:alt', resolvedImageAlt);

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
