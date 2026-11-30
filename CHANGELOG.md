# Changelog

All notable changes to the Abhishek Garg Portfolio & Automation Platform are documented in this file.

## [1.0.0] — Integration Review & Production Release

### Fixed & Hardened
- **Unified Admin Panel Shell**: Moved all standalone admin routes (`/admin/chats`, `/admin/learning`, `/admin/mailboxes`, `/admin/resume`, `/admin/calendar/celebrations`, `/admin/linkedin/images`) inside the authenticated `(panel)` layout group so every admin workspace inherits server-side session verification, grouped sidebar navigation, breadcrumbs, Notification Center, `Cmd/Ctrl+K` Command Palette, and Connection Health Banner.
- **Full Public Portfolio & Dedicated Routes**: Restored the dynamic DB-backed public Home page (`src/app/page.tsx`) respecting `sectionOrder` and `sectionVisibility`, added `/projects`, `/projects/[slug]`, and `/resume` public routes, and created dedicated admin pages for all portfolio sections and `/admin/linkedin/news`.
- **Middleware & SEO Hygiene**: Allowed token/PKCE-authenticated callbacks (`/api/admin/calendar/ics`, `/api/admin/linkedin/callback`, `/api/admin/connections/oauth/google/callback`) and `/admin/manifest.webmanifest` cleanly; enforced `X-Robots-Tag: noindex, nofollow` across `/admin/*` and `/preview/*`; synced `sitemap.ts` and `robots.ts`.
- **Unified Daily Cron Engine**: Standardized `runUnifiedDailyCron` on the exact 10-task pipeline order (`token-health` → `celebration-verify` → `linkedin-ideas` → `linkedin-generate` → `linkedin-publish` → `mailbox-cleanup` → `learning-daily` → `chatbot-retention` → `linkedin-housekeeping` → `backup-weekly`), added distributed Redis lock (`cron:daily:lock`), 48s soft global time budget, and zero-side-effect `dryRun` support.
- **Environment & Lint Cleanliness**: Added `COOKIE_SAME_SITE`, `NEXT_PUBLIC_CAPTCHA_PROVIDER`, and `NEXT_PUBLIC_CAPTCHA_SITE_KEY` to `src/config/env.ts` and `.env.example`, removed direct `process.env` access in `system-settings.service.ts`, and resolved all ESLint warnings.

### Added
- `scripts/audit-routes.ts` and `docs/ROUTES.md` automated route and API guard auditor.
- Unit tests for the daily cron orchestrator (`src/lib/__tests__/cron-daily.test.ts`) and sample JSON schema validation (`src/lib/__tests__/samples-schema.test.ts`).
- Full documentation suite (`README.md`, `openapi.yaml`, `docs/*`, `docs/AUDIT-REPORT.md`, `docs/KNOWN-ISSUES.md`).
