import type { z } from 'zod';
import type {
  ContentIdeaSourceType,
  ContentPlanRecurrenceKind,
  ContentPlanSourcePolicy,
  LinkedinCanonicalPostType,
  LinkedinCtaStyle,
  LinkedinPostLanguage,
  LinkedinPostLength,
  LinkedinPostSourceKind,
  LinkedinPostStatus,
  LinkedinPostTone,
  LinkedinPostType,
  TargetCompanyStatus,
  TargetPriority,
} from '@/constants/linkedin';
import type { MissingImagePolicy } from '@/constants/linkedin-images';
import type { LinkedinPostImageState } from '@/types/linkedin-images';
import type {
  articleCreateSchema,
  articleUpdateSchema,
  contentIdeasQuerySchema,
  contentPlanRuleCreateSchema,
  contentPlanRuleUpdateSchema,
  generateLinkedinPostSchema,
  linkedinApprovePostSchema,
  linkedinBulkScheduleSchema,
  linkedinPostCreateSchema,
  linkedinPostUpdateSchema,
  linkedinRejectPostSchema,
  linkedinSchedulePostSchema,
  reviewQueueActionSchema,
  schedulerSettingsPatchSchema,
  schedulerSettingsSchema,
  targetCreateSchema,
  targetOutreachSchema,
  targetUpdateSchema,
} from '@/lib/validators/linkedin';

export type ContentIdeasFilterInput = z.infer<typeof contentIdeasQuerySchema>;
export type GenerateLinkedinPostInput = z.infer<typeof generateLinkedinPostSchema>;
export type LinkedinPostCreateInput = z.infer<typeof linkedinPostCreateSchema>;
export type LinkedinPostUpdateInput = z.infer<typeof linkedinPostUpdateSchema>;
export type LinkedinSchedulePostInput = z.infer<typeof linkedinSchedulePostSchema>;
export type LinkedinApprovePostInput = z.infer<typeof linkedinApprovePostSchema>;
export type LinkedinRejectPostInput = z.infer<typeof linkedinRejectPostSchema>;
export type LinkedinBulkScheduleInput = z.infer<typeof linkedinBulkScheduleSchema>;
export type ContentPlanRuleCreateInput = z.infer<typeof contentPlanRuleCreateSchema>;
export type ContentPlanRuleUpdateInput = z.infer<typeof contentPlanRuleUpdateSchema>;
export type SchedulerSettingsInput = z.infer<typeof schedulerSettingsSchema>;
export type SchedulerSettingsPatchInput = z.infer<typeof schedulerSettingsPatchSchema>;
export type ReviewQueueActionInput = z.infer<typeof reviewQueueActionSchema>;
export type ArticleCreateInput = z.infer<typeof articleCreateSchema>;
export type ArticleUpdateInput = z.infer<typeof articleUpdateSchema>;
export type TargetCreateInput = z.infer<typeof targetCreateSchema>;
export type TargetUpdateInput = z.infer<typeof targetUpdateSchema>;
export type TargetOutreachInput = z.infer<typeof targetOutreachSchema>;

export interface LinkedinConnectionStatus {
  connected: boolean;
  oauthConfigured: boolean;
  memberUrn: string | null;
  memberName: string | null;
  memberHeadline: string | null;
  memberAvatarUrl: string | null;
  scopes: string[];
  connectedAt: string | null;
  expiresAt: string | null;
  daysUntilExpiry: number | null;
  expiringSoon: boolean;
  expired: boolean;
  approvalRequired: boolean;
  redirectUri: string;
}

export interface ContentIdeaRecord {
  id: string;
  urlHash: string;
  sourceType: ContentIdeaSourceType;
  sourceLabel: string;
  title: string;
  url: string;
  summary: string;
  publishedAt: string;
  score: number;
  used: boolean;
  companyId: string | null;
  companyName: string | null;
  createdAt: string;
}

export interface UpcomingCelebrationRecord {
  id: string;
  title: string;
  date: string;
  daysAway: number;
  category: string;
  summary: string;
  source: 'builtin' | 'nager' | 'calendarific';
}

export interface GeneratedPostVariant {
  id: string;
  label: string;
  hook: string;
  body: string;
  hashtags: string[];
  imageIdea: string;
  suggestedMentions: string[];
  charCount: number;
}

export interface GeneratePostResponseData {
  variants: GeneratedPostVariant[];
  provider: string;
  modelName: string;
  latencyMs: number;
  sourceUrl: string;
}

export interface LinkedinPostMediaRefRecord {
  assetId: string;
  url: string;
  alt: string;
}

export interface LinkedinPostSourceRecord {
  kind: LinkedinPostSourceKind;
  refId: string | null;
}

export interface LinkedinPostGenerationMetaRecord {
  provider: string | null;
  model: string | null;
  promptVersion: string | null;
  inputs: Record<string, unknown> | null;
}

export interface LinkedinPostResultsRecord {
  impressions: number;
  reactions: number;
  comments: number;
  reposts: number;
}

export interface LinkedinPostRecord {
  id: string;
  title: string;
  hook: string;
  body: string;
  hashtags: string[];
  imageIdea: string;
  postType: LinkedinPostType;
  tone: LinkedinPostTone;
  length: LinkedinPostLength;
  language: LinkedinPostLanguage;
  ctaStyle: LinkedinCtaStyle;
  status: LinkedinPostStatus;
  approved: boolean;
  approvedAt: string | null;
  approvedBy: string | null;
  autopilot: boolean;
  verifiedSources: boolean;
  scheduledDate: string | null;
  preferredTime: string | null;
  scheduledFor: string | null;
  postedAt: string | null;
  publishedAt: string | null;
  postedUrl: string | null;
  linkedinUrl: string | null;
  linkedinPostUrn: string | null;
  linkedinUrn: string | null;
  attempts: number;
  lastError: string | null;
  error: string | null;
  graceDays: number;
  mediaUrl: string;
  mediaAlt: string;
  media: LinkedinPostMediaRefRecord[];
  image?: LinkedinPostImageState;
  linkUrl: string;
  linkTitle: string;
  linkDescription: string;
  source: LinkedinPostSourceRecord;
  sourceIdeaId: string | null;
  targetCompanyId: string | null;
  articleId: string | null;
  planRuleId: string | null;
  idempotencyKey: string | null;
  createdReason: string;
  generationMeta: LinkedinPostGenerationMetaRecord | null;
  notes: string;
  suggestedMentions: string[];
  impressions: number;
  reactions: number;
  comments: number;
  results: LinkedinPostResultsRecord;
  createdAt: string;
  updatedAt: string;
}

export interface ContentPlanRuleRecord {
  id: string;
  name: string;
  enabled: boolean;
  type: LinkedinCanonicalPostType;
  recurrence: {
    kind: ContentPlanRecurrenceKind;
    weekdays: number[];
    dayOfMonth: number | null;
    dates: string[];
  };
  category: string;
  topicHints: string[];
  tone: LinkedinPostTone;
  language: LinkedinPostLanguage;
  autopilot: boolean;
  maxPerWeek: number;
  leadDays: number;
  sourcePolicy: ContentPlanSourcePolicy;
  summary: string;
  createdAt: string;
  updatedAt: string;
}

export interface SchedulerSettingsRecord {
  timezone: string;
  approvalRequiredDefault: boolean;
  autopilotTypes: LinkedinCanonicalPostType[];
  globalKillSwitch: boolean;
  maxPostsPerDay: number;
  maxPostsPerWeek: number;
  minHoursBetweenPosts: number;
  quietDates: string[];
  graceDays: number;
  generationWindowDays: number;
  requireVerifiedSources: boolean;
  blockedWords: string[];
  retryLimit: number;
  missingImagePolicy: MissingImagePolicy;
  missingImageWaitDays: number;
  updatedAt: string;
}

export interface SafetyCheckItem {
  id:
    | 'source_link'
    | 'verified_sources'
    | 'no_banned_words'
    | 'char_limit'
    | 'hashtag_limit'
    | 'no_auto_tags'
    | 'no_recent_duplicate';
  label: string;
  passed: boolean;
  blocking: boolean;
  detail: string;
}

export interface PostSafetyEvaluation {
  passed: boolean;
  blockingFailures: string[];
  warnings: string[];
  checks: SafetyCheckItem[];
  charCount: number;
  hashtagCount: number;
  duplicateMatchId: string | null;
}

export interface PlanPreviewItem {
  date: string; // YYYY-MM-DD
  weekdayLabel: string;
  ruleId: string;
  ruleName: string;
  type: LinkedinCanonicalPostType;
  sourcePolicy: ContentPlanSourcePolicy;
  autopilot: boolean;
  willRequireApproval: boolean;
  alreadyExists: boolean;
  existingPostId: string | null;
  quietDateSkipped: boolean;
  suggestedSubject: string;
}

export interface ReviewQueueItem {
  post: LinkedinPostRecord;
  safety: PostSafetyEvaluation;
  ruleName: string | null;
}

export interface ReviewQueueResponse {
  items: ReviewQueueItem[];
  pendingCount: number;
  settings: SchedulerSettingsRecord;
}

export interface DailyPublishTaskReport {
  ranAt: string;
  timezone: string;
  todayDate: string;
  skippedByLock: boolean;
  killSwitchActive: boolean;
  checked: number;
  posted: Array<{ id: string; title: string; linkedinUrl: string | null; autopilot: boolean }>;
  blocked: Array<{ id: string; title: string; reason: string }>;
  failed: Array<{ id: string; title: string; reason: string; attempts: number }>;
  skipped: Array<{ id: string; title: string; reason: string }>;
  rolledOver: Array<{ id: string; title: string; newDate: string; reason: string }>;
  downgradedToReview: Array<{ id: string; title: string; reasons: string[] }>;
  emailSent: boolean;
  durationMs: number;
}

export interface DailyGenerateTaskReport {
  ranAt: string;
  timezone: string;
  skippedByLock: boolean;
  rulesEvaluated: number;
  created: Array<{
    id: string;
    title: string;
    scheduledDate: string;
    status: LinkedinPostStatus;
    ruleName: string;
  }>;
  skippedExisting: number;
  skippedBudget: number;
  errors: string[];
  durationMs: number;
}

export interface DailyHousekeepingTaskReport {
  ranAt: string;
  skippedByLock: boolean;
  staleAutoDraftsSkipped: number;
  newsRefreshed: boolean;
  durationMs: number;
}

export interface ArticleRecord {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  tags: string[];
  coverImage: string;
  status: 'draft' | 'published';
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProfileSyncBlock {
  id: string;
  section:
    | 'headline'
    | 'about'
    | 'experience'
    | 'skills'
    | 'featured'
    | 'projects'
    | 'certifications';
  label: string;
  portfolioText: string;
  linkedinText: string;
  charLimit?: number;
}

export interface ProfileSyncData {
  notice: string;
  generatedAt: string;
  blocks: ProfileSyncBlock[];
  completedIds: string[];
}

export interface TargetContactRecord {
  id: string;
  name: string;
  role: string;
  linkedinUrl: string;
  note: string;
}

export interface TargetRecord {
  id: string;
  company: string;
  website: string;
  linkedinUrl: string;
  careersUrl: string;
  rolesOfInterest: string[];
  techStack: string[];
  priority: TargetPriority;
  status: TargetCompanyStatus;
  notes: string;
  contacts: TargetContactRecord[];
  rssFeeds: string[];
  lastNewsFetchedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TargetOutreachResult {
  connectionNote: string;
  connectionNoteChars: number;
  followUpMessage: string;
  provider: string;
}

export interface TargetBulkImportRowError {
  rowIndex: number;
  company: string;
  issues: string[];
}

export interface TargetBulkImportResult {
  total: number;
  validCount: number;
  invalidCount: number;
  skippedDuplicates: number;
  duplicateCompanies: string[];
  createdCount: number;
  committed: boolean;
  created: TargetRecord[];
  errors: TargetBulkImportRowError[];
}
