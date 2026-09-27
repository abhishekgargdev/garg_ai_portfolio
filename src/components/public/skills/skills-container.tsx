'use client';

import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { ErrorState, SkillsSkeleton } from '@/components/ui';
import { SkillsSection } from '@/components/public/skills/skills-section';
import type { SkillCategoryData } from '@/types/skills';

export interface SkillsContainerProps {
  initialCategories?: SkillCategoryData[];
}

/**
 * Data-connected Toolkit container hydrating from SSR and syncing with
 * GET /api/public/skills. Renders skeleton, error with retry, or hides when empty.
 */
export function SkillsContainer({ initialCategories }: SkillsContainerProps) {
  const hasInitial = Boolean(initialCategories && initialCategories.length > 0);
  const { data, error, isLoading, mutate } = useApi<SkillCategoryData[]>(
    API_ROUTES.PUBLIC_SKILLS,
    {
      fallbackData: hasInitial ? { data: initialCategories ?? [], meta: null } : undefined,
      revalidateOnFocus: false,
      silentError: true,
    },
  );

  const categories = data ?? initialCategories ?? [];

  if (isLoading && categories.length === 0) {
    return <SkillsSkeleton />;
  }

  if (error && categories.length === 0) {
    return (
      <section id="skills" className="container-page py-[var(--space-section)]">
        <ErrorState
          title="Unable to load Toolkit"
          description={error.message || 'Please check your connection and try again.'}
          onRetry={() => {
            void mutate();
          }}
        />
      </section>
    );
  }

  if (categories.length === 0) {
    return null;
  }

  return <SkillsSection categories={categories} />;
}
