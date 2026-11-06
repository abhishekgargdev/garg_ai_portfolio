export const LINKEDIN_OAUTH_SCOPES = ['openid', 'profile', 'w_member_social'] as const;
export const LINKEDIN_TOKEN_EXPIRY_WARNING_DAYS = 14;
export const LINKEDIN_MAX_POST_CHARS = 3000;
export const LINKEDIN_MAX_HASHTAGS = 5;
export const LINKEDIN_PREVIEW_TRUNCATE_CHARS = 210;
export const LINKEDIN_CONNECTION_NOTE_MAX_CHARS = 300;

export const CONTENT_IDEA_SOURCE_TYPES = [
  'ai-grounded',
  'rss',
  'hn',
  'devto',
  'celebration',
  'company',
  'top-news',
  'tech-news',
  'target-company',
  'own-activity',
] as const;
export type ContentIdeaSourceType = (typeof CONTENT_IDEA_SOURCE_TYPES)[number];

/**
 * Primary post types for the LinkedIn Scheduler + legacy Studio aliases kept for backward compatibility.
 */
export const LINKEDIN_POST_TYPES = [
  'insight',
  'news',
  'celebration',
  'project',
  'achievement',
  'learning',
  'target-company',
  'article-share',
  'custom',
  // Legacy aliases retained so existing drafts & forms stay valid
  'news-commentary',
  'celebration-wish',
  'project-showcase',
  'learning-note',
  'hiring-manager-targeted',
] as const;
export type LinkedinPostType = (typeof LINKEDIN_POST_TYPES)[number];

/**
 * Canonical post types surfaced in the Scheduler, Content Plan, and Autopilot settings.
 */
export const LINKEDIN_CANONICAL_POST_TYPES = [
  'insight',
  'news',
  'celebration',
  'project',
  'achievement',
  'learning',
  'target-company',
  'article-share',
  'custom',
] as const;
export type LinkedinCanonicalPostType = (typeof LINKEDIN_CANONICAL_POST_TYPES)[number];

export const LINKEDIN_POST_TYPE_LABELS: Record<LinkedinPostType, string> = {
  insight: 'Technical Insight',
  news: 'Verified Tech News',
  celebration: 'Celebration / Occasion',
  project: 'Project Showcase',
  achievement: 'Achievement / Milestone',
  learning: 'Learning Highlight',
  'target-company': 'Target Company',
  'article-share': 'Article Share',
  custom: 'Custom Post',
  'news-commentary': 'Verified Tech News',
  'celebration-wish': 'Celebration / Occasion',
  'project-showcase': 'Project Showcase',
  'learning-note': 'Learning Highlight',
  'hiring-manager-targeted': 'Target Company',
};

export const LINKEDIN_POST_TONES = [
  'professional',
  'conversational',
  'storytelling',
] as const;
export type LinkedinPostTone = (typeof LINKEDIN_POST_TONES)[number];

export const LINKEDIN_POST_LENGTHS = ['short', 'medium', 'long'] as const;
export type LinkedinPostLength = (typeof LINKEDIN_POST_LENGTHS)[number];

export const LINKEDIN_POST_LANGUAGES = ['English', 'Hinglish'] as const;
export type LinkedinPostLanguage = (typeof LINKEDIN_POST_LANGUAGES)[number];

export const LINKEDIN_EMOJI_LEVELS = ['none', 'light', 'moderate'] as const;
export type LinkedinEmojiLevel = (typeof LINKEDIN_EMOJI_LEVELS)[number];

export const LINKEDIN_CTA_STYLES = [
  'question',
  'discussion',
  'link-read',
  'soft-dm',
  'none',
] as const;
export type LinkedinCtaStyle = (typeof LINKEDIN_CTA_STYLES)[number];

/**
 * Full post lifecycle:
 * idea -> draft / auto_draft -> approved -> scheduled -> publishing -> posted
 * Error / terminal paths: blocked (expired token), failed (retry limit), skipped (past graceDays / stale), rejected
 */
export const LINKEDIN_POST_STATUSES = [
  'idea',
  'draft',
  'auto_draft',
  'approved',
  'scheduled',
  'publishing',
  'posted',
  'blocked',
  'failed',
  'skipped',
  'rejected',
] as const;
export type LinkedinPostStatus = (typeof LINKEDIN_POST_STATUSES)[number];

export const LINKEDIN_POST_SOURCE_KINDS = [
  'manual',
  'ai',
  'cron',
  'news-item',
  'celebration',
  'achievement',
] as const;
export type LinkedinPostSourceKind = (typeof LINKEDIN_POST_SOURCE_KINDS)[number];

export const CONTENT_PLAN_RECURRENCE_KINDS = [
  'weekly',
  'monthly',
  'dates',
  'celebration-days',
  'on-event',
] as const;
export type ContentPlanRecurrenceKind = (typeof CONTENT_PLAN_RECURRENCE_KINDS)[number];

export const CONTENT_PLAN_SOURCE_POLICIES = [
  'verified-news-only',
  'own-content',
  'calendar-only',
] as const;
export type ContentPlanSourcePolicy = (typeof CONTENT_PLAN_SOURCE_POLICIES)[number];

export const TARGET_COMPANY_STATUSES = [
  'watching',
  'applied',
  'interviewing',
  'referred',
] as const;
export type TargetCompanyStatus = (typeof TARGET_COMPANY_STATUSES)[number];

export const TARGET_PRIORITIES = ['high', 'medium', 'low'] as const;
export type TargetPriority = (typeof TARGET_PRIORITIES)[number];

export const DEFAULT_TECH_RSS_FEEDS = [
  { label: 'TechCrunch', url: 'https://techcrunch.com/feed/' },
  { label: 'The Verge', url: 'https://www.theverge.com/rss/index.xml' },
] as const;

export const LINKEDIN_REDIS_KEYS = {
  IDEAS_CACHE: 'linkedin:ideas:feed:v1',
  LAST_SYNC: 'linkedin:ideas:last-sync:v1',
} as const;

export const LINKEDIN_IDEAS_CACHE_TTL_SECONDS = 60 * 30; // 30 min

export const LINKEDIN_SCHEDULER_DEFAULTS = {
  TIMEZONE: 'Asia/Kolkata',
  APPROVAL_REQUIRED_DEFAULT: true,
  MAX_POSTS_PER_DAY: 1,
  MAX_POSTS_PER_WEEK: 5,
  MIN_HOURS_BETWEEN_POSTS: 18,
  GRACE_DAYS: 3,
  GENERATION_WINDOW_DAYS: 7,
  REQUIRE_VERIFIED_SOURCES: true,
  RETRY_LIMIT: 3,
  STALE_AUTO_DRAFT_DAYS: 14,
  DUPLICATE_LOOKBACK_DAYS: 30,
  PUBLISH_TIME_BUDGET_MS: 20_000,
  GENERATE_TIME_BUDGET_MS: 20_000,
  HOUSEKEEPING_TIME_BUDGET_MS: 10_000,
  MAX_GENERATED_PER_CRON_RUN: 3,
  CRON_LOCK_TTL_SECONDS: 240,
  BLOCKED_WORDS: [
    'guaranteed income',
    '100x overnight',
    'dm me for secret',
    'crypto pump',
    'confidential client data',
  ] as string[],
} as const;

export const SUPPORTED_SCHEDULER_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Australia/Sydney',
] as const;

export const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export interface CelebrationDayEntry {
  id: string;
  title: string;
  month: number; // 1-12
  day: number; // 1-31
  category: 'indian-national' | 'indian-festival' | 'tech-engineering' | 'global';
  summary: string;
}

/**
 * Built-in annual celebration calendar covering Indian national days, major festivals,
 * engineering milestones, and global tech days.
 */
export const BUILTIN_CELEBRATION_DAYS: CelebrationDayEntry[] = [
  {
    id: 'republic-day',
    title: 'Republic Day (India)',
    month: 1,
    day: 26,
    category: 'indian-national',
    summary: 'Celebrating India’s Constitution, digital public infrastructure, and engineering innovation.',
  },
  {
    id: 'national-science-day',
    title: 'National Science Day (India)',
    month: 2,
    day: 28,
    category: 'indian-national',
    summary: 'Honoring scientific curiosity, research breakthroughs, and applied engineering.',
  },
  {
    id: 'womens-day',
    title: 'International Women’s Day (Women in Tech)',
    month: 3,
    day: 8,
    category: 'tech-engineering',
    summary: 'Highlighting women leaders, engineers, and builders shaping software and AI.',
  },
  {
    id: 'holi',
    title: 'Holi',
    month: 3,
    day: 14,
    category: 'indian-festival',
    summary: 'Festival of colors — wishing colleagues, teams, and communities joy and fresh energy.',
  },
  {
    id: 'national-tech-day',
    title: 'National Technology Day (India)',
    month: 5,
    day: 11,
    category: 'indian-national',
    summary: 'Celebrating Indian engineering teams, startups, and deep-tech breakthroughs.',
  },
  {
    id: 'world-environment-day',
    title: 'World Environment Day',
    month: 6,
    day: 5,
    category: 'global',
    summary: 'Reflecting on energy-efficient software architecture, green cloud computing, and sustainability.',
  },
  {
    id: 'world-ai-day',
    title: 'AI Appreciation Day',
    month: 7,
    day: 16,
    category: 'tech-engineering',
    summary: 'Exploring practical, reliable production AI systems beyond demos and hype.',
  },
  {
    id: 'independence-day',
    title: 'Independence Day (India)',
    month: 8,
    day: 15,
    category: 'indian-national',
    summary: 'Celebrating freedom, self-reliance, and India’s global engineering footprint.',
  },
  {
    id: 'teachers-day',
    title: 'Teachers’ Day (India)',
    month: 9,
    day: 5,
    category: 'indian-national',
    summary: 'Thanking mentors, senior engineers, and teachers who shape our craft.',
  },
  {
    id: 'programmers-day',
    title: 'Programmers’ Day (256th Day of the Year)',
    month: 9,
    day: 13,
    category: 'tech-engineering',
    summary: '2^8 day celebrating software craft, debugging resilience, and clean architecture.',
  },
  {
    id: 'engineers-day',
    title: 'Engineers’ Day (India)',
    month: 9,
    day: 15,
    category: 'tech-engineering',
    summary: 'Honoring Sir M. Visvesvaraya and engineers turning complex problems into reliable systems.',
  },
  {
    id: 'gandhi-jayanti',
    title: 'Gandhi Jayanti',
    month: 10,
    day: 2,
    category: 'indian-national',
    summary: 'Reflecting on simplicity, integrity, and purposeful leadership.',
  },
  {
    id: 'ada-lovelace-day',
    title: 'Ada Lovelace Day (Women in STEM & Tech)',
    month: 10,
    day: 14,
    category: 'tech-engineering',
    summary: 'Celebrating women’s contributions to computing, algorithms, and software leadership.',
  },
  {
    id: 'diwali',
    title: 'Diwali (Festival of Lights)',
    month: 11,
    day: 8,
    category: 'indian-festival',
    summary: 'Wishing teams, collaborators, and families light, health, and meaningful milestones.',
  },
  {
    id: 'constitution-day',
    title: 'Constitution Day (Samvidhan Divas)',
    month: 11,
    day: 26,
    category: 'indian-national',
    summary: 'Marking the adoption of the Constitution of India and civic responsibility.',
  },
  {
    id: 'computer-security-day',
    title: 'Computer Security Day',
    month: 11,
    day: 30,
    category: 'tech-engineering',
    summary: 'Sharing practical security habits: strict validation, least privilege, and token hygiene.',
  },
  {
    id: 'grace-hopper-day',
    title: 'Grace Hopper Birthday (Women in Computing)',
    month: 12,
    day: 9,
    category: 'tech-engineering',
    summary: 'Honoring Rear Admiral Grace Hopper, compiler pioneer and champion of readable code.',
  },
];

/**
 * Normalizes legacy Studio post types onto the canonical scheduler taxonomy.
 */
export function normalizeLinkedinPostType(type: LinkedinPostType): LinkedinCanonicalPostType {
  switch (type) {
    case 'news-commentary':
      return 'news';
    case 'celebration-wish':
      return 'celebration';
    case 'project-showcase':
      return 'project';
    case 'learning-note':
      return 'learning';
    case 'hiring-manager-targeted':
      return 'target-company';
    default:
      return type;
  }
}
