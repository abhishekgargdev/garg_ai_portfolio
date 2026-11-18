import mongoose from 'mongoose';
import {
  ALL_SEED_CELEBRATIONS,
  CELEBRATION_DEFAULT_TIMEZONE,
  CELEBRATION_ROLLING_YEARS_AHEAD,
  type CelebrationSeedDefinition,
} from '@/constants/celebrations';
import {
  generateRollingOccurrences,
  resolveObservanceDates,
} from '@/lib/celebrations/dates';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { getTodayInTimezone } from '@/lib/linkedin/timezone';
import { logger } from '@/lib/logger';
import {
  CelebrationDayModel,
  type CelebrationDayDocument,
} from '@/models/celebration-day.model';
import {
  CelebrationOccurrenceModel,
  type CelebrationOccurrenceDocument,
} from '@/models/celebration-occurrence.model';
import type {
  CelebrationChangeLogEntry,
  CelebrationDayCreateInput,
  CelebrationDayRecord,
  CelebrationDayUpdateInput,
  CelebrationOccurrenceRecord,
  CelebrationVerificationSource,
} from '@/types/celebrations';

function toDayRecord(doc: CelebrationDayDocument): CelebrationDayRecord {
  return {
    id: doc._id.toString(),
    key: doc.key,
    title: doc.title,
    category: doc.category,
    kind: doc.kind,
    fixed: doc.fixed ? { month: doc.fixed.month, day: doc.fixed.day } : null,
    rule: doc.rule
      ? {
          type: doc.rule.type,
          month: doc.rule.month,
          weekday: doc.rule.weekday,
          n: doc.rule.n,
          dayOfYear: doc.rule.dayOfYear,
          baseKey: doc.rule.baseKey,
          offsetDays: doc.rule.offsetDays,
        }
      : null,
    variableInfo: doc.variableInfo
      ? {
          calendarSystem: doc.variableInfo.calendarSystem,
          authority: doc.variableInfo.authority,
          searchHints: Array.isArray(doc.variableInfo.searchHints)
            ? [...doc.variableInfo.searchHints]
            : [],
          regionNotes: doc.variableInfo.regionNotes ?? '',
        }
      : null,
    observances: Array.isArray(doc.observances)
      ? doc.observances.map((o) => ({ label: o.label, offsetDays: o.offsetDays }))
      : [],
    summary: doc.summary,
    postPolicy: {
      postOn: doc.postPolicy?.postOn ?? 'day',
      leadDays: doc.postPolicy?.leadDays ?? 3,
      tone: doc.postPolicy?.tone ?? 'Warm, authentic, concise',
      avoidTopics: Array.isArray(doc.postPolicy?.avoidTopics) ? [...doc.postPolicy.avoidTopics] : [],
    },
    imageHints: {
      motifs: Array.isArray(doc.imageHints?.motifs) ? [...doc.imageHints.motifs] : [],
      mood: doc.imageHints?.mood ?? 'refined, modern, minimal',
      avoid: Array.isArray(doc.imageHints?.avoid) ? [...doc.imageHints.avoid] : [],
    },
    regions: Array.isArray(doc.regions) ? [...doc.regions] : ['IN'],
    active: Boolean(doc.active),
    isBuiltIn: Boolean(doc.isBuiltIn),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

function toOccurrenceRecord(doc: CelebrationOccurrenceDocument): CelebrationOccurrenceRecord {
  return {
    id: doc._id.toString(),
    celebrationKey: doc.celebrationKey,
    year: doc.year,
    date: doc.date,
    observanceDates: Array.isArray(doc.observanceDates)
      ? doc.observanceDates.map((o) => ({ label: o.label, date: o.date }))
      : [],
    status: doc.status,
    confidence: typeof doc.confidence === 'number' ? doc.confidence : 0,
    sources: Array.isArray(doc.sources)
      ? doc.sources.map((s) => ({
          url: s.url,
          domain: s.domain,
          titleSnippet: s.titleSnippet ?? '',
          dateFound: s.dateFound,
          checkedAt: s.checkedAt ? new Date(s.checkedAt).toISOString() : new Date().toISOString(),
        }))
      : [],
    verifiedAt: doc.verifiedAt ? new Date(doc.verifiedAt).toISOString() : null,
    verifiedBy: doc.verifiedBy ?? 'rules',
    previousDate: doc.previousDate ?? null,
    changeLog: Array.isArray(doc.changeLog)
      ? doc.changeLog.map((c) => ({
          at: c.at ? new Date(c.at).toISOString() : new Date().toISOString(),
          from: c.from ?? null,
          to: c.to,
          reason: c.reason,
          by: c.by,
        }))
      : [],
    lockedByAdmin: Boolean(doc.lockedByAdmin),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

function buildInitialMemoryStore(): {
  days: Map<string, CelebrationDayRecord>;
  occurrences: Map<string, CelebrationOccurrenceRecord>;
} {
  const nowIso = new Date().toISOString();
  const days = new Map<string, CelebrationDayRecord>();
  const occurrences = new Map<string, CelebrationOccurrenceRecord>();

  for (const seed of ALL_SEED_CELEBRATIONS) {
    days.set(seed.key, {
      id: `mem-day-${seed.key}`,
      key: seed.key,
      title: seed.title,
      category: seed.category,
      kind: seed.kind,
      fixed: seed.fixed ? { ...seed.fixed } : null,
      rule: seed.rule ? { ...seed.rule } : null,
      variableInfo: seed.variableInfo
        ? {
            ...seed.variableInfo,
            searchHints: [...seed.variableInfo.searchHints],
          }
        : null,
      observances: seed.observances.map((o) => ({ ...o })),
      summary: seed.summary,
      postPolicy: {
        ...seed.postPolicy,
        avoidTopics: [...seed.postPolicy.avoidTopics],
      },
      imageHints: {
        ...seed.imageHints,
        motifs: [...seed.imageHints.motifs],
        avoid: [...seed.imageHints.avoid],
      },
      regions: [...seed.regions],
      active: seed.active,
      isBuiltIn: seed.isBuiltIn,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  const allDays = Array.from(days.values());
  const rolling = generateRollingOccurrences(allDays, new Date(), CELEBRATION_ROLLING_YEARS_AHEAD);
  for (const item of rolling) {
    const mapKey = `${item.celebrationKey}:${item.year}`;
    occurrences.set(mapKey, {
      id: `mem-occ-${item.celebrationKey}-${item.year}`,
      celebrationKey: item.celebrationKey,
      year: item.year,
      date: item.date,
      observanceDates: item.observanceDates,
      status: item.status,
      confidence: item.confidence,
      sources: [],
      verifiedAt: nowIso,
      verifiedBy: 'rules',
      previousDate: null,
      changeLog: [],
      lockedByAdmin: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  // Seed known baseline dates for variable built-ins (Holi, Diwali)
  for (const seed of ALL_SEED_CELEBRATIONS) {
    if (seed.kind !== 'variable' || !seed.seedDatesByYear) continue;
    for (const [yrStr, entry] of Object.entries(seed.seedDatesByYear)) {
      const year = Number(yrStr);
      const mapKey = `${seed.key}:${year}`;
      occurrences.set(mapKey, {
        id: `mem-occ-${seed.key}-${year}`,
        celebrationKey: seed.key,
        year,
        date: entry.date,
        observanceDates: resolveObservanceDates(entry.date, seed.observances),
        status: entry.status,
        confidence: entry.status === 'verified' ? 0.9 : 0.4,
        sources: [],
        verifiedAt: entry.status === 'verified' ? nowIso : null,
        verifiedBy: entry.status === 'verified' ? 'rules' : 'rules',
        previousDate: null,
        changeLog: [],
        lockedByAdmin: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  return { days, occurrences };
}

let memoryStore: {
  days: Map<string, CelebrationDayRecord>;
  occurrences: Map<string, CelebrationOccurrenceRecord>;
} | null = null;

function getMemoryStore() {
  if (!memoryStore) {
    memoryStore = buildInitialMemoryStore();
  }
  return memoryStore;
}

let seededInProcess = false;

export interface UpsertOccurrenceInput {
  celebrationKey: string;
  year: number;
  date: string;
  observanceDates: Array<{ label: string; date: string }>;
  status: CelebrationOccurrenceRecord['status'];
  confidence: number;
  sources?: CelebrationVerificationSource[];
  verifiedAt?: string | null;
  verifiedBy: CelebrationOccurrenceRecord['verifiedBy'];
  previousDate?: string | null;
  changeLogEntry?: CelebrationChangeLogEntry;
  lockedByAdmin?: boolean;
}

export const celebrationRepository = {
  /**
   * Ensures built-in migrated celebrations + rolling computed occurrences exist in MongoDB.
   * Safe and idempotent to call on startup/requests; never overwrites admin edits or locked dates.
   */
  async ensureSeeded(
    seeds: CelebrationSeedDefinition[] = ALL_SEED_CELEBRATIONS,
    referenceDate: Date = new Date(),
  ): Promise<{ seededDays: number; computedOccurrences: number }> {
    if (!isDatabaseConfigured()) {
      const store = getMemoryStore();
      return { seededDays: store.days.size, computedOccurrences: store.occurrences.size };
    }

    if (seededInProcess) {
      return { seededDays: 0, computedOccurrences: 0 };
    }

    try {
      await connectDB();
      const existingCount = await CelebrationDayModel.countDocuments();
      let seededDays = 0;

      if (existingCount === 0) {
        for (const seed of seeds) {
          const res = await CelebrationDayModel.updateOne(
            { key: seed.key },
            {
              $setOnInsert: {
                key: seed.key,
                title: seed.title,
                category: seed.category,
                kind: seed.kind,
                fixed: seed.fixed ?? null,
                rule: seed.rule ?? null,
                variableInfo: seed.variableInfo ?? null,
                observances: seed.observances,
                summary: seed.summary,
                postPolicy: seed.postPolicy,
                imageHints: seed.imageHints,
                regions: seed.regions,
                active: seed.active,
                isBuiltIn: seed.isBuiltIn,
              },
            },
            { upsert: true },
          );
          if (res.upsertedCount > 0) seededDays += 1;
        }
      }

      const computedOccurrences = await this.ensureRollingOccurrences(referenceDate);

      // Seed baseline variable occurrences (Holi 2025/2026/2027, Diwali 2025/2026/2027) only if missing
      for (const seed of seeds) {
        if (seed.kind !== 'variable' || !seed.seedDatesByYear) continue;
        for (const [yrStr, entry] of Object.entries(seed.seedDatesByYear)) {
          const year = Number(yrStr);
          await CelebrationOccurrenceModel.updateOne(
            { celebrationKey: seed.key, year },
            {
              $setOnInsert: {
                celebrationKey: seed.key,
                year,
                date: entry.date,
                observanceDates: resolveObservanceDates(entry.date, seed.observances),
                status: entry.status,
                confidence: entry.status === 'verified' ? 0.9 : 0.4,
                sources: [],
                verifiedAt: entry.status === 'verified' ? referenceDate : null,
                verifiedBy: 'rules',
                previousDate: null,
                changeLog: [],
                lockedByAdmin: false,
              },
            },
            { upsert: true },
          );
        }
      }

      seededInProcess = true;
      return { seededDays, computedOccurrences };
    } catch (err) {
      logger.warn('Celebration seed check failed, continuing gracefully', { error: err });
      return { seededDays: 0, computedOccurrences: 0 };
    }
  },

  /**
   * Computes and upserts rolling occurrences (current year + next 2 years) for all fixed & computed days.
   * Respects `lockedByAdmin` and never overwrites admin-locked overrides.
   */
  async ensureRollingOccurrences(referenceDate: Date = new Date()): Promise<number> {
    const days = await this.listDays({ skipSeed: true });
    const rolling = generateRollingOccurrences(
      days,
      referenceDate,
      CELEBRATION_ROLLING_YEARS_AHEAD,
      CELEBRATION_DEFAULT_TIMEZONE,
    );

    if (!isDatabaseConfigured()) {
      const store = getMemoryStore();
      let updated = 0;
      const nowIso = referenceDate.toISOString();
      for (const item of rolling) {
        const mapKey = `${item.celebrationKey}:${item.year}`;
        const existing = store.occurrences.get(mapKey);
        if (existing?.lockedByAdmin) continue;
        store.occurrences.set(mapKey, {
          id: existing?.id ?? `mem-occ-${item.celebrationKey}-${item.year}`,
          celebrationKey: item.celebrationKey,
          year: item.year,
          date: item.date,
          observanceDates: item.observanceDates,
          status: 'computed',
          confidence: 1,
          sources: existing?.sources ?? [],
          verifiedAt: nowIso,
          verifiedBy: 'rules',
          previousDate:
            existing && existing.date !== item.date ? existing.date : (existing?.previousDate ?? null),
          changeLog: existing?.changeLog ?? [],
          lockedByAdmin: false,
          createdAt: existing?.createdAt ?? nowIso,
          updatedAt: nowIso,
        });
        updated += 1;
      }
      return updated;
    }

    await connectDB();
    let count = 0;
    for (const item of rolling) {
      const existing = await CelebrationOccurrenceModel.findOne({
        celebrationKey: item.celebrationKey,
        year: item.year,
      }).lean<CelebrationOccurrenceDocument | null>();

      if (existing?.lockedByAdmin) continue;

      if (!existing) {
        await CelebrationOccurrenceModel.create({
          celebrationKey: item.celebrationKey,
          year: item.year,
          date: item.date,
          observanceDates: item.observanceDates,
          status: 'computed',
          confidence: 1,
          sources: [],
          verifiedAt: referenceDate,
          verifiedBy: 'rules',
          previousDate: null,
          changeLog: [],
          lockedByAdmin: false,
        });
        count += 1;
      } else if (
        existing.date !== item.date ||
        existing.status !== 'computed' ||
        JSON.stringify(existing.observanceDates) !== JSON.stringify(item.observanceDates)
      ) {
        await CelebrationOccurrenceModel.updateOne(
          { _id: existing._id, lockedByAdmin: { $ne: true } },
          {
            $set: {
              date: item.date,
              observanceDates: item.observanceDates,
              status: 'computed',
              confidence: 1,
              verifiedAt: referenceDate,
              verifiedBy: 'rules',
              ...(existing.date !== item.date ? { previousDate: existing.date } : {}),
            },
          },
        );
        count += 1;
      }
    }

    return count;
  },

  async listDays(options?: { activeOnly?: boolean; skipSeed?: boolean }): Promise<CelebrationDayRecord[]> {
    if (!options?.skipSeed) {
      await this.ensureSeeded();
    }

    if (!isDatabaseConfigured()) {
      const items = Array.from(getMemoryStore().days.values());
      return options?.activeOnly ? items.filter((d) => d.active) : items;
    }

    await connectDB();
    const filter = options?.activeOnly ? { active: true } : {};
    const docs = await CelebrationDayModel.find(filter)
      .sort({ active: -1, title: 1 })
      .lean<CelebrationDayDocument[]>();
    return docs.map(toDayRecord);
  },

  async findDayByKey(key: string): Promise<CelebrationDayRecord | null> {
    await this.ensureSeeded();
    const normalized = key.trim().toLowerCase();

    if (!isDatabaseConfigured()) {
      return getMemoryStore().days.get(normalized) ?? null;
    }

    await connectDB();
    const doc = await CelebrationDayModel.findOne({ key: normalized }).lean<CelebrationDayDocument | null>();
    return doc ? toDayRecord(doc) : null;
  },

  async createDay(input: CelebrationDayCreateInput): Promise<CelebrationDayRecord> {
    await this.ensureSeeded();
    const key = input.key.trim().toLowerCase();

    if (!isDatabaseConfigured()) {
      const store = getMemoryStore();
      const nowIso = new Date().toISOString();
      const record: CelebrationDayRecord = {
        id: `mem-day-${key}`,
        key,
        title: input.title,
        category: input.category,
        kind: input.kind,
        fixed: input.fixed ?? null,
        rule: input.rule ?? null,
        variableInfo: input.variableInfo ?? null,
        observances: input.observances,
        summary: input.summary,
        postPolicy: input.postPolicy,
        imageHints: input.imageHints,
        regions: input.regions,
        active: input.active,
        isBuiltIn: input.isBuiltIn ?? false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      store.days.set(key, record);
      if (record.kind !== 'variable') {
        await this.ensureRollingOccurrences();
      }
      return record;
    }

    await connectDB();
    const doc = await CelebrationDayModel.create({
      key,
      title: input.title,
      category: input.category,
      kind: input.kind,
      fixed: input.fixed ?? null,
      rule: input.rule ?? null,
      variableInfo: input.variableInfo ?? null,
      observances: input.observances,
      summary: input.summary,
      postPolicy: input.postPolicy,
      imageHints: input.imageHints,
      regions: input.regions,
      active: input.active,
      isBuiltIn: input.isBuiltIn ?? false,
    });
    if (input.kind !== 'variable') {
      await this.ensureRollingOccurrences();
    }
    return toDayRecord(doc);
  },

  async updateDay(
    key: string,
    patch: CelebrationDayUpdateInput,
  ): Promise<CelebrationDayRecord | null> {
    await this.ensureSeeded();
    const normalized = key.trim().toLowerCase();

    if (!isDatabaseConfigured()) {
      const store = getMemoryStore();
      const existing = store.days.get(normalized);
      if (!existing) return null;
      const updated: CelebrationDayRecord = {
        ...existing,
        ...patch,
        fixed: patch.fixed !== undefined ? patch.fixed ?? null : existing.fixed,
        rule: patch.rule !== undefined ? patch.rule ?? null : existing.rule,
        variableInfo:
          patch.variableInfo !== undefined ? patch.variableInfo ?? null : existing.variableInfo,
        observances: patch.observances ?? existing.observances,
        postPolicy: patch.postPolicy ?? existing.postPolicy,
        imageHints: patch.imageHints ?? existing.imageHints,
        regions: patch.regions ?? existing.regions,
        updatedAt: new Date().toISOString(),
      };
      store.days.set(normalized, updated);
      if (updated.kind !== 'variable') {
        await this.ensureRollingOccurrences();
      }
      return updated;
    }

    await connectDB();
    const doc = await CelebrationDayModel.findOneAndUpdate(
      { key: normalized },
      { $set: patch },
      { new: true },
    ).lean<CelebrationDayDocument | null>();

    if (!doc) return null;
    if (doc.kind !== 'variable') {
      await this.ensureRollingOccurrences();
    }
    return toDayRecord(doc);
  },

  async deleteDay(key: string): Promise<boolean> {
    await this.ensureSeeded();
    const normalized = key.trim().toLowerCase();

    if (!isDatabaseConfigured()) {
      const store = getMemoryStore();
      const existed = store.days.delete(normalized);
      for (const [k, occ] of store.occurrences.entries()) {
        if (occ.celebrationKey === normalized) {
          store.occurrences.delete(k);
        }
      }
      return existed;
    }

    await connectDB();
    const res = await CelebrationDayModel.deleteOne({ key: normalized });
    if (res.deletedCount > 0) {
      await CelebrationOccurrenceModel.deleteMany({ celebrationKey: normalized });
      return true;
    }
    return false;
  },

  async listOccurrences(filters?: {
    celebrationKey?: string;
    year?: number;
    fromDate?: string;
    toDate?: string;
    statuses?: CelebrationOccurrenceRecord['status'][];
  }): Promise<CelebrationOccurrenceRecord[]> {
    await this.ensureSeeded();

    if (!isDatabaseConfigured()) {
      let items = Array.from(getMemoryStore().occurrences.values());
      if (filters?.celebrationKey) {
        const k = filters.celebrationKey.trim().toLowerCase();
        items = items.filter((o) => o.celebrationKey === k);
      }
      if (filters?.year) {
        items = items.filter((o) => o.year === filters.year);
      }
      if (filters?.fromDate) {
        items = items.filter((o) => o.date >= filters.fromDate!);
      }
      if (filters?.toDate) {
        items = items.filter((o) => o.date <= filters.toDate!);
      }
      if (filters?.statuses && filters.statuses.length > 0) {
        const set = new Set(filters.statuses);
        items = items.filter((o) => set.has(o.status));
      }
      return items.sort((a, b) => a.date.localeCompare(b.date));
    }

    await connectDB();
    const query: Record<string, unknown> = {};
    if (filters?.celebrationKey) {
      query.celebrationKey = filters.celebrationKey.trim().toLowerCase();
    }
    if (filters?.year) {
      query.year = filters.year;
    }
    if (filters?.fromDate || filters?.toDate) {
      const dateFilter: Record<string, string> = {};
      if (filters.fromDate) dateFilter.$gte = filters.fromDate;
      if (filters.toDate) dateFilter.$lte = filters.toDate;
      query.date = dateFilter;
    }
    if (filters?.statuses && filters.statuses.length > 0) {
      query.status = { $in: filters.statuses };
    }

    const docs = await CelebrationOccurrenceModel.find(query)
      .sort({ date: 1, year: 1 })
      .lean<CelebrationOccurrenceDocument[]>();
    return docs.map(toOccurrenceRecord);
  },

  async findOccurrenceByKeyAndYear(
    celebrationKey: string,
    year: number,
  ): Promise<CelebrationOccurrenceRecord | null> {
    await this.ensureSeeded();
    const key = celebrationKey.trim().toLowerCase();

    if (!isDatabaseConfigured()) {
      return getMemoryStore().occurrences.get(`${key}:${year}`) ?? null;
    }

    await connectDB();
    const doc = await CelebrationOccurrenceModel.findOne({
      celebrationKey: key,
      year,
    }).lean<CelebrationOccurrenceDocument | null>();
    return doc ? toOccurrenceRecord(doc) : null;
  },

  async findOccurrenceById(id: string): Promise<CelebrationOccurrenceRecord | null> {
    await this.ensureSeeded();

    if (!isDatabaseConfigured()) {
      for (const occ of getMemoryStore().occurrences.values()) {
        if (occ.id === id) return occ;
      }
      return null;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await CelebrationOccurrenceModel.findById(
      id,
    ).lean<CelebrationOccurrenceDocument | null>();
    return doc ? toOccurrenceRecord(doc) : null;
  },

  async upsertOccurrence(input: UpsertOccurrenceInput): Promise<CelebrationOccurrenceRecord> {
    const key = input.celebrationKey.trim().toLowerCase();
    const nowIso = new Date().toISOString();

    if (!isDatabaseConfigured()) {
      const store = getMemoryStore();
      const mapKey = `${key}:${input.year}`;
      const existing = store.occurrences.get(mapKey);
      const nextLog = existing ? [...existing.changeLog] : [];
      if (input.changeLogEntry) {
        nextLog.push(input.changeLogEntry);
      }
      const next: CelebrationOccurrenceRecord = {
        id: existing?.id ?? `mem-occ-${key}-${input.year}`,
        celebrationKey: key,
        year: input.year,
        date: input.date,
        observanceDates: input.observanceDates,
        status: input.status,
        confidence: input.confidence,
        sources: input.sources ?? existing?.sources ?? [],
        verifiedAt: input.verifiedAt !== undefined ? input.verifiedAt : nowIso,
        verifiedBy: input.verifiedBy,
        previousDate:
          input.previousDate !== undefined ? input.previousDate : (existing?.previousDate ?? null),
        changeLog: nextLog.slice(-25),
        lockedByAdmin:
          input.lockedByAdmin !== undefined
            ? input.lockedByAdmin
            : (existing?.lockedByAdmin ?? false),
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      store.occurrences.set(mapKey, next);
      return next;
    }

    await connectDB();
    const updateSet: Record<string, unknown> = {
      date: input.date,
      observanceDates: input.observanceDates,
      status: input.status,
      confidence: input.confidence,
      verifiedBy: input.verifiedBy,
    };
    if (input.sources !== undefined) {
      updateSet.sources = input.sources.map((s) => ({
        ...s,
        checkedAt: new Date(s.checkedAt),
      }));
    }
    if (input.verifiedAt !== undefined) {
      updateSet.verifiedAt = input.verifiedAt ? new Date(input.verifiedAt) : null;
    }
    if (input.previousDate !== undefined) {
      updateSet.previousDate = input.previousDate;
    }
    if (input.lockedByAdmin !== undefined) {
      updateSet.lockedByAdmin = input.lockedByAdmin;
    }

    const updateOps: Record<string, unknown> = { $set: updateSet };
    if (input.changeLogEntry) {
      updateOps.$push = {
        changeLog: {
          $each: [
            {
              ...input.changeLogEntry,
              at: new Date(input.changeLogEntry.at),
            },
          ],
          $slice: -25,
        },
      };
    }

    const doc = await CelebrationOccurrenceModel.findOneAndUpdate(
      { celebrationKey: key, year: input.year },
      updateOps,
      { upsert: true, new: true },
    ).lean<CelebrationOccurrenceDocument>();

    return toOccurrenceRecord(doc);
  },

  async updateOccurrenceById(
    id: string,
    patch: {
      date?: string;
      observanceDates?: Array<{ label: string; date: string }>;
      status?: CelebrationOccurrenceRecord['status'];
      confidence?: number;
      verifiedAt?: string | null;
      verifiedBy?: CelebrationOccurrenceRecord['verifiedBy'];
      previousDate?: string | null;
      lockedByAdmin?: boolean;
      changeLogEntry?: CelebrationChangeLogEntry;
    },
  ): Promise<CelebrationOccurrenceRecord | null> {
    if (!isDatabaseConfigured()) {
      const store = getMemoryStore();
      for (const [k, occ] of store.occurrences.entries()) {
        if (occ.id === id) {
          const nextLog = [...occ.changeLog];
          if (patch.changeLogEntry) nextLog.push(patch.changeLogEntry);
          const updated: CelebrationOccurrenceRecord = {
            ...occ,
            date: patch.date ?? occ.date,
            observanceDates: patch.observanceDates ?? occ.observanceDates,
            status: patch.status ?? occ.status,
            confidence: patch.confidence ?? occ.confidence,
            verifiedAt: patch.verifiedAt !== undefined ? patch.verifiedAt : occ.verifiedAt,
            verifiedBy: patch.verifiedBy ?? occ.verifiedBy,
            previousDate: patch.previousDate !== undefined ? patch.previousDate : occ.previousDate,
            lockedByAdmin:
              patch.lockedByAdmin !== undefined ? patch.lockedByAdmin : occ.lockedByAdmin,
            changeLog: nextLog.slice(-25),
            updatedAt: new Date().toISOString(),
          };
          store.occurrences.set(k, updated);
          return updated;
        }
      }
      return null;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();

    const $set: Record<string, unknown> = {};
    if (patch.date !== undefined) $set.date = patch.date;
    if (patch.observanceDates !== undefined) $set.observanceDates = patch.observanceDates;
    if (patch.status !== undefined) $set.status = patch.status;
    if (patch.confidence !== undefined) $set.confidence = patch.confidence;
    if (patch.verifiedAt !== undefined) {
      $set.verifiedAt = patch.verifiedAt ? new Date(patch.verifiedAt) : null;
    }
    if (patch.verifiedBy !== undefined) $set.verifiedBy = patch.verifiedBy;
    if (patch.previousDate !== undefined) $set.previousDate = patch.previousDate;
    if (patch.lockedByAdmin !== undefined) $set.lockedByAdmin = patch.lockedByAdmin;

    const ops: Record<string, unknown> = { $set };
    if (patch.changeLogEntry) {
      ops.$push = {
        changeLog: {
          $each: [{ ...patch.changeLogEntry, at: new Date(patch.changeLogEntry.at) }],
          $slice: -25,
        },
      };
    }

    const doc = await CelebrationOccurrenceModel.findByIdAndUpdate(id, ops, {
      new: true,
    }).lean<CelebrationOccurrenceDocument | null>();

    return doc ? toOccurrenceRecord(doc) : null;
  },

  async countNeedsReview(): Promise<number> {
    await this.ensureSeeded();
    const todayKey = getTodayInTimezone(new Date(), CELEBRATION_DEFAULT_TIMEZONE);
    if (!isDatabaseConfigured()) {
      return Array.from(getMemoryStore().occurrences.values()).filter(
        (o) => o.status === 'needs_review' && o.date >= todayKey,
      ).length;
    }
    await connectDB();
    return CelebrationOccurrenceModel.countDocuments({
      status: 'needs_review',
      date: { $gte: todayKey },
    });
  },
};
