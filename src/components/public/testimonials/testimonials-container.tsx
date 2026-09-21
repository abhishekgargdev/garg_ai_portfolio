'use client';

import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { ErrorState, TestimonialsSkeleton } from '@/components/ui';
import { TestimonialsSection } from '@/components/public/testimonials/testimonials-section';
import type { TestimonialItemData } from '@/types/credentials';

interface TestimonialsContainerProps {
  initialItems?: TestimonialItemData[];
}

/**
 * Data-connected Testimonials container. Hides the section when empty.
 */
export function TestimonialsContainer({ initialItems }: TestimonialsContainerProps) {
  const hasInitial = Boolean(initialItems && initialItems.length > 0);
  const { data, error, isLoading, mutate } = useApi<TestimonialItemData[]>(
    API_ROUTES.PUBLIC_TESTIMONIALS,
    {
      fallbackData: hasInitial ? { data: initialItems ?? [], meta: null } : undefined,
      revalidateOnFocus: false,
      silentError: true,
    },
  );

  const items = data ?? initialItems ?? [];

  if (isLoading && items.length === 0) {
    return <TestimonialsSkeleton />;
  }

  if (error && items.length === 0) {
    return (
      <section id="testimonials" className="container-page py-[var(--space-section)]">
        <ErrorState
          title="Unable to load Testimonials"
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

  return <TestimonialsSection items={items} />;
}
