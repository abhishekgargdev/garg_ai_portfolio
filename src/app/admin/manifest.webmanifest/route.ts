import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const adminManifest = {
    id: '/admin',
    name: 'Abhishek Garg — Admin Console',
    short_name: 'AG Admin',
    description: 'Private admin console for portfolio content, LinkedIn studio, and inbox.',
    start_url: '/admin?source=pwa',
    scope: '/admin',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#120D1D',
    theme_color: '#1E1533',
    icons: [
      {
        src: '/icons/admin-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/admin-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/admin-512-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Inbox',
        short_name: 'Inbox',
        url: '/admin/inbox',
        icons: [{ src: '/icons/admin-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Review Queue',
        short_name: 'Review',
        url: '/admin/linkedin/review',
        icons: [{ src: '/icons/admin-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Post Images',
        short_name: 'Images',
        url: '/admin/linkedin/images',
        icons: [{ src: '/icons/admin-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };

  return new NextResponse(JSON.stringify(adminManifest, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'private, no-cache, no-store, must-revalidate',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
