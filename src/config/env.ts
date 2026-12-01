import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  NEXT_PUBLIC_SITE_URL: z.string().url().optional().or(z.literal('')),
  APP_URL: z.string().url().optional().or(z.literal('')).default(''),
  MONGODB_URI: z.string().optional().default(''),
  UPSTASH_REDIS_REST_URL: z.string().optional().default(''),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional().default(''),
  ADMIN_EMAIL: z
    .string()
    .email()
    .optional()
    .or(z.literal(''))
    .default('abhishekgarg959@gmail.com'),
  ADMIN_PASSWORD: z.string().optional().default(''),
  ADMIN_PASSWORD_HASH: z.string().optional().default(''),
  JWT_SECRET: z.string().optional().default(''),
  ENCRYPTION_KEY: z.string().optional().default(''),
  ENCRYPTION_KEY_PREVIOUS: z.string().optional().default(''),
  ENCRYPTION_KEY_VERSION: z.coerce.number().int().positive().default(1),
  CRON_SECRET: z.string().optional().default(''),
  LINKEDIN_CLIENT_ID: z.string().optional().default(''),
  LINKEDIN_CLIENT_SECRET: z.string().optional().default(''),
  LINKEDIN_API_VERSION: z.string().optional().default('202502'),
  LINKEDIN_REDIRECT_URI: z.string().url().optional().or(z.literal('')).default(''),
  GOOGLE_OAUTH_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_OAUTH_REDIRECT_URI: z.string().url().optional().or(z.literal('')).default(''),
  CALENDARIFIC_API_KEY: z.string().optional().default(''),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.string().optional().default('false'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_BASE_FOLDER: z.string().optional().default('abhishek-garg-portfolio'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_API_KEYS: z.string().optional().default(''),
  GEMINI_MODEL: z.string().optional().default('gemini-4-hydrogen'),
  GROK_API_KEY: z.string().optional().default(''),
  GROK_API_KEYS: z.string().optional().default(''),
  GROK_MODEL: z.string().optional().default('grok-2-latest'),
  GROK_BASE_URL: z.string().optional().default('https://api.x.ai/v1'),
  NVIDIA_API_KEY: z.string().optional().default(''),
  NVIDIA_API_KEYS: z.string().optional().default(''),
  NVIDIA_MODEL: z.string().optional().default('meta/llama-3.3-70b-instruct'),
  NVIDIA_BASE_URL: z.string().optional().default('https://integrate.api.nvidia.com/v1'),
  NEWS_MODE: z.enum(['ai-grounded', 'rss-only']).default('ai-grounded'),
  CAPTCHA_PROVIDER: z.enum(['none', 'turnstile', 'hcaptcha']).default('none'),
  CAPTCHA_SECRET_KEY: z.string().optional().default(''),
  NEXT_PUBLIC_CAPTCHA_PROVIDER: z.enum(['none', 'turnstile', 'hcaptcha']).default('none'),
  NEXT_PUBLIC_CAPTCHA_SITE_KEY: z.string().optional().default(''),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).optional().default('lax'),
  NEXT_PUBLIC_ENABLE_SW_DEV: z.string().optional().default('false'),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().optional().default(''),
  VAPID_PRIVATE_KEY: z.string().optional().default(''),
  VAPID_SUBJECT: z.string().optional().default('mailto:abhishekgarg959@gmail.com'),
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

/**
 * Validates and caches server environment variables via Zod.
 */
export function getEnv(): AppEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    cachedEnv = envSchema.parse({});
    return cachedEnv;
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

/**
 * Resets cached environment values (used in unit tests when toggling process.env).
 */
export function resetEnvCache(): void {
  cachedEnv = null;
}

/**
 * Returns the canonical runtime base URL without trailing slash.
 * Prefers APP_URL (AI Studio runtime URL) over NEXT_PUBLIC_SITE_URL.
 */
export function getPublicSiteUrl(): string {
  const { APP_URL, NEXT_PUBLIC_SITE_URL } = getEnv();
  const raw = APP_URL || NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function parseKeyList(raw: string | undefined, fallback?: string): string[] {
  const combined = [raw, fallback].filter(Boolean).join(',');
  if (!combined) return [];
  return Array.from(
    new Set(
      combined
        .split(/[\n,]+/)
        .map((k) => k.trim())
        .filter(Boolean),
    ),
  );
}
