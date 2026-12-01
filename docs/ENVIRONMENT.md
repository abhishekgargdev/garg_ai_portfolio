# Environment Variables Reference

All runtime environment variables are validated through Zod in [`src/config/env.ts`](../src/config/env.ts). Never read `process.env` directly in components or route handlers. Server secrets MUST NOT be prefixed with `NEXT_PUBLIC_`.

## Core Runtime

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test` |
| `NEXT_PUBLIC_SITE_URL` | Recommended | `http://localhost:3000` | Public canonical site origin for SEO, sitemap, RSS, and email links |
| `APP_URL` | Optional | `""` | Runtime override base URL (preferred over `NEXT_PUBLIC_SITE_URL` if set) |
| `COOKIE_SAME_SITE` | No | `lax` | Session cookie SameSite attribute (`lax`, `strict`, `none`) |

## Database & Cache

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `MONGODB_URI` | Production | `""` | MongoDB Atlas connection URI (falls back gracefully to sample data if omitted in local preview) |
| `UPSTASH_REDIS_REST_URL` | Production | `""` | Upstash Redis REST URL for caching, rate limiting, cron locks, and AI key cooldowns |
| `UPSTASH_REDIS_REST_TOKEN` | Production | `""` | Upstash Redis REST bearer token |

## Authentication, Encryption & Cron

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `ADMIN_EMAIL` | Yes | `abhishekgarg959@gmail.com` | Single admin account email |
| `ADMIN_PASSWORD_HASH` | Production | `""` | bcrypt hash generated via `node scripts/hash-password.js "<password>"` |
| `ADMIN_PASSWORD` | Dev only | `""` | Plaintext dev fallback password (avoid in production) |
| `JWT_SECRET` | Yes | `""` | Secret used by `jose` to sign/verify admin session JWTs (32+ random bytes) |
| `ENCRYPTION_KEY` | Production | `""` | 32-byte key (hex or base64) for AES-256-GCM encryption of OAuth tokens, 2FA secrets, and push keys |
| `ENCRYPTION_KEY_PREVIOUS` | Optional | `""` | Previous encryption key retained during zero-downtime key rotation (`scripts/rotate-encryption-key.ts`) |
| `ENCRYPTION_KEY_VERSION` | No | `1` | Active key version integer |
| `CRON_SECRET` | Production | `""` | Secret sent via `Authorization: Bearer <CRON_SECRET>` by Vercel Cron |

## Multi-Provider AI Router (Server-Only)

| Variable | Default | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` / `GEMINI_API_KEYS` | `""` | Single or comma/newline-separated Gemini API key pool (supports 6+ keys with round-robin + 429 cooldown) |
| `GEMINI_MODEL` | `gemini-4-hydrogen` | Default Gemini model alias |
| `NVIDIA_API_KEY` / `NVIDIA_API_KEYS` | `""` | NVIDIA NIM API key(s) |
| `NVIDIA_MODEL` | `meta/llama-3.3-70b-instruct` | Default NVIDIA model |
| `NVIDIA_BASE_URL` | `https://integrate.api.nvidia.com/v1` | NVIDIA OpenAI-compatible base URL |
| `GROK_API_KEY` / `GROK_API_KEYS` | `""` | xAI Grok API key(s) |
| `GROK_MODEL` | `grok-2-latest` | Default Grok model |
| `GROK_BASE_URL` | `https://api.x.ai/v1` | xAI OpenAI-compatible base URL |

## Integrations, Email, Media, Captcha & PWA

| Variable | Default | Description |
| --- | --- | --- |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | `587` / `false` | Nodemailer SMTP credentials for contact alerts, query replies, token reminders, and digests |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_BASE_FOLDER` | `abhishek-garg-portfolio` | Cloudinary media storage & weekly backup snapshots |
| `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `LINKEDIN_API_VERSION`, `LINKEDIN_REDIRECT_URI` | `202502` / `""` | LinkedIn 3-legged OAuth 2.0 credentials and optional explicit callback override (`/api/admin/linkedin/callback`). See [`docs/OAUTH-INTEGRATIONS.md`](./OAUTH-INTEGRATIONS.md) |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI` | `""` | Google OAuth 2.0 (PKCE) credentials and optional explicit callback override (`/api/admin/connections/oauth/google/callback`). See [`docs/OAUTH-INTEGRATIONS.md`](./OAUTH-INTEGRATIONS.md) |
| `NEXT_PUBLIC_FIREBASE_*` (`API_KEY`, `AUTH_DOMAIN`, `PROJECT_ID`, `STORAGE_BUCKET`, `MESSAGING_SENDER_ID`, `APP_ID`) | `firebase-applet-config.json` | Optional client overrides for Firebase popup auth in `/admin/mailboxes` |
| `NEWS_MODE` | `ai-grounded` | `ai-grounded` or `rss-only` for the LinkedIn News Engine |
| `CALENDARIFIC_API_KEY` | `""` | Optional holiday verification API key |
| `CAPTCHA_PROVIDER`, `CAPTCHA_SECRET_KEY`, `NEXT_PUBLIC_CAPTCHA_PROVIDER`, `NEXT_PUBLIC_CAPTCHA_SITE_KEY` | `none` | Optional Turnstile or hCaptcha protection on public contact form |
| `NEXT_PUBLIC_ENABLE_SW_DEV`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | `false` | PWA service worker dev toggle and Admin Web Push VAPID keys (`npx tsx scripts/generate-vapid-keys.ts`) |
