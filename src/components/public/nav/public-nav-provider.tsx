'use client';

import { usePathname } from 'next/navigation';
import { DEFAULT_NAVIGATION_CONFIG } from '@/constants/navigation';
import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import type { PublicSettings } from '@/types/settings';
import { IslandNav } from './island-nav';

/**
 * Mounted once in RootLayout to render Smart Island Navigation across all public pages
 * while automatically skipping `/admin`, `/login`, and `/preview` routes.
 * Falls back gracefully to DEFAULT_NAVIGATION_CONFIG if settings fail or while hydrating.
 */
export function PublicNavProvider() {
  const pathname = usePathname() || '/';
  const isAdminOrAuth =
    pathname.startsWith('/admin') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/preview');

  const { data: settings } = useApi<PublicSettings>(
    isAdminOrAuth ? null : API_ROUTES.PUBLIC_SETTINGS,
    { dedupingInterval: 60_000 },
  );

  if (isAdminOrAuth) return null;

  return (
    <IslandNav
      siteName={settings?.siteName ?? 'Abhishek Garg'}
      navigation={settings?.navigation ?? DEFAULT_NAVIGATION_CONFIG}
      activeSections={settings?.activeSections}
      publicCalendarEnabled={settings?.publicCalendarEnabled ?? true}
    />
  );
}
