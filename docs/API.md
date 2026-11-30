# API Reference

All 201 API route handlers follow the strict layered architecture:
`src/app/api/**` (parse + Zod validate + auth/cron guard) → `src/services/*` (business logic, Redis cache, AI calls) → `src/repositories/*` (Mongoose queries).

## Standard Response Envelope

Every JSON endpoint returns:

```json
{
  "success": true,
  "data": {},
  "error": null,
  "meta": {}
}
```

Errors return `success: false`, `data: null`, and `error: { code, message, details? }` using codes from `src/constants/errors.ts`.

## Authentication & Authorization Boundaries

- **Public Endpoints (`/api/public/*`, `/api/health`)**: Open read endpoints cached via Upstash Redis (`60s` TTL) or rate-limited write endpoints (`/api/public/contact`, `/api/public/track`, `/api/public/chat/*`).
- **Admin Endpoints (`/api/admin/*`)**: Double-protected by Edge Middleware (`src/middleware.ts` verifying signed `ag_admin_session` JWT + CSRF origin checks) AND per-route `withAdmin()` wrapper (`src/lib/api.ts`).
  - Special non-session admin routes: `/api/admin/auth/{login,logout,session}`, `/api/admin/calendar/ics` (SHA-256 secret token auth), and `/api/admin/linkedin/callback` + `/api/admin/connections/oauth/google/callback` (PKCE + Redis state nonce validation).
- **Cron Endpoints (`/api/cron/*`)**: Protected by `assertCronAuthorized(req)` using `crypto.timingSafeEqual` against `CRON_SECRET`.

## Unified Daily Cron Endpoint

- `GET` or `POST /api/cron/daily?task=all&dryRun=false`
- Supported `task` values: `all`, `token-health`, `celebration-verify`, `linkedin-ideas`, `linkedin-generate`, `linkedin-publish`, `mailbox-cleanup`, `learning-daily`, `chatbot-retention`, `linkedin-housekeeping`, `backup-weekly`.
- Pass `dryRun=true` (query param or JSON body `{ "dryRun": true }`) to preview planned tasks with zero external side effects.

See [`openapi.yaml`](../openapi.yaml) for formal OpenAPI 3.1 schemas and [`docs/ROUTES.md`](./ROUTES.md) for the complete auto-generated table of all 201 handlers.
