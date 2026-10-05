import type { MetadataRoute } from 'next';
import { DEFAULT_PWA_SETTINGS } from '@/models/settings.model';
import { systemRepository } from '@/repositories/system.repository';

export const dynamic = 'force-dynamic';

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const settings = await systemRepository.getSettings().catch(() => null);
  const pwa = {
    ...DEFAULT_PWA_SETTINGS,
    ...(settings?.pwa ?? {}),
  };

  return {
    id: '/',
    name: pwa.appName || 'Abhishek Garg — Portfolio',
    short_name: pwa.shortName || 'Abhishek',
    description:
      settings?.tagline ||
      'Senior AI & Full Stack Engineer · MERN, Next.js, TypeScript, Node.js & LLM Systems',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
    orientation: 'portrait-primary',
    background_color: pwa.backgroundColor || '#070B14',
    theme_color: pwa.themeColor || '#0B1220',
    categories: ['portfolio', 'developer', 'technology'],
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Projects',
        short_name: 'Projects',
        description: 'View production case studies',
        url: '/projects',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Articles',
        short_name: 'Articles',
        description: 'Read technical engineering articles',
        url: '/articles',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Resume',
        short_name: 'Resume',
        description: 'Inspect or download ATS resume',
        url: '/resume',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Contact',
        short_name: 'Contact',
        description: 'Send a message (works offline)',
        url: '/contact',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
    screenshots: [
      {
        src: '/screenshots/portfolio-wide.png',
        sizes: '1280x720',
        type: 'image/png',
        form_factor: 'wide',
        label: 'Abhishek Garg Portfolio Desktop View',
      },
      {
        src: '/screenshots/portfolio-narrow.png',
        sizes: '540x720',
        type: 'image/png',
        form_factor: 'narrow',
        label: 'Abhishek Garg Portfolio Mobile View',
      },
    ],
  };
}
