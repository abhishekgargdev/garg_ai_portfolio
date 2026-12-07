'use client';

import { useMemo } from 'react';
import { HeroSection } from '@/components/public/hero/hero-section';
import { AboutSection } from '@/components/public/about/about-section';
import { CareerClockSection } from '@/components/public/career-clock/career-clock-section';
import aboutSample from '@/data/samples/about.json';
import careerClockSample from '@/data/samples/career-clock.json';
import profileSample from '@/data/samples/profile.json';
import type { AboutData, CareerClockData } from '@/types/about';
import type { ProfileData } from '@/types/profile';

const DEFAULT_ABOUT_DATA = aboutSample as AboutData;
const DEFAULT_CAREER_CLOCK_DATA = careerClockSample as CareerClockData;
const DEFAULT_PROFILE_DATA = profileSample as ProfileData;
import {
  DEFAULT_SECTION_ORDER,
  DEFAULT_SECTION_VISIBILITY,
  PORTFOLIO_SECTIONS,
} from '@/constants/sections';
import {
  mapWorkspaceToPublicModels,
  profileWorkspaceSchema,
} from '@/lib/validators/profile-workspace';

export interface ProfilePreviewRendererProps {
  draft: Record<string, unknown>;
}

/**
 * Renders the real public HeroSection, AboutSection, and CareerClockSection
 * directly from an unsaved Profile workspace draft.
 */
export function ProfilePreviewRenderer({ draft }: ProfilePreviewRendererProps) {
  const models = useMemo(() => {
    const parsed = profileWorkspaceSchema.safeParse(draft);
    if (parsed.success) {
      return mapWorkspaceToPublicModels(parsed.data);
    }

    // Best-effort partial fallback so preview stays live while typing incomplete fields
    const draftProfileImgUrl =
      typeof draft.profileImageUrl === 'string' && draft.profileImageUrl.trim()
        ? draft.profileImageUrl.trim()
        : DEFAULT_PROFILE_DATA.profileImage.url;
    const draftProfileImgAlt =
      typeof draft.profileImageAlt === 'string' && draft.profileImageAlt.trim()
        ? draft.profileImageAlt.trim()
        : DEFAULT_PROFILE_DATA.profileImage.alt;
    const draftAboutImgUrl =
      typeof draft.aboutImageUrl === 'string' ? draft.aboutImageUrl.trim() : '';
    const draftAboutImgAlt =
      typeof draft.aboutImageAlt === 'string' && draft.aboutImageAlt.trim()
        ? draft.aboutImageAlt.trim()
        : DEFAULT_ABOUT_DATA.image?.alt || DEFAULT_PROFILE_DATA.fullName;

    return {
      profile: {
        ...DEFAULT_PROFILE_DATA,
        fullName:
          typeof draft.fullName === 'string' && draft.fullName.trim()
            ? draft.fullName
            : DEFAULT_PROFILE_DATA.fullName,
        headline:
          typeof draft.headline === 'string' && draft.headline.trim()
            ? draft.headline
            : DEFAULT_PROFILE_DATA.headline,
        profileImage: {
          url: draftProfileImgUrl,
          publicId: '',
          alt: draftProfileImgAlt,
        },
        roles:
          Array.isArray(draft.roles) && draft.roles.length > 0
            ? (draft.roles as string[])
            : DEFAULT_PROFILE_DATA.roles,
        typewriterLines:
          Array.isArray(draft.typewriterLines) && draft.typewriterLines.length > 0
            ? (draft.typewriterLines as string[])
            : DEFAULT_PROFILE_DATA.typewriterLines,
      },
      about: {
        ...DEFAULT_ABOUT_DATA,
        summary:
          typeof draft.aboutSummary === 'string' && draft.aboutSummary.trim()
            ? draft.aboutSummary
            : DEFAULT_ABOUT_DATA.summary,
        location:
          typeof draft.aboutLocation === 'string' && draft.aboutLocation.trim()
            ? draft.aboutLocation
            : DEFAULT_ABOUT_DATA.location,
        image: draftAboutImgUrl
          ? { url: draftAboutImgUrl, publicId: '', alt: draftAboutImgAlt }
          : DEFAULT_ABOUT_DATA.image,
      },
      careerClock: DEFAULT_CAREER_CLOCK_DATA,
      sectionOrder: [...DEFAULT_SECTION_ORDER],
      sectionVisibility: { ...DEFAULT_SECTION_VISIBILITY },
    };
  }, [draft]);

  const visibleSections = models.sectionOrder.filter(
    (key) => models.sectionVisibility[key] !== false,
  );

  return (
    <div className="space-y-4">
      <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs text-[var(--text-muted)]">
        <span className="font-semibold text-[var(--text-primary)]">Active home order: </span>
        {visibleSections.map((key) => PORTFOLIO_SECTIONS[key]?.label ?? key).join(' → ')}
      </div>

      <HeroSection profile={models.profile} firstSectionKey={visibleSections[0]} />
      <AboutSection about={models.about} />
      <CareerClockSection careerClock={models.careerClock} />
    </div>
  );
}
