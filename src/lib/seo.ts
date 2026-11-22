import type { Metadata } from 'next';
import { getPublicSiteUrl } from '@/config/env';
import { sanitizeUrl } from '@/lib/utils';
import type { PublicSettings } from '@/types/settings';

export const SITE_METADATA = {
  name: 'Abhishek Garg',
  title: 'Abhishek Garg — Senior AI & Full Stack Engineer',
  description:
    'Portfolio of Abhishek Garg, Senior AI / Full Stack Engineer specializing in MERN, Next.js, TypeScript, Node.js, and production LLM integrations.',
  author: 'Abhishek Garg',
  keywords: [
    'Abhishek Garg',
    'Senior Full Stack Engineer',
    'AI Engineer',
    'Next.js',
    'TypeScript',
    'Node.js',
    'MERN',
    'LLM Integrations',
  ],
} as const;

export interface BuildMetadataOptions {
  title?: string;
  description?: string;
  path?: string;
  noIndex?: boolean;
  image?: string;
  keywords?: string[];
  siteName?: string;
}

/**
 * Generates consistent OpenGraph, Twitter, and canonical metadata for any route.
 */
export function buildPageMetadata(options: BuildMetadataOptions = {}): Metadata {
  const siteUrl = getPublicSiteUrl();
  const siteName = options.siteName ?? SITE_METADATA.name;
  const title = options.title ? `${options.title} | ${siteName}` : SITE_METADATA.title;
  const description = options.description ?? SITE_METADATA.description;
  const canonical = options.path ? `${siteUrl}${options.path}` : siteUrl;
  const imageUrl = options.image ?? '/opengraph-image';

  return {
    title,
    description,
    keywords: options.keywords && options.keywords.length > 0 ? options.keywords : [...SITE_METADATA.keywords],
    authors: [{ name: siteName }],
    metadataBase: new URL(siteUrl),
    alternates: {
      canonical,
      types: {
        'application/rss+xml': `${siteUrl}/rss.xml`,
      },
    },
    robots: options.noIndex
      ? { index: false, follow: false }
      : { index: true, follow: true },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName,
      type: 'website',
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [imageUrl],
    },
  };
}

/**
 * Builds Next.js Metadata for the Home page directly from database-driven SEO settings.
 */
export function buildHomeMetadata(settings: PublicSettings): Metadata {
  const siteUrl = getPublicSiteUrl();
  const title = settings.seo.title || `${settings.siteName} — ${settings.seo.jobTitle}`;
  const description = settings.seo.description || settings.tagline;
  const ogImage = settings.seo.ogImage || '/opengraph-image';

  return {
    title,
    description,
    keywords:
      settings.seo.keywords.length > 0
        ? settings.seo.keywords
        : [...SITE_METADATA.keywords],
    authors: [{ name: settings.siteName }],
    metadataBase: new URL(siteUrl),
    alternates: {
      canonical: siteUrl,
      types: {
        'application/rss+xml': `${siteUrl}/rss.xml`,
      },
    },
    robots: { index: true, follow: true },
    openGraph: {
      title,
      description,
      url: siteUrl,
      siteName: settings.siteName,
      type: 'website',
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage],
    },
  };
}

/**
 * Builds a Schema.org Person JSON-LD object from database-driven public settings.
 * Unverified placeholder URLs (prefixed with TODO-VERIFY) are automatically excluded.
 */
export function buildPersonJsonLd(settings: PublicSettings): Record<string, unknown> {
  const siteUrl = getPublicSiteUrl();
  const sameAs = settings.socials
    .filter((social) => social.visible && social.platform !== 'email' && !social.url.startsWith('TODO-VERIFY'))
    .map((social) => sanitizeUrl(social.url))
    .filter((url): url is string => Boolean(url && url.startsWith('http')));

  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: settings.siteName,
    jobTitle: settings.seo.jobTitle,
    description: settings.seo.description || settings.tagline,
    url: siteUrl,
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

/**
 * Safely serializes JSON-LD for embedding inside a <script type="application/ld+json"> tag,
 * neutralizing `<`, `>`, `&`, and line separators to prevent script breakouts.
 */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
