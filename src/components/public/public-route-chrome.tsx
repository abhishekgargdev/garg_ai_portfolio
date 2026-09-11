'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { PublicShell } from '@/components/public/public-shell';
import type { PublicSettings } from '@/types/settings';

interface PublicRouteChromeProps {
  initialSettings: PublicSettings;
  children: ReactNode;
}

/**
 * Applies the public site layout chrome (AnimatedBackground, ScrollProgressBar,
 * sticky PublicNavbar, PageTransition, PageViewTracker, PublicFooter, BackToTopButton)
 * to all non-admin routes while leaving /admin routes exclusively managed by AdminShell.
 */
export function PublicRouteChrome({ initialSettings, children }: PublicRouteChromeProps) {
  const pathname = usePathname();
  if (pathname?.startsWith('/admin')) {
    return <>{children}</>;
  }

  return <PublicShell initialSettings={initialSettings}>{children}</PublicShell>;
}
