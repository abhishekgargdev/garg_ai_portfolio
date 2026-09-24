import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackToTopButton } from '@/components/public/back-to-top';
import { PublicFooter } from '@/components/public/footer';
import { PageViewTracker } from '@/components/public/page-view-tracker';
import { ProjectDetailView } from '@/components/public/projects';
import { projectsService } from '@/services/projects.service';
import { publicPortfolioService } from '@/services/public-portfolio.service';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const { payload } = await projectsService.getPublicProjectBySlug(slug);
    return {
      title: `${payload.project.title} — Projects · Abhishek Garg`,
      description: payload.project.tagline,
    };
  } catch {
    return { title: 'Project Not Found — Abhishek Garg' };
  }
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let payload;
  try {
    const result = await projectsService.getPublicProjectBySlug(slug);
    payload = result.payload;
  } catch {
    notFound();
  }

  const { settings } = await publicPortfolioService.getPublicSettings();

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <PageViewTracker />
      <main id="main-content" tabIndex={-1} className="pt-16 focus:outline-none">
        <ProjectDetailView payload={payload} />
      </main>
      <PublicFooter settings={settings} />
      <BackToTopButton />
    </div>
  );
}
