'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { ProjectCard } from '@/components/public/projects/project-card';
import { cn } from '@/lib/utils';
import type { ProjectData } from '@/types/projects';

export interface ProjectsDirectoryClientProps {
  initialProjects: ProjectData[];
}

export function ProjectsDirectoryClient({ initialProjects }: ProjectsDirectoryClientProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | 'live' | 'personal'>('all');
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string | null>(null);

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of initialProjects) {
      for (const tag of p.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([tag]) => tag);
  }, [initialProjects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialProjects.filter((project) => {
      if (typeFilter !== 'all' && project.type !== typeFilter) return false;
      if (activeTag && !project.tags.includes(activeTag)) return false;
      if (!q) return true;
      return (
        project.title.toLowerCase().includes(q) ||
        project.tagline.toLowerCase().includes(q) ||
        project.tags.some((t) => t.toLowerCase().includes(q)) ||
        project.techStack.some((t) => t.name.toLowerCase().includes(q))
      );
    });
  }, [initialProjects, typeFilter, activeTag, query]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Project type filter">
          {(['all', 'live', 'personal'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={typeFilter === tab}
              onClick={() => setTypeFilter(tab)}
              className={cn(
                'min-h-10 rounded-[var(--radius-md)] px-3.5 text-xs font-semibold capitalize transition-colors cursor-pointer',
                typeFilter === tab
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
              )}
            >
              {tab === 'all' ? `All (${initialProjects.length})` : tab}
            </button>
          ))}
        </div>

        <div className="w-full sm:w-72">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, stack, or tag..."
            leftAdornment={<Search className="h-4 w-4" />}
          />
        </div>
      </div>

      {allTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTag(null)}
            className={cn(
              'rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
              activeTag === null
                ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            All Topics
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setActiveTag((prev) => (prev === tag ? null : tag))}
              className={cn(
                'rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                activeTag === tag
                  ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching projects"
          description="Try clearing your search query or switching project filters."
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}
    </div>
  );
}
