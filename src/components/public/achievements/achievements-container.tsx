'use client';

import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { AchievementsSkeleton, ErrorState } from '@/components/ui';
import { AchievementsSection } from '@/components/public/achievements/achievements-section';
import type { AchievementItemData } from '@/types/credentials';

interface AchievementsContainerProps {
  initialItems?: AchievementItemData[];
}

/**
 * Data-connected Achievements container. Hides the section when empty.
 */
export function AchievementsContainer({ initialItems }: AchievementsContainerProps) {
  const hasInitial = Boolean(initialItems && initialItems.length > 0);
  const { data, error, isLoading, mutate } = useApi<AchievementItemData[]>(
    API_ROUTES.PUBLIC_ACHIEVEMENTS,
    {
      fallbackData: hasInitial ? { data: initialItems ?? [], meta: null } : undefined,
      revalidateOnFocus: false,
      silentError: true,
    },
  );

  const items = data ?? initialItems ?? [];

  if (isLoading && items.length === 0) {
    return <AchievementsSkeleton />;
  }

  if (error && items.length === 0) {
    return (
      <section id="achievements" className="container-page py-[var(--space-section)]">
        <ErrorState
          title="Unable to load Achievements"
          description={error.message || 'Please check your connection and try again.'}
          onRetry={() => {
            void mutate();
          }}
        />
      </section>
    );
  }

  if (items.length === 0) {
    return null;
  }

  return <AchievementsSection items={items} />;
}
