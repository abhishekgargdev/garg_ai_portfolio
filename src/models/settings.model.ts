import mongoose, { Schema, type Model } from 'mongoose';
import { DEFAULT_AI_ROUTING, type AiProviderName, type AiTaskType } from '@/constants/ai';
import {
  DEFAULT_SECTION_ORDER,
  DEFAULT_SECTION_VISIBILITY,
  type PortfolioSectionKey,
} from '@/constants/sections';
import {
  DEFAULT_AI_TASK_CONFIGS,
  type AiTaskRoutingConfig,
  type CronJobKey,
} from '@/constants/system';
import { CALENDAR_DEFAULTS } from '@/constants/calendar';
import { DEFAULT_NAVIGATION_CONFIG } from '@/constants/navigation';
import { DEFAULT_MAILBOX_AUTOMATION_SETTINGS } from '@/lib/validators/mailboxes';
import { DEFAULT_NEWS_ENGINE_SETTINGS } from '@/lib/validators/news';
import type { CalendarStoredSettings } from '@/types/calendar';
import type { MailboxAutomationSettings } from '@/types/mailboxes';
import type { NavigationConfig } from '@/types/navigation';
import type { NewsEngineSettings } from '@/types/news';
import type { SeoSettings, SocialLink } from '@/types/settings';
import type {
  BackupScheduleConfig,
  PageSeoEntry,
  PwaSettingsConfig,
  SeoJsonLdPerson,
  SeoRobotsConfig,
} from '@/types/system';

export const DEFAULT_PWA_SETTINGS: PwaSettingsConfig = {
  appName: 'Abhishek Garg — Portfolio',
  shortName: 'Abhishek',
  themeColor: '#0B1220',
  backgroundColor: '#070B14',
  installBannerEnabled: true,
  offlineMessage: 'You are currently offline. Recently visited portfolio pages remain readable, and contact inquiries will automatically send once your connection returns.',
};

export const DEFAULT_CALENDAR_SETTINGS: CalendarStoredSettings = {
  publicEnabled: true,
  publicTypes: [...CALENDAR_DEFAULTS.DEFAULT_PUBLIC_TYPES],
  timezone: CALENDAR_DEFAULTS.TIMEZONE,
  icalTokenHash: null,
  icalTokenPrefix: null,
  icalTokenRotatedAt: null,
  savedPresets: CALENDAR_DEFAULTS.DEFAULT_PRESETS.map((p) => ({
    ...p,
    types: [...p.types],
    statuses: [...p.statuses],
    tags: [...p.tags],
  })),
};

export const DEFAULT_SOCIALS: SocialLink[] = [
  {
    platform: 'github',
    label: 'GitHub',
    url: 'https://github.com/abhishekgargdev',
    visible: true,
  },
  {
    platform: 'linkedin',
    label: 'LinkedIn',
    url: 'https://www.linkedin.com/in/abhishek-garg-89b9611b3',
    visible: true,
  },
  {
    platform: 'website',
    label: 'Portfolio',
    url: 'https://abhishek-garg-portfolio-pearl.vercel.app',
    visible: true,
  },
  {
    platform: 'email',
    label: 'Email',
    url: 'mailto:abhishekgarg959@gmail.com',
    visible: true,
  },
];

export const DEFAULT_SEO_SETTINGS: SeoSettings = {
  title: 'Abhishek Garg — Senior AI & Full Stack Engineer',
  description:
    'Portfolio of Abhishek Garg, Senior AI / Full Stack Engineer specializing in MERN, Next.js, TypeScript, Node.js, and production LLM integrations.',
  keywords: [
    'Abhishek Garg',
    'Senior Full Stack Engineer',
    'AI Engineer',
    'Next.js',
    'TypeScript',
    'Node.js',
    'MERN',
    'LLM Integrations',
  ],
  ogImage: '/opengraph-image',
  jobTitle: 'Senior AI / Full Stack Engineer',
};

export const DEFAULT_CRON_SWITCHES: Record<CronJobKey, boolean> = {
  dailyDigest: true,
  linkedinIdeas: true,
  linkedinPublish: true,
  mailboxCleanup: true,
  learningDaily: true,
  weeklyBackup: true,
};

export const DEFAULT_SEO_PAGES: PageSeoEntry[] = [
  {
    pageKey: 'home',
    title: 'Abhishek Garg — Senior AI & Full Stack Engineer',
    description:
      'Explore production AI systems, full-stack MERN & Next.js architecture, case studies, and engineering articles by Abhishek Garg.',
    ogImage: '/opengraph-image',
    canonical: '/',
    twitterCard: 'summary_large_image',
    robotsIndex: true,
    robotsFollow: true,
  },
  {
    pageKey: 'projects',
    title: 'Projects — Abhishek Garg',
    description:
      'Production case studies in Next.js, TypeScript, distributed Node.js backends, and multi-provider LLM integrations.',
    ogImage: '/opengraph-image',
    canonical: '/projects',
    twitterCard: 'summary_large_image',
    robotsIndex: true,
    robotsFollow: true,
  },
  {
    pageKey: 'articles',
    title: 'Technical Articles — Abhishek Garg',
    description:
      'Deep-dive essays on full-stack engineering, AI system design, performance tuning, and TypeScript architecture.',
    ogImage: '/opengraph-image',
    canonical: '/articles',
    twitterCard: 'summary_large_image',
    robotsIndex: true,
    robotsFollow: true,
  },
  {
    pageKey: 'contact',
    title: 'Contact — Abhishek Garg',
    description:
      'Reach out to Abhishek Garg for senior engineering roles, architecture reviews, or AI integration consulting.',
    ogImage: '/opengraph-image',
    canonical: '/contact',
    twitterCard: 'summary',
    robotsIndex: true,
    robotsFollow: true,
  },
];

export const DEFAULT_SEO_JSON_LD: SeoJsonLdPerson = {
  name: 'Abhishek Garg',
  jobTitle: 'Senior AI / Full Stack Engineer',
  url: 'https://abhishek-garg-portfolio-pearl.vercel.app',
  image: '/opengraph-image',
  email: 'abhishekgarg959@gmail.com',
  description:
    'Senior AI Engineer at Bajaj Finserv & Senior Full Stack Developer building scalable MERN, Next.js, TypeScript, Node.js, and production LLM applications.',
  worksFor: 'Bajaj Finserv',
  addressLocality: 'Kaithal, Haryana, India',
  sameAs: [
    'https://github.com/abhishekgargdev',
    'https://www.linkedin.com/in/abhishek-garg-89b9611b3',
  ],
  knowsAbout: [
    'Next.js',
    'React.js',
    'TypeScript',
    'Node.js',
    'NestJS',
    'Python',
    'MongoDB',
    'PostgreSQL',
    'Redis',
    'LLM Integrations',
    'System Design',
  ],
};

export const DEFAULT_SEO_ROBOTS: SeoRobotsConfig = {
  allowIndexing: true,
  disallowPaths: ['/admin', '/api/admin', '/preview'],
  customRules: '',
};

export const DEFAULT_BACKUP_SCHEDULE: BackupScheduleConfig = {
  weeklyEnabled: true,
  retentionCount: 8,
};

export interface SettingsDocument {
  _id: mongoose.Types.ObjectId;
  singletonKey: 'global';
  siteName: string;
  tagline: string;
  contactEmail: string;
  availability: string;
  socials: SocialLink[];
  sectionOrder: PortfolioSectionKey[];
  sectionVisibility: Record<PortfolioSectionKey, boolean>;
  seo: SeoSettings & {
    canonicalBase?: string;
    twitterCard?: 'summary' | 'summary_large_image';
    twitterHandle?: string;
  };
  seoPages?: PageSeoEntry[];
  seoJsonLd?: SeoJsonLdPerson;
  seoRobots?: SeoRobotsConfig;
  themeDefault: 'dark' | 'light' | 'system';
  maintenanceMode: boolean;
  maintenanceMessage: string;
  twoFactorEnabled: boolean;
  twoFactorSecretEncrypted?: string;
  sessionDurationDays: number;
  sessionVersion: number;
  cronSwitches: Record<CronJobKey, boolean>;
  backupSchedule: BackupScheduleConfig;
  aiRouting: Record<AiTaskType, AiProviderName[]>;
  aiTaskConfigs?: Record<AiTaskType, AiTaskRoutingConfig>;
  aiCooldownMinutes: number;
  newsEngine?: NewsEngineSettings;
  mailboxAutomation?: MailboxAutomationSettings;
  calendar?: CalendarStoredSettings;
  navigation?: NavigationConfig;
  pwa?: PwaSettingsConfig;
  claimedAdminPasswordHash?: string;
  createdAt: Date;
  updatedAt: Date;
}

const socialLinkSchema = new Schema<SocialLink>(
  {
    platform: {
      type: String,
      enum: ['github', 'linkedin', 'email', 'x', 'website', 'youtube'],
      required: true,
    },
    label: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    visible: { type: Boolean, default: true },
  },
  { _id: false },
);

const seoSubSchema = new Schema(
  {
    title: { type: String, default: DEFAULT_SEO_SETTINGS.title },
    description: { type: String, default: DEFAULT_SEO_SETTINGS.description },
    keywords: { type: [String], default: () => [...DEFAULT_SEO_SETTINGS.keywords] },
    ogImage: { type: String, default: DEFAULT_SEO_SETTINGS.ogImage },
    canonicalBase: { type: String, default: '' },
    twitterCard: { type: String, enum: ['summary', 'summary_large_image'], default: 'summary_large_image' },
    twitterHandle: { type: String, default: '' },
    jobTitle: { type: String, default: DEFAULT_SEO_SETTINGS.jobTitle },
  },
  { _id: false },
);

const settingsSchema = new Schema<SettingsDocument>(
  {
    singletonKey: {
      type: String,
      default: 'global',
      unique: true,
      immutable: true,
    },
    siteName: {
      type: String,
      default: 'Abhishek Garg',
      trim: true,
    },
    tagline: {
      type: String,
      default: 'Senior AI & Full Stack Engineer · MERN, Next.js, TypeScript, Node.js & LLM Systems',
      trim: true,
    },
    contactEmail: {
      type: String,
      default: 'abhishekgarg959@gmail.com',
      trim: true,
    },
    availability: {
      type: String,
      default: 'Open to Staff / Senior AI & Full Stack roles and select advisory engagements',
      trim: true,
    },
    socials: {
      type: [socialLinkSchema],
      default: () => DEFAULT_SOCIALS.map((item) => ({ ...item })),
    },
    sectionOrder: {
      type: [String],
      default: () => [...DEFAULT_SECTION_ORDER],
    },
    sectionVisibility: {
      type: Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_SECTION_VISIBILITY }),
    },
    seo: {
      type: seoSubSchema,
      default: () => ({ ...DEFAULT_SEO_SETTINGS }),
    },
    seoPages: {
      type: Schema.Types.Mixed,
      default: () => DEFAULT_SEO_PAGES.map((p) => ({ ...p })),
    },
    seoJsonLd: {
      type: Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_SEO_JSON_LD }),
    },
    seoRobots: {
      type: Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_SEO_ROBOTS }),
    },
    themeDefault: {
      type: String,
      enum: ['dark', 'light', 'system'],
      default: 'dark',
    },
    maintenanceMode: {
      type: Boolean,
      default: false,
    },
    maintenanceMessage: {
      type: String,
      default:
        'Scheduled portfolio upgrade in progress. Fresh case studies and architecture notes will be back online shortly.',
      trim: true,
    },
    twoFactorEnabled: {
      type: Boolean,
      default: false,
    },
    twoFactorSecretEncrypted: {
      type: String,
    },
    sessionDurationDays: {
      type: Number,
      default: 7,
      min: 1,
      max: 30,
    },
    sessionVersion: {
      type: Number,
      default: 1,
      min: 1,
    },
    cronSwitches: {
      type: Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_CRON_SWITCHES }),
    },
    backupSchedule: {
      type: Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_BACKUP_SCHEDULE }),
    },
    aiRouting: {
      type: Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_AI_ROUTING }),
    },
    aiTaskConfigs: {
      type: Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_AI_TASK_CONFIGS }),
    },
    aiCooldownMinutes: {
      type: Number,
      default: 5,
      min: 1,
      max: 120,
    },
    newsEngine: {
      type: Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_NEWS_ENGINE_SETTINGS }),
    },
    mailboxAutomation: {
      type: Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_MAILBOX_AUTOMATION_SETTINGS }),
    },
    calendar: {
      type: Schema.Types.Mixed,
      default: () => ({
        ...DEFAULT_CALENDAR_SETTINGS,
        publicTypes: [...DEFAULT_CALENDAR_SETTINGS.publicTypes],
        savedPresets: DEFAULT_CALENDAR_SETTINGS.savedPresets.map((p) => ({
          ...p,
          types: [...p.types],
          statuses: [...p.statuses],
          tags: [...p.tags],
        })),
      }),
    },
    navigation: {
      type: Schema.Types.Mixed,
      default: () => ({
        ...DEFAULT_NAVIGATION_CONFIG,
        navItems: DEFAULT_NAVIGATION_CONFIG.navItems.map((item) => ({ ...item })),
      }),
    },
    pwa: {
      type: Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_PWA_SETTINGS }),
    },
    claimedAdminPasswordHash: {
      type: String,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const SettingsModel: Model<SettingsDocument> =
  (mongoose.models.Settings as Model<SettingsDocument>) ||
  mongoose.model<SettingsDocument>('Settings', settingsSchema);
