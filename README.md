# Abhishek Garg — Personal Portfolio & Automation Platform

Production-grade personal portfolio, CMS admin console, and daily automation engine for **Abhishek Garg (Senior AI / Full Stack Engineer)** built with Next.js App Router, TypeScript (strict), Tailwind CSS, Framer Motion, MongoDB + Mongoose, Upstash Redis, Nodemailer + bundled EJS templates, Cloudinary, `@react-pdf/renderer`, Zod, SWR, and the Rubik font.

## Architecture Overview

```mermaid
flowchart TB
  Visitor["Public Visitor / PWA"] --> NextPublic["Next.js App Router (Public SSR + RSC)"]
  Admin["Single Admin (JWT + TOTP 2FA)"] --> Middleware["Edge Middleware (Auth + CSRF + X-Robots-Tag)"]
  VercelCron["Vercel Cron (Daily 03:30 UTC)"] --> CronApi["/api/cron/daily (CRON_SECRET)"]

  Middleware --> AdminUI["Admin Panel (/admin/*)"]
  Middleware --> AdminApi["Admin Route Handlers (/api/admin/*)"]
  NextPublic --> PublicApi["Public Route Handlers (/api/public/*)"]

  AdminApi --> Services["Service Layer (src/services/*)"]
  PublicApi --> Services
  CronApi --> Services

  Services --> Repos["Repository Layer (src/repositories/*)"]
  Services --> Redis["Upstash Redis (Cache, Rate Limit, Locks, Cooldowns)"]
  Services --> AiRouter["Multi-Provider AI Router (Gemini Pool · NVIDIA · Grok)"]
  Services --> External["External APIs (Cloudinary · SMTP · LinkedIn · Gmail · Web Push)"]
  Repos --> Mongo["MongoDB Atlas (Mongoose Models)"]
```

## Quick Start (Local Development)

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Fill in MONGODB_URI, UPSTASH_REDIS_REST_URL/TOKEN, JWT_SECRET, ENCRYPTION_KEY, ADMIN_EMAIL, ADMIN_PASSWORD_HASH

# 3. Generate an admin password bcrypt hash (optional helper)
node scripts/hash-password.js "your-strong-password"

# 4. Seed initial portfolio sample data (idempotent)
npx tsx scripts/seed.ts

# 5. Start the dev server on port 3000
npm run dev
```

## NPM Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server on port 3000 |
| `npm run build` | Build production Next.js bundle |
| `npm run start` | Start production server on port 3000 |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run lint` | Run ESLint (`next lint`) |
| `npm run test` | Run unit test suite (`tsx --test src/lib/__tests__/*.test.ts`) |
| `npm run audit:routes` | Audit all public/admin/API routes and auth/cron guards |
| `npm run check` | Run `typecheck`, `lint`, `test`, and `audit:routes` |
| `npm run test:e2e` | Playwright E2E runner (requires installing `@playwright/test` + browsers locally) |

## Key Environment Variables

See [`docs/ENVIRONMENT.md`](./docs/ENVIRONMENT.md) and [`.env.example`](./.env.example) for the complete reference. All runtime environment access is validated through `src/config/env.ts`.

| Group | Variables |
| --- | --- |
| Runtime | `NEXT_PUBLIC_SITE_URL`, `APP_URL`, `COOKIE_SAME_SITE` |
| Data & Cache | `MONGODB_URI`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` |
| Auth & Crypto | `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `JWT_SECRET`, `ENCRYPTION_KEY`, `ENCRYPTION_KEY_PREVIOUS`, `ENCRYPTION_KEY_VERSION`, `CRON_SECRET` |
| AI Providers | `GEMINI_API_KEY`, `GEMINI_API_KEYS`, `GEMINI_MODEL`, `NVIDIA_API_KEY`, `NVIDIA_API_KEYS`, `NVIDIA_MODEL`, `GROK_API_KEY`, `GROK_API_KEYS`, `GROK_MODEL` |
| Media & Email | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` |
| OAuth & Automations | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `NEWS_MODE`, `CALENDARIFIC_API_KEY` |
| PWA & Captcha | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CAPTCHA_PROVIDER`, `CAPTCHA_SECRET_KEY`, `NEXT_PUBLIC_CAPTCHA_PROVIDER`, `NEXT_PUBLIC_CAPTCHA_SITE_KEY` |

## Single Daily Cron (Vercel Hobby Friendly)

`vercel.json` defines **one** daily cron job (`GET /api/cron/daily?task=all` at `30 3 * * *` / 03:30 UTC / 09:00 IST) which orchestrates 10 ordered tasks behind a distributed Redis lock (`cron:daily:lock`), a 48-second soft time budget, per-task error isolation, and a zero-side-effect `dryRun=true` mode:

1. `token-health`
2. `celebration-verify`
3. `linkedin-ideas`
4. `linkedin-generate`
5. `linkedin-publish`
6. `mailbox-cleanup`
7. `learning-daily`
8. `chatbot-retention`
9. `linkedin-housekeeping`
10. `backup-weekly` (runs automatically on Sunday UTC, or anytime via `?task=backup-weekly`)

## Documentation Index

- **Core Architecture & Ops**: [`PROJECT-OVERVIEW.md`](./docs/PROJECT-OVERVIEW.md) · [`MODULES.md`](./docs/MODULES.md) · [`ARCHITECTURE.md`](./docs/ARCHITECTURE.md) · [`DATABASE.md`](./docs/DATABASE.md) · [`API.md`](./docs/API.md) · [`ROUTES.md`](./docs/ROUTES.md) · [`ENVIRONMENT.md`](./docs/ENVIRONMENT.md) · [`DEPLOYMENT.md`](./docs/DEPLOYMENT.md) · [`SECURITY.md`](./docs/SECURITY.md) · [`TESTING.md`](./docs/TESTING.md) · [`TROUBLESHOOTING.md`](./docs/TROUBLESHOOTING.md) · [`EXTENDING.md`](./docs/EXTENDING.md) · [`ADMIN-GUIDE.md`](./docs/ADMIN-GUIDE.md) · [`SETUP-INTEGRATIONS.md`](./docs/SETUP-INTEGRATIONS.md) · [`DECISIONS.md`](./docs/DECISIONS.md)
- **Feature Guides**: [`AUTH.md`](./docs/AUTH.md) · [`NAVIGATION.md`](./docs/NAVIGATION.md) · [`CHATBOT.md`](./docs/CHATBOT.md) · [`RESUME.md`](./docs/RESUME.md) · [`LEARNING.md`](./docs/LEARNING.md) · [`LINKEDIN.md`](./docs/LINKEDIN.md) · [`LINKEDIN-SCHEDULER.md`](./docs/LINKEDIN-SCHEDULER.md) · [`NEWS-ENGINE.md`](./docs/NEWS-ENGINE.md) · [`POST-IMAGES.md`](./docs/POST-IMAGES.md) · [`CALENDAR.md`](./docs/CALENDAR.md) · [`CELEBRATIONS.md`](./docs/CELEBRATIONS.md) · [`MAILBOXES.md`](./docs/MAILBOXES.md) · [`MAILBOX-CLEANUP.md`](./docs/MAILBOX-CLEANUP.md) · [`TOKENS.md`](./docs/TOKENS.md) · [`PWA.md`](./docs/PWA.md)
- **Audit & OpenAPI**: [`openapi.yaml`](./openapi.yaml) · [`CHANGELOG.md`](./CHANGELOG.md) · [`docs/AUDIT-REPORT.md`](./docs/AUDIT-REPORT.md) · [`docs/KNOWN-ISSUES.md`](./docs/KNOWN-ISSUES.md)
