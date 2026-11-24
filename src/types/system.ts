import type { z } from 'zod';
import type { AiProviderName, AiTaskType } from '@/constants/ai';
import type { PortfolioSectionKey } from '@/constants/sections';
import type {
  BackupCollectionKey,
  CronJobKey,
  SeoPageKey,
  TrackEventType,
} from '@/constants/system';
import type {
  aiPlaygroundSchema,
  aiPromptRevertSchema,
  aiPromptUpdateSchema,
  aiRoutingUpdateSchema,
  aiTaskConfigItemSchema,
  analyticsDateQuerySchema,
  auditQuerySchema,
  backupImportPayloadSchema,
  backupScheduleUpdateSchema,
  dangerZoneActionSchema,
  mediaUpdateSchema,
  pageSeoEntrySchema,
  seoJsonLdPersonSchema,
  seoRobotsConfigSchema,
  updateSeoConfigSchema,
  updateSystemSettingsSchema,
} from '@/lib/validators/system';
import type { NavigationConfig } from '@/types/navigation';
import type { SocialLink } from '@/types/settings';

export type AiTaskConfigItem = z.infer<typeof aiTaskConfigItemSchema>;
export type AiRoutingUpdateInput = z.infer<typeof aiRoutingUpdateSchema>;
export type AiPromptUpdateInput = z.infer<typeof aiPromptUpdateSchema>;
export type AiPromptRevertInput = z.infer<typeof aiPromptRevertSchema>;
export type AiPlaygroundInput = z.infer<typeof aiPlaygroundSchema>;
export type MediaUpdateInput = z.infer<typeof mediaUpdateSchema>;
export type PageSeoEntry = z.infer<typeof pageSeoEntrySchema>;
export type SeoJsonLdPerson = z.infer<typeof seoJsonLdPersonSchema>;
export type SeoRobotsConfig = z.infer<typeof seoRobotsConfigSchema>;
export type UpdateSeoConfigInput = z.infer<typeof updateSeoConfigSchema>;
export type AnalyticsDateQuery = z.infer<typeof analyticsDateQuerySchema>;
export type BackupImportPayload = z.infer<typeof backupImportPayloadSchema>;
export type BackupScheduleConfig = z.infer<typeof backupScheduleUpdateSchema>;
export type AuditQueryInput = z.infer<typeof auditQuerySchema>;
export type UpdateSystemSettingsInput = z.infer<typeof updateSystemSettingsSchema>;
export type DangerZoneActionInput = z.infer<typeof dangerZoneActionSchema>;

export type KeyHealthStatus = 'healthy' | 'cooldown' | 'failing' | 'unconfigured';

export interface AiKeyCardDto {
  provider: AiProviderName;
  keyIndex: number;
  maskedId: string;
  configured: boolean;
  health: KeyHealthStatus;
  cooldownUntil: string | null;
  cooldownUntilLabel: string | null;
  callsToday: number;
  successRate: number;
  avgLatencyMs: number;
}

export interface AiProviderCardDto {
  provider: AiProviderName;
  label: string;
  defaultModel: string;
  configuredKeysCount: number;
  expectedSlots: number;
  keys: AiKeyCardDto[];
  callsToday: number;
  successRate: number;
  avgLatencyMs: number;
}

export interface PromptVersionEntry {
  version: number;
  systemPrompt: string;
  note: string;
  updatedBy: string;
  createdAt: string;
}

export interface PromptTemplateDto {
  task: AiTaskType;
  systemPrompt: string;
  currentVersion: number;
  updatedAt: string;
  versions: PromptVersionEntry[];
}

export interface AiUsageLogDto {
  id: string;
  task: AiTaskType;
  provider: AiProviderName;
  maskedKeyId: string;
  modelName: string;
  success: boolean;
  latencyMs: number;
  tokens: number;
  error: string | null;
  createdAt: string;
}

export interface AiHubOverviewDto {
  providers: AiProviderCardDto[];
  cooldownMinutes: number;
  taskConfigs: Record<AiTaskType, AiTaskConfigItem>;
  prompts: PromptTemplateDto[];
  dailyUsage: Array<{
    date: string;
    calls: number;
    successRate: number;
    avgLatencyMs: number;
    tokens: number;
  }>;
  providerUsage: Array<{
    provider: AiProviderName;
    calls: number;
    successRate: number;
    avgLatencyMs: number;
    tokens: number;
  }>;
  logs: AiUsageLogDto[];
}

export interface MediaAssetReference {
  collection: string;
  recordId: string;
  label: string;
  field: string;
}

export interface MediaAssetDto {
  id: string;
  publicId: string;
  url: string;
  displayName: string;
  folder: string;
  resourceType: 'image' | 'video' | 'raw';
  format: string;
  bytes: number;
  width: number | null;
  height: number | null;
  tags: string[];
  alt: string;
  inUseCount: number;
  references: MediaAssetReference[];
  createdAt: string;
  updatedAt: string;
}

export interface SeoScoreHint {
  id: string;
  category: 'meta' | 'social' | 'structured-data' | 'technical';
  severity: 'pass' | 'warning' | 'error';
  message: string;
  points: number;
  maxPoints: number;
}

export interface SeoOverviewDto {
  config: UpdateSeoConfigInput;
  score: number;
  hints: SeoScoreHint[];
  sitemapUrls: Array<{
    url: string;
    source: string;
    lastModified: string;
    priority: number;
  }>;
  robotsPreview: string;
  siteUrl: string;
}

export interface DetailedAnalyticsDto {
  from: string;
  to: string;
  totals: {
    pageViews: number;
    uniqueVisitors: number;
    resumeDownloads: number;
    projectOpens: number;
    contactSubmits: number;
    totalEvents: number;
  };
  dailySeries: Array<{
    date: string;
    pageViews: number;
    events: number;
    uniqueVisitors: number;
  }>;
  topPages: Array<{ path: string; views: number; uniqueVisitors: number }>;
  referrers: Array<{ host: string; count: number }>;
  countries: Array<{ country: string; count: number }>;
  devices: Array<{ device: string; count: number; percentage: number }>;
  eventsBreakdown: Array<{ eventType: TrackEventType; label: string; count: number }>;
  recentEvents: Array<{
    id: string;
    eventType: TrackEventType;
    path: string;
    country: string;
    deviceType: string;
    referrerHost: string | null;
    ipHash: string;
    createdAt: string;
  }>;
}

export interface BackupSnapshotRecordDto {
  id: string;
  schemaVersion: string;
  trigger: 'manual' | 'cron';
  collections: BackupCollectionKey[];
  totalDocuments: number;
  bytes: number;
  cloudinaryUrl: string | null;
  cloudinaryPublicId: string | null;
  createdBy: string;
  createdAt: string;
}

export interface BackupImportPreviewDto {
  dryRun: boolean;
  schemaVersion: string;
  mode: 'merge' | 'replace';
  valid: boolean;
  summary: Array<{
    collection: BackupCollectionKey;
    incomingCount: number;
    existingCount: number;
    wouldInsert: number;
    wouldUpdate: number;
    skipped: number;
  }>;
  warnings: string[];
  appliedCounts?: Record<string, number>;
}

export interface AuditDiffEntry {
  field: string;
  before: unknown;
  after: unknown;
  changeType: 'added' | 'removed' | 'changed';
}

export interface AuditLogListItemDto {
  id: string;
  action: string;
  outcome: 'success' | 'failure';
  actorEmail: string;
  entity: string;
  entityId: string;
  ipHash: string;
  userAgent: string;
  reason: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  diffs: AuditDiffEntry[];
  createdAt: string;
}

export interface ActiveAdminSessionDto {
  sessionId: string;
  email: string;
  ipHash: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  current: boolean;
}

export interface PwaSettingsConfig {
  appName: string;
  shortName: string;
  themeColor: string;
  backgroundColor: string;
  installBannerEnabled: boolean;
  offlineMessage: string;
}

export interface SystemSettingsDto {
  siteName: string;
  tagline: string;
  contactEmail: string;
  availability: string;
  socials: SocialLink[];
  sectionOrder: PortfolioSectionKey[];
  sectionVisibility: Record<PortfolioSectionKey, boolean>;
  themeDefault: 'dark' | 'light' | 'system';
  maintenanceMode: boolean;
  maintenanceMessage: string;
  twoFactorEnabled: boolean;
  sessionDurationDays: number;
  sessionVersion: number;
  cronSwitches: Record<CronJobKey, boolean>;
  backupSchedule: BackupScheduleConfig;
  activeSessions: ActiveAdminSessionDto[];
  environmentChecks: Array<{
    key: string;
    label: string;
    configured: boolean;
  }>;
  smtpConfigured: boolean;
  cloudinaryConfigured: boolean;
  seoPageKeys?: SeoPageKey[];
  navigation: NavigationConfig;
  pwa: PwaSettingsConfig;
}
