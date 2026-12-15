export const CACHE_TTL = {
  PUBLIC_SECTION_SECONDS: 60,
  PUBLIC_PROFILE_SECONDS: 60,
  SETTINGS_SECONDS: 120,
  AI_COOLDOWN_SECONDS: 300, // 5 minutes cooldown on 429/quota
  PREVIEW_DRAFT_SECONDS: 900, // 15 minutes for signed admin draft previews
} as const;

export const CACHE_KEYS = {
  publicSection: (section: string) => `cache:public:section:${section}`,
  publicSectionPrefix: (section: string) => `cache:public:section:${section}`,
  publicSettings: () => 'cache:public:settings',
  publicHome: () => 'cache:public:home',
  publicProfile: () => 'cache:public:profile',
  publicAbout: () => 'cache:public:about',
  publicCareerClock: () => 'cache:public:career-clock',
  publicJourney: (milestoneType?: string) =>
    milestoneType ? `cache:public:journey:${milestoneType}` : 'cache:public:journey:all',
  publicBeyond: (category?: string, featured?: boolean) =>
    `cache:public:beyond:${category ?? 'all'}:${featured === undefined ? 'any' : String(featured)}`,
  publicExperience: () => 'cache:public:experience',
  publicEducation: () => 'cache:public:education',
  publicCertifications: (issuer?: string, sort?: string) =>
    `cache:public:certifications:${issuer ?? 'all'}:${sort ?? 'newest'}`,
  publicAchievements: (category?: string) =>
    `cache:public:achievements:${category ?? 'all'}`,
  publicTestimonials: (featured?: boolean) =>
    `cache:public:testimonials:${featured === undefined ? 'all' : String(featured)}`,
  publicSkills: (category?: string, q?: string, featured?: boolean) =>
    `cache:public:skills:${category ?? 'all'}:${q ?? ''}:${featured === undefined ? 'any' : String(featured)}`,
  publicProjects: (
    type?: string,
    tag?: string,
    tech?: string,
    q?: string,
    sort?: string,
    featured?: boolean,
    page?: number,
    limit?: number,
  ) =>
    `cache:public:projects:${type ?? 'all'}:${tag ?? ''}:${tech ?? ''}:${q ?? ''}:${sort ?? 'featured'}:${featured === undefined ? 'any' : String(featured)}:${page ?? 1}:${limit ?? 9}`,
  publicProjectDetail: (slug: string) => `cache:public:project:${slug}`,
  publicArticles: (
    q?: string,
    tag?: string,
    category?: string,
    page?: number,
    limit?: number,
  ) =>
    `cache:public:articles:${q ?? ''}:${tag ?? ''}:${category ?? ''}:${page ?? 1}:${limit ?? 6}`,
  publicArticleDetail: (slug: string) => `cache:public:article:${slug}`,
  settings: () => 'cache:system:settings',
  previewDraft: (draftId: string) => `preview:draft:${draftId}`,
  loginRateLimit: (identifierHash: string) => `rl:admin:login:${identifierHash}`,
  publicRateLimit: (bucket: string, ipHash: string) => `rl:public:${bucket}:${ipHash}`,
  aiKeyIndex: (provider: string) => `ai:pool:rr:${provider}`,
  aiKeyCooldown: (provider: string, keyIndex: number) => `ai:pool:cooldown:${provider}:${keyIndex}`,
  aiKeyDead: (provider: string, keyIndex: number) => `ai:pool:dead:${provider}:${keyIndex}`,
  newsCategoryCache: (category: string) => `news:engine:cat:v1:${category}`,
  newsGroundedBudget: (istDate: string) => `news:engine:grounded-budget:${istDate}`,
  newsLastFetched: () => 'news:engine:last-fetched:v1',
  newsProviderMap: () => 'news:engine:providers:v1',
  newsCronCursor: () => 'news:engine:cron-cursor:v1',
  mailboxCleanupCursor: () => 'mailbox:cleanup:cron-cursor:v1',
  aiRoutingConfig: () => 'cache:system:ai-routing:v1',
  adminSessionVersion: () => 'auth:admin:session-version:v1',
  adminActiveSessions: () => 'auth:admin:active-sessions:v1',
  adminPendingTwoFactor: (emailHash: string) => `auth:admin:2fa-pending:${emailHash}`,
  maintenanceState: () => 'cache:system:maintenance:v1',
  cronSwitches: () => 'cache:system:cron-switches:v1',
  tokenRefreshLock: (accountId: string) => `lock:token:refresh:${accountId}`,
  oauthState: (provider: string, stateId: string) => `oauth:state:${provider}:${stateId}`,
  tokenHealthCursor: () => 'cron:token-health:cursor:v1',
  dailyCronCursor: () => 'cron:daily:cursor:v1',
  mailboxCleanupLock: () => 'cron:lock:mailbox-cleanup:v1',
  chatKnowledgeSnapshot: () => 'cache:chatbot:knowledge:v1',
  chatSettings: () => 'cache:chatbot:settings:v1',
  chatDailyAiBudget: (utcDate: string) => `rl:chatbot:global-ai-budget:${utcDate}`,
  chatBudgetAlertSent: (utcDate: string) => `chatbot:alert:budget-sent:${utcDate}`,
  chatWeeklyDigestSent: (isoWeek: string) => `chatbot:cron:weekly-digest:${isoWeek}`,
  chatPendingQuery: (conversationId: string) => `chatbot:pending-query:${conversationId}`,
  linkedinPublishLock: () => 'lock:linkedin:cron:publish:v1',
  linkedinGenerateLock: () => 'lock:linkedin:cron:generate:v1',
  linkedinHousekeepingLock: () => 'lock:linkedin:cron:housekeeping:v1',
  calendarVersion: () => 'cache:calendar:version:v1',
  calendarEvents: (version: string, hash: string) => `cache:calendar:events:v${version}:${hash}`,
  calendarSummary: (version: string, hash: string) => `cache:calendar:summary:v${version}:${hash}`,
  publicNavigationIndex: () => 'cache:public:navigation-index:v1',
} as const;
