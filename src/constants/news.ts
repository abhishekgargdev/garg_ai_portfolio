export const NEWS_MODES = ['ai-grounded', 'rss-only'] as const;
export type NewsMode = (typeof NEWS_MODES)[number];

export const NEWS_CATEGORIES = [
  'top-news',
  'tech-ai',
  'web-js',
  'cloud-devops',
  'fintech',
  'celebration',
  'target-companies',
] as const;
export type NewsCategory = (typeof NEWS_CATEGORIES)[number];

export const NEWS_SOURCE_TYPES = [
  'ai-grounded',
  'rss',
  'hn',
  'devto',
  'celebration',
  'company',
] as const;
export type NewsSourceType = (typeof NEWS_SOURCE_TYPES)[number];

export interface NewsCategoryDefinition {
  id: NewsCategory;
  label: string;
  shortLabel: string;
  description: string;
  defaultKeywords: string[];
  googleNewsQuery: string;
  defaultMaxAgeDays: number;
  usesGroundedSearch: boolean;
}

export const NEWS_CATEGORY_DEFINITIONS: Record<NewsCategory, NewsCategoryDefinition> = {
  'top-news': {
    id: 'top-news',
    label: 'Top News Today (India + World)',
    shortLabel: 'Top News',
    description: 'High-impact global and Indian technology, economy, and software industry stories.',
    defaultKeywords: ['India tech', 'AI regulation', 'global tech', 'software industry'],
    googleNewsQuery: 'India technology OR global tech news',
    defaultMaxAgeDays: 2,
    usesGroundedSearch: true,
  },
  'tech-ai': {
    id: 'tech-ai',
    label: 'Trending Tech & AI/LLM',
    shortLabel: 'AI & LLM',
    description: 'LLMs, agent frameworks, inference benchmarks, RAG, and production AI releases.',
    defaultKeywords: ['LLM', 'OpenAI', 'Anthropic', 'Gemini', 'AI agents', 'RAG'],
    googleNewsQuery: 'LLM OR generative AI OR OpenAI OR Anthropic OR Gemini',
    defaultMaxAgeDays: 2,
    usesGroundedSearch: true,
  },
  'web-js': {
    id: 'web-js',
    label: 'Web Dev & JavaScript Ecosystem',
    shortLabel: 'Web & JS',
    description: 'Next.js, React, TypeScript, Node.js, web standards, and browser performance.',
    defaultKeywords: ['Next.js', 'React', 'TypeScript', 'Node.js', 'Tailwind CSS'],
    googleNewsQuery: 'Next.js OR React OR TypeScript OR Node.js release',
    defaultMaxAgeDays: 2,
    usesGroundedSearch: true,
  },
  'cloud-devops': {
    id: 'cloud-devops',
    label: 'Cloud & DevOps',
    shortLabel: 'Cloud & DevOps',
    description: 'AWS, Azure, Kubernetes, Docker, CI/CD, serverless, and distributed reliability.',
    defaultKeywords: ['AWS', 'Azure DevOps', 'Kubernetes', 'Docker', 'serverless', 'observability'],
    googleNewsQuery: 'AWS OR Azure OR Kubernetes OR DevOps engineering',
    defaultMaxAgeDays: 2,
    usesGroundedSearch: true,
  },
  fintech: {
    id: 'fintech',
    label: 'Fintech & Financial Systems',
    shortLabel: 'Fintech',
    description: 'India UPI, RBI digital lending, payments infrastructure, fraud detection, and banking AI.',
    defaultKeywords: ['fintech India', 'UPI', 'digital banking', 'payments', 'AI in finance'],
    googleNewsQuery: 'India fintech OR UPI OR banking AI OR payments infrastructure',
    defaultMaxAgeDays: 2,
    usesGroundedSearch: true,
  },
  celebration: {
    id: 'celebration',
    label: 'Celebration-Day Context',
    shortLabel: 'Celebrations',
    description: 'Upcoming Indian national days, festivals, and global engineering days within 14 days.',
    defaultKeywords: ['Indian festivals', 'Engineers Day', 'Programmers Day'],
    googleNewsQuery: '',
    defaultMaxAgeDays: 14,
    usesGroundedSearch: false,
  },
  'target-companies': {
    id: 'target-companies',
    label: 'Target Companies',
    shortLabel: 'Targets',
    description: 'Engineering blogs, product launches, funding, and hiring updates from tracked companies.',
    defaultKeywords: ['engineering blog', 'product launch', 'funding', 'hiring'],
    googleNewsQuery: 'engineering blog OR product launch',
    defaultMaxAgeDays: 7,
    usesGroundedSearch: true,
  },
};

export interface DefaultRssFeedConfig {
  label: string;
  url: string;
  category: NewsCategory;
}

export const DEFAULT_NEWS_RSS_FEEDS: DefaultRssFeedConfig[] = [
  { label: 'TechCrunch', url: 'https://techcrunch.com/feed/', category: 'tech-ai' },
  { label: 'The Verge', url: 'https://www.theverge.com/rss/index.xml', category: 'top-news' },
  { label: 'Next.js Blog', url: 'https://nextjs.org/feed.xml', category: 'web-js' },
  { label: 'Cloudflare Blog', url: 'https://blog.cloudflare.com/rss/', category: 'cloud-devops' },
  { label: 'Stripe Blog', url: 'https://stripe.com/blog/feed.rss', category: 'fintech' },
];

export const TRUSTED_NEWS_DOMAINS: readonly string[] = [
  'techcrunch.com',
  'theverge.com',
  'arstechnica.com',
  'wired.com',
  'reuters.com',
  'bloomberg.com',
  'economictimes.indiatimes.com',
  'livemint.com',
  'moneycontrol.com',
  'inc42.com',
  'yourstory.com',
  'nextjs.org',
  'react.dev',
  'vercel.com',
  'nodejs.org',
  'typescriptlang.org',
  'openai.com',
  'anthropic.com',
  'blog.google',
  'deepmind.google',
  'aws.amazon.com',
  'azure.microsoft.com',
  'blog.cloudflare.com',
  'github.blog',
  'stripe.com',
  'engineering.razorpay.com',
  'dev.to',
  'news.ycombinator.com',
];

export const DEFAULT_BLOCKED_NEWS_DOMAINS: string[] = [
  'msn.com',
  'pinterest.com',
  'quora.com',
  'medium-spam.example',
];

export const NEWS_CACHE_TTL_SECONDS = 60 * 60 * 12; // 12 hours
export const NEWS_BUDGET_TTL_SECONDS = 60 * 60 * 36; // 36 hours so IST day stays intact
export const NEWS_DEFAULT_DAILY_GROUNDED_BUDGET = 8;
export const NEWS_DEFAULT_MAX_AGE_DAYS = 2;
export const NEWS_DEFAULT_COMPANY_MAX_AGE_DAYS = 7;
export const NEWS_DEFAULT_ITEMS_PER_CATEGORY = 5;
export const NEWS_HTTP_TIMEOUT_MS = 5_000;
export const NEWS_MAX_REDIRECTS = 3;
export const NEWS_MAX_PAGE_BYTES = 200 * 1024; // 200 KB cap for head verification
export const NEWS_CRON_TIME_BUDGET_MS = 25_000;
export const NEWS_SUMMARY_MAX_WORDS = 60;
export const NEWS_NEAR_DUPLICATE_THRESHOLD = 0.65;
export const NEWS_TARGET_BATCH_SIZE = 5;
export const NEWS_MIN_VERIFIED_BEFORE_FALLBACK = 2;
