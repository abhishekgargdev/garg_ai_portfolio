'use client';

import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { ErrorState, ExperienceSkeleton } from '@/components/ui';
import { ExperienceSection } from '@/components/public/experience/experience-section';
import type { ExperienceItemData } from '@/types/credentials';

interface ExperienceContainerProps {
  initialItems?: ExperienceItemData[];
  referenceDateIso: string;
}

/**
 * Data-connected Experience container hydrating from SSR and syncing with
 * GET /api/public/experience. Hides the section completely when empty.
 */
export function ExperienceContainer({
  initialItems,
  referenceDateIso,
}: ExperienceContainerProps) {
  const hasInitial = Boolean(initialItems && initialItems.length > 0);
  const { data, error, isLoading, mutate } = useApi<ExperienceItemData[]>(
    API_ROUTES.PUBLIC_EXPERIENCE,
    {
      fallbackData: hasInitial ? { data: initialItems ?? [], meta: null } : undefined,
      revalidateOnFocus: false,
      silentError: true,
    },
  );

  const items = data ?? initialItems ?? [];

  if (isLoading && items.length === 0) {
    return <ExperienceSkeleton />;
  }

  if (error && items.length === 0) {
    return (
      <section id="experience" className="container-page py-[var(--space-section)]">
        <ErrorState
          title="Unable to load Experience"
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

  return <ExperienceSection items={items} referenceDateIso={referenceDateIso} />;
}
