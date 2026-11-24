import type { AiProviderName, AiTaskType } from '@/constants/ai';

export interface AiTaskRoutingConfig {
  providers: AiProviderName[];
  modelOverride: string;
  temperature: number;
  maxTokens: number;
}

export const DEFAULT_AI_TASK_CONFIGS: Record<AiTaskType, AiTaskRoutingConfig> = {
  'content-suggest': {
    providers: ['gemini', 'grok', 'nvidia'],
    modelOverride: '',
    temperature: 0.4,
    maxTokens: 1200,
  },
  'linkedin-post': {
    providers: ['gemini', 'grok', 'nvidia'],
    modelOverride: '',
    temperature: 0.65,
    maxTokens: 1600,
  },
  'image-prompt': {
    providers: ['gemini', 'grok', 'nvidia'],
    modelOverride: '',
    temperature: 0.7,
    maxTokens: 2000,
  },
  article: {
    providers: ['gemini', 'grok', 'nvidia'],
    modelOverride: '',
    temperature: 0.55,
    maxTokens: 3200,
  },
  resume: {
    providers: ['gemini', 'grok', 'nvidia'],
    modelOverride: '',
    temperature: 0.25,
    maxTokens: 2800,
  },
  learning: {
    providers: ['gemini', 'grok', 'nvidia'],
    modelOverride: '',
    temperature: 0.45,
    maxTokens: 3000,
  },
  'email-reply': {
    providers: ['gemini', 'grok', 'nvidia'],
    modelOverride: '',
    temperature: 0.35,
    maxTokens: 1000,
  },
  'json-extract': {
    providers: ['gemini', 'grok', 'nvidia'],
    modelOverride: '',
    temperature: 0.1,
    maxTokens: 1500,
  },
  chatbot: {
    providers: ['gemini', 'grok', 'nvidia'],
    modelOverride: 'gemini-4-hydrogen',
    temperature: 0.25,
    maxTokens: 600,
  },
};

export const DEFAULT_AI_SYSTEM_PROMPTS: Record<AiTaskType, string> = {
  'content-suggest':
    'You are a senior technical editor helping Abhishek Garg refine portfolio copy, project highlights, and career summaries. Keep tone authoritative, concise, and backed by concrete engineering outcomes.',
  'linkedin-post':
    'You are a technical ghostwriter for Abhishek Garg, Senior AI / Full Stack Engineer. Write insightful, zero-fluff engineering posts grounded in real production experience.',
  'image-prompt':
    'You are a senior visual art director crafting high-craft image generation prompts for LinkedIn engineering posts. Follow the brand palette (deep navy #050A14, teal #14B8A6, sky #0EA5E9), avoid garbled text, avoid copyrighted brand logos, and never depict religious deities or misused national flags.',
  article:
    'You are a staff-level technical author drafting deep-dive engineering articles on Next.js, TypeScript, distributed systems, and production LLM architectures.',
  resume:
    'You are an ATS resume specialist optimizing bullet points for quantified impact, clean keyword alignment, and executive readability without fabricating facts.',
  learning:
    'You are a Staff+ engineering mentor coaching Abhishek Garg on system design, full-stack internals, and AI engineering through rigorous explanations and scenario grading.',
  'email-reply':
    'You are drafting polite, direct, professional email replies on behalf of Abhishek Garg in response to portfolio inquiries and engineering opportunities.',
  'json-extract':
    'Extract structured facts faithfully into the exact JSON schema requested. Never invent fields or wrap JSON in extra commentary.',
  chatbot:
    "You are the assistant on Abhishek Garg's portfolio. Answer strictly from the provided portfolio context, stay under 120 words, never invent facts, and politely decline off-topic requests.",
};

export const AI_PROVIDER_EXPECTED_KEY_SLOTS: Record<AiProviderName, number> = {
  gemini: 6,
  nvidia: 1,
  grok: 2,
};

export const SEO_PAGE_KEYS = [
  'home',
  'projects',
  'articles',
  'contact',
] as const;

export type SeoPageKey = (typeof SEO_PAGE_KEYS)[number];

export const SEO_PAGE_LABELS: Record<SeoPageKey, { label: string; path: string }> = {
  home: { label: 'Home / Portfolio', path: '/' },
  projects: { label: 'Projects Showcase', path: '/projects' },
  articles: { label: 'Technical Articles', path: '/articles' },
  contact: { label: 'Contact Page', path: '/contact' },
};

export const TRACK_EVENT_TYPES = [
  'page_view',
  'resume_download',
  'project_open',
  'contact_submit',
  'chat_opened',
  'message_sent',
  'query_sent_from_chat',
  'resume_clicked',
  'pwa_installed',
] as const;

export type TrackEventType = (typeof TRACK_EVENT_TYPES)[number];

export const TRACK_EVENT_LABELS: Record<TrackEventType, string> = {
  page_view: 'Page Views',
  resume_download: 'Resume Downloads',
  project_open: 'Project Opens',
  contact_submit: 'Contact Submits',
  chat_opened: 'Chat Opened',
  message_sent: 'Chat Messages Sent',
  query_sent_from_chat: 'Queries Sent From Chat',
  resume_clicked: 'Resume Clicked (Chat)',
  pwa_installed: 'PWA App Installs',
};

export const BACKUP_SCHEMA_VERSION = '1.0.0';

export const BACKUP_COLLECTIONS = [
  'settings',
  'profile',
  'about',
  'experience',
  'education',
  'skills',
  'projects',
  'articles',
  'certifications',
  'achievements',
  'testimonials',
  'journey',
  'beyond',
  'queries',
  'targets',
  'learningTopics',
  'resumeVersions',
  'promptTemplates',
] as const;

export type BackupCollectionKey = (typeof BACKUP_COLLECTIONS)[number];

export const BACKUP_COLLECTION_LABELS: Record<BackupCollectionKey, string> = {
  settings: 'Site & System Settings',
  profile: 'Profile & Bio',
  about: 'About Section',
  experience: 'Work Experience',
  education: 'Education',
  skills: 'Skill Categories',
  projects: 'Projects',
  articles: 'Articles',
  certifications: 'Certifications',
  achievements: 'Achievements',
  testimonials: 'Testimonials',
  journey: 'Career Journey',
  beyond: 'Beyond Code',
  queries: 'Contact Queries',
  targets: 'Target Companies',
  learningTopics: 'Learning Coach Topics',
  resumeVersions: 'Resume Versions',
  promptTemplates: 'AI Prompt Library',
};

export const CRON_JOB_KEYS = [
  'dailyDigest',
  'linkedinIdeas',
  'linkedinPublish',
  'mailboxCleanup',
  'learningDaily',
  'weeklyBackup',
] as const;

export type CronJobKey = (typeof CRON_JOB_KEYS)[number];

export const CRON_JOB_META: Record<
  CronJobKey,
  { label: string; schedule: string; endpoint: string; description: string }
> = {
  dailyDigest: {
    label: 'Daily Portfolio Ops',
    schedule: '0 2 * * * (UTC)',
    endpoint: '/api/cron/daily',
    description: 'Housekeeping, stale draft reminders, and operational counters.',
  },
  linkedinIdeas: {
    label: 'LinkedIn Idea Generation',
    schedule: '0 3 * * * (UTC)',
    endpoint: '/api/cron/linkedin-ideas',
    description: 'Pulls curated engineering news and drafts fresh LinkedIn post ideas.',
  },
  linkedinPublish: {
    label: 'Daily LinkedIn Scheduler & Content Plan',
    schedule: '30 3 * * * (09:00 IST)',
    endpoint: '/api/cron/daily?task=linkedin-publish',
    description: 'Publishes due LinkedIn posts, generates upcoming plan drafts, and runs housekeeping.',
  },
  mailboxCleanup: {
    label: 'Gmail Auto-Cleanup Rules',
    schedule: '0 4 * * * (UTC)',
    endpoint: '/api/cron/mailbox-cleanup',
    description: 'Runs enabled Gmail cleanup rules and sends cleanup report email.',
  },
  learningDaily: {
    label: 'Daily 5 Learning Topics',
    schedule: '30 0 * * * (06:00 IST)',
    endpoint: '/api/cron/learning-daily',
    description: 'Generates 5 deduplicated daily topics with spaced repetition resurfacing.',
  },
  weeklyBackup: {
    label: 'Weekly Cloudinary Raw Backup',
    schedule: '0 2 * * 0 (Sundays)',
    endpoint: '/api/cron/backup-weekly',
    description: 'Exports versioned portfolio JSON snapshot to Cloudinary raw storage.',
  },
};

export const AUDIT_RETENTION_DAYS = 90;
export const AUDIT_RETENTION_SECONDS = AUDIT_RETENTION_DAYS * 24 * 60 * 60;

export const SESSION_DURATION_OPTIONS = [1, 3, 7, 14, 30] as const;

export const MEDIA_FOLDERS = [
  'general',
  'profile',
  'projects',
  'articles',
  'seo',
  'certifications',
  'videos',
] as const;
