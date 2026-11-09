import mongoose, { type FilterQuery } from 'mongoose';
import type { NewsCategory, NewsSourceType } from '@/constants/news';
import sampleNewsJson from '@/data/samples/news-engine.sample.json';
import skillsSampleJson from '@/data/samples/skills.json';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { escapeRegex } from '@/lib/utils';
import {
  DEFAULT_NEWS_ENGINE_SETTINGS,
  newsEngineSettingsSchema,
} from '@/lib/validators/news';
import {
  ContentIdeaModel,
  type ContentIdeaDocument,
} from '@/models/content-idea.model';
import { SettingsModel } from '@/models/settings.model';
import { SkillCategoryModel } from '@/models/skill-category.model';
import { targetRepository } from '@/repositories/target.repository';
import type { TargetRecord } from '@/types/linkedin';
import type {
  NewsEngineSettings,
  NewsIdeaRecord,
  NewsItemPatchInput,
  NewsQueryFilterInput,
  NewsSettingsPatchInput,
} from '@/types/news';

export interface UpsertNewsIdeaInput {
  urlHash: string;
  sourceType: NewsSourceType;
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  finalUrl: string;
  domain: string;
  publishedAt: string | null;
  category: NewsCategory;
  whyItMatters: string;
  postAngle: string;
  score: number;
  verified: boolean;
  provider: string;
  fetchedAt: string;
  companyId?: string | null;
  companyName?: string | null;
  groundingQueries?: string[];
}

const VALID_NEWS_SOURCE_SET = new Set<string>([
  'ai-grounded',
  'rss',
  'hn',
  'devto',
  'celebration',
  'company',
]);

let memoryNewsItems: NewsIdeaRecord[] = structuredClone(sampleNewsJson as NewsIdeaRecord[]);
let memoryNewsSettings: NewsEngineSettings = structuredClone(DEFAULT_NEWS_ENGINE_SETTINGS);

function toIsoOrNull(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) || value.getTime() === 0 ? null : value.toISOString();
  }
  const ts = Date.parse(String(value));
  return Number.isNaN(ts) || ts === 0 ? null : new Date(ts).toISOString();
}

function normalizeSourceType(raw: string): NewsSourceType {
  if (VALID_NEWS_SOURCE_SET.has(raw)) return raw as NewsSourceType;
  if (raw === 'target-company') return 'company';
  if (raw === 'top-news') return 'ai-grounded';
  return 'rss';
}

function mapDocToNewsRecord(doc: ContentIdeaDocument): NewsIdeaRecord {
  const finalUrl = doc.finalUrl || doc.sourceUrl || doc.url;
  const sourceUrl = doc.sourceUrl || doc.url || finalUrl;
  let domain = doc.domain || '';
  if (!domain && finalUrl) {
    try {
      domain = new URL(finalUrl).hostname.replace(/^www\./, '').toLowerCase();
    } catch {
      domain = '';
    }
  }
  return {
    id: String(doc._id),
    urlHash: doc.urlHash,
    sourceType: normalizeSourceType(doc.sourceType),
    title: doc.title,
    summary: doc.summary ?? '',
    sourceName: doc.sourceName || doc.sourceLabel || domain || 'Web Source',
    sourceUrl,
    finalUrl,
    domain,
    publishedAt: toIsoOrNull(doc.publishedAt),
    category: doc.category || 'tech-ai',
    whyItMatters: doc.whyItMatters ?? '',
    postAngle: doc.postAngle ?? '',
    score: typeof doc.score === 'number' ? doc.score : 70,
    verified: Boolean(doc.verified),
    provider: doc.provider || 'rss',
    fetchedAt: toIsoOrNull(doc.fetchedAt) ?? toIsoOrNull(doc.createdAt) ?? new Date().toISOString(),
    used: Boolean(doc.used),
    saved: Boolean(doc.saved),
    dismissed: Boolean(doc.dismissed),
    companyId: doc.companyId ?? null,
    companyName: doc.companyName ?? null,
    groundingQueries: Array.isArray(doc.groundingQueries) ? doc.groundingQueries : [],
  };
}

export const newsRepository = {
  async getSettings(): Promise<NewsEngineSettings> {
    if (!isDatabaseConfigured()) {
      return structuredClone(memoryNewsSettings);
    }
    await connectDB();
    const doc = await SettingsModel.findOne({ singletonKey: 'global' })
      .select('newsEngine')
      .lean<{ newsEngine?: unknown } | null>();
    const parsed = newsEngineSettingsSchema.safeParse(doc?.newsEngine ?? {});
    return parsed.success ? parsed.data : structuredClone(DEFAULT_NEWS_ENGINE_SETTINGS);
  },

  async updateSettings(patch: NewsSettingsPatchInput): Promise<NewsEngineSettings> {
    const current = await this.getSettings();
    const merged = newsEngineSettingsSchema.parse({
      ...current,
      ...patch,
    });

    if (!isDatabaseConfigured()) {
      memoryNewsSettings = merged;
      return structuredClone(merged);
    }

    await connectDB();
    await SettingsModel.findOneAndUpdate(
      { singletonKey: 'global' },
      { $set: { newsEngine: merged } },
      { upsert: true, setDefaultsOnInsert: true },
    );
    return merged;
  },

  async addBlockedDomain(domain: string): Promise<NewsEngineSettings> {
    const clean = domain.trim().toLowerCase().replace(/^www\./, '');
    const current = await this.getSettings();
    if (!clean || current.blockedDomains.includes(clean)) {
      return current;
    }
    const updated = await this.updateSettings({
      blockedDomains: [...current.blockedDomains, clean],
    });

    // Also dismiss existing items from that domain so they disappear immediately from the feed
    if (!isDatabaseConfigured()) {
      memoryNewsItems = memoryNewsItems.map((item) =>
        item.domain === clean || item.domain.endsWith(`.${clean}`)
          ? { ...item, dismissed: true }
          : item,
      );
    } else {
      await connectDB();
      await ContentIdeaModel.updateMany(
        {
          $or: [
            { domain: clean },
            { domain: { $regex: new RegExp(`\\.${escapeRegex(clean)}$`, 'i') } },
          ],
        },
        { $set: { dismissed: true } },
      );
    }

    return updated;
  },

  async listNewsItems(
    filter: NewsQueryFilterInput,
  ): Promise<{ items: NewsIdeaRecord[]; counts: Record<string, number> }> {
    const searchLower = (filter.search ?? '').trim().toLowerCase();

    if (!isDatabaseConfigured()) {
      const active = memoryNewsItems.filter((item) =>
        filter.includeDismissed ? true : !item.dismissed,
      );
      const counts: Record<string, number> = {
        all: active.length,
        saved: active.filter((i) => i.saved).length,
      };
      for (const item of active) {
        counts[item.category] = (counts[item.category] ?? 0) + 1;
      }

      const filtered = active
        .filter((item) => {
          if (filter.category === 'saved') return item.saved;
          if (filter.category && filter.category !== 'all') return item.category === filter.category;
          return true;
        })
        .filter((item) => (filter.verifiedOnly ? item.verified : true))
        .filter((item) => {
          if (!searchLower) return true;
          return (
            item.title.toLowerCase().includes(searchLower) ||
            item.summary.toLowerCase().includes(searchLower) ||
            item.domain.toLowerCase().includes(searchLower) ||
            item.whyItMatters.toLowerCase().includes(searchLower) ||
            item.postAngle.toLowerCase().includes(searchLower)
          );
        })
        .sort((a, b) => b.score - a.score || Date.parse(b.fetchedAt) - Date.parse(a.fetchedAt))
        .slice(0, filter.limit);

      return { items: structuredClone(filtered), counts };
    }

    await connectDB();
    const baseQuery: FilterQuery<ContentIdeaDocument> = {
      sourceType: { $in: Array.from(VALID_NEWS_SOURCE_SET) },
    };
    if (!filter.includeDismissed) {
      baseQuery.dismissed = { $ne: true };
    }

    const query: FilterQuery<ContentIdeaDocument> = { ...baseQuery };
    if (filter.category === 'saved') {
      query.saved = true;
    } else if (filter.category && filter.category !== 'all') {
      query.category = filter.category;
    }
    if (filter.verifiedOnly) {
      query.verified = true;
    }
    if (searchLower) {
      const regex = new RegExp(escapeRegex(searchLower), 'i');
      query.$or = [
        { title: regex },
        { summary: regex },
        { domain: regex },
        { whyItMatters: regex },
        { postAngle: regex },
        { sourceName: regex },
      ];
    }

    const [docs, aggCounts, savedCount] = await Promise.all([
      ContentIdeaModel.find(query)
        .sort({ score: -1, fetchedAt: -1 })
        .limit(filter.limit)
        .lean<ContentIdeaDocument[]>(),
      ContentIdeaModel.aggregate<{ _id: string; count: number }>([
        { $match: baseQuery },
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ]),
      ContentIdeaModel.countDocuments({ ...baseQuery, saved: true }),
    ]);

    const counts: Record<string, number> = { all: 0, saved: savedCount };
    for (const row of aggCounts) {
      if (row._id) {
        counts[row._id] = row.count;
        counts.all += row.count;
      }
    }

    return {
      items: docs.map(mapDocToNewsRecord),
      counts,
    };
  },

  async findById(id: string): Promise<NewsIdeaRecord | null> {
    if (!isDatabaseConfigured()) {
      const found = memoryNewsItems.find((i) => i.id === id);
      return found ? structuredClone(found) : null;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await ContentIdeaModel.findById(id).lean<ContentIdeaDocument | null>();
    return doc ? mapDocToNewsRecord(doc) : null;
  },

  async upsertNewsItems(items: UpsertNewsIdeaInput[]): Promise<{ inserted: number; total: number }> {
    if (items.length === 0) return { inserted: 0, total: 0 };

    if (!isDatabaseConfigured()) {
      let inserted = 0;
      const byHash = new Map(memoryNewsItems.map((item) => [item.urlHash, item]));
      for (const item of items) {
        const existing = byHash.get(item.urlHash);
        if (!existing) {
          inserted += 1;
          byHash.set(item.urlHash, {
            id: `news-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            ...item,
            used: false,
            saved: false,
            dismissed: false,
          });
        } else {
          byHash.set(item.urlHash, {
            ...existing,
            ...item,
            id: existing.id,
            used: existing.used,
            saved: existing.saved,
            dismissed: existing.dismissed,
          });
        }
      }
      memoryNewsItems = Array.from(byHash.values());
      return { inserted, total: items.length };
    }

    await connectDB();
    const ops = items.map((item) => ({
      updateOne: {
        filter: { urlHash: item.urlHash },
        update: {
          $set: {
            sourceType: item.sourceType,
            sourceLabel: item.sourceName,
            sourceName: item.sourceName,
            sourceUrl: item.sourceUrl,
            finalUrl: item.finalUrl,
            domain: item.domain,
            url: item.finalUrl || item.sourceUrl,
            title: item.title,
            summary: item.summary,
            publishedAt: item.publishedAt ? new Date(item.publishedAt) : null,
            category: item.category,
            whyItMatters: item.whyItMatters,
            postAngle: item.postAngle,
            score: item.score,
            verified: item.verified,
            provider: item.provider,
            fetchedAt: new Date(item.fetchedAt),
            companyId: item.companyId ?? null,
            companyName: item.companyName ?? null,
            groundingQueries: item.groundingQueries ?? [],
          },
          $setOnInsert: {
            urlHash: item.urlHash,
            used: false,
            saved: false,
            dismissed: false,
          },
        },
        upsert: true,
      },
    }));

    const result = await ContentIdeaModel.bulkWrite(ops, { ordered: false });
    return {
      inserted: result.upsertedCount ?? 0,
      total: items.length,
    };
  },

  async patchItem(id: string, patch: NewsItemPatchInput): Promise<NewsIdeaRecord | null> {
    if (!isDatabaseConfigured()) {
      const idx = memoryNewsItems.findIndex((item) => item.id === id);
      if (idx === -1) return null;
      const next: NewsIdeaRecord = {
        ...memoryNewsItems[idx],
        ...(typeof patch.saved === 'boolean' ? { saved: patch.saved } : {}),
        ...(typeof patch.dismissed === 'boolean' ? { dismissed: patch.dismissed } : {}),
        ...(typeof patch.used === 'boolean' ? { used: patch.used } : {}),
        ...(typeof patch.verified === 'boolean' ? { verified: patch.verified } : {}),
      };
      memoryNewsItems[idx] = next;
      return structuredClone(next);
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();

    const updateSet: Record<string, unknown> = {};
    if (typeof patch.saved === 'boolean') updateSet.saved = patch.saved;
    if (typeof patch.dismissed === 'boolean') updateSet.dismissed = patch.dismissed;
    if (typeof patch.used === 'boolean') updateSet.used = patch.used;
    if (typeof patch.verified === 'boolean') updateSet.verified = patch.verified;

    const doc = await ContentIdeaModel.findByIdAndUpdate(
      id,
      { $set: updateSet },
      { new: true },
    ).lean<ContentIdeaDocument | null>();

    return doc ? mapDocToNewsRecord(doc) : null;
  },

  /**
   * Loads portfolio skills and target companies for relevance scoring without coupling services to Mongoose.
   */
  async loadRelevanceContext(): Promise<{
    skillKeywords: string[];
    targets: TargetRecord[];
  }> {
    const targets = await targetRepository.listTargets();

    if (!isDatabaseConfigured()) {
      const fallbackSkills = (
        skillsSampleJson as Array<{ skills?: Array<{ name?: string }> }>
      ).flatMap((cat) => (cat.skills ?? []).map((s) => s.name ?? '').filter(Boolean));
      return { skillKeywords: fallbackSkills, targets };
    }

    try {
      await connectDB();
      const skillDocs = await SkillCategoryModel.find({ visible: { $ne: false } })
        .select('skills.name')
        .lean<Array<{ skills?: Array<{ name?: string }> }>>();

      const dbSkills = skillDocs.flatMap((doc) =>
        (doc.skills ?? []).map((s) => s.name ?? '').filter(Boolean),
      );
      if (dbSkills.length > 0) {
        return { skillKeywords: dbSkills, targets };
      }
    } catch {
      // Fall back to sample skills if collection hasn't been seeded yet
    }

    const fallbackSkills = (
      skillsSampleJson as Array<{ skills?: Array<{ name?: string }> }>
    ).flatMap((cat) => (cat.skills ?? []).map((s) => s.name ?? '').filter(Boolean));
    return { skillKeywords: fallbackSkills, targets };
  },
};
