# Mailboxes & Automated Gmail Cleanup (`/admin/mailboxes`)

## 1. Overview & Architecture

The Mailboxes module lets the portfolio admin connect multiple Gmail accounts, inspect messages in a unified sandboxed inbox, apply bulk actions, and run automated cleanup rules with strict safety rails.

### Layered Structure
- **Models** (`src/models/mailbox-account.model.ts`, `cleanup-rule.model.ts`, `cleanup-run.model.ts`, `settings.model.ts`): Mongoose schemas for accounts, rules, audit logs, and global safety settings.
- **Repository** (`src/repositories/mailbox.repository.ts`): All DB reads/writes plus AES-256-GCM encryption (`encryptSecret` / `decryptSecret`) for stored offline refresh tokens.
- **Provider Abstraction** (`src/lib/mailboxes/provider.ts`, `gmail.provider.ts`): `MailProvider` interface decouples Gmail REST API calls (partial fields, bounded batch chunks, exponential backoff on HTTP 429/503) so IMAP can be added later without changing services or UI.
- **Client OAuth** (`src/lib/mailboxes/google-client-auth.ts`): Client-side Firebase Auth (`GoogleAuthProvider` + `signInWithPopup`) with `access_type: 'offline'` and `prompt: 'select_account consent'`. Access tokens live strictly in memory (never `localStorage` or `sessionStorage`), are cleared on sign-out, and are forwarded to `/api/admin/mailboxes/*` via `Authorization: Bearer` / `X-Mailbox-Tokens` headers.
- **Service** (`src/services/mailbox.service.ts`): Orchestrates unified inbox sync, bulk actions, rule dry-run previews, safety-rail enforcement, 30-day undo, and cron execution.
- **API Routes** (`src/app/api/admin/mailboxes/**`, `src/app/api/cron/mailbox-cleanup/route.ts`): Thin Zod-validated handlers returning `{ success, data, error, meta }`.

## 2. Gmail Scopes (Least Privilege)

| Mode | OAuth Scope | Capabilities |
| :--- | :--- | :--- |
| **Default (Recommended)** | `https://www.googleapis.com/auth/gmail.modify` | Read messages, archive, mark read/unread, label, move to Trash (30-day undo), untrash. **Cannot permanently delete.** |
| **Explicit Opt-In** | `https://mail.google.com/` | Adds permanent deletion (`batchDelete`). Blocked unless the admin explicitly toggles opt-in when connecting the account. |

When Google returns `invalid_grant` or `401` on refresh, the account is automatically marked `needs_reconnect` / `token_revoked` and an admin notification is created.

## 3. Built-In Safety Rails

1. **Allow-List Always Wins**: `excludeSenders` (addresses or domains) is applied both in the compiled Gmail query and in post-fetch verification (`filterMessagesBySafetyGuards`).
2. **Starred & Important Protected by Default**: `excludeStarred: true` and `excludeImportant: true` default on and are double-checked post-fetch.
3. **Forced Dry-Run on First Execution**: Every new rule runs in dry-run mode on its first execution (`firstRunCompleted === false`), regardless of the `dryRun` toggle.
4. **Hard Cap Per Run**: Effective limit is `min(rule.maxPerRun, settings.hardCapPerRun)` (global maximum 500).
5. **Permanent Delete Scope Lock**: Any rule with `action: 'delete'` safely skips accounts that have not explicitly opted into `https://mail.google.com/`.
6. **Global Kill Switch**: Toggling the kill switch immediately blocks all manual and cron rule executions.
7. **30-Day Undo**: Trashed runs store `trashedMessageIds` and `undoAvailableUntil` (30 days) so the admin can restore them in one confirmed click.

## 4. Sandboxed Email Viewing & Privacy

- `sanitizeEmailHtml` strips `<script>`, `<style>`, `<iframe>`, `<object>`, `<embed>`, `<form>`, inline `on*` event handlers, and `javascript:` / `vbscript:` / `data:` URLs.
- Remote `<img>` tags are blocked by default (`src` removed, replaced with a lightweight placeholder) to prevent tracking pixels. An explicit **"Load remote images (N)"** button reveals them on demand.
- Rendered HTML is displayed inside `<iframe sandbox="allow-popups" srcDoc={...} />` with a restrictive Content-Security-Policy meta tag (`script-src 'none'`).

## 5. Scheduled Cleanup Cron & Vercel Plan Limits

Add the cron entry to `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/cron/mailbox-cleanup",
      "schedule": "0 2 * * *"
    }
  ]
}
```

### Vercel Plan Considerations
- **Vercel Hobby**: Cron jobs are limited to **once per day** (exact minute precision is not guaranteed; `0 2 * * *` runs once daily).
- **Vercel Pro / Enterprise**: Supports higher frequency schedules (e.g., hourly `0 * * * *`) and longer serverless durations.
- **Time-Budget Checkpointing**: `/api/cron/mailbox-cleanup` is protected by `CRON_SECRET`, enforces a **22-second time budget**, and persists a Redis cursor (`CACHE_KEYS.mailboxCleanupCursor()`) so remaining `(account, rule)` pairs resume cleanly on the next invocation.
- **Email Summary**: After each run, a summary report is emailed to `summaryEmailTo` (or `ADMIN_EMAIL`) using the bundled `cleanup-report` EJS template.
