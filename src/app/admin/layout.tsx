import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { buildPageMetadata } from '@/lib/seo';

/**
 * Root metadata boundary for every page under `/admin/*` (including `/admin/login`),
 * guaranteeing `<meta name="robots" content="noindex, nofollow">` and pointing installed
 * Admin PWAs to the dedicated `/admin/manifest.webmanifest`.
 */
export const metadata: Metadata = {
  ...buildPageMetadata({
    title: 'Admin Console',
    noIndex: true,
  }),
  manifest: '/admin/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'AG Admin',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: [{ url: '/icons/admin-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/icons/admin-192.png', sizes: '192x192', type: 'image/png' }],
  },
};

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
