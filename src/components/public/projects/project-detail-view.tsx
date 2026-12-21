import Image from 'next/image';
import Link from 'next/link';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  ExternalLink,
  Eye,
  Github,
  Layers,
  Users,
} from 'lucide-react';
import { PUBLIC_ROUTES } from '@/constants/routes';
import { isSafeHttpUrl } from '@/lib/journey-beyond';
import { ProjectCard } from '@/components/public/projects/project-card';
import type { ProjectDetailPayload } from '@/types/projects';

function MarkdownProse({ content }: { content: string }) {
  return (
    <div className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)] [&_p+p]:mt-3 [&_strong]:font-semibold [&_strong]:text-[var(--text-primary)] [&_em]:text-[var(--text-muted)] [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_code]:rounded [&_code]:bg-[var(--bg-elevated)] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-xs [&_a]:text-[var(--accent-teal)] [&_a]:underline [&_a]:underline-offset-4">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) =>
            isSafeHttpUrl(href) ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
        }}
      >
        {content}
      </Markdown>
    </div>
  );
}

export interface ProjectDetailViewProps {
  payload: ProjectDetailPayload;
}

export function ProjectDetailView({ payload }: ProjectDetailViewProps) {
  const { project, relatedProjects, previousProject, nextProject, viewCount } = payload;

  return (
    <article className="container-page space-y-12 py-12 md:py-16">
      <div className="space-y-6">
        <Link
          href={PUBLIC_ROUTES.PROJECTS}
          className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--accent-teal)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Projects</span>
        </Link>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
            <span className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-semibold uppercase text-[var(--accent-teal)]">
              {project.type}
            </span>
            {project.company && <span>{project.company}</span>}
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              {project.startDate}
              {project.endDate ? ` – ${project.endDate}` : ' – Present'}
            </span>
            {project.teamSize && (
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                {project.teamSize}
              </span>
            )}
            {viewCount > 0 && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                {viewCount} views
              </span>
            )}
          </div>

          <h1 className="max-w-4xl text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-5xl">
            {project.title}
          </h1>
          <p className="max-w-3xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
            {project.tagline}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {project.projectUrl && (
              <a
                href={project.projectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] accent-gradient-bg px-5 text-sm font-semibold text-[var(--text-on-accent)]"
              >
                <span>Visit Live Project</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            )}
            {project.repoUrl && (
              <a
                href={project.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--border-accent)]"
              >
                <Github className="h-4 w-4" aria-hidden="true" />
                <span>Source Code</span>
              </a>
            )}
          </div>
        </div>
      </div>

      {project.cover?.url && (
        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          <Image
            src={project.cover.url}
            alt={project.title}
            fill
            priority
            sizes="(max-width: 1200px) 100vw, 1200px"
            referrerPolicy="no-referrer"
            className="object-cover"
          />
        </div>
      )}

      {project.metrics.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {project.metrics.map((metric) => (
            <div
              key={`${metric.label}-${metric.value}`}
              className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
            >
              <p className="text-2xl font-bold text-[var(--accent-teal)] tabular-nums">
                {metric.value}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{metric.label}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-10 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-8">
          {project.overview && (
            <section className="space-y-3">
              <h2 className="text-xl font-bold text-[var(--text-primary)]">Overview</h2>
              <MarkdownProse content={project.overview} />
            </section>
          )}

          {project.problemStatement && (
            <section className="space-y-3">
              <h2 className="text-xl font-bold text-[var(--text-primary)]">Problem Statement</h2>
              <MarkdownProse content={project.problemStatement} />
            </section>
          )}

          {project.architecture?.summary && (
            <section className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--text-primary)]">
                <Layers className="h-4 w-4 text-[var(--accent-teal)]" aria-hidden="true" />
                <span>System Architecture</span>
              </h2>
              <MarkdownProse content={project.architecture.summary} />
            </section>
          )}

          {project.keyFeatures.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xl font-bold text-[var(--text-primary)]">Key Features</h2>
              <ul className="space-y-2 text-sm text-[var(--text-secondary)]">
                {project.keyFeatures.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-teal)]" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {project.challenges.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xl font-bold text-[var(--text-primary)]">
                Engineering Challenges &amp; Solutions
              </h2>
              <div className="space-y-4">
                {project.challenges.map((item) => (
                  <div
                    key={item.challenge}
                    className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2"
                  >
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      Challenge: {item.challenge}
                    </p>
                    <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                      Solution: {item.solution}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-6 lg:col-span-4">
          {project.myRole && (
            <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Role
              </h3>
              <p className="text-sm font-medium text-[var(--text-primary)]">{project.myRole}</p>
            </div>
          )}

          {project.techStack.length > 0 && (
            <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Technology Stack
              </h3>
              <div className="flex flex-wrap gap-2">
                {project.techStack.map((tech) => (
                  <span
                    key={`${tech.category}-${tech.name}`}
                    className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
                  >
                    {tech.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {project.learnings.length > 0 && (
            <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Key Takeaways
              </h3>
              <ul className="space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {project.learnings.map((learning) => (
                  <li key={learning}>• {learning}</li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      {(previousProject || nextProject) && (
        <nav
          aria-label="Adjacent projects"
          className="grid gap-4 border-t border-[var(--border-subtle)] pt-8 sm:grid-cols-2"
        >
          {previousProject ? (
            <Link
              href={PUBLIC_ROUTES.PROJECT_DETAIL(previousProject.slug)}
              className="flex items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition-colors hover:border-[var(--border-accent)]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0 text-[var(--accent-teal)]" />
              <div className="min-w-0">
                <p className="text-[11px] text-[var(--text-muted)]">Previous Project</p>
                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {previousProject.title}
                </p>
              </div>
            </Link>
          ) : (
            <div />
          )}
          {nextProject && (
            <Link
              href={PUBLIC_ROUTES.PROJECT_DETAIL(nextProject.slug)}
              className="flex items-center justify-end gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-right transition-colors hover:border-[var(--border-accent)]"
            >
              <div className="min-w-0">
                <p className="text-[11px] text-[var(--text-muted)]">Next Project</p>
                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {nextProject.title}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent-teal)]" />
            </Link>
          )}
        </nav>
      )}

      {relatedProjects.length > 0 && (
        <section className="space-y-6 border-t border-[var(--border-subtle)] pt-10">
          <h2 className="text-xl font-bold text-[var(--text-primary)]">Related Case Studies</h2>
          <div className="grid gap-6 md:grid-cols-3">
            {relatedProjects.map((rel) => (
              <ProjectCard key={rel.id} project={rel} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
