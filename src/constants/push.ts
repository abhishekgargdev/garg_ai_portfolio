export const PUSH_EVENT_TYPES = [
  'new_query',
  'linkedin_review',
  'linkedin_failed_or_blocked',
  'post_missing_image',
  'celebration_needs_review',
  'token_expiring',
  'daily_cron_summary',
  'test_notification',
] as const;

export type PushEventType = (typeof PUSH_EVENT_TYPES)[number];

export const PUSH_EVENT_LABELS: Record<PushEventType, { label: string; description: string }> = {
  new_query: {
    label: 'New Contact Inquiries',
    description: 'Alert when a visitor submits a contact inquiry (generic privacy-safe preview)',
  },
  linkedin_review: {
    label: 'LinkedIn Review Queue',
    description: 'Notify when auto-drafted posts or autopilot holds need approval',
  },
  linkedin_failed_or_blocked: {
    label: 'LinkedIn Publish Blocked / Failed',
    description: 'Immediate alert when a scheduled post fails or is blocked',
  },
  post_missing_image: {
    label: 'Upcoming Post Missing Image',
    description: 'Reminder when a scheduled post needs an attached visual',
  },
  celebration_needs_review: {
    label: 'Celebration Date Needs Review',
    description: 'Alert when a variable festival date requires manual confirmation',
  },
  token_expiring: {
    label: 'OAuth Token Expiring / Needs Reconnect',
    description: 'Urgent alert when LinkedIn or Google OAuth tokens require attention',
  },
  daily_cron_summary: {
    label: 'Daily Cron Digest',
    description: 'One concise summary push after the daily automated run',
  },
  test_notification: {
    label: 'Test Notifications',
    description: 'Manual verification pings sent from Admin Settings',
  },
};

export const DEFAULT_PUSH_PREFERENCES: Record<PushEventType, boolean> = {
  new_query: true,
  linkedin_review: true,
  linkedin_failed_or_blocked: true,
  post_missing_image: true,
  celebration_needs_review: true,
  token_expiring: true,
  daily_cron_summary: true,
  test_notification: true,
};

export const DEFAULT_PUSH_QUIET_HOURS = {
  enabled: false,
  startHour: 22,
  endHour: 8,
  timezone: 'Asia/Kolkata',
} as const;

/**
 * Minimum cooldown seconds per event type (Redis rate-limit) to avoid alert storms.
 */
export const PUSH_EVENT_COOLDOWN_SECONDS: Record<PushEventType, number> = {
  new_query: 30,
  linkedin_review: 300,
  linkedin_failed_or_blocked: 60,
  post_missing_image: 3600,
  celebration_needs_review: 3600,
  token_expiring: 3600,
  daily_cron_summary: 43200, // max 1 summary push per 12h
  test_notification: 5,
};

export const PUSH_MAX_CONSECUTIVE_FAILURES = 5;
