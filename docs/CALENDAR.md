# Activity Calendar Architecture & Developer Guide

The Activity Calendar provides a unified, timezone-aware timeline of everything happening across Abhishek Garg's portfolio — both as an operational **Admin Calendar** (`/admin/calendar`) and as a curated, privacy-safe **Public Activity Calendar** (embedded on `/` and dedicated SEO page `/activity`).

---

## 1. Layered Architecture

```
Route Handlers (src/app/api/{admin,public}/calendar/*)
  └─ Validate inputs with Zod, enforce auth/visibility, call calendarService
Service Layer (src/services/calendar.service.ts)
  └─ Aggregation, public allowlist enforcement, Redis caching, drag reschedule, iCal/CSV export
Adapter Registry (src/lib/calendar/adapters/*)
  └─ One isolated adapter file per event source (13 built-in sources)
Repository & Models (src/repositories/calendar.repository.ts, src/models/calendar-event.model.ts)
  └─ MongoDB + Mongoose queries with automatic in-memory fallback when DB is unavailable
```

---

## 2. Normalized Event Shape (`CalendarEventDto`)

Every adapter maps its domain record into a consistent `CalendarEventDto`:

| Field | Purpose |
| --- | --- |
| `id` | Globally unique composite ID (e.g., `linkedin_post:<id>`, `custom:<id>`) |
| `type` | One of `CALENDAR_EVENT_TYPES` |
| `title`, `subtitle`, `description` | Display copy & drawer body |
| `date`, `endDate` | `YYYY-MM-DD` keys normalized in the configured IANA timezone (default `Asia/Kolkata`) |
| `status` | Explicit lifecycle status (`posted`, `scheduled`, `auto_draft`, `blocked`, `failed`, `published`, etc.) |
| `colorKey`, `iconKey` | Semantic token keys mapped to Tailwind classes + Lucide icons (never color-only) |
| `isPublic` | Whether the record is eligible for public rendering |
| `editable` | Whether drag-and-drop / date rescheduling is permitted (`scheduled`/`draft` LinkedIn posts and custom `CalendarEvent` items) |
| `needsAttention` | Flags items requiring admin review (`blocked`, `failed`, `auto_draft`, `warning`, `expired`, `new`) |
| `url`, `externalUrl` | Deep link to source admin/public page and optional external URL (e.g., live LinkedIn URL) |

---

## 3. Public Privacy & Security Guarantees

Public endpoints (`GET /api/public/calendar` and `GET /api/public/calendar/summary`) enforce server-side isolation:

1. **Master Switch**: If `settings.publicEnabled === false`, public endpoints immediately return an empty dataset and the homepage section renders nothing.
2. **Allowlist Only**: Only types in `PUBLIC_SAFE_CALENDAR_TYPES` AND enabled in `settings.publicTypes` are executed. Internal adapters (`query`, `chat`, `learning`, `cron`, `token`) have `internalOnly: true` and are skipped completely in public mode.
3. **Record-Level Filter**: Every returned event must satisfy `event.isPublic === true`. Unpublished LinkedIn drafts/scheduled/blocked posts, hidden portfolio records, and private custom events (`isPublic: false`) are stripped server-side.
4. **No Internal Metadata**: `attentionStrip`, `presets`, `quietDates`, and admin-only routes are omitted from public responses.
5. **Private iCal Authentication**: `GET /api/admin/calendar/ics?token=...` authenticates via a 256-bit random token stored only as a SHA-256 hash in MongoDB and verified in constant time (`crypto.timingSafeEqual`). Tokens can be rotated anytime from the Export modal.
6. **CSV Formula Neutralization**: `GET /api/admin/calendar/export` escapes leading `=`, `+`, `-`, `@`, tab, and CR characters to prevent spreadsheet formula injection.

---

## 4. Redis Caching & Invalidation

- `calendarService.getEvents()` and `getSummary()` cache responses in Upstash Redis for **60 seconds** (`CALENDAR_DEFAULTS.CACHE_TTL_SECONDS`).
- Cache keys incorporate an atomic Redis version counter (`CACHE_KEYS.calendarVersion()`).
- Calling `invalidateCalendarCache()` (from `src/lib/calendar/cache.ts`) bumps the version counter in O(1) without scanning keys. It is triggered automatically on:
  - Custom event create / update / delete / reschedule
  - LinkedIn post create / update / delete / schedule / cancel / approve / reject
  - Calendar settings & preset updates

---

## 5. How to Add a New Event Source Adapter

Adding a new data source requires creating **one adapter file** and registering it:

### Step 1: Add the event type metadata (if introducing a new type)
Update `src/constants/calendar.ts`:
- Add the new key to `CALENDAR_EVENT_TYPES`.
- Add it to `PUBLIC_SAFE_CALENDAR_TYPES` (if safe for visitors) OR `INTERNAL_ONLY_CALENDAR_TYPES` (if admin-only).
- Add its label, `colorKey`, `iconKey`, `internalOnly`, and description to `CALENDAR_EVENT_TYPE_META`.

### Step 2: Create the adapter file
Create `src/lib/calendar/adapters/<your-source>.adapter.ts`:

```ts
import type { CalendarEventDto } from '@/types/calendar';
import {
  overlapsDateRange,
  toDateKeyInTz,
  type CalendarAdapterContext,
  type CalendarSourceAdapter,
} from './types';

export const mySourceAdapter: CalendarSourceAdapter = {
  id: 'my-source',
  eventType: 'custom', // or your new CalendarEventType
  sourceModel: 'MyModel',
  internalOnly: false, // set true if this must NEVER appear publicly

  async fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]> {
    const records = await myRepository.listInRange(ctx.fromUtc, ctx.toUtc);
    const out: CalendarEventDto[] = [];

    for (const rec of records) {
      const date = toDateKeyInTz(rec.publishedAt, ctx.timezone);
      if (!date || !overlapsDateRange(date, null, ctx.from, ctx.to)) continue;

      const isPublic = rec.visible === true;
      if (ctx.visibility === 'public' && !isPublic) continue;

      out.push({
        id: `my_source:${rec.id}`,
        type: 'custom',
        title: rec.title,
        subtitle: rec.summary,
        date,
        endDate: null,
        allDay: true,
        status: 'published',
        colorKey: 'teal',
        iconKey: 'calendar',
        tags: rec.tags ?? [],
        url: ctx.visibility === 'public' ? `/my-section#${rec.slug}` : `/admin/my-section`,
        sourceModel: 'MyModel',
        sourceId: rec.id,
        isPublic,
        editable: false,
        needsAttention: false,
      });
    }

    return out;
  },
};
```

### Step 3: Register the adapter
Export and add `mySourceAdapter` to `CALENDAR_SOURCE_ADAPTERS` in `src/lib/calendar/adapters/index.ts`.

### Step 4: Invalidate cache on writes
Import `invalidateCalendarCache` from `@/lib/calendar/cache` in your source's service mutations and await it after create/update/delete operations.

### Step 5: Add a unit test
Add a test case in `src/lib/__tests__/calendar.test.ts` verifying date mapping and public visibility rules.
