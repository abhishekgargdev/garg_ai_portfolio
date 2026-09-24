import type { Metadata } from 'next';
import { SectionHeader } from '@/components/ui/section-header';
import { BackToTopButton } from '@/components/public/back-to-top';
import { PublicFooter } from '@/components/public/footer';
import { PageViewTracker } from '@/components/public/page-view-tracker';
import { ProjectsDirectoryClient } from '@/components/public/projects';
import { projectsService } from '@/services/projects.service';
import { publicPortfolioService } from '@/services/public-portfolio.service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Projects — Abhishek Garg',
  description:
    'Production systems, full-stack platforms, and AI engineering case studies built by Abhishek Garg.',
};

export default async function ProjectsPage() {
  const [{ items }, { settings }] = await Promise.all([
    projectsService.getPublicProjectsForHome(),
    publicPortfolioService.getPublicSettings(),
  ]);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <PageViewTracker />
      <main id="main-content" tabIndex={-1} className="container-page space-y-10 pb-24 pt-24 md:pt-28 focus:outline-none">
        <SectionHeader
          eyebrow="PORTFOLIO CASE STUDIES"
          title="Projects & Production Systems"
          subtitle="Filter by production vs. personal builds, search across technologies, and inspect detailed architecture write-ups."
        />
        <ProjectsDirectoryClient initialProjects={items} />
      </main>
      <PublicFooter settings={settings} />
      <BackToTopButton />
    </div>
  );
}
