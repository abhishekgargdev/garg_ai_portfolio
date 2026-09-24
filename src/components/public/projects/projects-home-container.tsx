import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { PUBLIC_ROUTES } from '@/constants/routes';
import { SectionHeader } from '@/components/ui/section-header';
import { ProjectCard } from '@/components/public/projects/project-card';
import { projectsService } from '@/services/projects.service';

export async function ProjectsHomeContainer() {
  const { items } = await projectsService.getPublicProjectsForHome();
  if (items.length === 0) return null;

  const featured = items.slice(0, 6);

  return (
    <section
      id="projects"
      aria-labelledby="projects-heading"
      className="scroll-mt-24 border-t border-[var(--border-subtle)] py-[var(--space-section)]"
    >
      <div className="container-page space-y-10">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <SectionHeader
            eyebrow="SELECTED WORK"
            title="Production Systems & Case Studies"
            subtitle="End-to-end engineering platforms, multi-provider AI pipelines, and full-stack products shipped to production."
          />
          <Link
            href={PUBLIC_ROUTES.PROJECTS}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-semibold text-[var(--accent-teal)] hover:underline"
          >
            <span>Explore all projects ({items.length})</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {featured.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      </div>
    </section>
  );
}
