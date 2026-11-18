import type { z } from 'zod';
import type {
  CelebrationCalendarSystem,
  CelebrationCategory,
  CelebrationKind,
  CelebrationOccurrenceStatus,
  CelebrationPostOn,
  CelebrationRuleType,
  CelebrationVerifiedBy,
} from '@/constants/celebrations';
import type {
  celebrationDayCreateSchema,
  celebrationDayUpdateSchema,
  celebrationImportSchema,
  celebrationListQuerySchema,
  celebrationOverrideSchema,
  celebrationVerifyRequestSchema,
} from '@/lib/validators/celebrations';

export type {
  CelebrationCalendarSystem,
  CelebrationCategory,
  CelebrationKind,
  CelebrationOccurrenceStatus,
  CelebrationPostOn,
  CelebrationRuleType,
  CelebrationVerifiedBy,
};

export type CelebrationDayCreateInput = z.infer<typeof celebrationDayCreateSchema>;
export type CelebrationDayUpdateInput = z.infer<typeof celebrationDayUpdateSchema>;
export type CelebrationImportInput = z.infer<typeof celebrationImportSchema>;
export type CelebrationVerifyRequestInput = z.infer<typeof celebrationVerifyRequestSchema>;
export type CelebrationOverrideInput = z.infer<typeof celebrationOverrideSchema>;
export type CelebrationListQueryInput = z.infer<typeof celebrationListQuerySchema>;

export interface CelebrationFixedConfig {
  month: number;
  day: number;
}

export interface CelebrationRuleConfig {
  type: CelebrationRuleType;
  month?: number;
  weekday?: number;
  n?: number;
  dayOfYear?: number;
  baseKey?: string;
  offsetDays?: number;
}

export interface CelebrationVariableInfo {
  calendarSystem: CelebrationCalendarSystem;
  authority: string;
  searchHints: string[];
  regionNotes: string;
}

export interface CelebrationObservanceConfig {
  label: string;
  offsetDays: number;
}

export interface CelebrationPostPolicy {
  postOn: CelebrationPostOn;
  leadDays: number;
  tone: string;
  avoidTopics: string[];
}

export interface CelebrationImageHints {
  motifs: string[];
  mood: string;
  avoid: string[];
}

export interface CelebrationDayRecord {
  id: string;
  key: string;
  title: string;
  category: CelebrationCategory;
  kind: CelebrationKind;
  fixed: CelebrationFixedConfig | null;
  rule: CelebrationRuleConfig | null;
  variableInfo: CelebrationVariableInfo | null;
  observances: CelebrationObservanceConfig[];
  summary: string;
  postPolicy: CelebrationPostPolicy;
  imageHints: CelebrationImageHints;
  regions: string[];
  active: boolean;
  isBuiltIn: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CelebrationObservanceDate {
  label: string;
  date: string; // YYYY-MM-DD
}

export interface CelebrationVerificationSource {
  url: string;
  domain: string;
  titleSnippet: string;
  dateFound: string; // YYYY-MM-DD
  checkedAt: string; // ISO
}

export interface CelebrationChangeLogEntry {
  at: string; // ISO
  from: string | null;
  to: string;
  reason: string;
  by: CelebrationVerifiedBy;
}

export interface CelebrationOccurrenceRecord {
  id: string;
  celebrationKey: string;
  year: number;
  date: string; // YYYY-MM-DD
  observanceDates: CelebrationObservanceDate[];
  status: CelebrationOccurrenceStatus;
  confidence: number; // 0..1
  sources: CelebrationVerificationSource[];
  verifiedAt: string | null;
  verifiedBy: CelebrationVerifiedBy;
  previousDate: string | null;
  changeLog: CelebrationChangeLogEntry[];
  lockedByAdmin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CelebrationListItem {
  day: CelebrationDayRecord;
  currentOccurrence: CelebrationOccurrenceRecord | null;
  nextOccurrence: CelebrationOccurrenceRecord | null;
  occurrences: CelebrationOccurrenceRecord[];
}

export interface CelebrationVerificationOutcome {
  celebrationKey: string;
  title: string;
  year: number;
  previousDate: string | null;
  resolvedDate: string;
  status: CelebrationOccurrenceStatus;
  confidence: number;
  changed: boolean;
  lockedDiscrepancy: boolean;
  rescheduledPosts: number;
  pausedPosts: number;
  sourcesChecked: number;
  agreeingDomains: number;
  disagreeingDomains: number;
  notes: string;
  occurrence: CelebrationOccurrenceRecord;
}

export interface CelebrationCronSummary {
  checked: number;
  verified: number;
  changed: number;
  needsReview: number;
  skippedLocked: number;
  skippedByLock: boolean;
  groundedCallsUsed: number;
  durationMs: number;
  reportLine: string;
  errors: string[];
}

export interface CelebrationReviewItem {
  occurrence: CelebrationOccurrenceRecord;
  day: CelebrationDayRecord;
  linkedPostCount: number;
}

export interface PublicCelebrationOccurrenceDto {
  key: string;
  title: string;
  category: CelebrationCategory;
  kind: CelebrationKind;
  year: number;
  date: string;
  observanceDates: CelebrationObservanceDate[];
  status: CelebrationOccurrenceStatus;
  summary: string;
  regions: string[];
}
