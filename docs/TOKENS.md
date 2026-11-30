# Connected Accounts & OAuth Token Lifecycle (`docs/TOKENS.md`)

This document explains how external OAuth credentials (Google/Gmail and LinkedIn) are stored, refreshed, audited, and rotated across the portfolio admin system.

---

## 1. Architecture Overview

Every external OAuth integration (both **Mailboxes** and **LinkedIn Studio**) shares a single central vault and token manager:

| Layer | Responsibility | File |
| --- | --- | --- |
| Model | Encrypted token storage (`ConnectedAccount`) | `src/models/connected-account.model.ts` |
| Repository | Mongoose queries + DTO secret stripping | `src/repositories/connected-account.repository.ts` |
| Token Service | Proactive refresh, Redis lock, 401 retry, OAuth PKCE/CSRF | `src/services/token.service.ts` |
| Health Job | Daily health checks, concurrency limit, LinkedIn reminders | `src/services/tokenHealth.service.ts` |
| Admin UI | Account cards, test/refresh/reconnect/revoke, cron history | `/admin/connections` |

**Invariant:** Neither Mailboxes nor LinkedIn Studio ever reads raw tokens directly or calls provider refresh endpoints on its own. Every upstream API request passes through `tokenService.callWithAccount(accountId, fn)` or `tokenService.getValidAccessToken(accountId)`.

---

## 2. Encryption at Rest & Key Rotation

- **Cipher:** AES-256-GCM (`src/lib/crypto.ts`) with a random 96-bit IV per ciphertext and 128-bit authentication tag (`base64(iv).base64(authTag).base64(ciphertext)`).
- **Never exposed:** `toConnectedAccountDto()` strips `accessTokenEnc` and `refreshTokenEnc`. `sanitizeErrorMessage()` redacts any accidental bearer/token strings before persisting `lastError` or logging.
- **Zero-downtime rotation:**
  1. Set `ENCRYPTION_KEY_PREVIOUS` to the current `ENCRYPTION_KEY`.
  2. Set `ENCRYPTION_KEY` to your new high-entropy secret and increment `ENCRYPTION_KEY_VERSION` (e.g., `2`).
  3. Deploy — `decryptSecret()` automatically tries `ENCRYPTION_KEY` first and falls back to `ENCRYPTION_KEY_PREVIOUS`.
  4. Run a dry-run, then execute the re-encryption CLI script:
     ```bash
     OLD_ENCRYPTION_KEY="..." NEW_ENCRYPTION_KEY="..." NEW_TOKEN_VERSION=2 \
       npx tsx scripts/rotate-encryption-key.ts --dry-run

     OLD_ENCRYPTION_KEY="..." NEW_ENCRYPTION_KEY="..." NEW_TOKEN_VERSION=2 \
       npx tsx scripts/rotate-encryption-key.ts
     ```
  5. Once all rows are at the new `tokenVersion`, remove `ENCRYPTION_KEY_PREVIOUS`.

---

## 3. Refresh Lifecycle & Concurrency Safety

1. **Proactive 5-minute buffer:** `getValidAccessToken(accountId)` returns the stored access token immediately if `accessTokenExpiresAt` is more than **5 minutes** in the future.
2. **Distributed Redis Lock (`SET NX EX 30`):** When an access token is near expiry (or force-refreshed), the worker acquires `lock:token:refresh:<accountId>`. Concurrent callers wait on the lock and reuse the newly stored token instead of triggering duplicate refresh requests.
3. **Transient Retries vs. `invalid_grant`:**
   - Network failures, HTTP `429`, and `5xx` responses retry up to **3 times** with exponential backoff.
   - `invalid_grant` is **never retried**. The account is immediately marked `needs_reconnect`, an in-app alert is created, and (if `alertByEmail` is enabled) the `token-expiring` email template is sent.
   - After **3 consecutive refresh failures**, the account status transitions to `error` and alerts admin.
4. **Automatic Retry-on-401 (`callWithAccount`):** If a provider API returns HTTP `401` even with an unexpired token, `callWithAccount()` force-refreshes once and retries the operation. If the retry still returns `401`, the account is marked `needs_reconnect`.
5. **Refresh Token Rotation:** If Google or a LinkedIn partner app returns a new `refresh_token`, the new token is encrypted and persisted. On Google reconnect, if Google omits `refresh_token`, the existing encrypted refresh token is preserved.

---

## 4. Provider-Specific Notes

### Google (Gmail)
- Uses Authorization Code flow with **PKCE (`S256`)**, Redis-stored one-time CSRF `state`, `access_type=offline`, `prompt=consent`, `include_granted_scopes=true`, and `login_hint` on reconnect.
- **Keep-alive:** Google revokes unused refresh tokens after ~6 months of inactivity (or after 7 days if your OAuth consent screen is still in **Testing** mode — publish to **Production** for permanent refresh tokens). The daily health check force-refreshes every Google account and runs a lightweight `gmail/v1/users/me/profile` check.

### LinkedIn (60-Day Access Token Limitation)
- **Important platform limitation:** Standard LinkedIn 3-legged OAuth apps (Sign In with LinkedIn using OpenID Connect + Share on LinkedIn) issue **60-day access tokens** and **do not issue refresh tokens**. Programmatic refresh tokens (`refresh_token`, valid 365 days) are only granted by LinkedIn to approved Marketing Developer Platform / Partner apps.
- **How this app handles both:**
  - If LinkedIn returns a `refresh_token` and `refresh_token_expires_in`, `TokenService` stores them encrypted and refreshes automatically just like Google.
  - Otherwise (standard LinkedIn app), `TokenService` **never attempts a refresh** — instead, the daily health job computes days remaining and sends deduplicated reminders at **14, 7, 3, 1, and 0 (expiry) days** via in-app notifications and the `token-expiring` email template with a one-click reconnect link (`/admin/connections?reconnect=<accountId>`).
  - Reconnecting via OAuth resets `status: 'active'`, `lastReminderLevelSent: null`, `refreshFailureCount: 0`, and `lastError: null`.

---

## 5. Daily Health Check & Vercel Cron

- Endpoint: `GET /api/cron/daily?task=all` (also accepts `task=token-health` or `task=linkedin-ideas`).
- Security: Requires `Authorization: Bearer <CRON_SECRET>` validated with constant-time comparison (`crypto.timingSafeEqual`). Missing or invalid tokens receive HTTP `401`.
- Execution budget: Processes accounts in parallel with **concurrency limit 3** and an **8-second overall time budget** (fits safely inside Vercel Hobby's 10s serverless limit). If the budget is reached, progress is saved in Redis (`cron:token-health:cursor:v1`) so the next run resumes seamlessly.
- Manual trigger: Admins can invoke the exact same code path from `/admin/connections` via **Run daily job now** (`POST /api/admin/connections/run-daily`). The last 30 runs are stored in `CronRunModel` and displayed in the Cron History table.
