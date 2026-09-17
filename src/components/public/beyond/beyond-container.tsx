'use client';

import { Camera } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { BeyondSkeleton, EmptyState, ErrorState } from '@/components/ui';
import { BeyondSection } from '@/components/public/beyond/beyond-section';
import type { BeyondItemData } from '@/types/beyond';

interface BeyondContainerProps {
  initialItems?: BeyondItemData[];
}

/**
 * Data-connected Beyond the Code container hydrating from SSR `initialItems` and syncing
 * with GET /api/public/beyond via `useApi`, with loading, error, empty, and success states.
 */
export function BeyondContainer({ initialItems }: BeyondContainerProps) {
  const hasInitial = Boolean(initialItems && initialItems.length > 0);
  const { data, error, isLoading, mutate } = useApi<BeyondItemData[]>(
    API_ROUTES.PUBLIC_BEYOND,
    {
      fallbackData: hasInitial ? { data: initialItems ?? [], meta: null } : undefined,
      revalidateOnFocus: false,
      silentError: true,
    },
  );

  const items = data ?? initialItems ?? [];

  if (isLoading && items.length === 0) {
    return <BeyondSkeleton />;
  }

  if (error && items.length === 0) {
    return (
      <section id="beyond-the-code" className="container-page py-[var(--space-section)]">
        <ErrorState
          title="Unable to load Beyond the Code gallery"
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
      <section id="beyond-the-code" className="container-page py-[var(--space-section)]">
        <EmptyState
          icon={<Camera className="h-5 w-5" />}
          title="No personal moments published yet"
          description="Add travel, books, sports, or hobbies in Admin to showcase life outside the terminal."
        />
      </section>
    );
  }

  return <BeyondSection items={items} />;
}
