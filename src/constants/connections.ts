export const CONNECTED_ACCOUNT_PROVIDERS = ['google', 'linkedin'] as const;
export type ConnectedAccountProvider = (typeof CONNECTED_ACCOUNT_PROVIDERS)[number];

export const CONNECTED_ACCOUNT_STATUSES = [
  'active',
  'expiring',
  'needs_reconnect',
  'revoked',
  'error',
] as const;
export type ConnectedAccountStatus = (typeof CONNECTED_ACCOUNT_STATUSES)[number];

/**
 * Reminder thresholds (in days remaining) for LinkedIn access tokens without a refresh token.
 * Checked from lowest to highest urgency; `lastReminderLevelSent` prevents duplicate alerts.
 */
export const LINKEDIN_REMINDER_LEVELS_DAYS = [14, 7, 3, 1, 0] as const;
export type LinkedinReminderLevel = (typeof LINKEDIN_REMINDER_LEVELS_DAYS)[number];

export const TOKEN_EXPIRY_BUFFER_MS = 5 * 60 * 1000; // Refresh if expiring within 5 minutes
export const TOKEN_REFRESH_LOCK_TTL_SECONDS = 30;
export const TOKEN_LOCK_WAIT_MAX_MS = 10_000;
export const TOKEN_LOCK_POLL_INTERVAL_MS = 120;
export const TOKEN_MAX_TRANSIENT_RETRIES = 3;
export const TOKEN_MAX_CONSECUTIVE_FAILURES = 3;
export const TOKEN_OAUTH_STATE_TTL_SECONDS = 600; // 10 minutes
export const LINKEDIN_EXPIRING_THRESHOLD_DAYS = 14;

export const TOKEN_HEALTH_CONCURRENCY_LIMIT = 3;
export const TOKEN_HEALTH_TIME_BUDGET_MS = 8_000; // Fits safely inside Vercel Hobby 10s limit
export const CRON_HISTORY_LIMIT = 30;

export const GOOGLE_OAUTH_ENDPOINTS = {
  AUTH: 'https://accounts.google.com/o/oauth2/v2/auth',
  TOKEN: 'https://oauth2.googleapis.com/token',
  REVOKE: 'https://oauth2.googleapis.com/revoke',
  USERINFO: 'https://www.googleapis.com/oauth2/v3/userinfo',
  GMAIL_PROFILE: 'https://gmail.googleapis.com/gmail/v1/users/me/profile',
} as const;

export const GOOGLE_DEFAULT_CONNECTION_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/gmail.modify',
] as const;

export const GOOGLE_PERMANENT_DELETE_SCOPE = 'https://mail.google.com/';

export const LINKEDIN_OAUTH_ENDPOINTS = {
  AUTH: 'https://www.linkedin.com/oauth/v2/authorization',
  TOKEN: 'https://www.linkedin.com/oauth/v2/accessToken',
  REVOKE: 'https://www.linkedin.com/oauth/v2/revoke',
  USERINFO: 'https://api.linkedin.com/v2/userinfo',
} as const;

export const CONNECTION_ALERT_STATUSES: readonly ConnectedAccountStatus[] = [
  'expiring',
  'needs_reconnect',
  'revoked',
  'error',
];
