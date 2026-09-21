'use client';

import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { CertificationsSkeleton, ErrorState } from '@/components/ui';
import { CertificationsSection } from '@/components/public/certifications/certifications-section';
import type { CertificationItemData } from '@/types/credentials';

interface CertificationsContainerProps {
  initialItems?: CertificationItemData[];
}

/**
 * Data-connected Certifications container. Hides the section when empty.
 */
export function CertificationsContainer({ initialItems }: CertificationsContainerProps) {
  const hasInitial = Boolean(initialItems && initialItems.length > 0);
  const { data, error, isLoading, mutate } = useApi<CertificationItemData[]>(
    API_ROUTES.PUBLIC_CERTIFICATIONS,
    {
      fallbackData: hasInitial ? { data: initialItems ?? [], meta: null } : undefined,
      revalidateOnFocus: false,
      silentError: true,
    },
  );

  const items = data ?? initialItems ?? [];

  if (isLoading && items.length === 0) {
    return <CertificationsSkeleton />;
  }

  if (error && items.length === 0) {
    return (
      <section id="certifications" className="container-page py-[var(--space-section)]">
        <ErrorState
          title="Unable to load Certifications"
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

  return <CertificationsSection items={items} />;
}
