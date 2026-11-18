export const CELEBRATION_CATEGORIES = [
  'indian-national',
  'indian-festival',
  'tech-engineering',
  'global',
  'religious-global',
  'custom',
] as const;
export type CelebrationCategory = (typeof CELEBRATION_CATEGORIES)[number];

export const CELEBRATION_CATEGORY_LABELS: Record<CelebrationCategory, string> = {
  'indian-national': 'Indian National',
  'indian-festival': 'Indian Festival',
  'tech-engineering': 'Tech & Engineering',
  global: 'Global',
  'religious-global': 'Religious / Global',
  custom: 'Custom',
};

export const CELEBRATION_KINDS = ['fixed', 'computed', 'variable'] as const;
export type CelebrationKind = (typeof CELEBRATION_KINDS)[number];

export const CELEBRATION_KIND_LABELS: Record<CelebrationKind, string> = {
  fixed: 'Fixed',
  computed: 'Computed',
  variable: 'Variable',
};

export const CELEBRATION_RULE_TYPES = ['nth-weekday', 'day-of-year', 'offset-from'] as const;
export type CelebrationRuleType = (typeof CELEBRATION_RULE_TYPES)[number];

export const CELEBRATION_CALENDAR_SYSTEMS = [
  'hindu-lunar',
  'islamic',
  'solar-regional',
  'other',
] as const;
export type CelebrationCalendarSystem = (typeof CELEBRATION_CALENDAR_SYSTEMS)[number];

export const CELEBRATION_OCCURRENCE_STATUSES = [
  'computed',
  'verified',
  'needs_review',
  'unverified',
  'manual_override',
] as const;
export type CelebrationOccurrenceStatus = (typeof CELEBRATION_OCCURRENCE_STATUSES)[number];

export const CELEBRATION_OCCURRENCE_STATUS_LABELS: Record<CelebrationOccurrenceStatus, string> = {
  computed: 'Computed',
  verified: 'Verified',
  needs_review: 'Needs review',
  unverified: 'Unverified',
  manual_override: 'Manual override',
};

export const CELEBRATION_VERIFIED_BY = ['rules', 'ai-grounded', 'admin'] as const;
export type CelebrationVerifiedBy = (typeof CELEBRATION_VERIFIED_BY)[number];

export const CELEBRATION_POST_ON_OPTIONS = ['day', 'eve', 'both'] as const;
export type CelebrationPostOn = (typeof CELEBRATION_POST_ON_OPTIONS)[number];

export const CELEBRATION_DEFAULT_TIMEZONE = 'Asia/Kolkata';
export const CELEBRATION_DEFAULT_AUTHORITY = 'Drik Panchang, New Delhi';
export const CELEBRATION_ROLLING_YEARS_AHEAD = 2;

/**
 * Days before an occurrence when automatic grounded re-verification triggers.
 * For `postOn: 'eve' | 'both'`, an additional verification runs 1 day before.
 */
export const CELEBRATION_VERIFY_WINDOWS_DAYS = [120, 30, 7] as const;
export const CELEBRATION_EVE_VERIFY_DAYS = 1;

export const CELEBRATION_VERIFY_DEFAULTS = {
  MIN_INDEPENDENT_DOMAINS: 2,
  HIGH_CONFIDENCE_THRESHOLD: 0.8,
  FETCH_TIMEOUT_MS: 5_000,
  MAX_GROUNDED_CALLS_PER_VERIFICATION: 2,
  CRON_TIME_BUDGET_MS: 22_000,
  CRON_MAX_VERIFICATIONS_PER_RUN: 5,
  CRON_LOCK_KEY: 'cron:lock:celebration-verify:v1',
  CRON_LOCK_TTL_SECONDS: 240,
} as const;

export const CELEBRATION_AUTHORITY_DOMAINS: readonly string[] = [
  'drikpanchang.com',
  'timeanddate.com',
  'india.gov.in',
  'nationalportal.gov.in',
  'britannica.com',
  'calendarlabs.com',
  'officeholidays.com',
  'panchang.astrosage.com',
  'prokerala.com',
  'hindustantimes.com',
  'timesofindia.indiatimes.com',
  'indianexpress.com',
  'ndtv.com',
  'thehindu.com',
  'islamicfinder.org',
];

export const CELEBRATION_REDIS_KEYS = {
  PUBLIC_YEAR_CACHE: (year: number) => `celebrations:public:year:${year}:v1`,
  PUBLIC_CACHE_TTL_SECONDS: 60 * 30,
} as const;

export const RELIGIOUS_CELEBRATION_POST_GUIDELINES = {
  tone: 'Warm, respectful, inclusive, and grounded in shared human values (gratitude, reflection, unity, fresh beginnings).',
  avoidTopics: [
    'Political commentary or partisan framing',
    'Religious debates or theological comparisons',
    'Hard-selling services or aggressive self-promotion',
    'Stereotypes or caricatured imagery',
  ],
  imageAvoidRules: [
    'No depictions of religious deities, sacred idols, or prophets',
    'No misuse or distortion of national flags, and never place text over a national flag',
    'No text baked inside generated illustrations',
    'Avoid cluttered stock clipart or neon hype aesthetics',
  ],
  sampleTemplates: [
    'Warm wishes to everyone celebrating {{title}}. May this occasion bring peace, good health, and renewed energy to your families and teams.',
    'Wishing colleagues, friends, and communities celebrating {{title}} a joyful and meaningful day. Grateful for the moments that bring us together.',
  ],
} as const;

export interface CelebrationSeedDefinition {
  key: string;
  title: string;
  category: CelebrationCategory;
  kind: CelebrationKind;
  fixed?: { month: number; day: number };
  rule?: {
    type: CelebrationRuleType;
    month?: number;
    weekday?: number;
    n?: number;
    dayOfYear?: number;
    baseKey?: string;
    offsetDays?: number;
  };
  variableInfo?: {
    calendarSystem: CelebrationCalendarSystem;
    authority: string;
    searchHints: string[];
    regionNotes: string;
  };
  observances: Array<{ label: string; offsetDays: number }>;
  summary: string;
  postPolicy: {
    postOn: CelebrationPostOn;
    leadDays: number;
    tone: string;
    avoidTopics: string[];
  };
  imageHints: {
    motifs: string[];
    mood: string;
    avoid: string[];
  };
  regions: string[];
  active: boolean;
  isBuiltIn: boolean;
  /** Optional known baseline dates (YYYY-MM-DD) by year; still verified automatically before posting */
  seedDatesByYear?: Record<number, { date: string; status: 'verified' | 'unverified' }>;
}

/**
 * All 17 migrated entries from the legacy BUILTIN_CELEBRATION_DAYS list.
 * Fixed issues:
 * - Holi -> variable (Hindu lunar; 2025-03-14, 2026-03-04 with Holika Dahan on 2026-03-03)
 * - Diwali -> variable (Hindu lunar)
 * - Programmers' Day -> computed (256th day of year: 13 Sep, or 12 Sep in leap years)
 * - Ada Lovelace Day -> computed (2nd Tuesday of October)
 * - All other 13 entries -> fixed
 */
export const MIGRATED_BUILTIN_CELEBRATIONS: CelebrationSeedDefinition[] = [
  {
    key: 'republic-day',
    title: 'Republic Day (India)',
    category: 'indian-national',
    kind: 'fixed',
    fixed: { month: 1, day: 26 },
    observances: [],
    summary:
      'Celebrating India’s Constitution, digital public infrastructure, and engineering innovation.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Proud, reflective, focused on engineering and digital public goods',
      avoidTopics: ['Partisan politics', 'Commercial promotion'],
    },
    imageHints: {
      motifs: ['abstract geometric saffron-white-green light ribbons', 'modern architectural arch', 'clean navy backdrop'],
      mood: 'dignified, modern, uplifting',
      avoid: ['text on national flag', 'distorted national flag', 'cluttered clipart'],
    },
    regions: ['IN'],
    active: true,
    isBuiltIn: true,
  },
  {
    key: 'national-science-day',
    title: 'National Science Day (India)',
    category: 'indian-national',
    kind: 'fixed',
    fixed: { month: 2, day: 28 },
    observances: [],
    summary: 'Honoring scientific curiosity, research breakthroughs, and applied engineering.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Curious, analytical, celebrating first-principles thinking',
      avoidTopics: ['Pseudoscience', 'Unverified hype'],
    },
    imageHints: {
      motifs: ['prismatic light spectrum', 'subtle optical refraction lines', 'minimal laboratory geometry'],
      mood: 'intellectual, crisp, inspiring',
      avoid: ['generic glowing brain clipart', 'embedded text'],
    },
    regions: ['IN'],
    active: true,
    isBuiltIn: true,
  },
  {
    key: 'womens-day',
    title: 'International Women’s Day (Women in Tech)',
    category: 'tech-engineering',
    kind: 'fixed',
    fixed: { month: 3, day: 8 },
    observances: [],
    summary: 'Highlighting women leaders, engineers, and builders shaping software and AI.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Appreciative, substantive, spotlighting engineering craft and leadership',
      avoidTopics: ['Tokenism', 'Patronizing cliches'],
    },
    imageHints: {
      motifs: ['interlocking geometric nodes', 'warm teal and sky gradient waves', 'modern minimalist composition'],
      mood: 'respectful, empowering, editorial',
      avoid: ['stereotypical pink clipart', 'text overlays in image'],
    },
    regions: ['IN', 'GLOBAL'],
    active: true,
    isBuiltIn: true,
  },
  {
    key: 'holi',
    title: 'Holi',
    category: 'indian-festival',
    kind: 'variable',
    variableInfo: {
      calendarSystem: 'hindu-lunar',
      authority: CELEBRATION_DEFAULT_AUTHORITY,
      searchHints: ['Rangwali Holi', 'Dhulandi', 'Holi date India', 'Holika Dahan'],
      regionNotes:
        'Observed on Phalguna Purnima / Chaitra Krishna Pratipada; Holika Dahan falls on the evening prior (offset -1 day). Regional dates can occasionally vary by 1 day.',
    },
    observances: [{ label: 'Holika Dahan', offsetDays: -1 }],
    summary:
      'Festival of colors — wishing colleagues, teams, and communities joy and fresh energy.',
    postPolicy: {
      postOn: 'both',
      leadDays: 5,
      tone: 'Warm, inclusive, joyful, celebrating fresh starts and teamwork',
      avoidTopics: ['Political commentary', 'Aggressive self-promotion'],
    },
    imageHints: {
      motifs: ['refined abstract gulal pigment bursts on deep navy', 'soft bokeh color particles', 'minimal modern art'],
      mood: 'joyful, vibrant yet tasteful, modern',
      avoid: ['deities', 'stock photos with watermarks', 'baked-in greeting text'],
    },
    regions: ['IN'],
    active: true,
    isBuiltIn: true,
    seedDatesByYear: {
      2025: { date: '2025-03-14', status: 'verified' },
      2026: { date: '2026-03-04', status: 'verified' },
      2027: { date: '2027-03-22', status: 'unverified' },
    },
  },
  {
    key: 'national-tech-day',
    title: 'National Technology Day (India)',
    category: 'indian-national',
    kind: 'fixed',
    fixed: { month: 5, day: 11 },
    observances: [],
    summary: 'Celebrating Indian engineering teams, startups, and deep-tech breakthroughs.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Builder-focused, pragmatic, highlighting production engineering in India',
      avoidTopics: ['Overblown startup hype', 'Partisan politics'],
    },
    imageHints: {
      motifs: ['clean circuit pathways', 'isometric distributed architecture', 'teal and sky precision lines'],
      mood: 'forward-looking, architectural, sharp',
      avoid: ['text on national flag', 'cluttered futuristic sci-fi clichés'],
    },
    regions: ['IN'],
    active: true,
    isBuiltIn: true,
  },
  {
    key: 'world-environment-day',
    title: 'World Environment Day',
    category: 'global',
    kind: 'fixed',
    fixed: { month: 6, day: 5 },
    observances: [],
    summary:
      'Reflecting on energy-efficient software architecture, green cloud computing, and sustainability.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Thoughtful, engineering-grounded (compute efficiency, right-sized infrastructure)',
      avoidTopics: ['Greenwashing', 'Preachy lecturing'],
    },
    imageHints: {
      motifs: ['minimal organic leaf geometry merged with clean server rack lines', 'emerald and teal light'],
      mood: 'calm, balanced, hopeful',
      avoid: ['cliché globe-in-hands stock art', 'embedded text'],
    },
    regions: ['GLOBAL'],
    active: true,
    isBuiltIn: true,
  },
  {
    key: 'world-ai-day',
    title: 'AI Appreciation Day',
    category: 'tech-engineering',
    kind: 'fixed',
    fixed: { month: 7, day: 16 },
    observances: [],
    summary: 'Exploring practical, reliable production AI systems beyond demos and hype.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Pragmatic, systems-oriented, grounded in real production AI trade-offs',
      avoidTopics: ['AI doomerism', 'Unverified AGI hype'],
    },
    imageHints: {
      motifs: ['structured vector lattice', 'clean pipeline node graph', 'deep navy with teal illumination'],
      mood: 'technical, authoritative, crisp',
      avoid: ['glowing humanoid robot faces', 'neon cyberpunk cliché', 'text inside image'],
    },
    regions: ['GLOBAL'],
    active: true,
    isBuiltIn: true,
  },
  {
    key: 'independence-day',
    title: 'Independence Day (India)',
    category: 'indian-national',
    kind: 'fixed',
    fixed: { month: 8, day: 15 },
    observances: [],
    summary: 'Celebrating freedom, self-reliance, and India’s global engineering footprint.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Dignified, grateful, celebrating builders contributing globally from India',
      avoidTopics: ['Partisan politics', 'Sales pitches'],
    },
    imageHints: {
      motifs: ['minimalist sunrise horizon with subtle tricolor light accents', 'clean architectural silhouette'],
      mood: 'proud, serene, elevated',
      avoid: ['text on national flag', 'misuse or distortion of Indian flag'],
    },
    regions: ['IN'],
    active: true,
    isBuiltIn: true,
  },
  {
    key: 'teachers-day',
    title: 'Teachers’ Day (India)',
    category: 'indian-national',
    kind: 'fixed',
    fixed: { month: 9, day: 5 },
    observances: [],
    summary: 'Thanking mentors, senior engineers, and teachers who shape our craft.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Personal, grateful, honoring mentors and code-review teachers',
      avoidTopics: ['Generic platitudes'],
    },
    imageHints: {
      motifs: ['minimalist open notebook and compass geometry', 'warm ambient desk lighting on slate'],
      mood: 'warm, reflective, sincere',
      avoid: ['cartoon chalkboard clipart', 'embedded text'],
    },
    regions: ['IN'],
    active: true,
    isBuiltIn: true,
  },
  {
    key: 'programmers-day',
    title: 'Programmers’ Day (256th Day of the Year)',
    category: 'tech-engineering',
    kind: 'computed',
    rule: { type: 'day-of-year', dayOfYear: 256 },
    observances: [],
    summary:
      '2^8 day celebrating software craft, debugging resilience, and clean architecture.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Craft-focused, relatable to working engineers, subtly witty',
      avoidTopics: ['Gatekeeping', 'Language flame wars'],
    },
    imageHints: {
      motifs: ['binary 8-bit geometric grid', 'minimalist syntax-free editor glass layers', 'teal and sky glow'],
      mood: 'crisp, playful-technical, modern',
      avoid: ['matrix falling green code cliché', 'unreadable AI-garbled text'],
    },
    regions: ['GLOBAL'],
    active: true,
    isBuiltIn: true,
  },
  {
    key: 'engineers-day',
    title: 'Engineers’ Day (India)',
    category: 'tech-engineering',
    kind: 'fixed',
    fixed: { month: 9, day: 15 },
    observances: [],
    summary:
      'Honoring Sir M. Visvesvaraya and engineers turning complex problems into reliable systems.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Respectful, systems-thinking focused, celebrating reliability and craft',
      avoidTopics: ['Cringe memes'],
    },
    imageHints: {
      motifs: ['blueprint structural grid', 'precision bridge and system topology lines', 'deep navy with teal blueprint accents'],
      mood: 'exacting, proud, architectural',
      avoid: ['clipart gears', 'embedded garbled text'],
    },
    regions: ['IN'],
    active: true,
    isBuiltIn: true,
  },
  {
    key: 'gandhi-jayanti',
    title: 'Gandhi Jayanti',
    category: 'indian-national',
    kind: 'fixed',
    fixed: { month: 10, day: 2 },
    observances: [],
    summary: 'Reflecting on simplicity, integrity, and purposeful leadership.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Calm, understated, thoughtful leadership reflection',
      avoidTopics: ['Commercial promotion', 'Political controversy'],
    },
    imageHints: {
      motifs: ['minimal woven linen texture lines', 'serene warm light arc on muted dark slate'],
      mood: 'quiet, dignified, minimalist',
      avoid: ['caricatures', 'promotional badges', 'text inside image'],
    },
    regions: ['IN'],
    active: true,
    isBuiltIn: true,
  },
  {
    key: 'ada-lovelace-day',
    title: 'Ada Lovelace Day (Women in STEM & Tech)',
    category: 'tech-engineering',
    kind: 'computed',
    rule: { type: 'nth-weekday', month: 10, weekday: 2, n: 2 }, // 2nd Tuesday of October
    observances: [],
    summary:
      'Celebrating women’s contributions to computing, algorithms, and software leadership.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Appreciative, historical + modern engineering lens',
      avoidTopics: ['Tokenism'],
    },
    imageHints: {
      motifs: ['analytical engine precision brass-and-teal geometric curves', 'algorithmic flow diagram'],
      mood: 'editorial, timeless, inspiring',
      avoid: ['distorted portraits', 'garbled text'],
    },
    regions: ['GLOBAL'],
    active: true,
    isBuiltIn: true,
  },
  {
    key: 'diwali',
    title: 'Diwali (Festival of Lights)',
    category: 'indian-festival',
    kind: 'variable',
    variableInfo: {
      calendarSystem: 'hindu-lunar',
      authority: CELEBRATION_DEFAULT_AUTHORITY,
      searchHints: ['Diwali', 'Deepavali', 'Lakshmi Puja date India', 'Kartik Amavasya'],
      regionNotes:
        'Main Lakshmi Puja falls on Kartik Amavasya; South India may celebrate Naraka Chaturdashi one day earlier. Always verify exact Amavasya tithi timing in IST.',
    },
    observances: [
      { label: 'Dhanteras', offsetDays: -2 },
      { label: 'Choti Diwali', offsetDays: -1 },
    ],
    summary: 'Wishing teams, collaborators, and families light, health, and meaningful milestones.',
    postPolicy: {
      postOn: 'day',
      leadDays: 5,
      tone: 'Warm, grateful, inclusive, celebrating light, resilience, and community',
      avoidTopics: ['Political commentary', 'Aggressive marketing pitches'],
    },
    imageHints: {
      motifs: ['minimalist warm golden diya flame glow against deep navy', 'subtle geometric rangoli symmetry', 'soft amber bokeh'],
      mood: 'warm, luminous, refined',
      avoid: ['deities or religious idols', 'noisy stock fireworks clipart', 'text inside image'],
    },
    regions: ['IN', 'GLOBAL'],
    active: true,
    isBuiltIn: true,
    seedDatesByYear: {
      2025: { date: '2025-10-20', status: 'verified' },
      2026: { date: '2026-11-08', status: 'verified' },
      2027: { date: '2027-10-29', status: 'unverified' },
    },
  },
  {
    key: 'constitution-day',
    title: 'Constitution Day (Samvidhan Divas)',
    category: 'indian-national',
    kind: 'fixed',
    fixed: { month: 11, day: 26 },
    observances: [],
    summary: 'Marking the adoption of the Constitution of India and civic responsibility.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Civic-minded, grounded, respectful',
      avoidTopics: ['Partisan disputes'],
    },
    imageHints: {
      motifs: ['classical pillar geometry', 'balanced symmetry lines on deep navy', 'subtle gold and teal light'],
      mood: 'solemn, structured, respectful',
      avoid: ['text on national flag', 'garbled text'],
    },
    regions: ['IN'],
    active: true,
    isBuiltIn: true,
  },
  {
    key: 'computer-security-day',
    title: 'Computer Security Day',
    category: 'tech-engineering',
    kind: 'fixed',
    fixed: { month: 11, day: 30 },
    observances: [],
    summary:
      'Sharing practical security habits: strict validation, least privilege, and token hygiene.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Actionable, engineering-focused security checklist',
      avoidTopics: ['Fear-mongering', 'Exploit instructions'],
    },
    imageHints: {
      motifs: ['minimal geometric shield mesh', 'encrypted key topology', 'deep navy with teal perimeter glow'],
      mood: 'reassuring, disciplined, modern',
      avoid: ['hooded hacker in dark room cliché', 'embedded text'],
    },
    regions: ['GLOBAL'],
    active: true,
    isBuiltIn: true,
  },
  {
    key: 'grace-hopper-day',
    title: 'Grace Hopper Birthday (Women in Computing)',
    category: 'tech-engineering',
    kind: 'fixed',
    fixed: { month: 12, day: 9 },
    observances: [],
    summary:
      'Honoring Rear Admiral Grace Hopper, compiler pioneer and champion of readable code.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Appreciative, focused on compilers, abstraction, and readable software',
      avoidTopics: ['Generic trivia without engineering insight'],
    },
    imageHints: {
      motifs: ['clean compiler AST diagram geometry', 'nautical compass meets minimalist code structure'],
      mood: 'respectful, sharp, editorial',
      avoid: ['distorted portraits', 'garbled code text'],
    },
    regions: ['GLOBAL'],
    active: true,
    isBuiltIn: true,
  },
];

/**
 * Suggested starter festivals seeded as `active: false` so the admin can enable them with one click.
 */
export const SUGGESTED_STARTER_CELEBRATIONS: CelebrationSeedDefinition[] = [
  {
    key: 'makar-sankranti',
    title: 'Makar Sankranti',
    category: 'indian-festival',
    kind: 'variable',
    variableInfo: {
      calendarSystem: 'solar-regional',
      authority: CELEBRATION_DEFAULT_AUTHORITY,
      searchHints: ['Makar Sankranti', 'Uttarayan', 'Sankranti date India'],
      regionNotes: 'Usually Jan 14, occasionally Jan 15 depending on solar transit timing (Sankranti moment).',
    },
    observances: [],
    summary: 'Harvest festival marking the sun’s northward transition — wishing warmth and abundance.',
    postPolicy: {
      postOn: 'day',
      leadDays: 4,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['minimalist geometric kites in crisp winter sky gradient', 'warm golden sun arc'],
      mood: 'bright, uplifting, clean',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['IN'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'maha-shivaratri',
    title: 'Maha Shivaratri',
    category: 'indian-festival',
    kind: 'variable',
    variableInfo: {
      calendarSystem: 'hindu-lunar',
      authority: CELEBRATION_DEFAULT_AUTHORITY,
      searchHints: ['Maha Shivaratri', 'Mahashivratri date India'],
      regionNotes: 'Observed on Phalguna / Magha Krishna Chaturdashi (Nishita Kaal timing).',
    },
    observances: [],
    summary: 'Wishing peace, stillness, and inner clarity to everyone observing Maha Shivaratri.',
    postPolicy: {
      postOn: 'day',
      leadDays: 4,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['serene crescent moon over minimalist mountain silhouette', 'deep indigo and silver light'],
      mood: 'contemplative, peaceful, minimal',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['IN'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'ugadi-gudi-padwa',
    title: 'Ugadi / Gudi Padwa',
    category: 'indian-festival',
    kind: 'variable',
    variableInfo: {
      calendarSystem: 'hindu-lunar',
      authority: CELEBRATION_DEFAULT_AUTHORITY,
      searchHints: ['Ugadi', 'Gudi Padwa', 'Chaitra Shukla Pratipada date India'],
      regionNotes: 'New Year festival across Karnataka, Andhra Pradesh, Telangana, and Maharashtra.',
    },
    observances: [],
    summary: 'Celebrating new beginnings, fresh goals, and prosperity for Ugadi and Gudi Padwa.',
    postPolicy: {
      postOn: 'day',
      leadDays: 4,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['minimalist mango-leaf toran motif', 'warm sunrise amber and teal accents'],
      mood: 'fresh, celebratory, warm',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['IN'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'ram-navami',
    title: 'Ram Navami',
    category: 'indian-festival',
    kind: 'variable',
    variableInfo: {
      calendarSystem: 'hindu-lunar',
      authority: CELEBRATION_DEFAULT_AUTHORITY,
      searchHints: ['Ram Navami', 'Rama Navami date India'],
      regionNotes: 'Observed on Chaitra Shukla Navami; check Madhyahna timing in IST.',
    },
    observances: [],
    summary: 'Wishing integrity, harmony, and peace to all celebrating Ram Navami.',
    postPolicy: {
      postOn: 'day',
      leadDays: 4,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['warm golden dawn rays', 'minimal lotus-inspired architectural geometry'],
      mood: 'serene, respectful, luminous',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['IN'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'eid-al-fitr',
    title: 'Eid al-Fitr',
    category: 'religious-global',
    kind: 'variable',
    variableInfo: {
      calendarSystem: 'islamic',
      authority: CELEBRATION_DEFAULT_AUTHORITY,
      searchHints: ['Eid al-Fitr', 'Eid ul Fitr date India', 'Shawwal moon sighting India'],
      regionNotes:
        'Subject to crescent moon sighting (Hilal); Indian dates frequently fall one day after Saudi/Gulf dates. Always confirm close to the date.',
    },
    observances: [{ label: 'Chand Raat', offsetDays: -1 }],
    summary: 'Eid Mubarak — wishing colleagues, friends, and families peace, gratitude, and joy.',
    postPolicy: {
      postOn: 'day',
      leadDays: 4,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['refined crescent moon and subtle geometric lantern glow', 'deep navy with warm gold and teal accents'],
      mood: 'peaceful, celebratory, elegant',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['IN', 'GLOBAL'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'eid-al-adha',
    title: 'Eid al-Adha',
    category: 'religious-global',
    kind: 'variable',
    variableInfo: {
      calendarSystem: 'islamic',
      authority: CELEBRATION_DEFAULT_AUTHORITY,
      searchHints: ['Eid al-Adha', 'Bakrid date India', 'Eid ul Adha India'],
      regionNotes: 'Observed on 10 Dhu al-Hijjah; subject to lunar sighting in India.',
    },
    observances: [],
    summary: 'Wishing compassion, generosity, and peace to everyone celebrating Eid al-Adha.',
    postPolicy: {
      postOn: 'day',
      leadDays: 4,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['minimalist geometric star pattern', 'soft lantern light over deep navy backdrop'],
      mood: 'respectful, calm, warm',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['IN', 'GLOBAL'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'raksha-bandhan',
    title: 'Raksha Bandhan',
    category: 'indian-festival',
    kind: 'variable',
    variableInfo: {
      calendarSystem: 'hindu-lunar',
      authority: CELEBRATION_DEFAULT_AUTHORITY,
      searchHints: ['Raksha Bandhan', 'Rakhi date India'],
      regionNotes: 'Observed on Shravana Purnima; Bhadra timing can shift celebration hours.',
    },
    observances: [],
    summary: 'Celebrating bonds of trust, support, and family on Raksha Bandhan.',
    postPolicy: {
      postOn: 'day',
      leadDays: 4,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['delicate woven silk thread ribbon geometry', 'warm amber and teal minimal palette'],
      mood: 'warm, affectionate, tasteful',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['IN'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'janmashtami',
    title: 'Janmashtami',
    category: 'indian-festival',
    kind: 'variable',
    variableInfo: {
      calendarSystem: 'hindu-lunar',
      authority: CELEBRATION_DEFAULT_AUTHORITY,
      searchHints: ['Krishna Janmashtami', 'Janmashtami date India'],
      regionNotes: 'Smarta and ISKCON observances can occasionally differ by 1 day; verify New Delhi panchang.',
    },
    observances: [],
    summary: 'Wishing joy, wisdom, and harmony to everyone celebrating Janmashtami.',
    postPolicy: {
      postOn: 'day',
      leadDays: 4,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['minimal abstract peacock-feather color curves', 'deep midnight blue and emerald-teal light'],
      mood: 'serene, artistic, tasteful',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['IN'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'ganesh-chaturthi',
    title: 'Ganesh Chaturthi',
    category: 'indian-festival',
    kind: 'variable',
    variableInfo: {
      calendarSystem: 'hindu-lunar',
      authority: CELEBRATION_DEFAULT_AUTHORITY,
      searchHints: ['Ganesh Chaturthi', 'Vinayaka Chaturthi date India'],
      regionNotes: 'Observed on Bhadrapada Shukla Chaturthi.',
    },
    observances: [],
    summary: 'Wishing auspicious beginnings, wisdom, and smooth journeys on Ganesh Chaturthi.',
    postPolicy: {
      postOn: 'day',
      leadDays: 4,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['warm festive marigold-inspired geometric bokeh', 'soft amber glow on deep navy'],
      mood: 'auspicious, warm, refined',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['IN'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'navratri',
    title: 'Sharad Navratri',
    category: 'indian-festival',
    kind: 'variable',
    variableInfo: {
      calendarSystem: 'hindu-lunar',
      authority: CELEBRATION_DEFAULT_AUTHORITY,
      searchHints: ['Sharad Navratri start date India', 'Navratri Ghatasthapana'],
      regionNotes: 'Nine-night festival starting Ashwin Shukla Pratipada.',
    },
    observances: [],
    summary: 'Wishing strength, creativity, and vibrant energy as Navratri begins.',
    postPolicy: {
      postOn: 'day',
      leadDays: 4,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['concentric rhythmic light arcs', 'warm crimson-amber and teal palette on dark canvas'],
      mood: 'energetic, graceful, modern',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['IN'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'dussehra',
    title: 'Dussehra (Vijayadashami)',
    category: 'indian-festival',
    kind: 'variable',
    variableInfo: {
      calendarSystem: 'hindu-lunar',
      authority: CELEBRATION_DEFAULT_AUTHORITY,
      searchHints: ['Dussehra', 'Vijayadashami date India'],
      regionNotes: 'Observed on Ashwin Shukla Dashami following Navratri.',
    },
    observances: [],
    summary: 'Celebrating clarity, perseverance, and the triumph of good over doubt on Vijayadashami.',
    postPolicy: {
      postOn: 'day',
      leadDays: 4,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['radiant golden horizon lines', 'clean geometric arrow/light beam motif'],
      mood: 'uplifting, resolute, refined',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['IN'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'guru-nanak-jayanti',
    title: 'Guru Nanak Jayanti (Gurpurab)',
    category: 'indian-festival',
    kind: 'variable',
    variableInfo: {
      calendarSystem: 'hindu-lunar',
      authority: CELEBRATION_DEFAULT_AUTHORITY,
      searchHints: ['Guru Nanak Jayanti', 'Gurpurab date India', 'Kartik Purnima'],
      regionNotes: 'Observed on Kartik Purnima.',
    },
    observances: [],
    summary: 'Remembering timeless values of humility, service, and shared humanity on Gurpurab.',
    postPolicy: {
      postOn: 'day',
      leadDays: 4,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['serene golden reflection over calm water lines', 'soft luminous dawn horizon'],
      mood: 'peaceful, humble, luminous',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['IN', 'GLOBAL'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'onam',
    title: 'Onam (Thiruvonam)',
    category: 'indian-festival',
    kind: 'variable',
    variableInfo: {
      calendarSystem: 'solar-regional',
      authority: CELEBRATION_DEFAULT_AUTHORITY,
      searchHints: ['Thiruvonam', 'Onam date Kerala India'],
      regionNotes: 'Main Thiruvonam day in the Malayalam month of Chingam.',
    },
    observances: [],
    summary: 'Wishing harvest joy, harmony, and prosperity to everyone celebrating Onam.',
    postPolicy: {
      postOn: 'day',
      leadDays: 4,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['minimal radial floral symmetry inspired by Pookalam', 'warm gold, ivory, and teal accents'],
      mood: 'festive, harmonious, editorial',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['IN'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'new-year',
    title: 'New Year’s Day',
    category: 'global',
    kind: 'fixed',
    fixed: { month: 1, day: 1 },
    observances: [{ label: 'New Year’s Eve', offsetDays: -1 }],
    summary: 'Reflecting on lessons from the past year and setting clear engineering priorities ahead.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: 'Forward-looking, grounded, concise reflection',
      avoidTopics: ['Cliche resolutions'],
    },
    imageHints: {
      motifs: ['clean horizon sunrise over minimalist geometric landscape', 'teal and sky dawn light'],
      mood: 'optimistic, clear, focused',
      avoid: ['cluttered party clipart', 'embedded text'],
    },
    regions: ['GLOBAL'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'christmas',
    title: 'Christmas',
    category: 'religious-global',
    kind: 'fixed',
    fixed: { month: 12, day: 25 },
    observances: [{ label: 'Christmas Eve', offsetDays: -1 }],
    summary: 'Wishing colleagues, collaborators, and families warmth, rest, and a joyful Christmas.',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['minimalist winter pine geometry', 'warm ambient bokeh lights on deep midnight navy'],
      mood: 'cozy, warm, understated',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['GLOBAL', 'IN'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'baisakhi',
    title: 'Baisakhi (Vaisakhi)',
    category: 'indian-festival',
    kind: 'fixed',
    fixed: { month: 4, day: 14 },
    observances: [],
    summary:
      'Harvest festival celebrating renewal and community. (Fixed in most years on Apr 13/14 — verify solar transit timing.)',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['minimalist golden wheat field geometric waves', 'warm amber sunlight'],
      mood: 'joyful, abundant, crisp',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['IN'],
    active: false,
    isBuiltIn: true,
  },
  {
    key: 'pongal',
    title: 'Pongal (Thai Pongal)',
    category: 'indian-festival',
    kind: 'fixed',
    fixed: { month: 1, day: 14 },
    observances: [],
    summary:
      'Harvest festival of gratitude and renewal. (Fixed in most years on Jan 14/15 — verify solar transit timing.)',
    postPolicy: {
      postOn: 'day',
      leadDays: 3,
      tone: RELIGIOUS_CELEBRATION_POST_GUIDELINES.tone,
      avoidTopics: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.avoidTopics],
    },
    imageHints: {
      motifs: ['minimalist terracotta warmth and sunrise geometric rays', 'clean modern editorial aesthetic'],
      mood: 'grateful, warm, bright',
      avoid: [...RELIGIOUS_CELEBRATION_POST_GUIDELINES.imageAvoidRules],
    },
    regions: ['IN'],
    active: false,
    isBuiltIn: true,
  },
];

export const ALL_SEED_CELEBRATIONS: CelebrationSeedDefinition[] = [
  ...MIGRATED_BUILTIN_CELEBRATIONS,
  ...SUGGESTED_STARTER_CELEBRATIONS,
];
