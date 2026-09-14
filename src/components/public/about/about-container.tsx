'use client';

import { UserCheck } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { AboutSkeleton, EmptyState, ErrorState } from '@/components/ui';
import { AboutSection } from '@/components/public/about/about-section';
import type { AboutData } from '@/types/about';

interface AboutContainerProps {
  initialAbout?: AboutData | null;
}

/**
 * Data-connected About container hydrating from SSR `initialAbout` and syncing
 * with GET /api/public/about via `useApi`, with built-in loading, error, and empty states.
 */
export function AboutContainer({ initialAbout }: AboutContainerProps) {
  const { data, error, isLoading, mutate } = useApi<AboutData>(API_ROUTES.PUBLIC_ABOUT, {
    fallbackData: initialAbout ? { data: initialAbout, meta: null } : undefined,
    revalidateOnFocus: false,
    silentError: true,
  });

  const about = data ?? initialAbout ?? null;

  if (isLoading && !about) {
    return <AboutSkeleton />;
  }

  if (error && !about) {
    return (
      <section id="about" className="container-page py-[var(--space-section)]">
        <ErrorState
          title="Unable to load About section"
          description={error.message || 'Please check your connection and try again.'}
          onRetry={() => {
            void mutate();
          }}
        />
      </section>
    );
  }

  if (!about) {
    return (
      <section id="about" className="container-page py-[var(--space-section)]">
        <EmptyState
          icon={<UserCheck className="h-5 w-5" />}
          title="About details not configured yet"
          description="Add your About summary, highlights, and strengths in Admin."
        />
      </section>
    );
  }

  return <AboutSection about={about} />;
}
