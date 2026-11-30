# Database Architecture (MongoDB + Mongoose)

All persistence runs on MongoDB via Mongoose (`src/lib/db.ts`), using a global serverless connection cache (`globalThis.__mongooseCache`) to prevent connection storms in Next.js App Router / Vercel Serverless Functions.

## Base Document Schema (`src/models/base.ts`)

Every CMS/portfolio model built with `createPortfolioSchema()` inherits:
- `status`: `'draft' | 'published'`
- `visible`: `boolean`
- `order`: `number` (indexed for deterministic public ordering)
- `version`: `number` + `versions`: last 5 snapshots for point-in-time rollback
- `timestamps: true` (`createdAt`, `updatedAt`)

## Core Collections (`src/models/`)

| Model / Collection | Purpose | Key Indexes / TTL |
| --- | --- | --- |
| `SettingsModel` (`settings`) | Singleton (`singletonKey: 'global'`) storing site identity, `sectionOrder`, `sectionVisibility`, socials, navigation, SEO, robots, PWA, cron switches, 2FA encrypted secret, maintenance mode | Unique `singletonKey` |
| `SectionItemModel` (`sectionitems`) | Generic Section Engine store backing registered CMS sections | `{ sectionKey, status, visible, order }` |
| `ProfileModel`, `AboutModel`, `CareerClockModel` | Hero profile, bio/highlights, and live tenure clock | Singleton / status+visible |
| `ProjectModel` (`projects`) | Production & personal case studies with metrics, tech stack, gallery, FAQs | Unique `slug`; compound `{ status, visible, type, featured, order }` |
| `ArticleModel` (`articles`) | Markdown articles with reading time, SEO meta, tags, RSS | Unique `slug`; `{ status, visible, publishedAt }` |
| `SkillCategoryModel`, `ExperienceModel`, `EducationModel`, `CertificationModel`, `AchievementModel`, `TestimonialModel`, `JourneyModel`, `BeyondModel` | Portfolio credentials & narrative sections | `{ status, visible, order }` |
| `QueryModel`, `ReplyTemplateModel`, `BlockedSenderModel` | Contact inbox, canned templates, spam/block protection | `{ status, createdAt }`, email/IP hash indexes |
| `ChatConversationModel`, `ChatMessageModel`, `ChatKnowledgeModel`, `ChatSettingsModel`, `ChatBlockedVisitorModel` | Grounded Portfolio Chatbot history, FAQs, safety rules | Retention purge via daily cron (`chatbot-retention`) |
| `LinkedinPostModel`, `ContentPlanRuleModel`, `ContentIdeaModel`, `LinkedinSettingsModel`, `PostImageAssetModel`, `NewsItemModel` | LinkedIn scheduler, recurring plan rules, news engine, visual prompt worklist | `{ status, scheduledDate }`, deduplication hashes |
| `CelebrationDayModel`, `CelebrationOccurrenceModel` | Fixed, computed, and AI-verified lunar/regional celebration dates | Unique `key`; compound `{ celebrationKey, year }` |
| `CalendarEventModel`, `CalendarSettingsModel` | Unified admin & public activity calendar + private ICS token hash | `{ startDate, endDate, visibility }` |
| `ConnectedAccountModel`, `CronRunModel` | AES-256-GCM encrypted Google & LinkedIn OAuth tokens + daily cron logs | `{ provider, externalId }`, `{ jobName, ranAt }` |
| `MailboxRuleModel`, `MailboxCleanupRunModel` | Gmail auto-cleanup rules and undoable run history | `{ accountId, enabled }` |
| `ResumeVersionModel` | Saved ATS resume snapshots + default flag | `{ isDefault, updatedAt }` |
| `LearningTopicModel`, `LearningSettingsModel`, `SkillGapSnapshotModel` | Daily learning topics, spaced repetition, and skill gap radar | `{ dateKey, status }` |
| `TargetCompanyModel` | Tracked companies, news briefings, and outreach notes | `{ priority, status }` |
| `AiUsageModel`, `AiPromptModel` | Per-provider token/latency telemetry + versioned system prompts | `{ provider, createdAt }`, unique `task` |
| `MediaAssetModel`, `BackupSnapshotModel`, `PageViewModel`, `AnalyticsEventModel`, `NotificationModel`, `PushSubscriptionModel`, `AuditLogModel` | Media registry, cloud backups, privacy-first analytics, notifications, encrypted Web Push endpoints, 90-day immutable audit log | `AuditLogModel` TTL 90 days; `{ createdAt }` indexes |

## Idempotent Seeding

Run `npx tsx scripts/seed.ts` to populate empty registered sections from `src/data/samples/*.json`. Every record is validated against its section's Zod schema before insertion, and existing populated sections are skipped automatically.
