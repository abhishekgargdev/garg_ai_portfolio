export const CALENDAR_VIEWS = ['month', 'week', 'day', 'agenda', 'year'] as const;
export type CalendarViewMode = (typeof CALENDAR_VIEWS)[number];

export const CALENDAR_VISIBILITIES = ['admin', 'public'] as const;
export type CalendarVisibility = (typeof CALENDAR_VISIBILITIES)[number];

export const CALENDAR_FILTER_VISIBILITIES = ['all', 'public', 'private'] as const;
export type CalendarFilterVisibility = (typeof CALENDAR_FILTER_VISIBILITIES)[number];

export const CALENDAR_EVENT_TYPES = [
  'linkedin_post',
  'celebration',
  'project',
  'article',
  'achievement',
  'certification',
  'experience',
  'journey',
  'custom',
  'query',
  'chat',
  'learning',
  'cron',
  'token',
] as const;
export type CalendarEventType = (typeof CALENDAR_EVENT_TYPES)[number];

/**
 * Server-enforced allowlist of event types permitted on public views.
 * Internal operational types (query, chat, learning, cron, token) are NEVER allowed publicly.
 */
export const PUBLIC_SAFE_CALENDAR_TYPES = [
  'linkedin_post',
  'celebration',
  'project',
  'article',
  'achievement',
  'certification',
  'experience',
  'journey',
  'custom',
] as const satisfies readonly CalendarEventType[];
export type PublicSafeCalendarEventType = (typeof PUBLIC_SAFE_CALENDAR_TYPES)[number];

export const INTERNAL_ONLY_CALENDAR_TYPES = [
  'query',
  'chat',
  'learning',
  'cron',
  'token',
] as const satisfies readonly CalendarEventType[];

export const CUSTOM_EVENT_TYPES = [
  'custom',
  'achievement',
  'project',
  'article',
  'learning',
] as const;
export type CustomCalendarEventType = (typeof CUSTOM_EVENT_TYPES)[number];

export const CALENDAR_COLOR_KEYS = [
  'teal',
  'sky',
  'indigo',
  'emerald',
  'amber',
  'rose',
  'violet',
  'slate',
] as const;
export type CalendarColorKey = (typeof CALENDAR_COLOR_KEYS)[number];

export const CALENDAR_ICON_KEYS = [
  'linkedin',
  'folder',
  'file-text',
  'trophy',
  'award',
  'briefcase',
  'compass',
  'calendar',
  'inbox',
  'message-square',
  'graduation-cap',
  'clock',
  'key',
  'sparkles',
] as const;
export type CalendarIconKey = (typeof CALENDAR_ICON_KEYS)[number];

export const CALENDAR_EVENT_STATUSES = [
  'published',
  'posted',
  'publishing',
  'scheduled',
  'approved',
  'auto_draft',
  'draft',
  'idea',
  'blocked',
  'failed',
  'skipped',
  'rejected',
  'new',
  'open',
  'resolved',
  'warning',
  'expired',
  'completed',
  'info',
  'computed',
  'verified',
  'needs_review',
  'unverified',
  'manual_override',
] as const;
export type CalendarEventStatus = (typeof CALENDAR_EVENT_STATUSES)[number];

export const CALENDAR_ATTENTION_STATUSES: ReadonlySet<string> = new Set([
  'blocked',
  'failed',
  'auto_draft',
  'warning',
  'expired',
  'new',
  'needs_review',
]);

export interface CalendarEventTypeMeta {
  label: string;
  shortLabel: string;
  colorKey: CalendarColorKey;
  iconKey: CalendarIconKey;
  internalOnly: boolean;
  defaultPublic: boolean;
  description: string;
}

export const CALENDAR_EVENT_TYPE_META: Record<CalendarEventType, CalendarEventTypeMeta> = {
  linkedin_post: {
    label: 'LinkedIn Posts',
    shortLabel: 'LinkedIn',
    colorKey: 'sky',
    iconKey: 'linkedin',
    internalOnly: false,
    defaultPublic: true,
    description: 'Scheduled, drafted, and published LinkedIn posts.',
  },
  celebration: {
    label: 'Celebrations',
    shortLabel: 'Celebration',
    colorKey: 'amber',
    iconKey: 'sparkles',
    internalOnly: false,
    defaultPublic: true,
    description: 'Verified Indian national days, festivals, and tech milestones.',
  },
  project: {
    label: 'Projects',
    shortLabel: 'Project',
    colorKey: 'teal',
    iconKey: 'folder',
    internalOnly: false,
    defaultPublic: true,
    description: 'Portfolio case studies and shipped engineering work.',
  },
  article: {
    label: 'Articles',
    shortLabel: 'Article',
    colorKey: 'indigo',
    iconKey: 'file-text',
    internalOnly: false,
    defaultPublic: true,
    description: 'Published technical articles and engineering write-ups.',
  },
  achievement: {
    label: 'Achievements',
    shortLabel: 'Achievement',
    colorKey: 'amber',
    iconKey: 'trophy',
    internalOnly: false,
    defaultPublic: true,
    description: 'Awards, milestones, speaking, and engineering recognition.',
  },
  certification: {
    label: 'Certifications',
    shortLabel: 'Cert',
    colorKey: 'emerald',
    iconKey: 'award',
    internalOnly: false,
    defaultPublic: true,
    description: 'Verified professional and cloud/AI certifications.',
  },
  experience: {
    label: 'Career Milestones',
    shortLabel: 'Career',
    colorKey: 'violet',
    iconKey: 'briefcase',
    internalOnly: false,
    defaultPublic: true,
    description: 'Role transitions and promotions across engineering career.',
  },
  journey: {
    label: 'Journey',
    shortLabel: 'Journey',
    colorKey: 'teal',
    iconKey: 'compass',
    internalOnly: false,
    defaultPublic: false,
    description: 'Timeline story milestones.',
  },
  custom: {
    label: 'Custom Events',
    shortLabel: 'Event',
    colorKey: 'sky',
    iconKey: 'calendar',
    internalOnly: false,
    defaultPublic: true,
    description: 'Custom talks, launches, deadlines, and personal reminders.',
  },
  query: {
    label: 'Inquiries',
    shortLabel: 'Query',
    colorKey: 'amber',
    iconKey: 'inbox',
    internalOnly: true,
    defaultPublic: false,
    description: 'Incoming portfolio contact queries (admin-only).',
  },
  chat: {
    label: 'Chatbot Sessions',
    shortLabel: 'Chat',
    colorKey: 'slate',
    iconKey: 'message-square',
    internalOnly: true,
    defaultPublic: false,
    description: 'Visitor AI assistant conversations (admin-only).',
  },
  learning: {
    label: 'Learning Logs',
    shortLabel: 'Learning',
    colorKey: 'emerald',
    iconKey: 'graduation-cap',
    internalOnly: true,
    defaultPublic: false,
    description: 'Daily study sessions and topic progress (admin-only).',
  },
  cron: {
    label: 'Cron Runs',
    shortLabel: 'Cron',
    colorKey: 'slate',
    iconKey: 'clock',
    internalOnly: true,
    defaultPublic: false,
    description: 'Automated daily job executions and errors (admin-only).',
  },
  token: {
    label: 'Token Health',
    shortLabel: 'Token',
    colorKey: 'rose',
    iconKey: 'key',
    internalOnly: true,
    defaultPublic: false,
    description: 'OAuth connection expiry reminders and reconnect alerts (admin-only).',
  },
};

export const CALENDAR_DEFAULTS = {
  TIMEZONE: 'Asia/Kolkata',
  CACHE_TTL_SECONDS: 60,
  MAX_RANGE_DAYS: 400,
  RANGE_BUFFER_DAYS: 7,
  DEFAULT_PUBLIC_TYPES: [
    'linkedin_post',
    'celebration',
    'project',
    'article',
    'achievement',
    'certification',
    'experience',
    'custom',
  ] as PublicSafeCalendarEventType[],
  ICS_PROD_ID: '-//Abhishek Garg Portfolio//Activity Calendar//EN',
  ICS_FEED_NAME: 'Abhishek Garg — Activity & Publishing Calendar',
  DEFAULT_PRESETS: [
    {
      id: 'preset_needs_attention',
      name: 'Needs Attention',
      types: ['linkedin_post', 'cron', 'token', 'query'] as CalendarEventType[],
      statuses: ['blocked', 'failed', 'auto_draft', 'warning', 'expired', 'new'],
      visibility: 'all' as CalendarFilterVisibility,
      onlyAttention: true,
      tags: [] as string[],
    },
    {
      id: 'preset_linkedin_pipeline',
      name: 'LinkedIn Pipeline',
      types: ['linkedin_post'] as CalendarEventType[],
      statuses: [] as string[],
      visibility: 'all' as CalendarFilterVisibility,
      onlyAttention: false,
      tags: [] as string[],
    },
    {
      id: 'preset_public_activity',
      name: 'Public Showcase',
      types: [
        'linkedin_post',
        'project',
        'article',
        'achievement',
        'certification',
        'custom',
      ] as CalendarEventType[],
      statuses: [] as string[],
      visibility: 'public' as CalendarFilterVisibility,
      onlyAttention: false,
      tags: [] as string[],
    },
  ],
} as const;
