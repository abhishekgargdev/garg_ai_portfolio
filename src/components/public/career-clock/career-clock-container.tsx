'use client';

import { Clock } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { CareerClockSkeleton, EmptyState, ErrorState } from '@/components/ui';
import { CareerClockSection } from '@/components/public/career-clock/career-clock-section';
import type { CareerClockData } from '@/types/about';

interface CareerClockContainerProps {
  initialCareerClock?: CareerClockData | null;
}

/**
 * Data-connected Career Clock container hydrating from SSR `initialCareerClock`
 * and syncing with GET /api/public/career-clock via `useApi`.
 */
export function CareerClockContainer({ initialCareerClock }: CareerClockContainerProps) {
  const { data, error, isLoading, mutate } = useApi<CareerClockData>(
    API_ROUTES.PUBLIC_CAREER_CLOCK,
    {
      fallbackData: initialCareerClock ? { data: initialCareerClock, meta: null } : undefined,
      revalidateOnFocus: false,
      silentError: true,
    },
  );

  const careerClock = data ?? initialCareerClock ?? null;

  if (isLoading && !careerClock) {
    return (
      <section id="career-clock" className="container-page py-[var(--space-section)]">
        <CareerClockSkeleton />
      </section>
    );
  }

  if (error && !careerClock) {
    return (
      <section id="career-clock" className="container-page py-[var(--space-section)]">
        <ErrorState
          title="Unable to load Career Clock"
          description={error.message || 'Please check your connection and try again.'}
          onRetry={() => {
            void mutate();
          }}
        />
      </section>
    );
  }

  if (!careerClock || careerClock.periods.length === 0) {
    return (
      <section id="career-clock" className="container-page py-[var(--space-section)]">
        <EmptyState
          icon={<Clock className="h-5 w-5" />}
          title="Career timeline not configured yet"
          description="Add your employment periods in Admin to start the live tenure counters."
        />
      </section>
    );
  }

  return <CareerClockSection careerClock={careerClock} />;
}
