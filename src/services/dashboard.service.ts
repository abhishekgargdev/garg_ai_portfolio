import { AI_PROVIDERS, type AiProviderName } from '@/constants/ai';
import { CACHE_KEYS } from '@/constants/cache';
import { RESUME_STALE_DAYS, type AnalyticsRange } from '@/constants/dashboard';
import { ERROR_CODES } from '@/constants/errors';
import { ADMIN_ROUTES } from '@/constants/routes';
import { getEnv } from '@/config/env';
import { getProviderKeys } from '@/lib/ai/keyPool';
import { AppError } from '@/lib/errors';
import { isMailerConfigured, sendMail } from '@/lib/mailer';
import { getRedis } from '@/lib/redis';
import {
  dashboardRepository,
  type ContentAuditSnapshot,
} from '@/repositories/dashboard.repository';
import { notificationRepository } from '@/repositories/notification.repository';
import { queryRepository } from '@/repositories/query.repository';
import type {
  NotificationMarkReadInput,
  QuickReplyInput,
} from '@/lib/validators/dashboard';
import type {
  AiKeyHealthState,
  AiProviderHealthSummary,
  ContentChecklistItem,
  DashboardAnalyticsData,
  DashboardSummaryData,
  NotificationsResponseData,
  SparklinePoint,
} from '@/types/dashboard';

const PROVIDER_LABELS: Record<AiProviderName, string> = {
  gemini: 'Google Gemini',
  nvidia: 'NVIDIA NIM',
  grok: 'xAI Grok',
};

/**
 * Computes percentage change between current and previous periods safely.
 */
export function calculateDeltaPercent(current: number, previous: number): number {
  if (previous <= 0) {
    return current > 0 ? 100 : 0;
  }
  return Math.round(((current - previous) / previous) * 100);
}

/**
 * Evaluates content completeness checks for the admin checklist widget.
 */
export function buildContentChecklist(snapshot: ContentAuditSnapshot): ContentChecklistItem[] {
  const items: ContentChecklistItem[] = [];

  const hasAboutMetrics = snapshot.aboutHighlightsCount >= 3;
  items.push({
    id: 'about-metrics',
    title: hasAboutMetrics ? 'About metrics populated' : 'About missing metrics',
    detail: hasAboutMetrics
      ? `${snapshot.aboutHighlightsCount} highlight metrics configured on your About section.`
      : 'Add at least 3 quantified highlight metrics to strengthen your About story.',
    severity: hasAboutMetrics ? 'ok' : 'warning',
    completed: hasAboutMetrics,
    href: ADMIN_ROUTES.SECTION('about'),
    actionLabel: hasAboutMetrics ? 'Review' : 'Add metrics',
  });

  const hasProjectVideo = snapshot.projectsWithVideoCount > 0;
  items.push({
    id: 'project-video',
    title: hasProjectVideo ? 'Project walkthrough video active' : 'No project has a video',
    detail: hasProjectVideo
      ? `${snapshot.projectsWithVideoCount} of ${snapshot.projectsCount} projects include a demo video.`
      : 'Attach a short Loom, YouTube, or Cloudinary demo walkthrough to your flagship project.',
    severity: hasProjectVideo ? 'ok' : 'action',
    completed: hasProjectVideo,
    href: ADMIN_ROUTES.SECTION('projects'),
    actionLabel: hasProjectVideo ? 'Manage' : 'Add video',
  });

  const resumeAgeDays = snapshot.resumeUpdatedAt
    ? Math.floor((Date.now() - snapshot.resumeUpdatedAt.getTime()) / 86_400_000)
    : null;
  const resumeFresh =
    snapshot.resumeEnabled && resumeAgeDays !== null && resumeAgeDays <= RESUME_STALE_DAYS;
  items.push({
    id: 'resume-freshness',
    title: resumeFresh ? 'Resume PDF up to date' : 'Resume older than 30 days',
    detail:
      resumeAgeDays === null
        ? 'No generated resume timestamp detected yet. Generate a fresh PDF resume.'
        : resumeFresh
          ? `Last refreshed ${resumeAgeDays} day${resumeAgeDays === 1 ? '' : 's'} ago.`
          : `Last updated ${resumeAgeDays} days ago. Regenerate to reflect recent milestones.`,
    severity: resumeFresh ? 'ok' : 'warning',
    completed: resumeFresh,
    href: ADMIN_ROUTES.SECTION('profile'),
    actionLabel: resumeFresh ? 'View' : 'Regenerate',
  });

  const noPendingDrafts = snapshot.draftArticlesCount === 0;
  items.push({
    id: 'draft-articles',
    title: noPendingDrafts
      ? 'All articles published'
      : `${snapshot.draftArticlesCount} draft article${snapshot.draftArticlesCount === 1 ? '' : 's'} waiting`,
    detail: noPendingDrafts
      ? 'Every drafted article is currently live on your writing hub.'
      : 'Review unpublished article drafts and schedule them for publication.',
    severity: noPendingDrafts ? 'ok' : 'warning',
    completed: noPendingDrafts,
    href: ADMIN_ROUTES.SECTION('articles'),
    actionLabel: noPendingDrafts ? 'Browse' : 'Review drafts',
  });

  const socialsVerified = !snapshot.hasTodoSocials;
  items.push({
    id: 'verify-socials',
    title: socialsVerified ? 'Social & profile links verified' : 'Profile social links need verification',
    detail: socialsVerified
      ? 'All public GitHub, LinkedIn, and contact URLs are verified.'
      : 'Replace remaining TODO-VERIFY social links in your Profile settings.',
    severity: socialsVerified ? 'ok' : 'action',
    completed: socialsVerified,
    href: ADMIN_ROUTES.SECTION('profile'),
    actionLabel: socialsVerified ? 'View' : 'Verify links',
  });

  return items;
}

/**
 * Resolves live Redis key health (healthy / cooling_down / degraded / unconfigured) per AI provider.
 */
async function resolveAiProviderHealth(
  connected: boolean,
): Promise<AiProviderHealthSummary[]> {
  const [usageMap, redis] = await Promise.all([
    dashboardRepository.getAiUsageToday(connected),
    Promise.resolve(getRedis()),
  ]);

  const summaries: AiProviderHealthSummary[] = [];

  for (const provider of AI_PROVIDERS) {
    const keys = getProviderKeys(provider);
    let coolingDownKeys = 0;
    let deadKeys = 0;

    if (keys.length > 0) {
      const checks = await Promise.all(
        keys.map(async (_key, idx) => {
          const [cooldown, dead] = await Promise.all([
            redis.get<string>(CACHE_KEYS.aiKeyCooldown(provider, idx)),
            redis.get<string>(CACHE_KEYS.aiKeyDead(provider, idx)),
          ]);
          return { cooldown: Boolean(cooldown), dead: Boolean(dead) };
        }),
      );
      coolingDownKeys = checks.filter((c) => c.cooldown && !c.dead).length;
      deadKeys = checks.filter((c) => c.dead).length;
    }

    const healthyKeys = Math.max(0, keys.length - coolingDownKeys - deadKeys);
    let health: AiKeyHealthState = 'unconfigured';
    if (keys.length > 0) {
      if (healthyKeys > 0 && coolingDownKeys === 0 && deadKeys === 0) {
        health = 'healthy';
      } else if (coolingDownKeys > 0 && healthyKeys === 0) {
        health = 'cooling_down';
      } else if (healthyKeys > 0) {
        health = 'cooling_down';
      } else {
        health = 'degraded';
      }
    } else if (!connected) {
      // In preview without env keys, show realistic illustrative pool status alongside sample usage
      health = provider === 'gemini' ? 'healthy' : provider === 'nvidia' ? 'healthy' : 'cooling_down';
    }

    const stats = usageMap.get(provider);
    const requestsToday = stats?.requestsToday ?? 0;
    const successRatePct =
      requestsToday > 0 ? Math.round(((stats?.successCount ?? 0) / requestsToday) * 100) : 100;

    summaries.push({
      provider,
      label: PROVIDER_LABELS[provider],
      requestsToday,
      successRatePct,
      tokensToday: stats?.tokensToday ?? 0,
      avgLatencyMs: stats?.avgLatencyMs ?? 0,
      totalKeys: keys.length,
      healthyKeys,
      coolingDownKeys,
      deadKeys,
      health,
    });
  }

  return summaries;
}

export const dashboardService = {
  /**
   * Builds the complete /admin overview payload: KPIs with sparklines, section publish stats,
   * unread queries, LinkedIn calendar, cron job status, AI key health, completeness checklist, and learning today.
   */
  async getSummary(): Promise<DashboardSummaryData> {
    const connected = await dashboardRepository.ensureConnection();

    const [
      visits30,
      projectRanking30,
      resumeStats,
      queryStats,
      sectionPublishCounts,
      upcomingLinkedInPosts,
      cronStatus,
      aiUsageToday,
      auditSnapshot,
      learningToday,
      queryCounts,
    ] = await Promise.all([
      dashboardRepository.getVisitsOverTime('30d', connected),
      dashboardRepository.getProjectViewsRanking('30d', connected),
      dashboardRepository.getResumeDownloadStats(connected),
      dashboardRepository.getQueryStats(connected),
      dashboardRepository.getSectionPublishCounts(connected),
      dashboardRepository.getUpcomingLinkedInPosts(connected),
      dashboardRepository.getLatestCronStatus(connected),
      resolveAiProviderHealth(connected),
      dashboardRepository.getContentAuditSnapshot(connected),
      dashboardRepository.getLearningToday(connected),
      queryRepository.getCounts(),
    ]);

    const points30 = visits30.points;
    const last7 = points30.slice(-7);
    const prev7 = points30.slice(-14, -7);

    const pageViews7d = last7.reduce((sum, p) => sum + p.views, 0);
    const pageViewsPrev7d = prev7.reduce((sum, p) => sum + p.views, 0);
    const pageViews30d = points30.reduce((sum, p) => sum + p.views, 0);

    const uniqueVisitors30d = points30.reduce((sum, p) => sum + p.uniqueVisitors, 0);
    const unique7d = last7.reduce((sum, p) => sum + p.uniqueVisitors, 0);
    const uniquePrev7d = prev7.reduce((sum, p) => sum + p.uniqueVisitors, 0);

    const projectViews = projectRanking30.reduce((sum, p) => sum + p.views, 0);
    const sparkline14 = points30.slice(-14);

    const pageViewsSparkline: SparklinePoint[] = sparkline14.map((p) => ({
      label: p.label,
      value: p.views,
    }));
    const uniqueVisitorsSparkline: SparklinePoint[] = sparkline14.map((p) => ({
      label: p.label,
      value: p.uniqueVisitors,
    }));
    const projectViewsSparkline: SparklinePoint[] = sparkline14.map((p) => ({
      label: p.label,
      value: Math.round(p.views * 0.34),
    }));

    return {
      generatedAt: new Date().toISOString(),
      source: visits30.source,
      adminName: 'Abhishek',
      kpis: {
        pageViews7d,
        pageViews30d,
        pageViewsDeltaPct: calculateDeltaPercent(pageViews7d, pageViewsPrev7d),
        pageViewsSparkline,
        uniqueVisitors: uniqueVisitors30d,
        uniqueVisitorsDeltaPct: calculateDeltaPercent(unique7d, uniquePrev7d),
        uniqueVisitorsSparkline,
        projectViews,
        projectViewsDeltaPct: calculateDeltaPercent(pageViews7d, pageViewsPrev7d),
        projectViewsSparkline,
        resumeDownloads: resumeStats.total30d,
        resumeDownloadsDeltaPct: calculateDeltaPercent(
          resumeStats.total30d,
          resumeStats.prev30d,
        ),
        resumeDownloadsSparkline: resumeStats.daily,
        newQueries: queryStats.newQueries30d,
        unreadQueriesCount: queryStats.unreadCount,
        newQueriesSparkline: queryStats.daily,
        sectionPublishCounts,
      },
      queryCounts,
      unreadQueries: queryStats.latestUnread,
      upcomingLinkedInPosts,
      cronStatus,
      aiUsageToday,
      contentChecklist: buildContentChecklist(auditSnapshot),
      learningToday,
    };
  },

  /**
   * Builds detailed analytics datasets for Recharts visualizations across 7d, 30d, or 90d ranges.
   */
  async getAnalytics(range: AnalyticsRange): Promise<DashboardAnalyticsData> {
    const connected = await dashboardRepository.ensureConnection();

    const [visitsResult, topPages, deviceBreakdown, topReferrers, projectViewsRanking] =
      await Promise.all([
        dashboardRepository.getVisitsOverTime(range, connected),
        dashboardRepository.getTopPages(range, connected),
        dashboardRepository.getDeviceBreakdown(range, connected),
        dashboardRepository.getTopReferrers(range, connected),
        dashboardRepository.getProjectViewsRanking(range, connected),
      ]);

    const totalVisits = visitsResult.points.reduce((sum, p) => sum + p.views, 0);
    const totalUniqueVisitors = visitsResult.points.reduce(
      (sum, p) => sum + p.uniqueVisitors,
      0,
    );

    return {
      range,
      generatedAt: new Date().toISOString(),
      source: visitsResult.source,
      totalVisits,
      totalUniqueVisitors,
      visitsOverTime: visitsResult.points,
      topPages,
      deviceBreakdown,
      topReferrers,
      projectViewsRanking,
    };
  },

  /**
   * Lists admin notifications from the Notification collection.
   */
  async listNotifications(): Promise<NotificationsResponseData> {
    return notificationRepository.list(20);
  },

  /**
   * Marks a single notification or all notifications as read.
   */
  async markNotificationsRead(
    input: NotificationMarkReadInput,
  ): Promise<{ unreadCount: number }> {
    return notificationRepository.markRead(input);
  },

  /**
   * Sends a quick reply to an unread contact query from the dashboard widget,
   * marks it as replied, and logs a notification.
   */
  async quickReplyToQuery(
    queryId: string,
    input: QuickReplyInput,
  ): Promise<{ id: string; emailSent: boolean }> {
    const connected = await dashboardRepository.ensureConnection();
    const updated = await dashboardRepository.markQueryReplied(queryId, connected);

    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Inquiry not found or already resolved', 404);
    }

    let emailSent = false;
    if (isMailerConfigured()) {
      const env = getEnv();
      await sendMail({
        to: updated.email,
        subject: input.subject,
        template: 'generic-reply',
        data: {
          recipientName: updated.name,
          heading: input.subject,
          body: input.message,
          siteUrl: env.NEXT_PUBLIC_SITE_URL || env.APP_URL,
        },
      });
      emailSent = true;
    }

    await notificationRepository.create({
      type: 'query',
      severity: 'success',
      title: `Replied to ${updated.name}`,
      message: emailSent
        ? `Reply email dispatched to ${updated.email}.`
        : `Marked inquiry from ${updated.email} as replied (SMTP not configured).`,
      href: ADMIN_ROUTES.INBOX,
    });

    return { id: updated.id, emailSent };
  },
};
