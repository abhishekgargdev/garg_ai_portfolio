'use client';

import type { PortfolioSectionKey } from '@/constants/sections';
import { FadeIn, SlideUp, TextReveal, Typewriter } from '@/components/motion';
import { TechOrbit } from '@/components/public/hero/tech-orbit';
import { HeroActions } from '@/components/public/hero/hero-actions';
import { ScrollIndicator } from '@/components/public/hero/scroll-indicator';
import { cn } from '@/lib/utils';
import type { ClientResumeDocumentData } from '@/lib/resume/client-pdf-download';
import type { ProfileData } from '@/types/profile';

interface HeroSectionProps {
  profile: ProfileData;
  resumeData?: ClientResumeDocumentData | null;
  firstSectionKey?: PortfolioSectionKey;
}

/**
 * Public Hero section:
 * - Two-column desktop layout (text left, orbital portrait right)
 * - Stacked mobile layout with compact orbital portrait first
 * - Availability pill, letter-spaced uppercase role line, gradient TextReveal name,
 *   cycling Typewriter lines, magnetic Download Resume CTA, Contact CTA, socials,
 *   and bottom mouse scroll indicator.
 */
export function HeroSection({ profile, resumeData, firstSectionKey }: HeroSectionProps) {
  const isOpen = profile.availability.status === 'open';
  const roleLine = profile.roles.join(' · ');

  return (
    <section
      id="hero"
      aria-label="Introduction"
      className="relative flex min-h-[calc(100vh-4rem)] flex-col justify-between pt-24 pb-12 sm:pt-28 sm:pb-16 lg:pt-28 lg:pb-20"
    >
      <div className="container-page my-auto">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Portrait & Orbit — first on mobile, right column on desktop */}
          <div className="order-1 flex justify-center lg:order-2 lg:col-span-5">
            <FadeIn delay={0.1}>
              <TechOrbit
                image={profile.profileImage}
                fullName={profile.fullName}
                orbitTech={profile.orbitTech}
              />
            </FadeIn>
          </div>

          {/* Copy & Actions — second on mobile, left column on desktop */}
          <div className="order-2 space-y-6 text-center lg:order-1 lg:col-span-7 lg:text-left">
            {/* Availability status pill */}
            <FadeIn>
              <div className="inline-flex items-center gap-2.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-glass)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] backdrop-blur-md">
                <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                  {isOpen && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--status-success)] opacity-75" />
                  )}
                  <span
                    className={cn(
                      'relative inline-flex h-2.5 w-2.5 rounded-full',
                      isOpen ? 'bg-[var(--status-success)]' : 'bg-[var(--status-warning)]',
                    )}
                  />
                </span>
                <span>{profile.availability.label}</span>
              </div>
            </FadeIn>

            {/* Letter-spaced uppercase roles line */}
            <FadeIn delay={0.06}>
              <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[var(--accent-solid)] leading-relaxed">
                {roleLine}
              </p>
            </FadeIn>

            {/* Huge gradient-highlighted name heading */}
            <h1
              className="font-extrabold tracking-tight leading-[1.04]"
              style={{ fontSize: 'clamp(2.65rem, 6vw, 4.75rem)' }}
            >
              <TextReveal
                text={profile.fullName}
                className="justify-center lg:justify-start"
                wordClassName="text-accent-gradient"
              />
            </h1>

            {/* Headline */}
            <SlideUp delay={0.12}>
              <p className="text-base sm:text-lg font-medium text-[var(--text-primary)]">
                {profile.headline}
              </p>
            </SlideUp>

            {/* Cycling typewriter lines with blinking teal caret */}
            <SlideUp delay={0.18}>
              <div className="min-h-[3.25rem] sm:min-h-[2.75rem] text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]">
                <Typewriter
                  phrases={profile.typewriterLines}
                  typingSpeedMs={42}
                  pauseMs={2200}
                  className="inline text-left"
                />
              </div>
            </SlideUp>

            {/* CTAs & Social links */}
            <SlideUp delay={0.24}>
              <HeroActions
                ctaPrimary={profile.ctaPrimary}
                ctaSecondary={profile.ctaSecondary}
                resume={profile.resume}
                resumeData={resumeData}
                socials={profile.socials}
              />
            </SlideUp>
          </div>
        </div>
      </div>

      <ScrollIndicator targetSectionId={firstSectionKey} />
    </section>
  );
}
