import mongoose from 'mongoose';
import sampleWidgetsRaw from '@/data/samples/dashboard-widgets.sample.json';
import { ADMIN_ROUTES } from '@/constants/routes';
import { ANALYTICS_RANGE_DAYS, type AnalyticsRange } from '@/constants/dashboard';
import { AI_PROVIDERS, type AiProviderName } from '@/constants/ai';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import {
  AboutModel,
  AchievementItemModel,
  AiUsageModel,
  ArticleModel,
  BeyondItemModel,
  CertificationItemModel,
  CronRunModel,
  DEFAULT_ABOUT_DATA,
  DEFAULT_PROFILE_DATA,
  DEFAULT_PROJECTS,
  EducationItemModel,
  ExperienceItemModel,
  JourneyItemModel,
  LearningLogModel,
  LinkedInPostModel,
  PageViewModel,
  ProfileModel,
  ProjectModel,
  QueryModel,
  ResumeDownloadModel,
  SkillCategoryModel,
  TestimonialItemModel,
  type CronRunDocument,
  type LearningLogDocument,
  type LinkedInPostDocument,
  type QueryDocument,
} from '@/models';
import { DEFAULT_ARTICLES } from '@/models/article.model';
import type {
  CronStatusSummary,
  DeviceBreakdownMetric,
  LearningTodaySummary,
  ProjectViewsRankingItem,
  ReferrerMetric,
  SectionPublishCount,
  TopPageMetric,
  UnreadQuerySummary,
  UpcomingLinkedInPost,
  VisitsOverTimePoint,
} from '@/types/dashboard';

interface SampleWidgetsBundle {
  unreadQueries: UnreadQuerySummary[];
  upcomingLinkedInPosts: UpcomingLinkedInPost[];
  cronStatus: CronStatusSummary;
  learningToday: Omit<LearningTodaySummary, 'completedCount' | 'totalCount'>;
}

const sampleWidgets = sampleWidgetsRaw as SampleWidgetsBundle;
// Mutable copy for in-memory quick-reply state when MONGODB_URI is unset in preview
let inMemoryUnreadQueries: UnreadQuerySummary[] = sampleWidgets.unreadQueries.map((q) => ({
  ...q,
}));

export interface AiTodayAggregate {
  provider: AiProviderName;
  requestsToday: number;
  successCount: number;
  tokensToday: number;
  avgLatencyMs: number;
}

export interface ContentAuditSnapshot {
  aboutHighlightsCount: number;
  projectsCount: number;
  projectsWithVideoCount: number;
  draftArticlesCount: number;
  resumeUpdatedAt: Date | null;
  resumeEnabled: boolean;
  hasTodoSocials: boolean;
  publishedProjectsCount: number;
}

function startOfDayUtc(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function toDateKeyUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function formatPageLabel(path: string): string {
  if (path === '/') return 'Home';
  if (path === '/projects') return 'Projects';
  if (path === '/articles') return 'Articles';
  if (path === '/contact') return 'Contact';
  if (path.startsWith('/projects/')) return `Project · ${path.replace('/projects/', '')}`;
  if (path.startsWith('/articles/')) return `Article · ${path.replace('/articles/', '')}`;
  return path;
}

/**
 * Deterministic realistic sample time-series used only when MONGODB_URI is not configured yet.
 */
function buildSampleVisitsSeries(range: AnalyticsRange): VisitsOverTimePoint[] {
  const days = ANALYTICS_RANGE_DAYS[range];
  const today = startOfDayUtc(new Date());
  const points: VisitsOverTimePoint[] = [];

  for (let i = days - 1; i >= 0; i -= 1) {
    const dt = new Date(today.getTime() - i * 86_400_000);
    const dateKey = toDateKeyUtc(dt);
    const dayIndex = days - i;
    const wave = Math.sin(dayIndex * 0.55) * 26 + Math.cos(dayIndex * 0.27) * 14;
    const weekendDip = dt.getUTCDay() === 0 || dt.getUTCDay() === 6 ? -18 : 12;
    const trend = Math.round((dayIndex / days) * 28);
    const views = Math.max(42, Math.round(118 + wave + weekendDip + trend));
    const uniqueVisitors = Math.max(28, Math.round(views * 0.67));

    points.push({
      date: dateKey,
      label: formatShortDate(dateKey),
      views,
      uniqueVisitors,
    });
  }

  return points;
}

export const dashboardRepository = {
  /**
   * Checks whether live MongoDB collections are reachable for dashboard aggregations.
   */
  async ensureConnection(): Promise<boolean> {
    if (!isDatabaseConfigured()) return false;
    try {
      await connectDB();
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Returns daily page views & estimated unique visitors for the selected window.
   */
  async getVisitsOverTime(
    range: AnalyticsRange,
    connected: boolean,
  ): Promise<{ source: 'database' | 'sample'; points: VisitsOverTimePoint[] }> {
    const days = ANALYTICS_RANGE_DAYS[range];
    const today = startOfDayUtc(new Date());
    const since = new Date(today.getTime() - (days - 1) * 86_400_000);

    if (!connected) {
      return { source: 'sample', points: buildSampleVisitsSeries(range) };
    }

    const rows = await PageViewModel.aggregate<{
      _id: string;
      views: number;
      uniqueBuckets: number;
    }>([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: {
            day: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            combo: {
              $concat: [
                '$deviceType',
                '|',
                { $ifNull: ['$referrerHost', 'direct'] },
                '|',
                { $toString: { $hour: '$createdAt' } },
              ],
            },
          },
          hits: { $sum: 1 },
        },
      },
      {
        $group: {
          _id: '$_id.day',
          views: { $sum: '$hits' },
          uniqueBuckets: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const map = new Map(rows.map((r) => [r._id, r]));
    const points: VisitsOverTimePoint[] = [];
    for (let i = days - 1; i >= 0; i -= 1) {
      const dt = new Date(today.getTime() - i * 86_400_000);
      const dateKey = toDateKeyUtc(dt);
      const bucket = map.get(dateKey);
      const views = bucket?.views ?? 0;
      const uniqueVisitors = bucket ? Math.min(views, Math.max(1, bucket.uniqueBuckets)) : 0;
      points.push({
        date: dateKey,
        label: formatShortDate(dateKey),
        views,
        uniqueVisitors,
      });
    }

    return { source: 'database', points };
  },

  /**
   * Returns top visited pages within the requested range.
   */
  async getTopPages(range: AnalyticsRange, connected: boolean): Promise<TopPageMetric[]> {
    const days = ANALYTICS_RANGE_DAYS[range];
    const since = new Date(Date.now() - days * 86_400_000);

    if (!connected) {
      const mult = range === '7d' ? 0.3 : range === '90d' ? 2.6 : 1;
      return [
        { path: '/', label: 'Home', views: Math.round(1640 * mult) },
        { path: '/projects', label: 'Projects', views: Math.round(920 * mult) },
        { path: '/articles', label: 'Articles', views: Math.round(685 * mult) },
        { path: '/contact', label: 'Contact', views: Math.round(410 * mult) },
        {
          path: `/projects/${DEFAULT_PROJECTS[0]?.slug ?? 'ai-orchestrator'}`,
          label: formatPageLabel(`/projects/${DEFAULT_PROJECTS[0]?.slug ?? 'ai-orchestrator'}`),
          views: Math.round(375 * mult),
        },
        {
          path: `/articles/${DEFAULT_ARTICLES[0]?.slug ?? 'llm-routing'}`,
          label: formatPageLabel(`/articles/${DEFAULT_ARTICLES[0]?.slug ?? 'llm-routing'}`),
          views: Math.round(290 * mult),
        },
      ];
    }

    const rows = await PageViewModel.aggregate<{ _id: string; views: number }>([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: '$path', views: { $sum: 1 } } },
      { $sort: { views: -1 } },
      { $limit: 7 },
    ]);

    return rows.map((row) => ({
      path: row._id,
      label: formatPageLabel(row._id),
      views: row.views,
    }));
  },

  /**
   * Returns device breakdown (desktop, mobile, tablet) for donut chart.
   */
  async getDeviceBreakdown(
    range: AnalyticsRange,
    connected: boolean,
  ): Promise<DeviceBreakdownMetric[]> {
    const days = ANALYTICS_RANGE_DAYS[range];
    const since = new Date(Date.now() - days * 86_400_000);

    if (!connected) {
      const mult = range === '7d' ? 0.3 : range === '90d' ? 2.6 : 1;
      const raw: Array<{ device: 'desktop' | 'mobile' | 'tablet'; label: string; count: number }> = [
        { device: 'desktop', label: 'Desktop', count: Math.round(2510 * mult) },
        { device: 'mobile', label: 'Mobile', count: Math.round(1340 * mult) },
        { device: 'tablet', label: 'Tablet', count: Math.round(265 * mult) },
      ];
      const total = raw.reduce((sum, r) => sum + r.count, 0) || 1;
      return raw.map((item) => ({
        ...item,
        percentage: Math.round((item.count / total) * 100),
      }));
    }

    const rows = await PageViewModel.aggregate<{
      _id: 'desktop' | 'mobile' | 'tablet';
      count: number;
    }>([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: '$deviceType', count: { $sum: 1 } } },
    ]);

    const labelMap: Record<'desktop' | 'mobile' | 'tablet', string> = {
      desktop: 'Desktop',
      mobile: 'Mobile',
      tablet: 'Tablet',
    };
    const counts = new Map(rows.map((r) => [r._id, r.count]));
    const total = rows.reduce((sum, r) => sum + r.count, 0);

    return (['desktop', 'mobile', 'tablet'] as const).map((device) => {
      const count = counts.get(device) ?? 0;
      return {
        device,
        label: labelMap[device],
        count,
        percentage: total > 0 ? Math.round((count / total) * 100) : 0,
      };
    });
  },

  /**
   * Returns top traffic referrers ranked by visit share.
   */
  async getTopReferrers(range: AnalyticsRange, connected: boolean): Promise<ReferrerMetric[]> {
    const days = ANALYTICS_RANGE_DAYS[range];
    const since = new Date(Date.now() - days * 86_400_000);

    if (!connected) {
      const mult = range === '7d' ? 0.3 : range === '90d' ? 2.6 : 1;
      const items = [
        { host: 'linkedin.com', visits: Math.round(1380 * mult) },
        { host: 'github.com', visits: Math.round(940 * mult) },
        { host: 'Direct / Typed', visits: Math.round(810 * mult) },
        { host: 'google.com', visits: Math.round(560 * mult) },
        { host: 'x.com', visits: Math.round(275 * mult) },
      ];
      const total = items.reduce((sum, i) => sum + i.visits, 0) || 1;
      return items.map((item) => ({
        ...item,
        sharePct: Math.round((item.visits / total) * 100),
      }));
    }

    const rows = await PageViewModel.aggregate<{ _id: string | null; visits: number }>([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: '$referrerHost', visits: { $sum: 1 } } },
      { $sort: { visits: -1 } },
      { $limit: 6 },
    ]);

    const total = rows.reduce((sum, r) => sum + r.visits, 0) || 1;
    return rows.map((row) => ({
      host: row._id || 'Direct / Typed',
      visits: row.visits,
      sharePct: Math.round((row.visits / total) * 100),
    }));
  },

  /**
   * Returns project views ranking based on /projects/:slug PageView hits joined with Project records.
   */
  async getProjectViewsRanking(
    range: AnalyticsRange,
    connected: boolean,
  ): Promise<ProjectViewsRankingItem[]> {
    const days = ANALYTICS_RANGE_DAYS[range];
    const since = new Date(Date.now() - days * 86_400_000);

    if (!connected) {
      const mult = range === '7d' ? 0.32 : range === '90d' ? 2.5 : 1;
      const baseViews = [428, 342, 276, 214, 168];
      const items = DEFAULT_PROJECTS.slice(0, 5).map((proj, idx) => ({
        id: proj.id ?? proj.slug,
        slug: proj.slug,
        title: proj.title,
        type: proj.type,
        views: Math.round((baseViews[idx] ?? 120) * mult),
      }));
      const total = items.reduce((sum, p) => sum + p.views, 0) || 1;
      return items.map((item) => ({
        ...item,
        sharePct: Math.round((item.views / total) * 100),
      }));
    }

    const [projects, viewRows] = await Promise.all([
      ProjectModel.find({ status: 'published' })
        .select('_id slug title type')
        .sort({ featured: -1, order: 1 })
        .limit(12)
        .lean(),
      PageViewModel.aggregate<{ _id: string; views: number }>([
        {
          $match: {
            createdAt: { $gte: since },
            path: { $regex: '^/projects/[^/]+$' },
          },
        },
        { $group: { _id: '$path', views: { $sum: 1 } } },
        { $sort: { views: -1 } },
        { $limit: 8 },
      ]),
    ]);

    const viewMap = new Map(
      viewRows.map((row) => [row._id.replace(/^\/projects\//, ''), row.views]),
    );

    const ranked = projects
      .map((proj) => ({
        id: proj._id.toString(),
        slug: proj.slug,
        title: proj.title,
        type: proj.type,
        views: viewMap.get(proj.slug) ?? 0,
      }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 6);

    const total = ranked.reduce((sum, r) => sum + r.views, 0) || 1;
    return ranked.map((item) => ({
      ...item,
      sharePct: Math.round((item.views / total) * 100),
    }));
  },

  /**
   * Counts resume downloads and daily sparkline over the last 14 days.
   */
  async getResumeDownloadStats(connected: boolean): Promise<{
    total30d: number;
    prev30d: number;
    daily: Array<{ label: string; value: number }>;
  }> {
    if (!connected) {
      const series = [3, 5, 4, 7, 6, 9, 8, 5, 11, 9, 7, 12, 10, 14];
      const today = startOfDayUtc(new Date());
      return {
        total30d: 184,
        prev30d: 152,
        daily: series.map((value, idx) => {
          const dt = new Date(today.getTime() - (series.length - 1 - idx) * 86_400_000);
          return { label: formatShortDate(toDateKeyUtc(dt)), value };
        }),
      };
    }

    const now = Date.now();
    const d30 = new Date(now - 30 * 86_400_000);
    const d60 = new Date(now - 60 * 86_400_000);
    const d14 = startOfDayUtc(new Date(now - 13 * 86_400_000));

    const [total30d, prev30d, rows] = await Promise.all([
      ResumeDownloadModel.countDocuments({ createdAt: { $gte: d30 } }),
      ResumeDownloadModel.countDocuments({ createdAt: { $gte: d60, $lt: d30 } }),
      ResumeDownloadModel.aggregate<{ _id: string; count: number }>([
        { $match: { createdAt: { $gte: d14 } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const map = new Map(rows.map((r) => [r._id, r.count]));
    const today = startOfDayUtc(new Date());
    const daily = Array.from({ length: 14 }, (_, idx) => {
      const dt = new Date(today.getTime() - (13 - idx) * 86_400_000);
      const key = toDateKeyUtc(dt);
      return { label: formatShortDate(key), value: map.get(key) ?? 0 };
    });

    return { total30d, prev30d, daily };
  },

  /**
   * Fetches latest 5 unread/new contact queries and 14-day query intake sparkline.
   */
  async getQueryStats(connected: boolean): Promise<{
    newQueries30d: number;
    unreadCount: number;
    latestUnread: UnreadQuerySummary[];
    daily: Array<{ label: string; value: number }>;
  }> {
    if (!connected) {
      const series = [1, 0, 2, 1, 3, 1, 2, 0, 2, 3, 1, 2, 1, 2];
      const today = startOfDayUtc(new Date());
      return {
        newQueries30d: 21,
        unreadCount: inMemoryUnreadQueries.length,
        latestUnread: inMemoryUnreadQueries.slice(0, 5),
        daily: series.map((value, idx) => {
          const dt = new Date(today.getTime() - (series.length - 1 - idx) * 86_400_000);
          return { label: formatShortDate(toDateKeyUtc(dt)), value };
        }),
      };
    }

    const now = Date.now();
    const d30 = new Date(now - 30 * 86_400_000);
    const d14 = startOfDayUtc(new Date(now - 13 * 86_400_000));

    const [newQueries30d, unreadCount, latestDocs, rows] = await Promise.all([
      QueryModel.countDocuments({ createdAt: { $gte: d30 }, status: { $ne: 'spam' } }),
      QueryModel.countDocuments({ status: 'new' }),
      QueryModel.find({ status: 'new' })
        .sort({ createdAt: -1 })
        .limit(5)
        .lean<QueryDocument[]>(),
      QueryModel.aggregate<{ _id: string; count: number }>([
        { $match: { createdAt: { $gte: d14 }, status: { $ne: 'spam' } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const map = new Map(rows.map((r) => [r._id, r.count]));
    const today = startOfDayUtc(new Date());
    const daily = Array.from({ length: 14 }, (_, idx) => {
      const dt = new Date(today.getTime() - (13 - idx) * 86_400_000);
      const key = toDateKeyUtc(dt);
      return { label: formatShortDate(key), value: map.get(key) ?? 0 };
    });

    return {
      newQueries30d,
      unreadCount,
      latestUnread: latestDocs.map((doc) => ({
        id: doc._id.toString(),
        name: doc.name,
        email: doc.email,
        subject: doc.subject,
        message: doc.message,
        status: doc.status,
        createdAt: doc.createdAt.toISOString(),
      })),
      daily,
    };
  },

  /**
   * Marks a query as replied and returns its metadata for email delivery.
   */
  async markQueryReplied(
    id: string,
    connected: boolean,
  ): Promise<{ id: string; name: string; email: string } | null> {
    if (!connected) {
      const match = inMemoryUnreadQueries.find((q) => q.id === id);
      if (!match) return null;
      inMemoryUnreadQueries = inMemoryUnreadQueries.filter((q) => q.id !== id);
      return { id: match.id, name: match.name, email: match.email };
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await QueryModel.findByIdAndUpdate(
      new mongoose.Types.ObjectId(id),
      { $set: { status: 'replied' } },
      { new: true },
    ).lean<QueryDocument | null>();

    if (!doc) return null;
    return { id: doc._id.toString(), name: doc.name, email: doc.email };
  },

  /**
   * Counts published vs draft items across portfolio content sections.
   */
  async getSectionPublishCounts(connected: boolean): Promise<SectionPublishCount[]> {
    if (!connected) {
      return [
        {
          section: 'projects',
          label: 'Projects',
          published: DEFAULT_PROJECTS.filter((p) => p.status === 'published').length,
          draft: Math.max(1, DEFAULT_PROJECTS.filter((p) => p.status !== 'published').length),
          href: ADMIN_ROUTES.SECTION('projects'),
        },
        {
          section: 'articles',
          label: 'Articles',
          published: DEFAULT_ARTICLES.filter((a) => a.status === 'published').length,
          draft: Math.max(2, DEFAULT_ARTICLES.filter((a) => a.status !== 'published').length),
          href: ADMIN_ROUTES.SECTION('articles'),
        },
        {
          section: 'experience',
          label: 'Experience',
          published: 4,
          draft: 0,
          href: ADMIN_ROUTES.SECTION('experience'),
        },
        {
          section: 'skills',
          label: 'Skills',
          published: 10,
          draft: 0,
          href: ADMIN_ROUTES.SECTION('skills'),
        },
        {
          section: 'journey',
          label: 'Journey',
          published: 6,
          draft: 1,
          href: ADMIN_ROUTES.SECTION('journey'),
        },
        {
          section: 'beyond',
          label: 'Beyond',
          published: 6,
          draft: 0,
          href: ADMIN_ROUTES.SECTION('beyond'),
        },
      ];
    }

    const countStatus = async (
      model: mongoose.Model<unknown>,
    ): Promise<{ published: number; draft: number }> => {
      const [published, draft] = await Promise.all([
        model.countDocuments({ status: 'published' }),
        model.countDocuments({ status: 'draft' }),
      ]);
      return { published, draft };
    };

    const [
      projects,
      articles,
      experience,
      skills,
      journey,
      beyond,
      certifications,
      achievements,
      testimonials,
      education,
    ] = await Promise.all([
      countStatus(ProjectModel as unknown as mongoose.Model<unknown>),
      countStatus(ArticleModel as unknown as mongoose.Model<unknown>),
      countStatus(ExperienceItemModel as unknown as mongoose.Model<unknown>),
      countStatus(SkillCategoryModel as unknown as mongoose.Model<unknown>),
      countStatus(JourneyItemModel as unknown as mongoose.Model<unknown>),
      countStatus(BeyondItemModel as unknown as mongoose.Model<unknown>),
      countStatus(CertificationItemModel as unknown as mongoose.Model<unknown>),
      countStatus(AchievementItemModel as unknown as mongoose.Model<unknown>),
      countStatus(TestimonialItemModel as unknown as mongoose.Model<unknown>),
      countStatus(EducationItemModel as unknown as mongoose.Model<unknown>),
    ]);

    return [
      { section: 'projects', label: 'Projects', ...projects, href: ADMIN_ROUTES.SECTION('projects') },
      { section: 'articles', label: 'Articles', ...articles, href: ADMIN_ROUTES.SECTION('articles') },
      {
        section: 'experience',
        label: 'Experience',
        ...experience,
        href: ADMIN_ROUTES.SECTION('experience'),
      },
      { section: 'skills', label: 'Skills', ...skills, href: ADMIN_ROUTES.SECTION('skills') },
      { section: 'journey', label: 'Journey', ...journey, href: ADMIN_ROUTES.SECTION('journey') },
      { section: 'beyond', label: 'Beyond', ...beyond, href: ADMIN_ROUTES.SECTION('beyond') },
      {
        section: 'credentials',
        label: 'Credentials',
        published:
          certifications.published +
          achievements.published +
          testimonials.published +
          education.published,
        draft:
          certifications.draft + achievements.draft + testimonials.draft + education.draft,
        href: ADMIN_ROUTES.SECTION('certifications'),
      },
    ];
  },

  /**
   * Aggregates today's AI usage per provider from AiUsageModel.
   */
  async getAiUsageToday(connected: boolean): Promise<Map<AiProviderName, AiTodayAggregate>> {
    const result = new Map<AiProviderName, AiTodayAggregate>();

    if (!connected) {
      result.set('gemini', {
        provider: 'gemini',
        requestsToday: 28,
        successCount: 27,
        tokensToday: 41250,
        avgLatencyMs: 640,
      });
      result.set('nvidia', {
        provider: 'nvidia',
        requestsToday: 9,
        successCount: 9,
        tokensToday: 14800,
        avgLatencyMs: 890,
      });
      result.set('grok', {
        provider: 'grok',
        requestsToday: 4,
        successCount: 4,
        tokensToday: 6120,
        avgLatencyMs: 710,
      });
      return result;
    }

    const startOfToday = startOfDayUtc(new Date());
    const rows = await AiUsageModel.aggregate<{
      _id: AiProviderName;
      requestsToday: number;
      successCount: number;
      tokensToday: number;
      avgLatencyMs: number;
    }>([
      { $match: { createdAt: { $gte: startOfToday } } },
      {
        $group: {
          _id: '$provider',
          requestsToday: { $sum: 1 },
          successCount: { $sum: { $cond: ['$success', 1, 0] } },
          tokensToday: { $sum: { $ifNull: ['$tokens', 0] } },
          avgLatencyMs: { $avg: '$latencyMs' },
        },
      },
    ]);

    for (const provider of AI_PROVIDERS) {
      const found = rows.find((r) => r._id === provider);
      result.set(provider, {
        provider,
        requestsToday: found?.requestsToday ?? 0,
        successCount: found?.successCount ?? 0,
        tokensToday: found?.tokensToday ?? 0,
        avgLatencyMs: Math.round(found?.avgLatencyMs ?? 0),
      });
    }

    return result;
  },

  /**
   * Fetches upcoming LinkedIn posts from the calendar collection.
   */
  async getUpcomingLinkedInPosts(connected: boolean): Promise<UpcomingLinkedInPost[]> {
    if (!connected) {
      return sampleWidgets.upcomingLinkedInPosts;
    }

    const docs = await LinkedInPostModel.find({
      status: { $in: ['scheduled', 'draft'] },
      scheduledFor: { $gte: new Date(Date.now() - 86_400_000) },
    })
      .sort({ scheduledFor: 1 })
      .limit(4)
      .lean<LinkedInPostDocument[]>();

    return docs.map((doc) => ({
      id: doc._id.toString(),
      title: doc.title,
      hook: doc.hook,
      pillar: doc.postType,
      scheduledFor: (doc.scheduledFor ?? doc.createdAt).toISOString(),
      status:
        doc.status === 'posted'
          ? 'published'
          : doc.status === 'scheduled'
            ? 'scheduled'
            : 'draft',
    }));
  },

  /**
   * Fetches the most recent mailbox cleanup cron run status.
   */
  async getLatestCronStatus(connected: boolean): Promise<CronStatusSummary> {
    if (!connected) {
      return sampleWidgets.cronStatus;
    }

    const latest = await CronRunModel.findOne()
      .sort({ ranAt: -1 })
      .lean<CronRunDocument | null>();

    if (!latest) {
      return {
        jobName: 'mailbox-cleanup-daily',
        status: 'idle',
        lastRunAt: null,
        durationMs: 0,
        totalDeleted: 0,
        errorCount: 0,
        lastError: null,
        mailboxes: [],
      };
    }

    return {
      jobName: latest.jobName,
      status: latest.status,
      lastRunAt: latest.ranAt.toISOString(),
      durationMs: latest.durationMs,
      totalDeleted: latest.totalDeleted,
      errorCount: latest.errorCount,
      lastError: latest.lastError ?? null,
      mailboxes: latest.mailboxes,
    };
  },

  /**
   * Fetches today's 5 learning topics and active streak.
   */
  async getLearningToday(connected: boolean): Promise<LearningTodaySummary> {
    const todayKey = toDateKeyUtc(new Date());

    if (!connected) {
      const topics = sampleWidgets.learningToday.topics.slice(0, 5);
      return {
        date: todayKey,
        streakDays: sampleWidgets.learningToday.streakDays,
        completedCount: topics.filter((t) => t.status === 'done').length,
        totalCount: topics.length,
        topics,
      };
    }

    const doc = await LearningLogModel.findOne({ dateKey: todayKey }).lean<LearningLogDocument | null>();
    if (!doc) {
      const latestDoc = await LearningLogModel.findOne()
        .sort({ dateKey: -1 })
        .lean<LearningLogDocument | null>();
      return {
        date: todayKey,
        streakDays: latestDoc?.streakDays ?? 0,
        completedCount: 0,
        totalCount: 0,
        topics: [],
      };
    }

    const topics = doc.topics.slice(0, 5);
    return {
      date: doc.dateKey,
      streakDays: doc.streakDays,
      completedCount: topics.filter((t) => t.status === 'done').length,
      totalCount: topics.length,
      topics,
    };
  },

  /**
   * Collects content health signals across About, Projects, Articles, and Profile for the completeness checklist.
   */
  async getContentAuditSnapshot(connected: boolean): Promise<ContentAuditSnapshot> {
    if (!connected) {
      const staleDate = new Date(Date.now() - 38 * 86_400_000);
      return {
        aboutHighlightsCount: DEFAULT_ABOUT_DATA.highlights.length,
        projectsCount: DEFAULT_PROJECTS.length,
        projectsWithVideoCount: DEFAULT_PROJECTS.filter((p) => Boolean(p.demoVideo?.url)).length,
        draftArticlesCount: Math.max(1, DEFAULT_ARTICLES.filter((a) => a.status !== 'published').length),
        resumeUpdatedAt: staleDate,
        resumeEnabled: DEFAULT_PROFILE_DATA.resume.enabled,
        hasTodoSocials: DEFAULT_PROFILE_DATA.socials.some((s) => s.url.includes('TODO-VERIFY')),
        publishedProjectsCount: DEFAULT_PROJECTS.filter((p) => p.status === 'published').length,
      };
    }

    const [about, profile, projectsCount, publishedProjectsCount, projectsWithVideoCount, draftArticlesCount] =
      await Promise.all([
        AboutModel.findOne({ singletonKey: 'about' }).select('highlights').lean(),
        ProfileModel.findOne({ singletonKey: 'profile' })
          .select('resume socials updatedAt')
          .lean(),
        ProjectModel.countDocuments(),
        ProjectModel.countDocuments({ status: 'published' }),
        ProjectModel.countDocuments({ 'demoVideo.url': { $exists: true, $ne: '' } }),
        ArticleModel.countDocuments({ status: 'draft' }),
      ]);

    const hasTodoSocials = Boolean(
      profile?.socials?.some((s) => typeof s.url === 'string' && s.url.includes('TODO-VERIFY')),
    );

    return {
      aboutHighlightsCount: about?.highlights?.length ?? 0,
      projectsCount,
      projectsWithVideoCount,
      draftArticlesCount,
      resumeUpdatedAt: profile?.updatedAt ?? null,
      resumeEnabled: Boolean(profile?.resume?.enabled),
      hasTodoSocials,
      publishedProjectsCount,
    };
  },
};
