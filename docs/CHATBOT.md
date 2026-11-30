# Portfolio Chatbot Architecture & Operations Guide

The portfolio chatbot answers visitor questions **strictly about Abhishek Garg** using published portfolio data from MongoDB, streamed over Server-Sent Events (SSE) with server-side function calling, prompt-injection defense, rate limiting, a verified two-step contact query flow, and a full Admin CMS workspace under `/admin/chats`.

---

## 1. Data Models (`src/models/`)

| Model | Collection | Key Indexes | Notes |
| --- | --- | --- | --- |
| `ChatConversationModel` | `chat_conversations` | `{ visitorId: 1, lastMessageAt: -1 }`, `{ lastMessageAt: -1 }`, `{ flagged: 1, lastMessageAt: -1 }`, `{ reviewed: 1, lastMessageAt: -1 }`, `{ queryId: 1 }`, TTL `{ expiresAt: 1 }` (`expireAfterSeconds: 0`) | Stores visitor metadata (`ipHash`, `userAgentHash`, `countryCode`), `firstQuestionSnippet`, flags (`offTopic`, `injectionAttempt`, `unanswered`, `abusive`), `flagged`, `reviewed`, `notes`, `queryId`, `rating`, rolling `summary`, and dynamic `expiresAt` from `retentionDays`. |
| `ChatMessageModel` | `chat_messages` | `{ conversationId: 1, createdAt: 1 }` | Stores `role`, `content`, rich `blocks[]`, `toolCalls[]`, `sourcesUsed[]`, provider/model telemetry (`provider`, `model`, `tokensIn`, `tokensOut`, `latencyMs`), and visitor `feedback` (`up`/`down`). |
| `ChatbotKnowledgeModel` | `chatbot_knowledge` | Text index on `{ question, answer, tags }`, `{ active: 1, visibility: 1 }` | Custom public FAQs seeded from `src/data/samples/chatbot-knowledge.sample.json`. Also merged with published Section Engine items (`sectionKey: 'chatbot-knowledge'`). |
| `ChatbotSettingsModel` | `chatbot_settings` | Unique singleton `{ singletonKey: 'chatbot' }` | Controls `enabled`, `killSwitch`, `botName`, `persona`, `tone`, `welcomeMessage`, `fallbackReply`, `offTopicReply`, `suggestedQuestions`, `blockedTopics`, `privateFields`, rate limits, `dailyAiBudget`, `retentionDays`, `requireConsent`, `consentText`, `showOnPages`, `modelRouting`, and `emailNotifications`. |
| `ChatbotBlockedVisitorModel` | `chatbot_blocked_visitors` | Unique `{ type: 1, value: 1 }` | Blocks abusive visitors by `visitorId` or `ipHash` (raw IPs are never stored or displayed). |
| `ChatbotImprovementModel` | `chatbot_improvements` | `{ status: 1, createdAt: -1 }`, `{ conversationId: 1 }` | Tracks assistant answers marked wrong during transcript review so they can be converted into FAQ knowledge entries. |

---

## 2. Knowledge Layer, Draft Testing & Coverage (`src/services/chatKnowledge.service.ts`)

1. **Snapshot Assembly**: Fetches only **published and visible** records across Profile, About, Experience, Projects (including overview, architecture, metrics, key features), Skills, Education, Certifications, Achievements, Articles (titles & excerpts), Testimonials, active public `ChatbotKnowledge` FAQs, and published `chatbot-knowledge` Section Engine items.
2. **Draft Preview Mode**: In `/admin/chats/knowledge` Playground, toggling **Test with draft data** passes `includeDrafts: true`, bypassing the public Redis cache to preview unpublished drafts before publishing.
3. **Private Field Stripping**: `stripPrivateFieldsDeep()` recursively removes every field listed in `ChatbotSettings.privateFields` (e.g., `phone`, `expectedSalary`, `privateNotes`, `ipHash`, `*Enc`) before caching or prompt assembly.
4. **Redis Caching & Invalidation**: Cached under `cache:chatbot:knowledge:v1` (TTL 300s). Invalidated automatically whenever any portfolio section, FAQ, or chatbot setting is updated.
5. **Knowledge Coverage Helper**: `analyzeKnowledgeCoverage()` inspects each section's published item count and detects thin sections or unpublished drafts, surfacing actionable fix links inside `/admin/chats/knowledge`.

---

## 3. Optional Upgrade Path: Embeddings + MongoDB Atlas Vector Search

At portfolio scale (~50–250 records), keyword scoring + MongoDB text indexes deliver sub-10ms retrieval with zero extra infrastructure. If the knowledge base grows (e.g., hundreds of long-form articles or transcripts), upgrade to semantic retrieval as follows:

1. **Embedding Storage**: Add an `embedding: number[]` field (e.g., 768 or 1536 dimensions using `@google/genai` `ai.models.embedContent({ model: 'gemini-embedding-2', ... })`) to `ChatbotKnowledge`, `Project`, and `Article` documents on publish/save.
2. **Atlas Vector Search Index**: Create an Atlas Search Vector index on your collection:
   ```json
   {
     "fields": [
       { "type": "vector", "path": "embedding", "numDimensions": 768, "similarity": "cosine" },
       { "type": "filter", "path": "status" },
       { "type": "filter", "path": "visible" }
     ]
   }
   ```
3. **Hybrid Retrieval**: In `chatKnowledge.service.ts`, embed the incoming visitor query and run a `$vectorSearch` aggregation pipeline filtered by `{ status: 'published', visible: true }`, then merge results with existing keyword scores via Reciprocal Rank Fusion (RRF) before building `contextText`.

---

## 4. Security, Privacy & Guardrails

### Public Widget & Runtime (`src/services/chat.service.ts`)
- **Cookie-Scoped Session Ownership**: Visitors receive a random `HttpOnly` cookie (`ag_chat_visitor`). All history, feedback, rating, message, and delete endpoints verify `conversation.visitorId === cookieVisitorId` and enforce same-origin checks on mutations.
- **Emergency Kill Switch & Blocked Visitors**: If `settings.killSwitch` is active, public sessions and messages return a graceful offline state immediately. Visitors matching `ChatbotBlockedVisitor` (`visitorId` or `ipHash`) are blocked before any LLM call runs.
- **Prompt-Injection Defense**: `detectPromptInjection()` flags override attempts, system prompt leaks, admin role-play, secret probing, and encoded payloads before invoking the LLM, sets `flags.injectionAttempt = true`, marks `flagged = true`, emits an admin notification (and optional email alert), and replies with a standard refusal.
- **Output Filter**: `filterSensitiveOutput()` inspects streamed/final assistant text to block accidental leakage of API keys (`AIza...`, `sk-...`, etc.), environment variable names, or system prompt text.
- **Side-Effect Safety for `submit_query`**: Free-text or LLM tool calls cannot execute `submit_query` directly. Visitors confirm their draft via a Redis-backed `confirmToken` button event (`confirm_query_submit`), which runs `contactService.submitContactForm()` with `source: 'chatbot'`, links `conversationId`, sends dual EJS emails, and triggers a `chat-query-notification` admin alert.
- **Visitor Privacy Controls**: The public widget footer includes visible **"Privacy notice"** and **"Delete my chat"** buttons so visitors can inspect retention terms or permanently erase their own conversation at any time.

### Admin Protection & Privacy (`src/services/adminChat.service.ts`)
- **Strict Route Protection**: Every `/api/admin/chats/*` handler wraps execution in `withAdmin` (verified JWT session cookie + origin check + rate limiting).
- **No Raw IPs**: Only salted SHA-256 IP hashes (`ipHash` / 12-char `ipHashPrefix`) are stored or shown in admin views and exports.
- **PII Masking in Lists & Exports**: `maskPiiInText()` masks emails (`a***@domain.com`) and phone numbers (`***-***-91`) in list snippets and CSV/JSON exports; full unmasked messages are only shown when an admin explicitly opens a transcript drawer.
- **CSV Formula Escaping**: `escapeCsvCell()` prefixes leading `=`, `+`, `-`, `@`, `\t`, or `\r` characters with `'` to prevent spreadsheet formula injection.
- **Audit Trail**: `AuditLog` records `chat.view`, `chat.update`, `chat.delete`, `chat.bulk`, `chat.export`, `chat.convert_query`, `chat.block`, `chat.unblock`, `chat.privacy`, `chat.settings.update`, `chat.improvement.create`, and `chat.improvement.resolve`.

---

## 5. Admin Console (`/admin/chats`)

| Route | Purpose |
| --- | --- |
| `/admin/chats` | **Conversations & Insights**: 10-second SWR live polling with `<5m` active badge, multi-facet filters + saved filter presets, bulk actions (flag, unflag, mark reviewed, delete with confirmation, export CSV/JSON), Transcript Drawer (rich blocks, collapsible tool calls & `sourcesUsed`, telemetry, AI summary refresh, tags & private notes, Convert to Query, Block visitor, copy, TXT & PDF export via `@react-pdf/renderer`, **Add to knowledge** AI drafter, **Mark answer wrong**), Improvements Queue, and Insights Dashboard (8 KPIs, dynamically loaded Recharts charts, Top Unanswered Questions with one-click FAQ creation). |
| `/admin/chats/knowledge` | **Knowledge Base & Playground**: Generic `<SectionManager sectionKey="chatbot-knowledge" />` for FAQ CRUD, interactive **Playground** with **Test with draft data** toggle, and **Knowledge Coverage** gap analyzer. |
| `/admin/chats/settings` | **Settings, Privacy & Blocked Visitors**: Enable/disable toggle, emergency kill switch, bot identity/persona/tone/replies, drag + keyboard reorderable suggested questions, blocked topics, private fields selector, allowed page routes, rate limits & daily AI budget, model routing + `/admin/ai` link, email notification toggles, Privacy tools (purge older than N days, delete visitor, export visitor JSON), and Blocked visitors manager. |

### Admin API Routes (`/api/admin/chats/*`)
- `GET /api/admin/chats` — paginated, filtered, sorted conversations list + live count + facets
- `GET / PATCH / DELETE /api/admin/chats/[id]` — full transcript detail (audit logged), update metadata/tags/notes/flags, delete conversation + messages
- `POST /api/admin/chats/[id]/summary` — generate/refresh AI summary
- `POST /api/admin/chats/[id]/convert-to-query` — convert conversation to linked `ContactQuery`
- `GET /api/admin/chats/[id]/pdf` — download formatted PDF transcript (`@react-pdf/renderer`)
- `POST /api/admin/chats/bulk` — bulk flag, unflag, mark reviewed, or delete
- `GET /api/admin/chats/export` — export filtered list as sanitized CSV or JSON
- `GET /api/admin/chats/insights` — KPIs, time-series, AI-clustered top topics, busiest hours, device split, provider breakdown, top unanswered questions
- `POST /api/admin/chats/playground` — run grounded test prompt (with optional `includeDrafts`)
- `GET / PUT /api/admin/chats/settings` — read/update singleton `ChatbotSettings`
- `POST /api/admin/chats/privacy` — `purge_older_than`, `delete_visitor`, `export_visitor`
- `GET / POST / DELETE /api/admin/chats/blocked` — list, block, or unblock visitor IDs / IP hashes
- `GET / POST / PATCH /api/admin/chats/improvements` — list queue, draft FAQ via AI (`mode: 'draft_faq'`), log wrong answer, or mark resolved
- `GET /api/admin/chats/coverage` — inspect published/draft coverage across portfolio sections

---

## 6. Daily Cron Maintenance & Notifications

### Unified Daily Cron (`/api/cron/daily?task=all`)
`tokenHealthService.runUnifiedDailyCron()` invokes `adminChatService.runDailyChatMaintenance()`, which runs four steps within a strict time budget:
1. **Retention Purge**: Deletes conversations and orphaned messages older than `settings.retentionDays` (default 90).
2. **Inactive Auto-Close**: Marks `active` conversations with `lastMessageAt` older than 30 minutes as `closed`.
3. **Batched AI Summaries**: Summarizes recent unsummarized conversations in small batches, stopping early if the time budget is reached.
4. **Monday Weekly Digest**: On Mondays (UTC), emails `chat-weekly-digest` (EJS template) to `ADMIN_EMAIL` with weekly KPIs, top topics, and top unanswered questions, deduplicated once per ISO week in Redis (`cache:chatbot:digest:sent:<ISO-week>`).

### Real-Time Admin Notifications
- **Chat Query Submitted**: Creates an in-app admin notification and optionally emails `chat-query-notification` (controlled by `settings.emailNotifications.onQuery`).
- **Injection / Abuse Flagged**: Creates an in-app warning notification and optionally sends an email alert (`settings.emailNotifications.onFlagged`).
- **Daily AI Budget Warning (`>= 85%`)**: Emits an in-app warning and optional email alert (`settings.emailNotifications.onBudgetWarning`), deduplicated once per UTC day in Redis (`cache:chatbot:budget:warn:<YYYY-MM-DD>`).

---

## 7. Streaming Public API & Client Transport

- `POST /api/public/chat/session`: Creates or resumes an active conversation and sets the `ag_chat_visitor` `HttpOnly` cookie.
- `POST /api/public/chat/message`: Streams SSE (`text/event-stream`, `maxDuration = 60`, `X-Accel-Buffering: no`, 15s `: heartbeat` comments, `req.signal` abort support) with events `token`, `block`, `tool_start`, `tool_end`, `done`, `error`.
- `GET /api/public/chat/history?conversationId=`: Returns the visitor's own messages.
- `POST /api/public/chat/feedback`: Records thumbs `up`/`down` feedback.
- `POST /api/public/chat/rate`: Records 1–5 conversation star rating.
- `DELETE /api/public/chat/conversation`: Deletes the visitor's conversation and messages ("Delete my chat").

UI components depend only on the `ChatTransport` interface (`src/types/chatbot.ts`) implemented by `SseChatTransport` (`src/lib/chat/transport.ts`), never hardcoding raw SSE fetch calls inside components.

---

## 8. Testing & Evaluation

- **Public Chatbot Unit Tests**:
  ```bash
  npx tsx --test src/lib/__tests__/chatbot.test.ts
  ```
- **Admin Chats Unit Tests** (filters, PII masking, CSV/JSON export & formula escaping, retention cleanup + 30m auto-close + summaries + Monday digest dedupe, auth enforcement & audit logging):
  ```bash
  npx tsx --test src/lib/__tests__/admin-chats.test.ts
  ```
- **30-Question Evaluation Harness** (`src/data/chat-eval.json`):
  ```bash
  # Deterministic grounded evaluation (no external API keys required)
  npx tsx scripts/eval-chatbot.ts

  # Live LLM evaluation (uses configured GEMINI_API_KEY / provider keys)
  CHAT_EVAL_LIVE=1 npx tsx scripts/eval-chatbot.ts
  ```
