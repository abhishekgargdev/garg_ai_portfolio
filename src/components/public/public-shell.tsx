'use client';

import type { ReactNode } from 'react';
import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { AnimatedBackground } from '@/components/background';
import { PageTransition } from '@/components/motion';
import { PublicNavbar } from '@/components/public/navbar';
import { PublicFooter } from '@/components/public/footer';
import { ScrollProgressBar } from '@/components/public/scroll-progress';
import { BackToTopButton } from '@/components/public/back-to-top';
import { PageViewTracker } from '@/components/public/page-view-tracker';
import type { PublicSettings } from '@/types/settings';

interface PublicShellProps {
  initialSettings: PublicSettings;
  children: ReactNode;
}

/**
 * Interactive public chrome shell. Hydrates instantly with SSR settings and
 * stays synchronized with GET /api/public/settings via SWR + useApi.
 */
export function PublicShell({ initialSettings, children }: PublicShellProps) {
  const { data } = useApi<PublicSettings>(API_ROUTES.PUBLIC_SETTINGS, {
    fallbackData: { data: initialSettings, meta: null },
    revalidateOnFocus: false,
    silentError: true,
  });

  const settings = data ?? initialSettings;

  return (
    <div className="relative flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[80] focus:rounded-[var(--radius-md)] focus:bg-[var(--bg-elevated)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--accent-solid)]"
      >
        Skip to main content
      </a>

      <AnimatedBackground />
      <ScrollProgressBar />
      <PageViewTracker />

      <PublicNavbar settings={settings} />

      <main id="main-content" className="relative z-10 flex-1">
        <PageTransition>{children}</PageTransition>
      </main>

      <div className="relative z-10">
        <PublicFooter settings={settings} />
      </div>

      <BackToTopButton />
    </div>
  );
}
