export const ANALYTICS_RANGES = ['7d', '30d', '90d'] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

export const ANALYTICS_RANGE_DAYS: Record<AnalyticsRange, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
};

export const ANALYTICS_RANGE_LABELS: Record<AnalyticsRange, string> = {
  '7d': 'Last 7 days',
  '30d': 30 + ' days',
  '90d': 'Last 90 days',
};

export const NOTIFICATION_TYPES = [
  'query',
  'cron',
  'ai',
  'content',
  'security',
  'learning',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_SEVERITIES = ['info', 'success', 'warning', 'error'] as const;
export type NotificationSeverity = (typeof NOTIFICATION_SEVERITIES)[number];

export const CRON_JOB_STATUSES = ['success', 'warning', 'error', 'idle'] as const;
export type CronJobStatus = (typeof CRON_JOB_STATUSES)[number];

export const LINKEDIN_POST_STATUSES = ['scheduled', 'draft', 'published'] as const;
export type LinkedInPostStatus = (typeof LINKEDIN_POST_STATUSES)[number];

export const LEARNING_TOPIC_STATUSES = ['pending', 'in-progress', 'done'] as const;
export type LearningTopicStatus = (typeof LEARNING_TOPIC_STATUSES)[number];

export const AI_KEY_HEALTH_STATES = [
  'healthy',
  'cooling_down',
  'degraded',
  'unconfigured',
] as const;
export type AiKeyHealthState = (typeof AI_KEY_HEALTH_STATES)[number];

export const DASHBOARD_REFRESH_INTERVAL_MS = 60_000;
export const RESUME_STALE_DAYS = 30;
