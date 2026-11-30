# Security Architecture

## Authentication & Session Hardening

- **Single Admin Account**: Verified via bcrypt hash (`ADMIN_PASSWORD_HASH`) with constant-time comparison and optional TOTP 2FA (`otplib`, encrypted TOTP secret stored in `Settings`).
- **Session Cookies**: Signed JWT (`jose`, HS256) stored in `httpOnly`, `Secure` (production), configurable `SameSite` (`COOKIE_SAME_SITE`, default `lax`) cookie (`ag_admin_session`) with sliding 12-hour refresh and session-version revocation via Redis/MongoDB.
- **Brute-Force Protection**: Upstash Redis rate limiting locks login attempts after 5 failures within a 15-minute window.
- **Defense in Depth**: Both Edge Middleware (`src/middleware.ts`) AND every `/api/admin/*` route handler (`withAdmin()`) enforce authentication; state-changing admin routes also verify `Origin`/`Referer` headers against CSRF.

## Secret & Token Protection

- **AES-256-GCM Vault**: OAuth access/refresh tokens (`ConnectedAccount`), 2FA TOTP secrets, and Web Push subscription keys are encrypted at rest with `ENCRYPTION_KEY` (versioned key envelope supporting zero-downtime rotation via `ENCRYPTION_KEY_PREVIOUS` and `scripts/rotate-encryption-key.ts`).
- **Client Boundary Isolation**: AI provider keys (`GEMINI_API_KEYS`, `NVIDIA_API_KEYS`, `GROK_API_KEYS`), database URIs, SMTP passwords, and `CRON_SECRET` are strictly server-only (`process.env` without `NEXT_PUBLIC_`).
- **Error Sanitization**: `sanitizeErrorMessage()` strips bearer tokens, API keys, and credentials before persisting to `CronRun`, `AuditLog`, or API responses.

## Web & Content Security

- **HTTP Security Headers (`next.config.ts`)**: Strict Content-Security-Policy (`object-src 'none'`, `frame-ancestors 'self'`, `base-uri 'self'`, `worker-src 'self'`, `manifest-src 'self'`), HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.
- **No-Index Private Surfaces**: `X-Robots-Tag: noindex, nofollow` applied to `/admin/*` and `/preview/*`; `/robots.txt` disallows `/admin`, `/api`, `/preview`, and `/login`.
- **Service Worker Isolation (`public/sw.js`)**: Strictly bypasses caching for `/admin`, `/api/admin`, `/api/auth`, `/api/cron`, `/api/public/chat`, `/preview`, and any request with an `Authorization` header; clears caches on admin logout.
- **Input & Output Safety**: Zod schema validation on all API inputs, `rehype-sanitize` on rendered Markdown, CSV formula injection neutralization (`escapeCsvCell`), SSRF URL guards (`assertSafeExternalUrl`), and HTML auto-escaping in EJS email templates.
- **Audit Trail**: Immutable 90-day TTL `AuditLog` tracking admin mutations, logins, and manual cron runs.
