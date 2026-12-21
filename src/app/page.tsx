import { Suspense, type ReactNode } from 'react';
import { AnimatedBackground } from '@/components/background';
import { AboutContainer } from '@/components/public/about';
import { AchievementsContainer } from '@/components/public/achievements';
import { PublicActivitySection, PublicActivitySkeleton } from '@/components/public/activity';
import { ArticlesHomeContainer } from '@/components/public/articles';
import { BackToTopButton } from '@/components/public/back-to-top';
import { BeyondContainer } from '@/components/public/beyond';
import { CareerClockContainer } from '@/components/public/career-clock';
import { CertificationsContainer } from '@/components/public/certifications';
import { ContactSection } from '@/components/public/contact';
import { EducationContainer } from '@/components/public/education';
import { ExperienceContainer } from '@/components/public/experience';
import { PublicFooter } from '@/components/public/footer';
import { HeroContainer } from '@/components/public/hero';
import { JourneyContainer } from '@/components/public/journey';
import { MaintenanceScreen } from '@/components/public/maintenance-screen';
import { PageViewTracker } from '@/components/public/page-view-tracker';
import { ProjectsHomeContainer } from '@/components/public/projects';
import { ScrollProgressBar } from '@/components/public/scroll-progress';
import { SkillsContainer } from '@/components/public/skills';
import { TestimonialsContainer } from '@/components/public/testimonials';
import { CardGridSkeleton } from '@/components/ui/skeleton';
import type { PortfolioSectionKey } from '@/constants/sections';
import { aboutService } from '@/services/about.service';
import { profileService } from '@/services/profile.service';
import { publicPortfolioService } from '@/services/public-portfolio.service';
import { resumeService } from '@/services/resume.service';
import { systemSettingsService } from '@/services/system-settings.service';

export const dynamic = 'force-dynamic';

function SectionFallback() {
  return (
    <div className="container-page py-16">
      <CardGridSkeleton count={3} />
    </div>
  );
}

export default async function HomePage() {
  const maintenance = await systemSettingsService.getMaintenanceState();
  if (maintenance.enabled) {
    return (
      <MaintenanceScreen
        siteName={maintenance.siteName}
        message={maintenance.message}
        contactEmail={maintenance.contactEmail}
      />
    );
  }

  const [{ settings }, profileRes, aboutRes, careerClockRes, initialResumeData] = await Promise.all([
    publicPortfolioService.getHomePageData(),
    profileService.getPublicProfile(),
    aboutService.getPublicAbout(),
    aboutService.getPublicCareerClock(),
    resumeService.getPublicResumeDocumentData().catch(() => null),
  ]);
  const firstVisibleSection = settings.sectionOrder.find(
    (sectionKey) => settings.sectionVisibility[sectionKey],
  );

  const renderSection = (key: PortfolioSectionKey): ReactNode => {
    if (!settings.sectionVisibility[key]) return null;

    switch (key) {
      case 'about':
        return (
          <div key={key}>
            <Suspense fallback={<SectionFallback />}>
              <AboutContainer initialAbout={aboutRes.about} />
            </Suspense>
            <Suspense fallback={<SectionFallback />}>
              <CareerClockContainer initialCareerClock={careerClockRes.careerClock} />
            </Suspense>
          </div>
        );
      case 'journey':
        return (
          <Suspense key={key} fallback={<SectionFallback />}>
            <JourneyContainer />
          </Suspense>
        );
      case 'beyond-the-code':
        return (
          <Suspense key={key} fallback={<SectionFallback />}>
            <BeyondContainer />
          </Suspense>
        );
      case 'experience':
        return (
          <Suspense key={key} fallback={<SectionFallback />}>
            <ExperienceContainer referenceDateIso={new Date().toISOString()} />
          </Suspense>
        );
      case 'education':
        return (
          <Suspense key={key} fallback={<SectionFallback />}>
            <EducationContainer />
          </Suspense>
        );
      case 'projects':
        return (
          <Suspense key={key} fallback={<SectionFallback />}>
            <ProjectsHomeContainer />
          </Suspense>
        );
      case 'skills':
        return (
          <Suspense key={key} fallback={<SectionFallback />}>
            <SkillsContainer />
          </Suspense>
        );
      case 'certifications':
        return (
          <Suspense key={key} fallback={<SectionFallback />}>
            <CertificationsContainer />
          </Suspense>
        );
      case 'achievements':
        return (
          <Suspense key={key} fallback={<SectionFallback />}>
            <AchievementsContainer />
          </Suspense>
        );
      case 'testimonials':
        return (
          <Suspense key={key} fallback={<SectionFallback />}>
            <TestimonialsContainer />
          </Suspense>
        );
      case 'articles':
        return (
          <Suspense key={key} fallback={<SectionFallback />}>
            <ArticlesHomeContainer />
          </Suspense>
        );
      case 'contact':
        return <ContactSection key={key} source="home" socials={settings.socials} />;
      default:
        return null;
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <AnimatedBackground />
      <ScrollProgressBar />
      <PageViewTracker />

      <main id="main-content" tabIndex={-1} className="relative z-10 flex-1 focus:outline-none">
        <Suspense fallback={<SectionFallback />}>
          <HeroContainer
            initialProfile={profileRes.profile}
            initialResumeData={initialResumeData}
            firstSectionKey={firstVisibleSection}
          />
        </Suspense>

        {settings.sectionOrder.map((sectionKey) => renderSection(sectionKey))}

        {settings.publicCalendarEnabled && (
          <section id="activity" className="container-page scroll-mt-24 border-t border-[var(--border-subtle)] py-[var(--space-section)]">
            <Suspense fallback={<PublicActivitySkeleton />}>
              <PublicActivitySection compact />
            </Suspense>
          </section>
        )}
      </main>

      <div className="relative z-10">
        <PublicFooter settings={settings} />
      </div>

      <BackToTopButton />
    </div>
  );
}
