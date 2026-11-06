'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  FileText,
  History,
  Lightbulb,
  Newspaper,
  PenTool,
  Sliders,
} from 'lucide-react';
import { API_ROUTES } from '@/constants/routes';
import { useApi } from '@/hooks/use-api';
import { useToast } from '@/components/ui';
import { http } from '@/lib/http';
import { cn } from '@/lib/utils';
import type {
  ArticleRecord,
  ContentIdeaRecord,
  LinkedinConnectionStatus,
  LinkedinPostRecord,
  SchedulerSettingsRecord,
  TargetRecord,
  UpcomingCelebrationRecord,
} from '@/types/linkedin';
import type { NewsIdeaRecord } from '@/types/news';
import { ArticlesBridgePanel } from './articles-bridge-panel';
import { BulkScheduleModal } from './bulk-schedule-modal';
import { ConnectionBanner } from './connection-banner';
import { ContentCalendar } from './content-calendar';
import { IdeasFeedPanel } from './ideas-feed-panel';
import { LinkedinSubnav } from './linkedin-subnav';
import { NewsFeedTab } from './news-feed-tab';
import { PostGeneratorEditor, type ComposerSeed } from './post-generator-editor';
import { PostHistoryList } from './post-history-list';
import { SchedulerSettingsPanel } from './scheduler-settings-panel';

type StudioTab =
  | 'news'
  | 'ideas'
  | 'composer'
  | 'calendar'
  | 'history'
  | 'articles'
  | 'settings';

const STUDIO_TABS: Array<{ id: StudioTab; label: string; icon: typeof Lightbulb }> = [
  { id: 'news', label: 'News', icon: Newspaper },
  { id: 'ideas', label: 'Post Ideas', icon: Lightbulb },
  { id: 'composer', label: 'AI Composer', icon: PenTool },
  { id: 'calendar', label: 'Content Calendar', icon: Calendar },
  { id: 'history', label: 'History & Queue', icon: History },
  { id: 'articles', label: 'Articles Bridge', icon: FileText },
  { id: 'settings', label: 'Scheduler Settings', icon: Sliders },
];

export function LinkedinStudioWorkspace() {
  const toast = useToast();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<StudioTab>('news');
  const [composerSeed, setComposerSeed] = useState<ComposerSeed | null>(null);
  const [isRefreshingIdeas, setIsRefreshingIdeas] = useState(false);
  const [bulkPostIds, setBulkPostIds] = useState<string[]>([]);
  const [manualDeleteUrl, setManualDeleteUrl] = useState<string | null>(null);

  const statusApi = useApi<LinkedinConnectionStatus>(API_ROUTES.ADMIN_LINKEDIN_STATUS);
  const settingsApi = useApi<SchedulerSettingsRecord>(API_ROUTES.ADMIN_LINKEDIN_SETTINGS);
  const ideasApi = useApi<{
    ideas: ContentIdeaRecord[];
    counts: Record<string, number>;
    celebrations: UpcomingCelebrationRecord[];
  }>(API_ROUTES.ADMIN_LINKEDIN_IDEAS);
  const postsApi = useApi<{ items: LinkedinPostRecord[] }>(API_ROUTES.ADMIN_LINKEDIN_POSTS);
  const articlesApi = useApi<{ items: ArticleRecord[] }>(API_ROUTES.ADMIN_LINKEDIN_ARTICLES);
  const targetsApi = useApi<{ items: TargetRecord[] }>(API_ROUTES.ADMIN_TARGETS);

  const posts = useMemo(() => postsApi.data?.items ?? [], [postsApi.data?.items]);
  const targets = useMemo(() => targetsApi.data?.items ?? [], [targetsApi.data?.items]);
  const articles = articlesApi.data?.items ?? [];
  const reviewCount = useMemo(
    () => posts.filter((p) => p.status === 'auto_draft').length,
    [posts],
  );

  // Deep-link support from /admin/targets or /admin/linkedin/review (?editPostId=...)
  const targetIdParam = searchParams.get('targetId');
  const ideaIdParam = searchParams.get('ideaId');
  const editPostIdParam = searchParams.get('editPostId');
  const tabParam = searchParams.get('tab') as StudioTab | null;

  useEffect(() => {
    if (tabParam && STUDIO_TABS.some((t) => t.id === tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  useEffect(() => {
    if (editPostIdParam) {
      const matchedPost = posts.find((p) => p.id === editPostIdParam);
      if (matchedPost) {
        setComposerSeed({
          postId: matchedPost.id,
          title: matchedPost.title,
          customTopic: matchedPost.title,
          body: matchedPost.body,
          hashtags: matchedPost.hashtags,
          linkUrl: matchedPost.linkUrl,
          linkTitle: matchedPost.linkTitle,
          linkDescription: matchedPost.linkDescription,
          mediaUrl: matchedPost.mediaUrl,
          mediaAlt: matchedPost.mediaAlt,
          postType: matchedPost.postType,
          status: matchedPost.status,
          articleId: matchedPost.articleId,
          scheduledDate: matchedPost.scheduledDate,
          preferredTime: matchedPost.preferredTime,
          scheduledFor: matchedPost.scheduledFor,
          autopilot: matchedPost.autopilot,
          verifiedSources: matchedPost.verifiedSources,
          approved: matchedPost.approved,
          suggestedMentions: matchedPost.suggestedMentions,
        });
        setActiveTab('composer');
        return;
      }
    }

    if (!targetIdParam && !ideaIdParam) return;
    const matchedIdea = ideaIdParam
      ? ideasApi.data?.ideas.find((i) => i.id === ideaIdParam)
      : undefined;
    const matchedTarget = targetIdParam
      ? targets.find((t) => t.id === targetIdParam)
      : undefined;
    if (matchedIdea || matchedTarget) {
      setComposerSeed({
        idea: matchedIdea,
        target: matchedTarget,
      });
      setActiveTab('composer');
    }
  }, [editPostIdParam, ideaIdParam, targetIdParam, ideasApi.data?.ideas, posts, targets]);

  const handleRefreshSources = async () => {
    setIsRefreshingIdeas(true);
    try {
      const res = await http.post<{ inserted: number; total: number }>(
        API_ROUTES.ADMIN_LINKEDIN_IDEAS,
      );
      toast.success(
        `Synced ${res.data.total} deduplicated ideas (${res.data.inserted} new) across all sources`,
      );
      await ideasApi.mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to refresh content sources');
    } finally {
      setIsRefreshingIdeas(false);
    }
  };

  const handleSelectIdea = (idea: ContentIdeaRecord) => {
    setComposerSeed({ idea });
    setActiveTab('composer');
  };

  const handleCreatePostFromNews = (newsItem: NewsIdeaRecord) => {
    setComposerSeed({ newsItem });
    setActiveTab('composer');
  };

  const handleDraftCelebration = (day: UpcomingCelebrationRecord) => {
    setComposerSeed({
      title: `${day.title} — ${day.date}`,
      customTopic: `${day.title} (${day.date}): ${day.summary}`,
      postType: 'celebration',
      scheduledDate: day.date,
    });
    setActiveTab('composer');
  };

  const handleEditPost = (post: LinkedinPostRecord) => {
    setComposerSeed({
      postId: post.id,
      title: post.title,
      customTopic: post.title,
      body: post.body,
      hashtags: post.hashtags,
      linkUrl: post.linkUrl,
      linkTitle: post.linkTitle,
      linkDescription: post.linkDescription,
      mediaUrl: post.mediaUrl,
      mediaAlt: post.mediaAlt,
      postType: post.postType,
      status: post.status,
      articleId: post.articleId,
      scheduledDate: post.scheduledDate,
      preferredTime: post.preferredTime,
      scheduledFor: post.scheduledFor,
      autopilot: post.autopilot,
      verifiedSources: post.verifiedSources,
      approved: post.approved,
      suggestedMentions: post.suggestedMentions,
    });
    setActiveTab('composer');
  };

  const handleCreatePostForArticle = (article: ArticleRecord) => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://abhishekgarg.dev';
    const articleUrl = `${origin}/articles/${article.slug}`;
    setComposerSeed({
      articleId: article.id,
      title: `Article Share: ${article.title}`,
      customTopic: `Summarize key engineering takeaways from my article "${article.title}": ${article.excerpt}`,
      linkUrl: articleUrl.startsWith('https://') ? articleUrl : '',
      linkTitle: article.title,
      linkDescription: article.excerpt,
      postType: 'article-share',
      hashtags: article.tags.slice(0, 4).map((t) => `#${t.replace(/[^a-zA-Z0-9]/g, '')}`),
    });
    setActiveTab('composer');
  };

  const handleReschedule = async (postId: string, newDateKey: string) => {
    const prevData = postsApi.data;
    const optimistic: LinkedinPostRecord[] = posts.map((p) =>
      p.id === postId
        ? {
            ...p,
            scheduledDate: newDateKey,
            status: (p.status === 'posted' ? 'posted' : 'scheduled') as LinkedinPostRecord['status'],
          }
        : p,
    );
    await postsApi.mutate({ items: optimistic }, false);
    try {
      await http.post(API_ROUTES.ADMIN_LINKEDIN_POST_RESCHEDULE(postId), {
        scheduledDate: newDateKey,
      });
      toast.success(`Rescheduled to ${newDateKey}`);
      await postsApi.mutate();
    } catch (err) {
      await postsApi.mutate(prevData, false);
      toast.error(err instanceof Error ? err.message : 'Reschedule failed');
    }
  };

  const handleToggleApprove = async (post: LinkedinPostRecord) => {
    const nextApproved = !post.approved;
    const prevData = postsApi.data;
    await postsApi.mutate(
      {
        items: posts.map((p) =>
          p.id === post.id
            ? {
                ...p,
                approved: nextApproved,
                status: nextApproved && p.status === 'draft' ? 'approved' : p.status,
              }
            : p,
        ),
      },
      false,
    );
    try {
      await http.patch(API_ROUTES.ADMIN_LINKEDIN_POST_ITEM(post.id), {
        approved: nextApproved,
        ...(nextApproved && post.status === 'draft' ? { status: 'approved' } : {}),
      });
      toast.success(nextApproved ? 'Post approved' : 'Approval removed');
      await postsApi.mutate();
    } catch (err) {
      await postsApi.mutate(prevData, false);
      toast.error(err instanceof Error ? err.message : 'Failed to update approval');
    }
  };

  const handleDuplicate = async (postId: string) => {
    try {
      const res = await http.post<LinkedinPostRecord>(
        API_ROUTES.ADMIN_LINKEDIN_POST_DUPLICATE(postId),
      );
      toast.success('Duplicated post as draft — loaded in composer');
      await postsApi.mutate();
      handleEditPost(res.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to duplicate post');
    }
  };

  const handleDelete = async (postId: string) => {
    try {
      await http.delete(API_ROUTES.ADMIN_LINKEDIN_POST_ITEM(postId));
      toast.info('Post deleted');
      await postsApi.mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete post');
    }
  };

  const handlePublishNow = async (postId: string) => {
    try {
      await http.post<LinkedinPostRecord>(API_ROUTES.ADMIN_LINKEDIN_POST_POST_NOW(postId));
      toast.success('Published to LinkedIn!');
      await postsApi.mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'LinkedIn publish failed');
      await postsApi.mutate();
    }
  };

  const handleUndoLastPosted = async (postId: string) => {
    setManualDeleteUrl(null);
    try {
      const res = await http.post<{
        deletedOnLinkedin: boolean;
        manualDeleteUrl: string | null;
        reason?: string;
      }>(API_ROUTES.ADMIN_LINKEDIN_POST_UNDO(postId));
      if (res.data.deletedOnLinkedin) {
        toast.success('Post deleted from LinkedIn and restored to drafts');
      } else {
        setManualDeleteUrl(res.data.manualDeleteUrl);
        toast.info(
          res.data.reason ||
            'LinkedIn API scopes require manual deletion. Use the direct link shown above.',
        );
      }
      await postsApi.mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Undo request failed');
    }
  };

  const handleSaveMetrics = async (
    postId: string,
    metrics: { impressions: number; reactions: number; comments: number; reposts: number },
  ) => {
    try {
      await http.patch(API_ROUTES.ADMIN_LINKEDIN_POST_ITEM(postId), {
        impressions: metrics.impressions,
        reactions: metrics.reactions,
        comments: metrics.comments,
        results: metrics,
      });
      toast.success('Engagement stats saved');
      await postsApi.mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save stats');
    }
  };

  return (
    <div className="space-y-5">
      <LinkedinSubnav reviewCountOverride={reviewCount} />

      <ConnectionBanner
        status={statusApi.data}
        isLoading={statusApi.isLoading}
        onRefresh={() => {
          void statusApi.mutate();
        }}
      />

      {manualDeleteUrl && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <span>
            LinkedIn API deletion was not permitted by current token scopes. Delete the post
            directly on LinkedIn:
          </span>
          <a
            href={manualDeleteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--accent-teal)] underline"
          >
            Open Post on LinkedIn
          </a>
        </div>
      )}

      {/* Primary Studio Tabs */}
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="tablist"
        aria-label="LinkedIn Studio sections"
      >
        {STUDIO_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer',
                active
                  ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-teal)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'news' && <NewsFeedTab onCreatePostFromNews={handleCreatePostFromNews} />}

      {activeTab === 'ideas' && (
        <IdeasFeedPanel
          ideas={ideasApi.data?.ideas ?? []}
          counts={ideasApi.data?.counts ?? {}}
          celebrations={ideasApi.data?.celebrations ?? []}
          isLoading={ideasApi.isLoading}
          error={ideasApi.error}
          isRefreshing={isRefreshingIdeas}
          onRefreshSources={handleRefreshSources}
          onRetry={() => {
            void ideasApi.mutate();
          }}
          onSelectIdea={handleSelectIdea}
          onDraftCelebration={handleDraftCelebration}
        />
      )}

      {activeTab === 'composer' && (
        <PostGeneratorEditor
          seed={composerSeed}
          targets={targets}
          existingPosts={posts}
          settings={settingsApi.data}
          connected={Boolean(statusApi.data?.connected)}
          memberName={statusApi.data?.memberName}
          onSaved={() => {
            void postsApi.mutate();
            void ideasApi.mutate();
          }}
        />
      )}

      {activeTab === 'calendar' && (
        <ContentCalendar
          posts={posts}
          timezone={settingsApi.data?.timezone}
          quietDates={settingsApi.data?.quietDates}
          onReschedule={handleReschedule}
          onSelectPost={handleEditPost}
        />
      )}

      {activeTab === 'history' && (
        <PostHistoryList
          posts={posts}
          connected={Boolean(statusApi.data?.connected)}
          onEdit={handleEditPost}
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
          onPublishNow={handlePublishNow}
          onToggleApprove={handleToggleApprove}
          onUndoLastPosted={handleUndoLastPosted}
          onOpenBulkSchedule={(ids) => setBulkPostIds(ids)}
          onSaveMetrics={handleSaveMetrics}
        />
      )}

      {activeTab === 'articles' && (
        <ArticlesBridgePanel
          articles={articles}
          onRefresh={() => {
            void articlesApi.mutate();
            void ideasApi.mutate();
          }}
          onCreatePostForArticle={handleCreatePostForArticle}
        />
      )}

      {activeTab === 'settings' && (
        <SchedulerSettingsPanel
          onUpdated={(next) => {
            void settingsApi.mutate(next, false);
          }}
        />
      )}

      <BulkScheduleModal
        open={bulkPostIds.length > 0}
        onClose={() => setBulkPostIds([])}
        selectedPostIds={bulkPostIds}
        timezone={settingsApi.data?.timezone || 'Asia/Kolkata'}
        onCompleted={() => {
          void postsApi.mutate();
        }}
      />
    </div>
  );
}
