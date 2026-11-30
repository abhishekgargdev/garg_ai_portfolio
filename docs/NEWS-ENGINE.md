# AI News Engine (LinkedIn Studio)

The AI News Engine powers the **News** tab inside `/admin/linkedin` with **zero paid news API subscriptions**. Every story shown in the feed is backed by either live search grounding or real RSS/public API fetches and verified against its destination page before it can enter the LinkedIn auto-scheduler.

---

## Core Integrity Principle: Why Every Item Must Be Sourced

LLMs must **never** write news from parametric memory. Unsourced AI-generated "news" routinely hallucinates release dates, invents benchmarks, or fabricates URLs. To eliminate hallucinated posts:

1. Every candidate item **must** include a valid `http://` or `https://` source URL returned by live search grounding or an external RSS/API feed. Items missing a valid URL are immediately discarded.
2. Every URL undergoes **redirect resolution** (max 3 hops, 5s timeout) and **page-head verification** (max 200 KB HTML read) to extract `<title>` and `<meta name="description">`.
3. `verified: true` is granted **only** when the URL loads cleanly and the fetched page `<title>` shares meaningful words with the story title.
4. Any item that fails live verification is clearly flagged as **Unverified** in the UI and **strictly blocked from the automated LinkedIn scheduler** until manually reviewed and approved by the admin.

---

## 3-Layer Acquisition Pipeline

Implemented in `src/lib/ai/news/` and orchestrated by `src/services/news.service.ts`:

### Layer 1 — Gemini with Google Search Grounding (Primary)
- Uses the official `@google/genai` SDK (`gemini-4-hydrogen`) with `tools: [{ googleSearch: {} }]` and existing multi-key rotation (`src/lib/ai/keyPool.ts`).
- Issues one grounded call per enabled category (`top-news`, `tech-ai`, `web-js`, `cloud-devops`, `fintech`, and `target-companies` batched up to 5 companies per call).
- Extracts `groundingMetadata.webSearchQueries` and `groundingChunks` URIs/titles, resolves redirect URLs safely, validates the returned JSON array against `newsAiArraySchema` (Zod), and performs a single repair pass if JSON is malformed.
- On `429` / quota errors, places the key on Redis cooldown (`markKeyCooldown`), rotates to the next available key, and seamlessly falls back to Layer 2 if all keys are rate-limited.

### Layer 2 — Zero-Key RSS & Public API Feeds + AI Ranking (Fallback & Companion)
- Requires **zero API keys** to fetch raw stories:
  - Google News RSS search (`https://news.google.com/rss/search?q=...`)
  - Hacker News Top Stories API
  - DEV Community (`dev.to`) public API
  - Configurable RSS/Atom feeds (TechCrunch, The Verge, Next.js Blog, Cloudflare Blog, Stripe Blog, tracked Target Companies' `rssFeeds[]`, and admin `extraRssFeeds[]`).
- Filters raw stories by valid URL, blocked domains, and recency window before passing `(title, snippet, url)` to the existing multi-provider AI router (`src/lib/ai/router.ts`) **only** to rank relevance, write a `<= 60`-word summary, `whyItMatters`, and `postAngle` without altering URLs or adding external facts.
- Runs automatically whenever:
  - `NEWS_MODE=rss-only` in `.env` or `settings.newsEngine.newsMode === 'rss-only'`
  - Daily grounded budget is exhausted
  - Gemini grounded search is rate-limited
  - Layer 1 yields fewer than 2 verified stories for a category

### Layer 3 — Optional Grok Live Search
- Disabled by default (`settings.newsEngine.useGrokSearch: false`).
- When explicitly enabled and Layers 1–2 return fewer items than `itemsPerCategory`, queries Grok with live search enabled. Any error or missing key is skipped silently.

### Celebration-Day Context (Built-in Calendar)
- Uses the deterministic `BUILTIN_CELEBRATION_DAYS` calendar (next 14 days).
- AI never invents or guesses holiday dates; it only writes a warm greeting and professional engineering angle for verified calendar dates.

---

## Quota Handling, Caching & Scheduling

| Control | Mechanism | Default |
|---|---|---|
| Daily grounded budget | Redis counter keyed by `Asia/Kolkata` (IST) date (`news:engine:grounded-budget:YYYY-MM-DD`) | `8` calls / day |
| Category cache | Redis TTL cache per category (`news:engine:cat:v1:<category>`) | `12 hours` |
| Persistence | MongoDB `ContentIdea` collection (`urlHash` unique index) with in-memory fallback when DB is unconfigured | Upserted per refresh |
| Daily Cron | `GET/POST /api/cron/daily?task=linkedin-ideas` protected by `CRON_SECRET` | Runs within a strict `25s` time budget; persists a Redis cursor so remaining categories continue on the next run |

When the daily grounded budget reaches `0`, the engine automatically switches to **RSS-only mode** and surfaces a clear status notice plus the `X of Y left` meter in the LinkedIn Studio header.

---

## Verification, Scoring & Outbound Request Safety

- **Outbound URL validation**: Before any redirect check, RSS fetch, or page-head fetch, every URL (and every redirect hop) is validated to allow only `http://` and `https://` public hosts, blocking loopback (`127.0.0.0/8`, `::1`), RFC1918 private networks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local / cloud metadata (`169.254.169.254`), internal suffixes (`.local`, `.internal`), embedded credentials, and DNS lookups resolving to private IPs.
- **Freshness**: Rejects stories older than `maxAgeDays` (default `2` days general, `7` days for target companies).
- **Deduplication**: Removes exact URL-hash duplicates (after stripping `utm_*`, `fbclid`, `gclid` params) and near-duplicate titles (Jaccard token similarity `>= 0.65`).
- **Editorial Scoring (0–100)**: Combines relevance to portfolio `SkillCategory` + `Target` companies/roles + admin keywords, freshness decay, trusted publisher domain bonus, and live verification bonus.

---

## LinkedIn Post Generation Guardrails

When clicking **Create post** on any News card:
- Pre-fills the AI Composer with `postType: 'news-commentary'`, `sourceUrl: finalUrl`, `sourceTitle`, `sourceSummary`, and `customTopic: postAngle`.
- The generator system prompt enforces:
  1. Use **only** facts present in the supplied summary/source.
  2. Include the exact source URL verbatim in the post body.
  3. Frame commentary explicitly as Abhishek Garg's personal engineering opinion.
  4. Never use sensational labels like `"breaking"`, `"exclusive"`, or `"leaked"`.
