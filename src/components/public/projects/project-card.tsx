'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowUpRight, ExternalLink, Github, Sparkles } from 'lucide-react';
import { PUBLIC_ROUTES } from '@/constants/routes';
import { buildCloudinaryImageUrl, isCloudinaryUrl } from '@/lib/cloudinary-url';
import { cn, sanitizeUrl } from '@/lib/utils';
import type { ProjectData } from '@/types/projects';

export interface ProjectCardProps {
  project: ProjectData;
  className?: string;
}

export function ProjectCard({ project, className }: ProjectCardProps) {
  const detailHref = PUBLIC_ROUTES.PROJECT_DETAIL(project.slug);
  const visibleStack = project.techStack.slice(0, 4);
  const rawCover = sanitizeUrl(project.cover?.url);
  const [coverFallback, setCoverFallback] = useState<{
    url: string;
    stage: 'transformed' | 'direct' | 'failed';
  }>({ url: rawCover, stage: 'transformed' });

  const stage = coverFallback.url === rawCover ? coverFallback.stage : 'transformed';
  const coverSrc = !rawCover
    ? ''
    : stage === 'transformed' && isCloudinaryUrl(rawCover)
      ? buildCloudinaryImageUrl(rawCover, { width: 900, quality: 'auto', format: 'auto' })
      : rawCover;

  return (
    <article
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-all duration-200 hover:border-[var(--border-accent)] hover:shadow-[var(--shadow-elevated)]',
        className,
      )}
    >
      <Link href={detailHref} className="relative block aspect-[16/9] w-full overflow-hidden bg-[var(--bg-elevated)]">
        {coverSrc && stage !== 'failed' ? (
          <Image
            key={`${coverSrc}-${stage}`}
            src={coverSrc}
            alt={project.cover?.alt || project.title}
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            unoptimized={coverSrc.startsWith('http')}
            referrerPolicy="no-referrer"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
            onError={() =>
              setCoverFallback({
                url: rawCover,
                stage:
                  stage === 'transformed' && isCloudinaryUrl(rawCover) ? 'direct' : 'failed',
              })
            }
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[var(--bg-elevated)] px-4 text-center text-xs font-medium text-[var(--text-muted)]">
            {project.title}
          </div>
        )}
        <div className="absolute left-3 top-3 flex items-center gap-1.5">
          <span className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/90 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-primary)] backdrop-blur-sm">
            {project.type}
          </span>
          {project.featured && (
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-teal)] backdrop-blur-sm">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Featured
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <Link href={detailHref} className="group/title">
              <h3 className="text-lg font-bold tracking-tight text-[var(--text-primary)] transition-colors group-hover/title:text-[var(--accent-teal)]">
                {project.title}
              </h3>
            </Link>
            <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">
              {project.startDate}
            </span>
          </div>
          <p className="line-clamp-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            {project.tagline}
          </p>
        </div>

        <div className="space-y-4">
          {visibleStack.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {visibleStack.map((tech) => (
                <span
                  key={`${project.id}-${tech.name}`}
                  className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  {tech.name}
                </span>
              ))}
              {project.techStack.length > visibleStack.length && (
                <span className="rounded-[var(--radius-sm)] px-1.5 py-0.5 text-[11px] text-[var(--text-muted)]">
                  +{project.techStack.length - visibleStack.length}
                </span>
              )}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
            <Link
              href={detailHref}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-teal)] hover:underline"
            >
              <span>Case Study</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <div className="flex items-center gap-2">
              {project.repoUrl && (
                <a
                  href={project.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${project.title} repository`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  <Github className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
              {project.projectUrl && (
                <a
                  href={project.projectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${project.title} live site`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
