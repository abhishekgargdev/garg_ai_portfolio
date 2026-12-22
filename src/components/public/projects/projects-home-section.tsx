'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { PUBLIC_ROUTES } from '@/constants/routes';
import { ScrollReveal } from '@/components/motion';
import {
  CardCarouselControls,
  CardCarouselViewport,
  SectionHeader,
  useCardCarousel,
} from '@/components/ui';
import { ProjectCard } from '@/components/public/projects/project-card';
import type { ProjectData } from '@/types/projects';

interface ProjectsHomeSectionProps {
  items: ProjectData[];
  totalCount: number;
}

/**
 * Home page Projects showcase using the shared responsive carousel
 * (horizontal snap scroller with dot pagination on desktop; swipeable carousel on mobile).
 */
export function ProjectsHomeSection({ items, totalCount }: ProjectsHomeSectionProps) {
  const carousel = useCardCarousel({ itemCount: items.length });

  return (
    <section
      id="projects"
      aria-label="Production Systems & Case Studies"
      className="scroll-mt-24 border-t border-[var(--border-subtle)] py-[var(--space-section)]"
    >
      <div className="container-page space-y-10">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <ScrollReveal>
            <SectionHeader
              eyebrow="SELECTED WORK"
              title="Production Systems & Case Studies"
              subtitle="End-to-end engineering platforms, multi-provider AI pipelines, and full-stack products shipped to production."
            />
          </ScrollReveal>

          <div className="flex flex-wrap items-center gap-4 lg:shrink-0">
            <Link
              href={PUBLIC_ROUTES.PROJECTS}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-semibold text-[var(--accent-teal)] hover:underline"
            >
              <span>Explore all projects ({totalCount})</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <CardCarouselControls carousel={carousel} itemLabel="projects" />
          </div>
        </div>

        <CardCarouselViewport
          items={items}
          carousel={carousel}
          getKey={(project) => project.id}
          getTitle={(project) => project.title}
          renderCard={(project) => <ProjectCard project={project} />}
          singularLabel="project"
          pluralLabel="Projects"
        />
      </div>
    </section>
  );
}
