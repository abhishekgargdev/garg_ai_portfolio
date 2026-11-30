# LinkedIn Scheduler, Content Plan & Daily Cron Guide

This document explains how Abhishek Garg's LinkedIn scheduling engine, recurring Content Plan, Review Queue, safety gates, and single daily Vercel cron work end to end.

---

## 1. Architecture Overview

All automated LinkedIn publishing, content planning, and housekeeping run inside a **single daily Vercel cron** (`vercel.json`):

```json
{
  "crons": [
    {
      "path": "/api/cron/daily?task=all",
      "schedule": "30 3 * * *"
    }
  ]
}
```

- **Schedule**: `30 3 * * *` (03:30 UTC = **09:00 AM IST** every day).
- **Endpoint**: `/api/cron/daily?task=all` (authenticated via `Authorization: Bearer <CRON_SECRET>`).
- **Individual task triggers** (for manual testing or admin triggers):
  - `?task=token-health` — Checks/refreshes Google & LinkedIn OAuth tokens.
  - `?task=linkedin-ideas` — Refreshes verified AI News Engine feed.
  - `?task=linkedin-publish` — **Task A**: Publishes due `scheduled` LinkedIn posts.
  - `?task=linkedin-generate` — **Task B**: Generates upcoming posts from enabled `ContentPlanRule`s.
  - `?task=linkedin-housekeeping` — **Task C**: Marks stale `auto_draft` posts (>14 days) as `skipped` and refreshes stale news cache.

Every task runs in its own `try / catch`, enforces its own time budget, and acquires a Redis `NX EX` lock (`CACHE_KEYS.linkedinPublishLock()`, `linkedinGenerateLock()`, `linkedinHousekeepingLock()`) so concurrent runs can never double-publish or double-generate.

---

## 2. How Content Plan Rules & Review Queue Work

Manage recurring schedules at **`/admin/linkedin/plan`** and review generated drafts at **`/admin/linkedin/review`**.

1. **Content Plan Rules (`ContentPlanRule`)** support 5 recurrence types:
   - `weekly` (specific weekdays, e.g., Monday & Thursday)
   - `monthly` (specific day of month)
   - `dates` (explicit `YYYY-MM-DD` dates)
   - `celebration-days` (built-in Indian & global engineering observances)
   - `on-event` (triggered when new portfolio articles/projects appear)
2. **Idempotency**: Each generated post receives a deterministic `idempotencyKey` (`<ruleId>:<YYYY-MM-DD>` with a sparse unique MongoDB index). Re-running generation never creates duplicate drafts.
3. **Default Safety (Review First)**: Unless **both** the rule (`rule.autopilot = true`) **and** `SchedulerSettings.autopilotTypes` include the rule's post type **and** every safety check passes, generated posts are saved with `status: 'auto_draft'` and appear in **`/admin/linkedin/review`** (with a live count badge in the Admin navigation).
4. **Review Queue Shortcuts**: Use `J`/`K` to move between drafts, `A` to Approve & Schedule, `R` to open Regenerate with instruction, and `X` to Reject.

---

## 3. Autopilot Safety Gates

Right before **Task A** publishes any `autopilot: true` post, `evaluatePostSafety()` re-runs all checks:

1. **Source link present** (required for `news` and `article-share`).
2. **Verified sources** (when `requireVerifiedSources` is enabled, news posts must link to a verified news item).
3. **No banned words** (scans title, hook, body, and hashtags against `SchedulerSettings.blockedWords`).
4. **Character limit** (under 3,000 characters including hashtags).
5. **Hashtag limit** (maximum 5 hashtags).
6. **No auto-tagged `@mentions`** (people are never auto-tagged).
7. **Not a close duplicate** (checks recent 30-day posts for exact link match or >=62% topic overlap).

If **any** check fails — or if the post type was removed from `autopilotTypes` — the post is **never published**; it is converted to `status: 'auto_draft'` (`autopilot: false`) and an admin notification is created pointing to `/admin/linkedin/review`.

---

## 4. Handling Expired Tokens, Timeouts, Caps & Grace Period

- **Atomic claim**: Before calling LinkedIn, Task A executes `findOneAndUpdate({ _id, status: 'scheduled' }, { $set: { status: 'publishing' } })` so parallel workers cannot both publish the same post.
- **Expired token (`401` / `invalid_grant`)**: Post transitions to `blocked`, admin receives a `post-blocked` email with a direct link to `/admin/connections`, and an in-app notification is recorded. As soon as LinkedIn is reconnected via OAuth, `requeueBlockedPostsOnReconnect()` automatically moves blocked posts still within their `graceDays` back to `scheduled` for the next daily run.
- **Timeout with unknown outcome (`504` / network abort)**: Before retrying, the scheduler queries `listRecentLinkedinPosts()` to check if the commentary already appeared on LinkedIn within the last 15 minutes. If found, it marks the post `posted` without retrying (preventing duplicate posts).
- **Rate limit / 5xx (`429`, `5xx`)**: Increments `attempts` and rolls `scheduledDate` to the next non-quiet day up to `retryLimit`, after which it marks `failed`.
- **Caps & Quiet Dates**: Daily (`maxPostsPerDay`), weekly (`maxPostsPerWeek`), minimum spacing (`minHoursBetweenPosts`), and `quietDates` are enforced in the configured IANA timezone (`Asia/Kolkata` by default). Excess due posts roll to the next non-quiet day.
- **Grace Period**: Any `scheduled` post older than `graceDays` (default 3 days) is marked `skipped` rather than publishing stale content.
- **Global Kill Switch**: Flip **Global Publishing Kill Switch** ON in **LinkedIn Studio → Scheduler Settings** to immediately pause all automated daily publishing without deleting your queue.

---

## 5. Changing the Daily Posting Time

To change when Vercel invokes the daily cron:

1. Edit `vercel.json` and update `"schedule"` (UTC cron expression):
   - `30 3 * * *` = 09:00 AM IST
   - `0 4 * * *` = 09:30 AM IST
   - `30 4 * * *` = 10:00 AM IST
   - `0 14 * * *` = 09:00 AM EST (10:00 AM EDT)
2. Optionally update **Timezone** in **Admin → LinkedIn Studio → Scheduler Settings** so date boundaries (`YYYY-MM-DD`) match your local calendar.
3. Redeploy to Vercel so the updated cron schedule takes effect.

---

## 6. Email Reports

Two EJS templates (stored as TypeScript strings in `src/lib/emails/templates.ts`) power automated notifications:
- `linkedin-daily-report`: Daily digest summarizing posted, blocked, failed, rolled-over, skipped, and downgraded-to-review items plus pending Review Queue count.
- `post-blocked`: Immediate alert when an expired/revoked LinkedIn token blocks a due post, with a one-click reconnect link.
