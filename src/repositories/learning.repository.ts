import crypto from 'node:crypto';
import mongoose from 'mongoose';
import sampleLearningRaw from '@/data/samples/learning.sample.json';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { getIstDateKey } from '@/lib/learning/spaced-repetition';
import { LearningLogModel } from '@/models/learning-log.model';
import {
  LearningProfileModel,
  type LearningProfileDocument,
} from '@/models/learning-profile.model';
import {
  LearningTopicModel,
  type LearningTopicDocument,
} from '@/models/learning-topic.model';
import { SkillCategoryModel } from '@/models/skill-category.model';
import {
  SystemDesignAttemptModel,
  type SystemDesignAttemptDocument,
} from '@/models/system-design-attempt.model';
import type {
  AddDraftSkillInput,
  LearningProfileRecord,
  LearningTopicRecord,
  SystemDesignAttemptRecord,
} from '@/types/learning';

const SAMPLE_PROFILE = sampleLearningRaw.profile as LearningProfileRecord;

let memoryProfile: LearningProfileRecord = structuredClone(SAMPLE_PROFILE);
let memoryTopics: LearningTopicRecord[] = [];
let memorySystemDesign: SystemDesignAttemptRecord[] = [];

function toIsoOrNull(val: Date | string | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val.toISOString();
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

function mapProfileDoc(doc: LearningProfileDocument): LearningProfileRecord {
  return {
    id: String(doc._id),
    domains: Array.isArray(doc.domains) && doc.domains.length > 0 ? doc.domains : SAMPLE_PROFILE.domains,
    strengths: Array.isArray(doc.strengths) ? doc.strengths : [],
    weakAreas: Array.isArray(doc.weakAreas) ? doc.weakAreas : [],
    emergingTech: Array.isArray(doc.emergingTech) ? doc.emergingTech : [],
    architectureGaps: Array.isArray(doc.architectureGaps) ? doc.architectureGaps : [],
    dailyMix: doc.dailyMix ?? SAMPLE_PROFILE.dailyMix,
    weeklyGoal: typeof doc.weeklyGoal === 'number' ? doc.weeklyGoal : 10,
    weeklyDigestEnabled: Boolean(doc.weeklyDigestEnabled),
    digestEmail: doc.digestEmail ?? '',
    lastAnalyzedAt: toIsoOrNull(doc.lastAnalyzedAt),
    lastDigestSentAt: toIsoOrNull(doc.lastDigestSentAt),
    updatedAt: toIsoOrNull(doc.updatedAt) ?? new Date().toISOString(),
  };
}

function mapTopicDoc(doc: LearningTopicDocument): LearningTopicRecord {
  return {
    id: String(doc._id),
    title: doc.title,
    normalizedTitle: doc.normalizedTitle,
    category: doc.category,
    difficulty: doc.difficulty,
    domain: doc.domain,
    why: doc.why,
    estimatedMinutes: doc.estimatedMinutes,
    status: doc.status,
    scheduledDate: doc.scheduledDate,
    reviewStage: doc.reviewStage ?? 0,
    lesson: doc.lesson ?? null,
    explainVariants: doc.explainVariants ?? {},
    questions: Array.isArray(doc.questions) ? doc.questions : [],
    resources: Array.isArray(doc.resources) ? doc.resources : [],
    followUpChat: Array.isArray(doc.followUpChat) ? doc.followUpChat : [],
    notes: doc.notes ?? '',
    quizScore: typeof doc.quizScore === 'number' ? doc.quizScore : null,
    completedAt: toIsoOrNull(doc.completedAt),
    nextReviewAt: toIsoOrNull(doc.nextReviewAt),
    createdAt: toIsoOrNull(doc.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoOrNull(doc.updatedAt) ?? new Date().toISOString(),
  };
}

function mapAttemptDoc(doc: SystemDesignAttemptDocument): SystemDesignAttemptRecord {
  return {
    id: String(doc._id),
    problemSlug: doc.problemSlug,
    problemTitle: doc.problemTitle,
    answers: doc.answers,
    review: doc.review ?? null,
    status: doc.status,
    createdAt: toIsoOrNull(doc.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoOrNull(doc.updatedAt) ?? new Date().toISOString(),
  };
}

export const learningRepository = {
  async getOrCreateProfile(): Promise<LearningProfileRecord> {
    if (!isDatabaseConfigured()) {
      return structuredClone(memoryProfile);
    }

    await connectDB();
    let doc = await LearningProfileModel.findOne({ singletonKey: 'primary' }).lean<LearningProfileDocument | null>();
    if (!doc) {
      const created = await LearningProfileModel.create({
        singletonKey: 'primary',
        domains: SAMPLE_PROFILE.domains,
        strengths: SAMPLE_PROFILE.strengths,
        weakAreas: SAMPLE_PROFILE.weakAreas,
        emergingTech: SAMPLE_PROFILE.emergingTech,
        architectureGaps: SAMPLE_PROFILE.architectureGaps,
        dailyMix: SAMPLE_PROFILE.dailyMix,
        weeklyGoal: SAMPLE_PROFILE.weeklyGoal,
        weeklyDigestEnabled: false,
        digestEmail: '',
      });
      doc = created.toObject();
    }

    return mapProfileDoc(doc);
  },

  async updateProfile(
    patch: Partial<
      Pick<
        LearningProfileRecord,
        | 'domains'
        | 'strengths'
        | 'weakAreas'
        | 'emergingTech'
        | 'architectureGaps'
        | 'dailyMix'
        | 'weeklyGoal'
        | 'weeklyDigestEnabled'
        | 'digestEmail'
      >
    > & {
      lastAnalyzedAt?: Date | null;
      lastDigestSentAt?: Date | null;
    },
  ): Promise<LearningProfileRecord> {
    if (!isDatabaseConfigured()) {
      memoryProfile = {
        ...memoryProfile,
        ...patch,
        lastAnalyzedAt:
          patch.lastAnalyzedAt !== undefined
            ? toIsoOrNull(patch.lastAnalyzedAt)
            : memoryProfile.lastAnalyzedAt,
        lastDigestSentAt:
          patch.lastDigestSentAt !== undefined
            ? toIsoOrNull(patch.lastDigestSentAt)
            : memoryProfile.lastDigestSentAt,
        updatedAt: new Date().toISOString(),
      };
      return structuredClone(memoryProfile);
    }

    await connectDB();
    await this.getOrCreateProfile();
    const updated = await LearningProfileModel.findOneAndUpdate(
      { singletonKey: 'primary' },
      { $set: patch },
      { new: true },
    ).lean<LearningProfileDocument | null>();

    if (!updated) return this.getOrCreateProfile();
    return mapProfileDoc(updated);
  },

  async listTopics(limit = 200): Promise<LearningTopicRecord[]> {
    if (!isDatabaseConfigured()) {
      return [...memoryTopics].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
      );
    }

    await connectDB();
    const docs = await LearningTopicModel.find({})
      .sort({ scheduledDate: -1, createdAt: -1 })
      .limit(limit)
      .lean<LearningTopicDocument[]>();
    return docs.map(mapTopicDoc);
  },

  async findTopicsByScheduledDate(dateKey: string): Promise<LearningTopicRecord[]> {
    if (!isDatabaseConfigured()) {
      return memoryTopics.filter((t) => t.scheduledDate === dateKey);
    }

    await connectDB();
    const docs = await LearningTopicModel.find({ scheduledDate: dateKey })
      .sort({ createdAt: 1 })
      .lean<LearningTopicDocument[]>();
    return docs.map(mapTopicDoc);
  },

  async findDueReviewTopics(now = new Date()): Promise<LearningTopicRecord[]> {
    if (!isDatabaseConfigured()) {
      return memoryTopics.filter(
        (t) =>
          (t.status === 'done' || t.status === 'revisit') &&
          t.nextReviewAt !== null &&
          Date.parse(t.nextReviewAt) <= now.getTime(),
      );
    }

    await connectDB();
    const docs = await LearningTopicModel.find({
      status: { $in: ['done', 'revisit'] },
      nextReviewAt: { $ne: null, $lte: now },
    })
      .sort({ nextReviewAt: 1 })
      .limit(10)
      .lean<LearningTopicDocument[]>();
    return docs.map(mapTopicDoc);
  },

  async findTopicById(id: string): Promise<LearningTopicRecord | null> {
    if (!isDatabaseConfigured()) {
      return memoryTopics.find((t) => t.id === id) ?? null;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await LearningTopicModel.findById(id).lean<LearningTopicDocument | null>();
    return doc ? mapTopicDoc(doc) : null;
  },

  async createTopics(
    items: Array<
      Omit<
        LearningTopicRecord,
        'id' | 'createdAt' | 'updatedAt' | 'completedAt' | 'nextReviewAt'
      >
    >,
  ): Promise<LearningTopicRecord[]> {
    if (items.length === 0) return [];

    if (!isDatabaseConfigured()) {
      const now = new Date().toISOString();
      const created = items.map<LearningTopicRecord>((item) => ({
        ...item,
        id: `lt-${crypto.randomUUID().slice(0, 10)}`,
        completedAt: null,
        nextReviewAt: null,
        createdAt: now,
        updatedAt: now,
      }));
      memoryTopics = [...created, ...memoryTopics];
      return created;
    }

    await connectDB();
    const docs = await LearningTopicModel.insertMany(items);
    return docs.map((d) => mapTopicDoc(d.toObject()));
  },

  async updateTopic(
    id: string,
    patch: Partial<
      Omit<LearningTopicRecord, 'id' | 'createdAt' | 'updatedAt' | 'completedAt' | 'nextReviewAt'>
    > & {
      completedAt?: Date | null;
      nextReviewAt?: Date | null;
    },
  ): Promise<LearningTopicRecord | null> {
    if (!isDatabaseConfigured()) {
      const idx = memoryTopics.findIndex((t) => t.id === id);
      if (idx === -1) return null;
      const cur = memoryTopics[idx];
      const next: LearningTopicRecord = {
        ...cur,
        ...patch,
        completedAt:
          patch.completedAt !== undefined ? toIsoOrNull(patch.completedAt) : cur.completedAt,
        nextReviewAt:
          patch.nextReviewAt !== undefined ? toIsoOrNull(patch.nextReviewAt) : cur.nextReviewAt,
        updatedAt: new Date().toISOString(),
      };
      memoryTopics[idx] = next;
      return next;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const updated = await LearningTopicModel.findByIdAndUpdate(
      id,
      { $set: patch },
      { new: true },
    ).lean<LearningTopicDocument | null>();
    return updated ? mapTopicDoc(updated) : null;
  },

  async deleteTopic(id: string): Promise<boolean> {
    if (!isDatabaseConfigured()) {
      const before = memoryTopics.length;
      memoryTopics = memoryTopics.filter((t) => t.id !== id);
      return memoryTopics.length < before;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return false;
    await connectDB();
    const deleted = await LearningTopicModel.findByIdAndDelete(id);
    return Boolean(deleted);
  },

  async listSystemDesignAttempts(): Promise<SystemDesignAttemptRecord[]> {
    if (!isDatabaseConfigured()) {
      return [...memorySystemDesign];
    }

    await connectDB();
    const docs = await SystemDesignAttemptModel.find({})
      .sort({ updatedAt: -1 })
      .lean<SystemDesignAttemptDocument[]>();
    return docs.map(mapAttemptDoc);
  },

  async upsertSystemDesignAttempt(
    input: Omit<SystemDesignAttemptRecord, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<SystemDesignAttemptRecord> {
    if (!isDatabaseConfigured()) {
      const now = new Date().toISOString();
      const idx = memorySystemDesign.findIndex((a) => a.problemSlug === input.problemSlug);
      if (idx >= 0) {
        const updated: SystemDesignAttemptRecord = {
          ...memorySystemDesign[idx],
          ...input,
          updatedAt: now,
        };
        memorySystemDesign[idx] = updated;
        return updated;
      }
      const created: SystemDesignAttemptRecord = {
        ...input,
        id: `sd-${crypto.randomUUID().slice(0, 8)}`,
        createdAt: now,
        updatedAt: now,
      };
      memorySystemDesign = [created, ...memorySystemDesign];
      return created;
    }

    await connectDB();
    const doc = await SystemDesignAttemptModel.findOneAndUpdate(
      { problemSlug: input.problemSlug },
      { $set: input },
      { new: true, upsert: true },
    ).lean<SystemDesignAttemptDocument>();
    return mapAttemptDoc(doc);
  },

  /**
   * Syncs today's learning topics & streak into LearningLogModel so the main Admin Dashboard
   * widget reflects the live Personal Learning Coach progress automatically.
   */
  async syncDailyLearningLog(
    todayTopics: LearningTopicRecord[],
    streakDays: number,
    dateKey = getIstDateKey(),
  ): Promise<void> {
    if (!isDatabaseConfigured()) return;
    await connectDB();
    await LearningLogModel.findOneAndUpdate(
      { dateKey },
      {
        $set: {
          dateKey,
          streakDays,
          topics: todayTopics.slice(0, 8).map((t) => ({
            id: t.id,
            title: t.title,
            category: t.domain,
            estimatedMinutes: t.estimatedMinutes,
            status: t.status === 'done' ? 'done' : t.status === 'learning' ? 'in_progress' : 'pending',
          })),
        },
      },
      { upsert: true },
    ).catch(() => undefined);
  },

  /**
   * Adds a newly learned skill into a DRAFT SkillCategory document (status='draft', visible=false)
   * so it never auto-publishes to the public portfolio until Abhishek reviews & publishes it.
   */
  async createDraftSkill(input: AddDraftSkillInput): Promise<{
    categoryId: string;
    categoryName: string;
    skillName: string;
    status: 'draft';
  }> {
    const iconKey = input.skillName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 32) || 'code';

    if (!isDatabaseConfigured()) {
      return {
        categoryId: `draft-skill-${crypto.randomUUID().slice(0, 8)}`,
        categoryName: input.categoryName,
        skillName: input.skillName,
        status: 'draft',
      };
    }

    await connectDB();
    const existingDraft = await SkillCategoryModel.findOne({
      name: input.categoryName,
      status: 'draft',
    });

    if (existingDraft) {
      const alreadyHas = existingDraft.skills.some(
        (s) => s.name.toLowerCase() === input.skillName.toLowerCase(),
      );
      if (!alreadyHas) {
        existingDraft.skills.push({
          name: input.skillName,
          iconKey,
          level: input.level,
          yearsUsed: 0.5,
          featured: false,
        });
        await existingDraft.save();
      }
      return {
        categoryId: String(existingDraft._id),
        categoryName: existingDraft.name,
        skillName: input.skillName,
        status: 'draft',
      };
    }

    const created = await SkillCategoryModel.create({
      name: input.categoryName,
      icon: 'sparkles',
      status: 'draft',
      visible: false,
      order: 99,
      skills: [
        {
          name: input.skillName,
          iconKey,
          level: input.level,
          yearsUsed: 0.5,
          featured: false,
        },
      ],
    });

    return {
      categoryId: String(created._id),
      categoryName: created.name,
      skillName: input.skillName,
      status: 'draft',
    };
  },
};
