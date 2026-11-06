'use client';

import { useState } from 'react';
import {
  Building2,
  CalendarHeart,
  Cpu,
  ExternalLink,
  Flame,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { ContentIdeaSourceType } from '@/constants/linkedin';
import { Button, EmptyState, ErrorState, Input, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { ContentIdeaRecord, UpcomingCelebrationRecord } from '@/types/linkedin';

export interface IdeasFeedPanelProps {
  ideas: ContentIdeaRecord[];
  counts: Record<string, number>;
  celebrations: UpcomingCelebrationRecord[];
  isLoading: boolean;
  error: Error | null;
  isRefreshing: boolean;
  onRefreshSources: () => void;
  onRetry: () => void;
  onSelectIdea: (idea: ContentIdeaRecord) => void;
  onDraftCelebration: (celebration: UpcomingCelebrationRecord) => void;
}

const SOURCE_TABS: Array<{
  key: 'all' | ContentIdeaSourceType;
  label: string;
  icon: typeof Newspaper;
}> = [
  { key: 'all', label: 'All Ideas', icon: Flame },
  { key: 'top-news', label: 'Top News', icon: Newspaper },
  { key: 'tech-news', label: 'Tech News', icon: Cpu },
  { key: 'celebration', label: 'Celebrations', icon: CalendarHeart },
  { key: 'target-company', label: 'Target Companies', icon: Building2 },
  { key: 'own-activity', label: 'My Activity', icon: UserCheck },
];

export function IdeasFeedPanel({
  ideas,
  counts,
  celebrations,
  isLoading,
  error,
  isRefreshing,
  onRefreshSources,
  onRetry,
  onSelectIdea,
  onDraftCelebration,
}: IdeasFeedPanelProps) {
  const [sourceFilter, setSourceFilter] = useState<'all' | ContentIdeaSourceType>('all');
  const [search, setSearch] = useState('');

  const filtered = ideas.filter((item) => {
    if (sourceFilter !== 'all' && item.sourceType !== sourceFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${item.title} ${item.summary} ${item.sourceLabel} ${item.companyName ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-accent)]/40 bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarHeart className="h-4 w-4 text-[var(--accent-teal)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Upcoming celebrations (next 14 days)
            </h2>
          </div>
          <span className="text-xs text-[var(--text-muted)]">
            Indian national days, festivals & global tech milestones
          </span>
        </div>

        {celebrations.length === 0 ? (
          <p className="mt-2.5 text-xs text-[var(--text-muted)]">
            No built-in national or tech celebration days fall within the next 14 days. Use Refresh
            Sources to check Calendarific / Nager.Date feeds.
          </p>
        ) : (
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {celebrations.map((day) => (
              <div
                key={`${day.id}-${day.date}`}
                className="flex flex-col justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      {day.title}
                    </span>
                    <span className="shrink-0 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-teal)]">
                      {day.daysAway === 0 ? 'Today' : `In ${day.daysAway}d`}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">{day.date}</p>
                  <p className="mt-1.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                    {day.summary}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onDraftCelebration(day)}
                  leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                  className="self-start"
                >
                  Draft wish post
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Idea source filter">
          {SOURCE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = sourceFilter === tab.key;
            const count = counts[tab.key] ?? 0;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSourceFilter(tab.key)}
                className={cn(
                  'inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                <span className="text-[11px] opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter ideas..."
              className="pl-8"
            />
          </div>
          <Button
            variant="secondary"
            size="sm"
            isLoading={isRefreshing}
            onClick={onRefreshSources}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh Sources
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-44 w-full rounded-[var(--radius-md)]" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load content ideas"
          message={error.message}
          onRetry={onRetry}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Newspaper className="h-5 w-5" />}
          title="No matching post ideas"
          description="Fetch fresh stories from Gemini grounded search, HN, dev.to, RSS feeds, and your target companies."
          action={
            <Button
              variant="primary"
              size="sm"
              isLoading={isRefreshing}
              onClick={onRefreshSources}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Fetch Fresh Ideas
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((idea) => (
            <article
              key={idea.id}
              className="flex flex-col justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition-colors hover:border-[var(--border-accent)]"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-[var(--radius-sm)] bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent-teal)]">
                      {idea.sourceLabel || idea.sourceType}
                    </span>
                    {idea.companyName && (
                      <span className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-2 py-0.5 text-[var(--text-secondary)]">
                        {idea.companyName}
                      </span>
                    )}
                    {idea.used && (
                      <span className="rounded-[var(--radius-sm)] bg-emerald-500/10 px-2 py-0.5 text-emerald-400">
                        Drafted
                      </span>
                    )}
                  </div>
                  <span className="text-[var(--text-muted)]">Score {idea.score}</span>
                </div>

                <h3 className="text-sm font-semibold leading-snug text-[var(--text-primary)]">
                  {idea.title}
                </h3>
                <p className="line-clamp-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {idea.summary}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                <a
                  href={idea.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--accent-teal)]"
                >
                  <span>Source</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => onSelectIdea(idea)}
                  leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                >
                  Generate 3 Variants
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
