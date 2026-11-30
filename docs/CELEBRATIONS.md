# Celebration Date Engine & Verification System

## Overview
Replaces static hardcoded celebration dates with a three-tier date engine:
- **`fixed`**: Gregorian month/day entries (e.g., Republic Day Jan 26, Independence Day Aug 15).
- **`computed`**: Deterministic algorithmic dates evaluated per year:
  - `day-of-year` (e.g., Programmers' Day = 256th day -> `Sep 12` in leap years, `Sep 13` in common years).
  - `nth-weekday` (e.g., Ada Lovelace Day = 2nd Tuesday of October).
  - `offset-from` (e.g., sub-observances or eve days relative to a base key).
- **`variable`**: Lunar, lunisolar, and regional festivals (e.g., Holi, Diwali, Eid) verified automatically via Gemini with Google Search grounding + SSRF-safe independent page confirmation.

## Data Models
- `CelebrationDay` (`src/models/celebration-day.model.ts`): Master definition including `kind`, `fixed`, `rule`, `variableInfo`, `observances`, `postPolicy`, `imageHints`, and `regions`.
- `CelebrationOccurrence` (`src/models/celebration-occurrence.model.ts`): Year-specific dated occurrence (`celebrationKey + year` unique index) storing `date`, `observanceDates`, `status` (`computed | verified | needs_review | unverified | manual_override`), `confidence`, `sources[]`, `changeLog[]`, and `lockedByAdmin`.

## Verification & Safety Guarantees
1. **Multi-Domain Consensus**: A variable date transitions to `verified` only when `>= 2` independent public domains agree with zero conflicting dates and no regional split. Otherwise it enters `needs_review` and raises an admin notification.
2. **SSRF Protection**: Fetched source pages are validated through `assertSafePublicUrl` (blocking private/loopback IPs and non-HTTP(S) schemes) with a strict 5-second timeout.
3. **Admin Lock Protection**: Overriding a date in `/admin/calendar/celebrations` sets `status: 'manual_override'` and `lockedByAdmin: true`. Cron verification will still report discrepancies without overwriting the locked date.
4. **Publish Guard**: LinkedIn auto-generation and scheduled publishing strictly require `verified` or `manual_override` for `variable` celebrations (`'date not verified'` guard).
5. **Cron Ordering**: The unified daily cron (`/api/cron/daily`) executes `celebration-verify` **before** `linkedin-publish` and `linkedin-generate`.

## Migration & CLI
```bash
# Migrate legacy builtin celebration days and compute 3-year rolling occurrences
npx tsx scripts/migrate-celebrations.ts
```

## Admin UI & API
- UI: `/admin/calendar/celebrations` (filters by kind/category/status/month, inline "Verify now", Manual Override modal, source inspector, AI suggest, JSON import/export).
- APIs: `/api/admin/celebrations`, `/api/admin/celebrations/[key]`, `/api/admin/celebrations/[key]/occurrences`, `/api/admin/celebrations/[key]/verify`, `/api/admin/celebrations/occurrences/[id]/override`, `/api/admin/celebrations/review`, and public read-only `/api/public/celebrations`.
