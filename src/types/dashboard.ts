import type { AiProviderName } from '@/constants/ai';
import type {
  AiKeyHealthState,
  AnalyticsRange,
  CronJobStatus,
  LearningTopicStatus,
  LinkedInPostStatus,
  NotificationSeverity,
  NotificationType,
} from '@/constants/dashboard';
import type { ContactQueryStatusValue, ContactSubjectValue } from '@/constants/contact';
import type { DeviceType } from '@/lib/validators/tracking';
import type { QueryFolderCounts } from '@/types/queries';

export type { AiKeyHealthState };

export interface SparklinePoint {
  label: string;
  value: number;
}

export interface SectionPublishCount {
  section: string;
  label: string;
  published: number;
  draft: number;
  href: string;
}

export interface DashboardKpis {
  pageViews7d: number;
  pageViews30d: number;
  pageViewsDeltaPct: number;
  pageViewsSparkline: SparklinePoint[];
  uniqueVisitors: number;
  uniqueVisitorsDeltaPct: number;
  uniqueVisitorsSparkline: SparklinePoint[];
  projectViews: number;
  projectViewsDeltaPct: number;
  projectViewsSparkline: SparklinePoint[];
  resumeDownloads: number;
  resumeDownloadsDeltaPct: number;
  resumeDownloadsSparkline: SparklinePoint[];
  newQueries: number;
  unreadQueriesCount: number;
  newQueriesSparkline: SparklinePoint[];
  sectionPublishCounts: SectionPublishCount[];
}

export interface UnreadQuerySummary {
  id: string;
  name: string;
  email: string;
  subject: ContactSubjectValue;
  message: string;
  status: ContactQueryStatusValue;
  createdAt: string;
}

export interface UpcomingLinkedInPost {
  id: string;
  title: string;
  hook: string;
  pillar: string;
  scheduledFor: string;
  status: LinkedInPostStatus;
}

export interface CronMailboxResult {
  mailbox: string;
  provider: string;
  deletedCount: number;
  status: CronJobStatus;
  error?: string;
}

export interface CronStatusSummary {
  jobName: string;
  status: CronJobStatus;
  lastRunAt: string | null;
  durationMs: number;
  totalDeleted: number;
  errorCount: number;
  lastError: string | null;
  mailboxes: CronMailboxResult[];
}

export interface AiProviderHealthSummary {
  provider: AiProviderName;
  label: string;
  requestsToday: number;
  successRatePct: number;
  tokensToday: number;
  avgLatencyMs: number;
  totalKeys: number;
  healthyKeys: number;
  coolingDownKeys: number;
  deadKeys: number;
  health: AiKeyHealthState;
}

export interface ContentChecklistItem {
  id: string;
  title: string;
  detail: string;
  severity: 'ok' | 'warning' | 'action';
  completed: boolean;
  href: string;
  actionLabel: string;
}

export interface LearningTopicItem {
  id: string;
  title: string;
  category: string;
  estimatedMinutes: number;
  status: LearningTopicStatus;
}

export interface LearningTodaySummary {
  date: string;
  streakDays: number;
  completedCount: number;
  totalCount: number;
  topics: LearningTopicItem[];
}

export interface DashboardSummaryData {
  generatedAt: string;
  source: 'database' | 'sample';
  adminName: string;
  kpis: DashboardKpis;
  queryCounts: QueryFolderCounts;
  unreadQueries: UnreadQuerySummary[];
  upcomingLinkedInPosts: UpcomingLinkedInPost[];
  cronStatus: CronStatusSummary;
  aiUsageToday: AiProviderHealthSummary[];
  contentChecklist: ContentChecklistItem[];
  learningToday: LearningTodaySummary;
}

export interface VisitsOverTimePoint {
  date: string;
  label: string;
  views: number;
  uniqueVisitors: number;
}

export interface TopPageMetric {
  path: string;
  label: string;
  views: number;
}

export interface DeviceBreakdownMetric {
  device: DeviceType;
  label: string;
  count: number;
  percentage: number;
}

export interface ReferrerMetric {
  host: string;
  visits: number;
  sharePct: number;
}

export interface ProjectViewsRankingItem {
  id: string;
  slug: string;
  title: string;
  type: 'live' | 'personal';
  views: number;
  sharePct: number;
}

export interface DashboardAnalyticsData {
  range: AnalyticsRange;
  generatedAt: string;
  source: 'database' | 'sample';
  totalVisits: number;
  totalUniqueVisitors: number;
  visitsOverTime: VisitsOverTimePoint[];
  topPages: TopPageMetric[];
  deviceBreakdown: DeviceBreakdownMetric[];
  topReferrers: ReferrerMetric[];
  projectViewsRanking: ProjectViewsRankingItem[];
}

export interface NotificationRecord {
  id: string;
  type: NotificationType;
  severity: NotificationSeverity;
  title: string;
  message: string;
  href: string;
  read: boolean;
  createdAt: string;
}

export interface NotificationsResponseData {
  items: NotificationRecord[];
  unreadCount: number;
}
