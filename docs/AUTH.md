# Admin Authentication & Password Reset Guide

This portfolio uses a **single-administrator** authentication model for all `/admin` pages and `/api/admin/*` routes. Public visitors never create accounts, and there is intentionally **no signup page** and **no "Forgot password" link** to keep the attack surface minimal.

---

## 1. Setting or Resetting the Admin Password

Password changes and resets are performed out-of-band by rotating the `ADMIN_PASSWORD_HASH` environment variable (bcrypt, cost factor 12).

### Steps to Reset Password

1. Generate a new bcrypt hash locally using the bundled script:

   ```bash
   node scripts/hash-password.js "YourNewStrongPassword!2026"
   ```

2. Copy the `$2a$12$...` (or `$2b$12$...`) hash printed to stdout.
3. Update the `ADMIN_PASSWORD_HASH` secret in your deployment environment (`.env.local` for local development, or your hosting provider's Secrets / Environment Variables panel).
   - Note: In `.env` files, wrap the hash in single quotes (`'...'`) or escape `$` characters so shell interpolation does not strip segments of the bcrypt hash.
4. Optionally rotate `JWT_SECRET` (64-character random hex string) if you want to immediately invalidate all existing active admin sessions:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

5. Restart or redeploy the application. The new password takes effect immediately and supersedes any earlier password or first-run claimed hash.

---

## 2. Authentication Endpoints

All auth endpoints return the standard `{ success, data, error, meta }` JSON envelope and set `Cache-Control: no-store`.

| Method | Route | Description |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Validates credentials via Zod, enforces Redis rate limit/lockout (5 attempts / 15 min), performs constant-time email + bcrypt verification, optionally verifies 6-digit TOTP, records an `AuditLog` entry, and sets the `ag_admin_session` HTTP-only cookie. |
| `POST` | `/api/auth/logout` | Verifies CSRF origin, records a logout event in `AuditLog`, and clears the `ag_admin_session` cookie. |
| `GET` | `/api/auth/me` | Returns current authentication state (`authenticated`, `email`, `role`, `rememberMe`, `expiresAt`, `twoFactorEnabled`, `needsBootstrap`). |

Legacy aliases under `/api/admin/auth/{login,logout,session}` delegate directly to `/api/auth/{login,logout,me}`.

---

## 3. Session & Cookie Security

- **Token**: HS256 JWT signed with `JWT_SECRET` via `jose` (Edge-compatible for Next.js Middleware).
- **Cookie Flags**:
  - `httpOnly: true` (inaccessible to client-side JavaScript)
  - `secure: true` in production (or whenever `COOKIE_SAME_SITE="none"`)
  - `sameSite: "strict"` by default (configurable via `COOKIE_SAME_SITE`)
  - `path: "/"`
- **Expiry**:
  - Default sign-in: **7 days**
  - **Remember me** enabled: **30 days**
  - Middleware performs a silent sliding refresh when fewer than 12 hours remain while preserving the session's `rememberMe` duration.
- **Redirects**:
  - Authenticated visitors navigating to `/login` or `/admin/login` are automatically redirected to `/admin`.
  - Post-login `?next=` parameters are validated via `sanitizeAdminRedirectPath()` to allow only internal `/admin/*` paths.

---

## 4. Rate Limiting, Lockout & Generic Errors

- Failed sign-ins are counted per hashed `IP + email` key in Upstash Redis (`5` failed attempts per `15` minutes).
- Failed credential checks always return a generic **`Invalid credentials`** (`401`) message without indicating whether the email or password was incorrect, and always run `bcrypt.compare` (using a dummy hash on email mismatch) to prevent timing leaks.
- Once locked out, `/api/auth/login` returns `429 Too Many Requests` with a `Retry-After` header and `error.details.retryAfterSeconds`, which drives the live countdown timer on `/admin/login`.

---

## 5. Two-Factor Authentication (Optional TOTP)

- When `twoFactorEnabled` is enabled in `Settings`, `/admin/login` reveals the 6-digit TOTP input field.
- TOTP secrets are encrypted at rest with AES-256-GCM (`ENCRYPTION_KEY`) and verified server-side via `otplib`.

---

## 6. Audit Logging & Search Engine Exclusion

- Every `auth.login.success`, `auth.login.failed`, `auth.login.locked`, `auth.bootstrap.claim`, and `auth.logout` event is persisted to MongoDB (`audit_logs` collection) with `ipHash` (SHA-256 hashed IP) and `userAgent`.
- All `/admin/*` routes include both `<meta name="robots" content="noindex, nofollow">` (via `src/app/admin/layout.tsx`) and the HTTP response header `X-Robots-Tag: noindex, nofollow` (via `src/middleware.ts`).
