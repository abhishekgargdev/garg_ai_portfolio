import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  LINKEDIN_POST_TYPE_LABELS,
  LINKEDIN_SCHEDULER_DEFAULTS,
  WEEKDAY_NAMES,
  type ContentPlanSourcePolicy,
} from '@/constants/linkedin';
import samplePlanRulesJson from '@/data/samples/content-plan-rules.sample.json';
import sampleSettingsJson from '@/data/samples/scheduler-settings.sample.json';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { schedulerSettingsSchema } from '@/lib/validators/linkedin';
import {
  ContentPlanRuleModel,
  type ContentPlanRuleDocument,
} from '@/models/content-plan-rule.model';
import {
  SchedulerSettingsModel,
  type SchedulerSettingsDocument,
} from '@/models/scheduler-settings.model';
import type {
  ContentPlanRuleCreateInput,
  ContentPlanRuleRecord,
  ContentPlanRuleUpdateInput,
  SchedulerSettingsPatchInput,
  SchedulerSettingsRecord,
} from '@/types/linkedin';

/**
 * Generates a plain-language summary of a ContentPlanRule for admin readability, e.g.:
 * "Every Monday and Thursday: a verified tech news post, needs my approval".
 */
export function describePlanRule(rule: {
  type: ContentPlanRuleRecord['type'];
  recurrence: ContentPlanRuleRecord['recurrence'];
  autopilot: boolean;
  sourcePolicy: ContentPlanSourcePolicy;
  category?: string;
}): string {
  let cadence = 'On schedule';
  if (rule.recurrence.kind === 'weekly') {
    const days = [...new Set(rule.recurrence.weekdays)]
      .filter((d) => d >= 0 && d <= 6)
      .sort((a, b) => a - b)
      .map((d) => WEEKDAY_NAMES[d]);
    if (days.length === 0) cadence = 'Weekly';
    else if (days.length === 1) cadence = `Every ${days[0]}`;
    else if (days.length === 2) cadence = `Every ${days[0]} and ${days[1]}`;
    else cadence = `Every ${days.slice(0, -1).join(', ')}, and ${days[days.length - 1]}`;
  } else if (rule.recurrence.kind === 'monthly') {
    const dom = rule.recurrence.dayOfMonth ?? 1;
    const suffix = dom === 1 || dom === 21 || dom === 31 ? 'st' : dom === 2 || dom === 22 ? 'nd' : dom === 3 || dom === 23 ? 'rd' : 'th';
    cadence = `Monthly on the ${dom}${suffix}`;
  } else if (rule.recurrence.kind === 'dates') {
    const count = rule.recurrence.dates.length;
    cadence = count === 1 ? `On ${rule.recurrence.dates[0]}` : `On ${count} specific date(s)`;
  } else if (rule.recurrence.kind === 'celebration-days') {
    cadence = 'On celebration & tech calendar days';
  } else if (rule.recurrence.kind === 'on-event') {
    cadence = 'When new portfolio activity occurs';
  }

  const typeLabel = (LINKEDIN_POST_TYPE_LABELS[rule.type] || rule.type).toLowerCase();
  const sourceQualifier =
    rule.sourcePolicy === 'verified-news-only'
      ? 'verified '
      : rule.sourcePolicy === 'own-content'
        ? 'portfolio-grounded '
        : '';
  const approvalText = rule.autopilot ? 'autopilot (if safety checks pass)' : 'needs my approval';
  const article = /^[aeiou]/i.test(`${sourceQualifier}${typeLabel}`) ? 'an' : 'a';

  return `${cadence}: ${article} ${sourceQualifier}${typeLabel} post, ${approvalText}`;
}

function toIso(value: Date | string | null | undefined): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  const ms = Date.parse(String(value));
  return Number.isNaN(ms) ? new Date().toISOString() : new Date(ms).toISOString();
}

function mapRuleDoc(doc: ContentPlanRuleDocument): ContentPlanRuleRecord {
  const base = {
    id: String(doc._id),
    name: doc.name,
    enabled: Boolean(doc.enabled),
    type: doc.type,
    recurrence: {
      kind: doc.recurrence?.kind ?? 'weekly',
      weekdays: Array.isArray(doc.recurrence?.weekdays) ? doc.recurrence.weekdays : [],
      dayOfMonth: typeof doc.recurrence?.dayOfMonth === 'number' ? doc.recurrence.dayOfMonth : null,
      dates: Array.isArray(doc.recurrence?.dates) ? doc.recurrence.dates : [],
    },
    category: doc.category ?? '',
    topicHints: Array.isArray(doc.topicHints) ? doc.topicHints : [],
    tone: doc.tone ?? 'professional',
    language: doc.language ?? 'English',
    autopilot: Boolean(doc.autopilot),
    maxPerWeek: typeof doc.maxPerWeek === 'number' ? doc.maxPerWeek : 2,
    leadDays: typeof doc.leadDays === 'number' ? doc.leadDays : 3,
    sourcePolicy: doc.sourcePolicy ?? 'verified-news-only',
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
  };
  return {
    ...base,
    summary: describePlanRule(base),
  };
}

function mapSettingsDoc(doc: SchedulerSettingsDocument | null): SchedulerSettingsRecord {
  const parsed = schedulerSettingsSchema.parse({
    timezone: doc?.timezone ?? LINKEDIN_SCHEDULER_DEFAULTS.TIMEZONE,
    approvalRequiredDefault:
      typeof doc?.approvalRequiredDefault === 'boolean'
        ? doc.approvalRequiredDefault
        : LINKEDIN_SCHEDULER_DEFAULTS.APPROVAL_REQUIRED_DEFAULT,
    autopilotTypes: Array.isArray(doc?.autopilotTypes) ? doc.autopilotTypes : [],
    globalKillSwitch: Boolean(doc?.globalKillSwitch),
    maxPostsPerDay: doc?.maxPostsPerDay ?? LINKEDIN_SCHEDULER_DEFAULTS.MAX_POSTS_PER_DAY,
    maxPostsPerWeek: doc?.maxPostsPerWeek ?? LINKEDIN_SCHEDULER_DEFAULTS.MAX_POSTS_PER_WEEK,
    minHoursBetweenPosts:
      doc?.minHoursBetweenPosts ?? LINKEDIN_SCHEDULER_DEFAULTS.MIN_HOURS_BETWEEN_POSTS,
    quietDates: Array.isArray(doc?.quietDates) ? doc.quietDates : [],
    graceDays: doc?.graceDays ?? LINKEDIN_SCHEDULER_DEFAULTS.GRACE_DAYS,
    generationWindowDays:
      doc?.generationWindowDays ?? LINKEDIN_SCHEDULER_DEFAULTS.GENERATION_WINDOW_DAYS,
    requireVerifiedSources:
      typeof doc?.requireVerifiedSources === 'boolean'
        ? doc.requireVerifiedSources
        : LINKEDIN_SCHEDULER_DEFAULTS.REQUIRE_VERIFIED_SOURCES,
    blockedWords: Array.isArray(doc?.blockedWords)
      ? doc.blockedWords
      : [...LINKEDIN_SCHEDULER_DEFAULTS.BLOCKED_WORDS],
    retryLimit: doc?.retryLimit ?? LINKEDIN_SCHEDULER_DEFAULTS.RETRY_LIMIT,
    missingImagePolicy: doc?.missingImagePolicy ?? 'block-and-alert',
    missingImageWaitDays: doc?.missingImageWaitDays ?? 2,
  });

  return {
    ...parsed,
    updatedAt: toIso(doc?.updatedAt),
  };
}

let memoryRules: ContentPlanRuleRecord[] = (
  samplePlanRulesJson as Array<Omit<ContentPlanRuleRecord, 'summary'>>
).map((rule) => ({
  ...rule,
  summary: describePlanRule(rule),
}));

let memorySettings: SchedulerSettingsRecord = {
  ...schedulerSettingsSchema.parse(sampleSettingsJson),
  updatedAt:
    typeof (sampleSettingsJson as Record<string, unknown>).updatedAt === 'string'
      ? String((sampleSettingsJson as Record<string, unknown>).updatedAt)
      : new Date().toISOString(),
};

export const linkedinSchedulerRepository = {
  async listPlanRules(): Promise<ContentPlanRuleRecord[]> {
    if (!isDatabaseConfigured()) {
      return structuredClone(memoryRules);
    }

    await connectDB();
    const docs = await ContentPlanRuleModel.find({})
      .sort({ createdAt: -1 })
      .lean<ContentPlanRuleDocument[]>();

    if (docs.length === 0) {
      const seeded = await ContentPlanRuleModel.insertMany(
        (samplePlanRulesJson as Array<Omit<ContentPlanRuleRecord, 'id' | 'summary'>>).map(
          (item) => ({
            name: item.name,
            enabled: item.enabled,
            type: item.type,
            recurrence: item.recurrence,
            category: item.category,
            topicHints: item.topicHints,
            tone: item.tone,
            language: item.language,
            autopilot: item.autopilot,
            maxPerWeek: item.maxPerWeek,
            leadDays: item.leadDays,
            sourcePolicy: item.sourcePolicy,
          }),
        ),
      );
      return seeded.map((d) => mapRuleDoc(d));
    }

    return docs.map(mapRuleDoc);
  },

  async findPlanRuleById(id: string): Promise<ContentPlanRuleRecord | null> {
    if (!isDatabaseConfigured()) {
      const found = memoryRules.find((r) => r.id === id);
      return found ? structuredClone(found) : null;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await ContentPlanRuleModel.findById(id).lean<ContentPlanRuleDocument | null>();
    return doc ? mapRuleDoc(doc) : null;
  },

  async createPlanRule(input: ContentPlanRuleCreateInput): Promise<ContentPlanRuleRecord> {
    if (!isDatabaseConfigured()) {
      const now = new Date().toISOString();
      const created: ContentPlanRuleRecord = {
        id: `plan-rule-${crypto.randomUUID().slice(0, 8)}`,
        ...input,
        summary: describePlanRule(input),
        createdAt: now,
        updatedAt: now,
      };
      memoryRules = [created, ...memoryRules];
      return structuredClone(created);
    }

    await connectDB();
    const doc = await ContentPlanRuleModel.create(input);
    return mapRuleDoc(doc);
  },

  async updatePlanRule(
    id: string,
    patch: ContentPlanRuleUpdateInput,
  ): Promise<ContentPlanRuleRecord | null> {
    if (!isDatabaseConfigured()) {
      const idx = memoryRules.findIndex((r) => r.id === id);
      if (idx === -1) return null;
      const merged = {
        ...memoryRules[idx],
        ...patch,
        recurrence: patch.recurrence
          ? { ...memoryRules[idx].recurrence, ...patch.recurrence }
          : memoryRules[idx].recurrence,
        updatedAt: new Date().toISOString(),
      };
      merged.summary = describePlanRule(merged);
      memoryRules[idx] = merged;
      return structuredClone(merged);
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const updated = await ContentPlanRuleModel.findByIdAndUpdate(
      id,
      { $set: patch },
      { new: true },
    ).lean<ContentPlanRuleDocument | null>();
    return updated ? mapRuleDoc(updated) : null;
  },

  async deletePlanRule(id: string): Promise<boolean> {
    if (!isDatabaseConfigured()) {
      const before = memoryRules.length;
      memoryRules = memoryRules.filter((r) => r.id !== id);
      return memoryRules.length < before;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return false;
    await connectDB();
    const res = await ContentPlanRuleModel.findByIdAndDelete(id);
    return Boolean(res);
  },

  async getSettings(): Promise<SchedulerSettingsRecord> {
    if (!isDatabaseConfigured()) {
      return structuredClone(memorySettings);
    }
    await connectDB();
    const doc = await SchedulerSettingsModel.findOne({
      singletonKey: 'linkedin-scheduler',
    }).lean<SchedulerSettingsDocument | null>();
    return mapSettingsDoc(doc);
  },

  async updateSettings(patch: SchedulerSettingsPatchInput): Promise<SchedulerSettingsRecord> {
    const current = await this.getSettings();
    const validated = schedulerSettingsSchema.parse({
      ...current,
      ...patch,
    });

    if (!isDatabaseConfigured()) {
      memorySettings = {
        ...validated,
        updatedAt: new Date().toISOString(),
      };
      return structuredClone(memorySettings);
    }

    await connectDB();
    const doc = await SchedulerSettingsModel.findOneAndUpdate(
      { singletonKey: 'linkedin-scheduler' },
      {
        $set: validated,
        $setOnInsert: { singletonKey: 'linkedin-scheduler' },
      },
      { upsert: true, new: true },
    ).lean<SchedulerSettingsDocument>();
    return mapSettingsDoc(doc);
  },
};
