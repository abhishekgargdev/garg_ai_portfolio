# Progressive Web App (PWA) & Admin Web Push

## Architecture
### 1. Dual Web App Manifests
- **Public Manifest (`/manifest.webmanifest` via `src/app/manifest.ts`)**: Standalone install experience (`start_url: "/"`, shortcuts to Projects, Articles, Contact, generated PNG icons in `/public/icons/`).
- **Admin Console Manifest (`/admin/manifest.webmanifest`)**: Separate installable app scoped to `/admin` with distinct admin icons (`icon-admin-192.png`, `icon-admin-512.png`) and `X-Robots-Tag: noindex, nofollow`.

### 2. Service Worker & Zero-Cache Security Rule (`src/lib/pwa/sw-rules.ts`, `public/sw.js`)
The Service Worker enforces a strict bypass rule — it **NEVER** caches:
- `/admin` or `/admin/*`
- `/api/admin/*`
- `/api/auth/*`
- `/api/cron/*`
- `/api/public/chat/*`
- `/preview/*`
- Any request carrying an `Authorization` header
- Any non-`GET` request (`POST`, `PUT`, `PATCH`, `DELETE`)

Safe caching strategies apply exclusively to public content:
- `/_next/static/*` & `/icons/*`: Cache-first
- Public images & Cloudinary assets: Cache-first with bounded cache size
- `/api/public/*` (excluding chat): Stale-while-revalidate
- Public HTML navigation routes: Network-first with `/offline` fallback

Lifecycle safety:
- No automatic `skipWaiting()` — updates prompt the user with a non-intrusive **"Update ready — Reload"** toast that posts `SKIP_WAITING`.
- Admin logout posts `CLEAR_CACHES` to flush runtime caches immediately.

### 3. Offline Experience & Contact Queue
- Dedicated static `/offline` fallback page.
- `ContactForm` queues submissions in IndexedDB (`idb`) when offline and automatically flushes them on reconnect with a 24-hour Redis `idempotencyKey` to prevent duplicates.
- Smart install prompt appears on public routes after the 2nd visit or 30 seconds, hides permanently in standalone mode, respects a 14-day dismissal window, and offers an iOS Safari "Add to Home Screen" guide sheet.

### 4. Admin Web Push & App Badge
- **VAPID Key Generation**:
  ```bash
  npx tsx scripts/generate-vapid-keys.ts
  ```
  Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` in `.env.local`.
- **Encryption at Rest**: Browser `p256dh` and `auth` push keys are encrypted with AES-256-GCM (`src/lib/crypto.ts`) in MongoDB (`PushSubscription` model).
- **Privacy-Safe Payloads**: `sanitizePushPayload` strips any emails, Bearer tokens, or API keys and enforces `/admin*` deep links so OS lock screens never leak sensitive visitor content.
- **Quiet Hours & Rate Limits**: Supports per-device timezone quiet hours (including overnight windows like `22:00 -> 08:00`), per-event Redis cooldowns, automatic deletion on HTTP `404`/`410`, and auto-disable after 5 consecutive failures.
- **App Icon Badge**: `useAppBadge` keeps the installed PWA icon badge synced with `unreadQueries + pendingLinkedInReviews`.

### 5. Generating Icons
```bash
npx tsx scripts/generate-icons.ts
```
