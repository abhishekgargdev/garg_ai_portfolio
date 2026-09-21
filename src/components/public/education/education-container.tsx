'use client';

import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { EducationSkeleton, ErrorState } from '@/components/ui';
import { EducationSection } from '@/components/public/education/education-section';
import type { EducationItemData } from '@/types/credentials';

interface EducationContainerProps {
  initialItems?: EducationItemData[];
}

/**
 * Data-connected Education container. Hides the section when empty.
 */
export function EducationContainer({ initialItems }: EducationContainerProps) {
  const hasInitial = Boolean(initialItems && initialItems.length > 0);
  const { data, error, isLoading, mutate } = useApi<EducationItemData[]>(
    API_ROUTES.PUBLIC_EDUCATION,
    {
      fallbackData: hasInitial ? { data: initialItems ?? [], meta: null } : undefined,
      revalidateOnFocus: false,
      silentError: true,
    },
  );

  const items = data ?? initialItems ?? [];

  if (isLoading && items.length === 0) {
    return <EducationSkeleton />;
  }

  if (error && items.length === 0) {
    return (
      <section id="education" className="container-page py-[var(--space-section)]">
        <ErrorState
          title="Unable to load Education"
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

  return <EducationSection items={items} />;
}
