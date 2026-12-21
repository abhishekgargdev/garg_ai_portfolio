'use client';

import { User } from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import type { PortfolioSectionKey } from '@/constants/sections';
import { useApi } from '@/hooks/use-api';
import { EmptyState, ErrorState, HeroSkeleton } from '@/components/ui';
import { HeroSection } from '@/components/public/hero/hero-section';
import type { ClientResumeDocumentData } from '@/lib/resume/client-pdf-download';
import type { ProfileData } from '@/types/profile';

interface HeroContainerProps {
  initialProfile?: ProfileData | null;
  initialResumeData?: ClientResumeDocumentData | null;
  firstSectionKey?: PortfolioSectionKey;
}

/**
 * Data-connected Hero container hydrating from SSR `initialProfile` and syncing
 * with GET /api/public/profile via `useApi`, with built-in loading, error, and empty states.
 */
export function HeroContainer({
  initialProfile,
  initialResumeData,
  firstSectionKey,
}: HeroContainerProps) {
  const { data, error, isLoading, mutate } = useApi<ProfileData>(API_ROUTES.PUBLIC_PROFILE, {
    fallbackData: initialProfile ? { data: initialProfile, meta: null } : undefined,
    revalidateOnFocus: false,
    silentError: true,
  });

  const profile = data ?? initialProfile ?? null;

  if (isLoading && !profile) {
    return <HeroSkeleton />;
  }

  if (error && !profile) {
    return (
      <section className="container-page py-20">
        <ErrorState
          title="Unable to load profile"
          description={error.message || 'Please check your connection and try again.'}
          onRetry={() => {
            void mutate();
          }}
        />
      </section>
    );
  }

  if (!profile) {
    return (
      <section className="container-page py-20">
        <EmptyState
          icon={<User className="h-5 w-5" />}
          title="Profile not configured yet"
          description="Add your profile details in Admin to populate the portfolio hero section."
        />
      </section>
    );
  }

  return (
    <HeroSection
      profile={profile}
      resumeData={initialResumeData}
      firstSectionKey={firstSectionKey}
    />
  );
}
