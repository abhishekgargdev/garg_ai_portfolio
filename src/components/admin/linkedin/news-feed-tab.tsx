'use client';

import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Newspaper,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  NEWS_CATEGORIES,
  NEWS_CATEGORY_DEFINITIONS,
  type NewsCategory,
} from '@/constants/news';
import { API_ROUTES } from '@/constants/routes';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Select,
  useToast,
} from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { http } from '@/lib/http';
import { cn } from '@/lib/utils';
import type {
  NewsEngineSettings,
  NewsFeedResponseData,
  NewsIdeaRecord,
  NewsRefreshSummary,
} from '@/types/news';
import { NewsFeedSkeleton } from './linkedin-skeleton';
import { NewsCard } from './news-card';
import { NewsSettingsDrawer } from './news-settings-drawer';

export interface NewsFeedTabProps {
  onCreatePostFromNews: (item: NewsIdeaRecord) => void;
}

type CategoryFilter = 'all' | 'saved' | NewsCategory;

export function NewsFeedTab({ onCreatePostFromNews }: NewsFeedTabProps) {
  const toast = useToast();
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [search, setSearch] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [refreshCategory, setRefreshCategory] = useState<'all' | NewsCategory>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [domainToBlock, setDomainToBlock] = useState<NewsIdeaRecord | null>(null);
  const [isBlockingDomain, setIsBlockingDomain] = useState(false);

  const queryUrl = useMemo(() => {
    const params = new URLSearchParams();
    params.set('category', categoryFilter);
    if (search.trim()) params.set('search', search.trim());
    if (verifiedOnly) params.set('verifiedOnly', 'true');
    return `${API_ROUTES.ADMIN_LINKEDIN_NEWS}?${params.toString()}`;
  }, [categoryFilter, search, verifiedOnly]);

  const newsApi = useApi<NewsFeedResponseData>(queryUrl);
  const feed = newsApi.data;
  const items = feed?.items ?? [];
  const counts = feed?.counts ?? {};
  const budget = feed?.budget;

  const budgetPercent =
    budget && budget.limit > 0
      ? Math.min(100, Math.round((budget.remaining / budget.limit) * 100))
      : 0;

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      const payload =
        refreshCategory === 'all'
          ? { force: true }
          : { categories: [refreshCategory], force: true };
      const res = await http.post<NewsRefreshSummary>(
        API_ROUTES.ADMIN_LINKEDIN_NEWS_REFRESH,
        payload,
      );
      toast.success(
        `Refreshed ${res.data.refreshedCategories.length} categor${res.data.refreshedCategories.length === 1 ? 'y' : 'ies'} · ${res.data.totalProcessed} verified/scored stories (${res.data.inserted} new)`,
      );
      await newsApi.mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to refresh news feed');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSaveSettings = async (next: NewsEngineSettings) => {
    setIsSavingSettings(true);
    try {
      await http.patch<{ settings: NewsEngineSettings }>(API_ROUTES.ADMIN_LINKEDIN_NEWS, next);
      toast.success('AI News Engine settings saved');
      setSettingsOpen(false);
      await newsApi.mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save news settings');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleOptimisticPatch = async (
    item: NewsIdeaRecord,
    patch: { saved?: boolean; dismissed?: boolean; verified?: boolean },
    successMessage: string,
  ) => {
    const prev = newsApi.data;
    setBusyItemId(item.id);
    if (prev) {
      const nextItems = patch.dismissed
        ? prev.items.filter((i) => i.id !== item.id)
        : prev.items.map((i) => (i.id === item.id ? { ...i, ...patch } : i));
      await newsApi.mutate({ ...prev, items: nextItems }, false);
    }
    try {
      await http.patch(API_ROUTES.ADMIN_LINKEDIN_NEWS_ITEM(item.id), patch);
      toast.success(successMessage);
      await newsApi.mutate();
    } catch (err) {
      if (prev) await newsApi.mutate(prev, false);
      toast.error(err instanceof Error ? err.message : 'Unable to update news item');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleConfirmBlockDomain = async () => {
    if (!domainToBlock) return;
    setIsBlockingDomain(true);
    try {
      await http.patch(API_ROUTES.ADMIN_LINKEDIN_NEWS_ITEM(domainToBlock.id), {
        blockDomain: true,
        dismissed: true,
      });
      toast.success(`Blocked ${domainToBlock.domain} and dismissed its stories`);
      setDomainToBlock(null);
      await newsApi.mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to block domain');
    } finally {
      setIsBlockingDomain(false);
    }
  };

  if (newsApi.isLoading && !feed) {
    return <NewsFeedSkeleton />;
  }

  if (newsApi.error && !feed) {
    return (
      <ErrorState
        title="Unable to load AI News Engine"
        message={newsApi.error.message}
        onRetry={() => {
          void newsApi.mutate();
        }}
      />
    );
  }

  const providerEntries = Object.entries(feed?.providersByCategory ?? {}) as Array<
    [NewsCategory, string]
  >;

  return (
    <div className="space-y-4">
      {/* Header Status, Budget Meter & Refresh Controls */}
      <section className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                AI News Engine
              </h2>
              <Badge variant={feed?.effectiveMode === 'ai-grounded' ? 'accent' : 'warning'}>
                {feed?.effectiveMode === 'ai-grounded'
                  ? 'Grounded Search + RSS Fallback'
                  : 'RSS-Only Mode'}
              </Badge>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Zero paid news APIs · Every story requires a live source URL ·{' '}
              {feed?.lastFetchedAt
                ? `Last fetched ${new Date(feed.lastFetchedAt).toLocaleString()}`
                : 'Not refreshed yet'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-44">
              <Select
                aria-label="Category to refresh"
                value={refreshCategory}
                onChange={(e) => setRefreshCategory(e.target.value as 'all' | NewsCategory)}
              >
                <option value="all">All Enabled Categories</option>
                {NEWS_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {NEWS_CATEGORY_DEFINITIONS[cat].shortLabel}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              variant="primary"
              size="sm"
              isLoading={isRefreshing}
              onClick={handleRefresh}
              leftIcon={<RefreshCw className="h-4 w-4" />}
            >
              Refresh news
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSettingsOpen(true)}
              leftIcon={<Settings2 className="h-4 w-4" />}
            >
              Settings
            </Button>
          </div>
        </div>

        {/* RSS-only mode notice */}
        {feed?.effectiveMode === 'rss-only' && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-semibold">Running in RSS-only mode</p>
              <p className="mt-0.5 text-amber-200/80">
                {feed.rssOnlyReason ??
                  'Stories are fetched from Google News RSS, Hacker News, dev.to, and configured RSS feeds without consuming grounded search quota.'}
              </p>
            </div>
          </div>
        )}

        {/* Quota Meter & Provider Breakdown */}
        <div className="grid gap-3 border-t border-[var(--border-subtle)] pt-3.5 md:grid-cols-12">
          <div className="space-y-1.5 md:col-span-5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
                Daily Grounded Budget ({budget?.dateIst ?? 'IST'})
              </span>
              <span className="font-semibold text-[var(--text-primary)]">
                {budget ? `${budget.remaining} of ${budget.limit} left` : '—'}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-300',
                  budget?.exhausted ? 'bg-amber-500' : 'bg-accent-gradient',
                )}
                style={{ width: `${budgetPercent}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 md:col-span-7 md:justify-end">
            {providerEntries.length > 0 ? (
              providerEntries.map(([cat, provider]) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] text-[var(--text-muted)]"
                >
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {NEWS_CATEGORY_DEFINITIONS[cat]?.shortLabel ?? cat}:
                  </span>
                  <span>{provider}</span>
                </span>
              ))
            ) : (
              <span className="text-[11px] text-[var(--text-muted)]">
                Click &ldquo;Refresh news&rdquo; to populate live provider stats per category.
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Filter Bar: Category Chips + Search + Verified Toggle */}
      <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="News categories">
          <button
            type="button"
            role="tab"
            aria-selected={categoryFilter === 'all'}
            onClick={() => setCategoryFilter('all')}
            className={cn(
              'inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-md)] border px-3 text-xs font-medium transition-colors cursor-pointer',
              categoryFilter === 'all'
                ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <span>All</span>
            <span className="text-[11px] opacity-75">({counts.all ?? 0})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={categoryFilter === 'saved'}
            onClick={() => setCategoryFilter('saved')}
            className={cn(
              'inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-md)] border px-3 text-xs font-medium transition-colors cursor-pointer',
              categoryFilter === 'saved'
                ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>Saved</span>
            <span className="text-[11px] opacity-75">({counts.saved ?? 0})</span>
          </button>

          {NEWS_CATEGORIES.map((cat) => {
            const def = NEWS_CATEGORY_DEFINITIONS[cat];
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategoryFilter(cat)}
                className={cn(
                  'inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-md)] border px-3 text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <span>{def.shortLabel}</span>
                <span className="text-[11px] opacity-75">({counts[cat] ?? 0})</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search headlines, domains, angles..."
              className="pl-9"
              aria-label="Search news stories"
            />
          </div>

          <button
            type="button"
            onClick={() => setVerifiedOnly((v) => !v)}
            className={cn(
              'inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border px-3.5 text-xs font-medium transition-colors cursor-pointer',
              verifiedOnly
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Verified sources only</span>
          </button>
        </div>
      </div>

      {/* Cards Grid or Empty State */}
      {items.length === 0 ? (
        <EmptyState
          icon={<Newspaper className="h-7 w-7" />}
          title="No sourced news stories match your filters"
          description="Try clearing search/filters or trigger a fresh multi-layer news sync across your enabled categories."
          action={
            <Button
              variant="primary"
              size="sm"
              isLoading={isRefreshing}
              onClick={handleRefresh}
              leftIcon={<RefreshCw className="h-4 w-4" />}
            >
              Refresh news now
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((item) => (
            <NewsCard
              key={item.id}
              item={item}
              isBusy={busyItemId === item.id}
              onCreatePost={onCreatePostFromNews}
              onToggleSave={(target) =>
                handleOptimisticPatch(
                  target,
                  { saved: !target.saved },
                  target.saved ? 'Removed from saved stories' : 'Saved story for later',
                )
              }
              onDismiss={(target) =>
                handleOptimisticPatch(target, { dismissed: true }, 'Story dismissed')
              }
              onVerifyManual={(target) =>
                handleOptimisticPatch(
                  target,
                  { verified: true },
                  'Source verified — eligible for scheduling',
                )
              }
              onRequestBlockDomain={setDomainToBlock}
            />
          ))}
        </div>
      )}

      {/* Settings Drawer */}
      {feed?.settings && (
        <NewsSettingsDrawer
          open={settingsOpen}
          settings={feed.settings}
          isSaving={isSavingSettings}
          onClose={() => setSettingsOpen(false)}
          onSave={handleSaveSettings}
        />
      )}

      {/* Block Domain Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(domainToBlock)}
        onClose={() => setDomainToBlock(null)}
        onConfirm={handleConfirmBlockDomain}
        isLoading={isBlockingDomain}
        title={`Block ${domainToBlock?.domain ?? 'this domain'}?`}
        description="Stories from this domain will be dismissed immediately and automatically rejected in all future grounded and RSS refreshes. You can unblock it anytime in News Settings."
        confirmLabel="Block domain"
        variant="danger"
      />
    </div>
  );
}
