'use client';

import { Compass } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { EmptyState, ErrorState, JourneySkeleton } from '@/components/ui';
import { JourneySection } from '@/components/public/journey/journey-section';
import type { JourneyItemData } from '@/types/journey';

interface JourneyContainerProps {
  initialItems?: JourneyItemData[];
}

/**
 * Data-connected Journey container hydrating from SSR `initialItems` and syncing with
 * GET /api/public/journey via `useApi`, supporting loading, error, empty, and success states.
 */
export function JourneyContainer({ initialItems }: JourneyContainerProps) {
  const hasInitial = Boolean(initialItems && initialItems.length > 0);
  const { data, error, isLoading, mutate } = useApi<JourneyItemData[]>(
    API_ROUTES.PUBLIC_JOURNEY,
    {
      fallbackData: hasInitial ? { data: initialItems ?? [], meta: null } : undefined,
      revalidateOnFocus: false,
      silentError: true,
    },
  );

  const items = data ?? initialItems ?? [];

  if (isLoading && items.length === 0) {
    return <JourneySkeleton />;
  }

  if (error && items.length === 0) {
    return (
      <section id="journey" className="container-page py-[var(--space-section)]">
        <ErrorState
          title="Unable to load Journey timeline"
          description={error.message || 'Please check your connection and try again.'}
          onRetry={() => {
            void mutate();
          }}
        />
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section id="journey" className="container-page py-[var(--space-section)]">
        <EmptyState
          icon={<Compass className="h-5 w-5" />}
          title="No journey milestones published yet"
          description="Publish career milestones from the Admin dashboard to populate this timeline."
        />
      </section>
    );
  }

  return <JourneySection items={items} />;
}
