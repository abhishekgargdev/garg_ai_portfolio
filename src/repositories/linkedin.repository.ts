import crypto from 'node:crypto';
import mongoose, { type FilterQuery } from 'mongoose';
import {
  LINKEDIN_SCHEDULER_DEFAULTS,
  type ContentIdeaSourceType,
  type LinkedinPostStatus,
} from '@/constants/linkedin';
import sampleArticlesJson from '@/data/samples/articles.sample.json';
import sampleIdeasJson from '@/data/samples/linkedin-ideas.sample.json';
import samplePostsJson from '@/data/samples/linkedin-posts.sample.json';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import type { DeduplicatedContentIdea } from '@/lib/linkedin/sources';
import { formatDateInTimezone } from '@/lib/linkedin/timezone';
import { ArticleModel, type ArticleDocument } from '@/models/article.model';
import { ContentIdeaModel, type ContentIdeaDocument } from '@/models/content-idea.model';
import {
  LinkedinConnectionModel,
  type LinkedinConnectionDocument,
} from '@/models/linkedin-connection.model';
import { LinkedinPostModel, type LinkedinPostDocument } from '@/models/linkedin-post.model';
import type { LinkedinImageStatus } from '@/constants/linkedin-images';
import type { LinkedinImageAsset, LinkedinPostImageState } from '@/types/linkedin-images';
import type {
  ArticleCreateInput,
  ArticleRecord,
  ArticleUpdateInput,
  ContentIdeaRecord,
  ContentIdeasFilterInput,
  LinkedinPostCreateInput,
  LinkedinPostGenerationMetaRecord,
  LinkedinPostRecord,
  LinkedinPostUpdateInput,
} from '@/types/linkedin';

export interface StoredLinkedinConnection {
  memberUrn: string;
  memberName: string;
  memberHeadline: string;
  memberAvatarUrl: string;
  encryptedAccessToken: string;
  scopes: string[];
  connectedAt: string | null;
  expiresAt: string | null;
  approvalRequired: boolean;
  lastExpiryNotifiedAt: string | null;
  profileSyncCompletedIds: string[];
}

export interface SaveLinkedinConnectionInput {
  memberUrn: string;
  memberName: string;
  memberHeadline: string;
  memberAvatarUrl: string;
  encryptedAccessToken: string;
  scopes: string[];
  connectedAt: Date;
  expiresAt: Date;
}

export interface LinkedinPostInternalCreate extends LinkedinPostCreateInput {
  idempotencyKey?: string | null;
  approvedAt?: string | null;
  approvedBy?: string | null;
  generationMeta?: LinkedinPostGenerationMetaRecord | null;
}

export interface LinkedinPostInternalPatch extends LinkedinPostUpdateInput {
  postedAt?: string | null;
  publishedAt?: string | null;
  postedUrl?: string | null;
  linkedinUrl?: string | null;
  linkedinPostUrn?: string | null;
  linkedinUrn?: string | null;
  error?: string | null;
  lastError?: string | null;
  attempts?: number;
  approvedAt?: string | null;
  approvedBy?: string | null;
  idempotencyKey?: string | null;
  generationMeta?: LinkedinPostGenerationMetaRecord | null;
}

let memoryConnection: StoredLinkedinConnection = {
  memberUrn: '',
  memberName: '',
  memberHeadline: '',
  memberAvatarUrl: '',
  encryptedAccessToken: '',
  scopes: [],
  connectedAt: null,
  expiresAt: null,
  approvalRequired: true,
  lastExpiryNotifiedAt: null,
  profileSyncCompletedIds: [],
};

function toIsoOrNull(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) || value.getTime() === 0 ? null : value.toISOString();
  }
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) || parsed === 0 ? null : new Date(parsed).toISOString();
}

function normalizePostImage(
  raw: unknown,
  legacyUrl?: string,
  legacyAlt?: string,
): LinkedinPostImageState {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawAsset =
    obj.asset && typeof obj.asset === 'object' ? (obj.asset as Record<string, unknown>) : null;
  const assetUrl =
    (typeof rawAsset?.url === 'string' && rawAsset.url) ||
    (typeof obj.url === 'string' && obj.url) ||
    legacyUrl ||
    '';
  const asset: LinkedinImageAsset | null = assetUrl
    ? {
        url: assetUrl,
        publicId: typeof rawAsset?.publicId === 'string' ? rawAsset.publicId : '',
        width: typeof rawAsset?.width === 'number' ? rawAsset.width : 1200,
        height: typeof rawAsset?.height === 'number' ? rawAsset.height : 1200,
        format: typeof rawAsset?.format === 'string' ? rawAsset.format : 'jpg',
        bytes: typeof rawAsset?.bytes === 'number' ? rawAsset.bytes : 0,
      }
    : null;
  const altText =
    typeof obj.altText === 'string' && obj.altText ? obj.altText : legacyAlt || '';
  const prompts = Array.isArray(obj.prompts)
    ? (obj.prompts as LinkedinPostImageState['prompts'])
    : [];
  let status: LinkedinImageStatus =
    typeof obj.status === 'string' ? (obj.status as LinkedinImageStatus) : 'none';
  if (asset && status !== 'attached' && status !== 'uploaded') {
    status = 'attached';
  } else if (!asset && prompts.length > 0 && status === 'none') {
    status = 'prompt_ready';
  }
  return {
    required: Boolean(obj.required),
    status,
    prompts,
    selectedPromptIndex: typeof obj.selectedPromptIndex === 'number' ? obj.selectedPromptIndex : 0,
    asset,
    altText: altText.slice(0, 125),
    linkedinImageUrn: typeof obj.linkedinImageUrn === 'string' ? obj.linkedinImageUrn : null,
    uploadError: typeof obj.uploadError === 'string' ? obj.uploadError : null,
  };
}

function hydrateLegacySamplePost(raw: Record<string, unknown>): LinkedinPostRecord {
  const scheduledFor = toIsoOrNull(raw.scheduledFor as string | null | undefined);
  const scheduledDate =
    typeof raw.scheduledDate === 'string' && raw.scheduledDate
      ? raw.scheduledDate
      : scheduledFor
        ? formatDateInTimezone(new Date(scheduledFor), LINKEDIN_SCHEDULER_DEFAULTS.TIMEZONE)
        : null;
  const postedAt = toIsoOrNull((raw.publishedAt ?? raw.postedAt) as string | null | undefined);
  const postedUrl = (raw.linkedinUrl ?? raw.postedUrl ?? null) as string | null;
  const linkedinUrn = (raw.linkedinUrn ?? raw.linkedinPostUrn ?? null) as string | null;
  const lastError = (raw.lastError ?? raw.error ?? null) as string | null;
  const impressions = Number(raw.impressions ?? 0) || 0;
  const reactions = Number(raw.reactions ?? 0) || 0;
  const comments = Number(raw.comments ?? 0) || 0;
  const mediaUrl = typeof raw.mediaUrl === 'string' ? raw.mediaUrl : '';
  const mediaAlt = typeof raw.mediaAlt === 'string' ? raw.mediaAlt : '';

  return {
    id: String(raw.id ?? `li-post-${crypto.randomUUID().slice(0, 8)}`),
    title: String(raw.title ?? 'Untitled Post'),
    hook: String(raw.hook ?? ''),
    body: String(raw.body ?? ''),
    hashtags: Array.isArray(raw.hashtags) ? (raw.hashtags as string[]) : [],
    imageIdea: String(raw.imageIdea ?? ''),
    postType: (raw.postType as LinkedinPostRecord['postType']) ?? 'insight',
    tone: (raw.tone as LinkedinPostRecord['tone']) ?? 'professional',
    length: (raw.length as LinkedinPostRecord['length']) ?? 'medium',
    language: (raw.language as LinkedinPostRecord['language']) ?? 'English',
    ctaStyle: (raw.ctaStyle as LinkedinPostRecord['ctaStyle']) ?? 'question',
    status: (raw.status as LinkedinPostStatus) ?? 'draft',
    approved: Boolean(raw.approved),
    approvedAt: toIsoOrNull(raw.approvedAt as string | null | undefined),
    approvedBy: (raw.approvedBy as string | null | undefined) ?? null,
    autopilot: Boolean(raw.autopilot),
    verifiedSources: Boolean(raw.verifiedSources ?? Boolean(raw.linkUrl)),
    scheduledDate,
    preferredTime: (raw.preferredTime as string | null | undefined) ?? null,
    scheduledFor,
    postedAt,
    publishedAt: postedAt,
    postedUrl,
    linkedinUrl: postedUrl,
    linkedinPostUrn: linkedinUrn,
    linkedinUrn,
    attempts: Number(raw.attempts ?? 0) || 0,
    lastError,
    error: lastError,
    graceDays: Number(raw.graceDays ?? LINKEDIN_SCHEDULER_DEFAULTS.GRACE_DAYS),
    mediaUrl,
    mediaAlt,
    media: Array.isArray(raw.media)
      ? (raw.media as LinkedinPostRecord['media'])
      : mediaUrl
        ? [{ assetId: '', url: mediaUrl, alt: mediaAlt }]
        : [],
    image: normalizePostImage(raw.image, mediaUrl, mediaAlt),
    linkUrl: String(raw.linkUrl ?? ''),
    linkTitle: String(raw.linkTitle ?? ''),
    linkDescription: String(raw.linkDescription ?? ''),
    source:
      raw.source && typeof raw.source === 'object'
        ? (raw.source as LinkedinPostRecord['source'])
        : { kind: raw.sourceIdeaId ? 'news-item' : 'manual', refId: (raw.sourceIdeaId as string) ?? null },
    sourceIdeaId: (raw.sourceIdeaId as string | null | undefined) ?? null,
    targetCompanyId: (raw.targetCompanyId as string | null | undefined) ?? null,
    articleId: (raw.articleId as string | null | undefined) ?? null,
    planRuleId: (raw.planRuleId as string | null | undefined) ?? null,
    idempotencyKey: (raw.idempotencyKey as string | null | undefined) ?? null,
    createdReason: String(raw.createdReason ?? ''),
    generationMeta: (raw.generationMeta as LinkedinPostGenerationMetaRecord | null | undefined) ?? null,
    notes: String(raw.notes ?? ''),
    suggestedMentions: Array.isArray(raw.suggestedMentions) ? (raw.suggestedMentions as string[]) : [],
    impressions,
    reactions,
    comments,
    results:
      raw.results && typeof raw.results === 'object'
        ? (raw.results as LinkedinPostRecord['results'])
        : { impressions, reactions, comments, reposts: 0 },
    createdAt: toIsoOrNull(raw.createdAt as string | null | undefined) ?? new Date().toISOString(),
    updatedAt: toIsoOrNull(raw.updatedAt as string | null | undefined) ?? new Date().toISOString(),
  };
}

let memoryIdeas: ContentIdeaRecord[] = structuredClone(sampleIdeasJson as ContentIdeaRecord[]);
let memoryPosts: LinkedinPostRecord[] = (samplePostsJson as Array<Record<string, unknown>>).map(
  hydrateLegacySamplePost,
);
let memoryArticles: ArticleRecord[] = structuredClone(sampleArticlesJson as ArticleRecord[]);

function mapConnectionDoc(doc: LinkedinConnectionDocument): StoredLinkedinConnection {
  return {
    memberUrn: doc.memberUrn ?? '',
    memberName: doc.memberName ?? '',
    memberHeadline: doc.memberHeadline ?? '',
    memberAvatarUrl: doc.memberAvatarUrl ?? '',
    encryptedAccessToken: doc.encryptedAccessToken ?? '',
    scopes: Array.isArray(doc.scopes) ? doc.scopes : [],
    connectedAt: toIsoOrNull(doc.connectedAt),
    expiresAt: toIsoOrNull(doc.expiresAt),
    approvalRequired: typeof doc.approvalRequired === 'boolean' ? doc.approvalRequired : true,
    lastExpiryNotifiedAt: toIsoOrNull(doc.lastExpiryNotifiedAt),
    profileSyncCompletedIds: Array.isArray(doc.profileSyncCompletedIds)
      ? doc.profileSyncCompletedIds
      : [],
  };
}

function mapIdeaDoc(doc: ContentIdeaDocument): ContentIdeaRecord {
  return {
    id: String(doc._id),
    urlHash: doc.urlHash,
    sourceType: doc.sourceType,
    sourceLabel: doc.sourceLabel ?? '',
    title: doc.title,
    url: doc.url,
    summary: doc.summary ?? '',
    publishedAt: toIsoOrNull(doc.publishedAt) ?? new Date().toISOString(),
    score: typeof doc.score === 'number' ? doc.score : 70,
    used: Boolean(doc.used),
    companyId: doc.companyId ?? null,
    companyName: doc.companyName ?? null,
    createdAt: toIsoOrNull(doc.createdAt) ?? new Date().toISOString(),
  };
}

function mapPostDoc(doc: LinkedinPostDocument): LinkedinPostRecord {
  const scheduledFor = toIsoOrNull(doc.scheduledFor);
  const scheduledDate =
    doc.scheduledDate ||
    (scheduledFor
      ? formatDateInTimezone(new Date(scheduledFor), LINKEDIN_SCHEDULER_DEFAULTS.TIMEZONE)
      : null);
  const publishedAt = toIsoOrNull(doc.publishedAt ?? doc.postedAt);
  const linkedinUrl = doc.linkedinUrl ?? doc.postedUrl ?? null;
  const linkedinUrn = doc.linkedinUrn ?? doc.linkedinPostUrn ?? null;
  const lastError = doc.lastError ?? doc.error ?? null;
  const impressions = doc.results?.impressions ?? doc.impressions ?? 0;
  const reactions = doc.results?.reactions ?? doc.reactions ?? 0;
  const comments = doc.results?.comments ?? doc.comments ?? 0;
  const reposts = doc.results?.reposts ?? 0;
  const mediaList =
    Array.isArray(doc.media) && doc.media.length > 0
      ? doc.media.map((m) => ({ assetId: m.assetId ?? '', url: m.url, alt: m.alt ?? '' }))
      : doc.mediaUrl
        ? [{ assetId: '', url: doc.mediaUrl, alt: doc.mediaAlt ?? '' }]
        : [];

  return {
    id: String(doc._id),
    title: doc.title,
    hook: doc.hook ?? '',
    body: doc.body,
    hashtags: Array.isArray(doc.hashtags) ? doc.hashtags : [],
    imageIdea: doc.imageIdea ?? '',
    postType: doc.postType,
    tone: doc.tone,
    length: doc.length,
    language: doc.language,
    ctaStyle: doc.ctaStyle,
    status: doc.status,
    approved: Boolean(doc.approved),
    approvedAt: toIsoOrNull(doc.approvedAt),
    approvedBy: doc.approvedBy ?? null,
    autopilot: Boolean(doc.autopilot),
    verifiedSources: Boolean(doc.verifiedSources),
    scheduledDate,
    preferredTime: doc.preferredTime ?? null,
    scheduledFor,
    postedAt: publishedAt,
    publishedAt,
    postedUrl: linkedinUrl,
    linkedinUrl,
    linkedinPostUrn: linkedinUrn,
    linkedinUrn,
    attempts: typeof doc.attempts === 'number' ? doc.attempts : 0,
    lastError,
    error: lastError,
    graceDays:
      typeof doc.graceDays === 'number' ? doc.graceDays : LINKEDIN_SCHEDULER_DEFAULTS.GRACE_DAYS,
    mediaUrl: doc.mediaUrl || mediaList[0]?.url || doc.image?.asset?.url || '',
    mediaAlt: doc.mediaAlt || mediaList[0]?.alt || doc.image?.altText || '',
    media: mediaList,
    image: normalizePostImage(
      doc.image,
      doc.mediaUrl || mediaList[0]?.url || '',
      doc.mediaAlt || mediaList[0]?.alt || '',
    ),
    linkUrl: doc.linkUrl ?? '',
    linkTitle: doc.linkTitle ?? '',
    linkDescription: doc.linkDescription ?? '',
    source: {
      kind: doc.source?.kind ?? (doc.sourceIdeaId ? 'news-item' : 'manual'),
      refId: doc.source?.refId ?? doc.sourceIdeaId ?? null,
    },
    sourceIdeaId: doc.sourceIdeaId ?? null,
    targetCompanyId: doc.targetCompanyId ?? null,
    articleId: doc.articleId ?? null,
    planRuleId: doc.planRuleId ?? null,
    idempotencyKey: doc.idempotencyKey ?? null,
    createdReason: doc.createdReason ?? '',
    generationMeta: doc.generationMeta
      ? {
          provider: doc.generationMeta.provider ?? null,
          model: doc.generationMeta.model ?? null,
          promptVersion: doc.generationMeta.promptVersion ?? null,
          inputs: doc.generationMeta.inputs ?? null,
        }
      : null,
    notes: doc.notes ?? '',
    suggestedMentions: Array.isArray(doc.suggestedMentions) ? doc.suggestedMentions : [],
    impressions,
    reactions,
    comments,
    results: { impressions, reactions, comments, reposts },
    createdAt: toIsoOrNull(doc.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoOrNull(doc.updatedAt) ?? new Date().toISOString(),
  };
}

function mapArticleDoc(doc: ArticleDocument): ArticleRecord {
  return {
    id: String(doc._id),
    title: doc.title,
    slug: doc.slug,
    excerpt: doc.excerpt,
    content: doc.content,
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    coverImage: doc.coverImage ?? '',
    status: doc.status,
    publishedAt: toIsoOrNull(doc.publishedAt),
    createdAt: toIsoOrNull(doc.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoOrNull(doc.updatedAt) ?? new Date().toISOString(),
  };
}

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return `${base || 'article'}-${crypto.randomUUID().slice(0, 6)}`;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const linkedinRepository = {
  async getConnection(): Promise<StoredLinkedinConnection> {
    if (!isDatabaseConfigured()) {
      return structuredClone(memoryConnection);
    }

    await connectDB();
    const doc = await LinkedinConnectionModel.findOne({ singletonKey: 'primary' }).lean<
      LinkedinConnectionDocument | null
    >();

    if (!doc) {
      return {
        memberUrn: '',
        memberName: '',
        memberHeadline: '',
        memberAvatarUrl: '',
        encryptedAccessToken: '',
        scopes: [],
        connectedAt: null,
        expiresAt: null,
        approvalRequired: true,
        lastExpiryNotifiedAt: null,
        profileSyncCompletedIds: [],
      };
    }

    return mapConnectionDoc(doc);
  },

  async saveConnection(input: SaveLinkedinConnectionInput): Promise<StoredLinkedinConnection> {
    if (!isDatabaseConfigured()) {
      memoryConnection = {
        ...memoryConnection,
        memberUrn: input.memberUrn,
        memberName: input.memberName,
        memberHeadline: input.memberHeadline,
        memberAvatarUrl: input.memberAvatarUrl,
        encryptedAccessToken: input.encryptedAccessToken,
        scopes: input.scopes,
        connectedAt: input.connectedAt.toISOString(),
        expiresAt: input.expiresAt.toISOString(),
        lastExpiryNotifiedAt: null,
      };
      return structuredClone(memoryConnection);
    }

    await connectDB();
    const doc = await LinkedinConnectionModel.findOneAndUpdate(
      { singletonKey: 'primary' },
      {
        $set: {
          memberUrn: input.memberUrn,
          memberName: input.memberName,
          memberHeadline: input.memberHeadline,
          memberAvatarUrl: input.memberAvatarUrl,
          encryptedAccessToken: input.encryptedAccessToken,
          scopes: input.scopes,
          connectedAt: input.connectedAt,
          expiresAt: input.expiresAt,
          lastExpiryNotifiedAt: null,
        },
        $setOnInsert: {
          singletonKey: 'primary',
          approvalRequired: true,
          profileSyncCompletedIds: [],
        },
      },
      { upsert: true, new: true },
    ).lean<LinkedinConnectionDocument>();

    return mapConnectionDoc(doc);
  },

  async disconnect(): Promise<StoredLinkedinConnection> {
    if (!isDatabaseConfigured()) {
      memoryConnection = {
        ...memoryConnection,
        memberUrn: '',
        memberName: '',
        memberHeadline: '',
        memberAvatarUrl: '',
        encryptedAccessToken: '',
        scopes: [],
        connectedAt: null,
        expiresAt: null,
        lastExpiryNotifiedAt: null,
      };
      return structuredClone(memoryConnection);
    }

    await connectDB();
    const doc = await LinkedinConnectionModel.findOneAndUpdate(
      { singletonKey: 'primary' },
      {
        $set: {
          memberUrn: '',
          memberName: '',
          memberHeadline: '',
          memberAvatarUrl: '',
          encryptedAccessToken: '',
          scopes: [],
          expiresAt: new Date(0),
          lastExpiryNotifiedAt: null,
        },
        $setOnInsert: {
          singletonKey: 'primary',
          approvalRequired: true,
          profileSyncCompletedIds: [],
        },
      },
      { upsert: true, new: true },
    ).lean<LinkedinConnectionDocument>();

    return mapConnectionDoc(doc);
  },

  async updateSettings(patch: {
    approvalRequired?: boolean;
    lastExpiryNotifiedAt?: Date | null;
  }): Promise<StoredLinkedinConnection> {
    if (!isDatabaseConfigured()) {
      if (typeof patch.approvalRequired === 'boolean') {
        memoryConnection.approvalRequired = patch.approvalRequired;
      }
      if (patch.lastExpiryNotifiedAt !== undefined) {
        memoryConnection.lastExpiryNotifiedAt = patch.lastExpiryNotifiedAt
          ? patch.lastExpiryNotifiedAt.toISOString()
          : null;
      }
      return structuredClone(memoryConnection);
    }

    await connectDB();
    const updateDoc: Record<string, unknown> = {};
    if (typeof patch.approvalRequired === 'boolean') {
      updateDoc.approvalRequired = patch.approvalRequired;
    }
    if (patch.lastExpiryNotifiedAt !== undefined) {
      updateDoc.lastExpiryNotifiedAt = patch.lastExpiryNotifiedAt;
    }

    const doc = await LinkedinConnectionModel.findOneAndUpdate(
      { singletonKey: 'primary' },
      {
        $set: updateDoc,
        $setOnInsert: { singletonKey: 'primary' },
      },
      { upsert: true, new: true },
    ).lean<LinkedinConnectionDocument>();

    return mapConnectionDoc(doc);
  },

  async saveProfileSyncCompletedIds(completedIds: string[]): Promise<string[]> {
    const uniqueIds = Array.from(new Set(completedIds));
    if (!isDatabaseConfigured()) {
      memoryConnection.profileSyncCompletedIds = uniqueIds;
      return [...uniqueIds];
    }

    await connectDB();
    const doc = await LinkedinConnectionModel.findOneAndUpdate(
      { singletonKey: 'primary' },
      {
        $set: { profileSyncCompletedIds: uniqueIds },
        $setOnInsert: { singletonKey: 'primary', approvalRequired: true },
      },
      { upsert: true, new: true },
    ).lean<LinkedinConnectionDocument>();

    return Array.isArray(doc.profileSyncCompletedIds) ? doc.profileSyncCompletedIds : [];
  },

  async listIdeas(
    filters: ContentIdeasFilterInput,
  ): Promise<{ items: ContentIdeaRecord[]; counts: Record<ContentIdeaSourceType | 'all', number> }> {
    const emptyCounts: Record<ContentIdeaSourceType | 'all', number> = {
      all: 0,
      'top-news': 0,
      'tech-news': 0,
      celebration: 0,
      'target-company': 0,
      'own-activity': 0,
      'ai-grounded': 0,
      rss: 0,
      hn: 0,
      devto: 0,
      company: 0,
    };

    if (!isDatabaseConfigured()) {
      for (const idea of memoryIdeas) {
        emptyCounts.all += 1;
        emptyCounts[idea.sourceType] += 1;
      }
      const needle = filters.search?.trim().toLowerCase() ?? '';
      const filtered = memoryIdeas
        .filter((idea) => {
          if (filters.sourceType && idea.sourceType !== filters.sourceType) return false;
          if (typeof filters.used === 'boolean' && idea.used !== filters.used) return false;
          if (needle) {
            const hay = `${idea.title} ${idea.summary} ${idea.sourceLabel} ${idea.companyName ?? ''}`.toLowerCase();
            if (!hay.includes(needle)) return false;
          }
          return true;
        })
        .sort((a, b) => b.score - a.score || Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
        .slice(0, filters.limit);

      return { items: filtered, counts: emptyCounts };
    }

    await connectDB();
    const mongoFilter: FilterQuery<ContentIdeaDocument> = {};
    if (filters.sourceType) mongoFilter.sourceType = filters.sourceType;
    if (typeof filters.used === 'boolean') mongoFilter.used = filters.used;
    if (filters.search?.trim()) {
      const pattern = new RegExp(escapeRegex(filters.search.trim()), 'i');
      mongoFilter.$or = [
        { title: pattern },
        { summary: pattern },
        { sourceLabel: pattern },
        { companyName: pattern },
      ];
    }

    const [docs, agg] = await Promise.all([
      ContentIdeaModel.find(mongoFilter)
        .sort({ score: -1, publishedAt: -1 })
        .limit(filters.limit)
        .lean<ContentIdeaDocument[]>(),
      ContentIdeaModel.aggregate<{ _id: ContentIdeaSourceType; count: number }>([
        { $group: { _id: '$sourceType', count: { $sum: 1 } } },
      ]),
    ]);

    for (const row of agg) {
      emptyCounts.all += row.count;
      if (row._id in emptyCounts) {
        emptyCounts[row._id] = row.count;
      }
    }

    return {
      items: docs.map(mapIdeaDoc),
      counts: emptyCounts,
    };
  },

  async listIdeasByCompany(companyId: string, limit = 12): Promise<ContentIdeaRecord[]> {
    if (!isDatabaseConfigured()) {
      return memoryIdeas
        .filter((idea) => idea.companyId === companyId)
        .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
        .slice(0, limit);
    }

    await connectDB();
    const docs = await ContentIdeaModel.find({ companyId })
      .sort({ publishedAt: -1, score: -1 })
      .limit(limit)
      .lean<ContentIdeaDocument[]>();
    return docs.map(mapIdeaDoc);
  },

  async findIdeaById(id: string): Promise<ContentIdeaRecord | null> {
    if (!isDatabaseConfigured()) {
      return memoryIdeas.find((idea) => idea.id === id) ?? null;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await ContentIdeaModel.findById(id).lean<ContentIdeaDocument | null>();
    return doc ? mapIdeaDoc(doc) : null;
  },

  async upsertIdeas(ideas: DeduplicatedContentIdea[]): Promise<{ inserted: number; total: number }> {
    if (ideas.length === 0) {
      return { inserted: 0, total: 0 };
    }

    if (!isDatabaseConfigured()) {
      const existingHashes = new Set(memoryIdeas.map((item) => item.urlHash));
      let inserted = 0;
      const now = new Date().toISOString();

      for (const idea of ideas) {
        if (existingHashes.has(idea.urlHash)) {
          memoryIdeas = memoryIdeas.map((item) =>
            item.urlHash === idea.urlHash
              ? {
                  ...item,
                  title: idea.title,
                  summary: idea.summary,
                  score: Math.max(item.score, idea.score),
                  companyId: idea.companyId ?? item.companyId,
                  companyName: idea.companyName ?? item.companyName,
                }
              : item,
          );
        } else {
          inserted += 1;
          existingHashes.add(idea.urlHash);
          memoryIdeas.unshift({
            id: `idea-${crypto.randomUUID().slice(0, 8)}`,
            urlHash: idea.urlHash,
            sourceType: idea.sourceType,
            sourceLabel: idea.sourceLabel,
            title: idea.title,
            url: idea.url,
            summary: idea.summary,
            publishedAt: idea.publishedAt,
            score: idea.score,
            used: false,
            companyId: idea.companyId ?? null,
            companyName: idea.companyName ?? null,
            createdAt: now,
          });
        }
      }

      return { inserted, total: ideas.length };
    }

    await connectDB();
    const ops = ideas.map((idea) => ({
      updateOne: {
        filter: { urlHash: idea.urlHash },
        update: {
          $set: {
            sourceType: idea.sourceType,
            sourceLabel: idea.sourceLabel,
            title: idea.title,
            url: idea.url,
            summary: idea.summary,
            publishedAt: new Date(idea.publishedAt),
            score: idea.score,
            companyId: idea.companyId ?? null,
            companyName: idea.companyName ?? null,
          },
          $setOnInsert: {
            urlHash: idea.urlHash,
            used: false,
          },
        },
        upsert: true,
      },
    }));

    const result = await ContentIdeaModel.bulkWrite(ops, { ordered: false });
    return { inserted: result.upsertedCount ?? 0, total: ideas.length };
  },

  async markIdeaUsed(id: string, used = true): Promise<void> {
    if (!isDatabaseConfigured()) {
      memoryIdeas = memoryIdeas.map((idea) => (idea.id === id ? { ...idea, used } : idea));
      return;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return;
    await connectDB();
    await ContentIdeaModel.findByIdAndUpdate(id, { $set: { used } });
  },

  async listPosts(status?: LinkedinPostStatus): Promise<LinkedinPostRecord[]> {
    if (!isDatabaseConfigured()) {
      const list = status ? memoryPosts.filter((p) => p.status === status) : memoryPosts;
      return structuredClone(
        [...list].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
      );
    }

    await connectDB();
    const filter: FilterQuery<LinkedinPostDocument> = status ? { status } : {};
    const docs = await LinkedinPostModel.find(filter)
      .sort({ scheduledDate: 1, updatedAt: -1 })
      .limit(250)
      .lean<LinkedinPostDocument[]>();
    return docs.map(mapPostDoc);
  },

  async findPostById(id: string): Promise<LinkedinPostRecord | null> {
    if (!isDatabaseConfigured()) {
      const found = memoryPosts.find((p) => p.id === id);
      return found ? structuredClone(found) : null;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await LinkedinPostModel.findById(id).lean<LinkedinPostDocument | null>();
    return doc ? mapPostDoc(doc) : null;
  },

  async findByIdempotencyKey(key: string): Promise<LinkedinPostRecord | null> {
    if (!isDatabaseConfigured()) {
      const found = memoryPosts.find((p) => p.idempotencyKey === key);
      return found ? structuredClone(found) : null;
    }
    await connectDB();
    const doc = await LinkedinPostModel.findOne({ idempotencyKey: key }).lean<
      LinkedinPostDocument | null
    >();
    return doc ? mapPostDoc(doc) : null;
  },

  async createPost(input: LinkedinPostInternalCreate): Promise<LinkedinPostRecord> {
    const mediaList =
      input.media && input.media.length > 0
        ? input.media
        : input.mediaUrl
          ? [{ assetId: '', url: input.mediaUrl, alt: input.mediaAlt || '' }]
          : [];
    const results = input.results ?? {
      impressions: input.impressions ?? 0,
      reactions: input.reactions ?? 0,
      comments: input.comments ?? 0,
      reposts: 0,
    };

    if (!isDatabaseConfigured()) {
      const now = new Date().toISOString();
      const created: LinkedinPostRecord = {
        id: `li-post-${crypto.randomUUID().slice(0, 8)}`,
        title: input.title,
        hook: input.hook,
        body: input.body,
        hashtags: input.hashtags,
        imageIdea: input.imageIdea,
        postType: input.postType,
        tone: input.tone,
        length: input.length,
        language: input.language,
        ctaStyle: input.ctaStyle,
        status: input.status,
        approved: input.approved,
        approvedAt: input.approvedAt ?? (input.approved ? now : null),
        approvedBy: input.approvedBy ?? null,
        autopilot: Boolean(input.autopilot),
        verifiedSources: Boolean(input.verifiedSources),
        scheduledDate: input.scheduledDate ?? null,
        preferredTime: input.preferredTime ?? null,
        scheduledFor: input.scheduledFor ? new Date(input.scheduledFor).toISOString() : null,
        postedAt: null,
        publishedAt: null,
        postedUrl: null,
        linkedinUrl: null,
        linkedinPostUrn: null,
        linkedinUrn: null,
        attempts: 0,
        lastError: null,
        error: null,
        graceDays: input.graceDays ?? LINKEDIN_SCHEDULER_DEFAULTS.GRACE_DAYS,
        mediaUrl: input.mediaUrl || mediaList[0]?.url || input.image?.asset?.url || '',
        mediaAlt: input.mediaAlt || mediaList[0]?.alt || input.image?.altText || '',
        media: mediaList,
        image: normalizePostImage(
          input.image,
          input.mediaUrl || mediaList[0]?.url || '',
          input.mediaAlt || mediaList[0]?.alt || '',
        ),
        linkUrl: input.linkUrl,
        linkTitle: input.linkTitle,
        linkDescription: input.linkDescription,
        source: input.source ?? { kind: 'manual', refId: input.sourceIdeaId ?? null },
        sourceIdeaId: input.sourceIdeaId ?? null,
        targetCompanyId: input.targetCompanyId ?? null,
        articleId: input.articleId ?? null,
        planRuleId: input.planRuleId ?? null,
        idempotencyKey: input.idempotencyKey ?? null,
        createdReason: input.createdReason ?? '',
        generationMeta: input.generationMeta ?? null,
        notes: input.notes ?? '',
        suggestedMentions: input.suggestedMentions,
        impressions: results.impressions,
        reactions: results.reactions,
        comments: results.comments,
        results,
        createdAt: now,
        updatedAt: now,
      };
      memoryPosts = [created, ...memoryPosts];
      return structuredClone(created);
    }

    await connectDB();
    const normalizedImage = normalizePostImage(
      input.image,
      input.mediaUrl || mediaList[0]?.url || '',
      input.mediaAlt || mediaList[0]?.alt || '',
    );
    const doc = await LinkedinPostModel.create({
      ...input,
      media: mediaList,
      mediaUrl: input.mediaUrl || mediaList[0]?.url || normalizedImage.asset?.url || '',
      mediaAlt: input.mediaAlt || mediaList[0]?.alt || normalizedImage.altText || '',
      image: normalizedImage,
      results,
      impressions: results.impressions,
      reactions: results.reactions,
      comments: results.comments,
      approvedAt: input.approvedAt ? new Date(input.approvedAt) : input.approved ? new Date() : null,
      scheduledFor: input.scheduledFor ? new Date(input.scheduledFor) : null,
    });
    return mapPostDoc(doc);
  },

  async updatePost(id: string, patch: LinkedinPostInternalPatch): Promise<LinkedinPostRecord | null> {
    const syncPublishedAt = patch.publishedAt !== undefined ? patch.publishedAt : patch.postedAt;
    const syncUrl = patch.linkedinUrl !== undefined ? patch.linkedinUrl : patch.postedUrl;
    const syncUrn = patch.linkedinUrn !== undefined ? patch.linkedinUrn : patch.linkedinPostUrn;
    const syncError = patch.lastError !== undefined ? patch.lastError : patch.error;

    if (!isDatabaseConfigured()) {
      const idx = memoryPosts.findIndex((p) => p.id === id);
      if (idx === -1) return null;
      const current = memoryPosts[idx];
      const nextResults = patch.results
        ? { ...current.results, ...patch.results }
        : {
            impressions: patch.impressions ?? current.results.impressions,
            reactions: patch.reactions ?? current.results.reactions,
            comments: patch.comments ?? current.results.comments,
            reposts: current.results.reposts,
          };
      const next: LinkedinPostRecord = {
        ...current,
        ...patch,
        scheduledFor:
          patch.scheduledFor === undefined
            ? current.scheduledFor
            : patch.scheduledFor
              ? new Date(patch.scheduledFor).toISOString()
              : null,
        scheduledDate:
          patch.scheduledDate === undefined ? current.scheduledDate : patch.scheduledDate,
        preferredTime:
          patch.preferredTime === undefined ? current.preferredTime : patch.preferredTime,
        postedAt:
          syncPublishedAt === undefined
            ? current.postedAt
            : syncPublishedAt
              ? new Date(syncPublishedAt).toISOString()
              : null,
        publishedAt:
          syncPublishedAt === undefined
            ? current.publishedAt
            : syncPublishedAt
              ? new Date(syncPublishedAt).toISOString()
              : null,
        postedUrl: syncUrl === undefined ? current.postedUrl : syncUrl,
        linkedinUrl: syncUrl === undefined ? current.linkedinUrl : syncUrl,
        linkedinPostUrn: syncUrn === undefined ? current.linkedinPostUrn : syncUrn,
        linkedinUrn: syncUrn === undefined ? current.linkedinUrn : syncUrn,
        error: syncError === undefined ? current.error : syncError,
        lastError: syncError === undefined ? current.lastError : syncError,
        approvedAt:
          patch.approvedAt === undefined
            ? current.approvedAt
            : patch.approvedAt
              ? new Date(patch.approvedAt).toISOString()
              : null,
        image: patch.image
          ? normalizePostImage({ ...current.image, ...patch.image })
          : current.image,
        impressions: nextResults.impressions,
        reactions: nextResults.reactions,
        comments: nextResults.comments,
        results: nextResults,
        updatedAt: new Date().toISOString(),
      };
      memoryPosts[idx] = next;
      return structuredClone(next);
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();

    const updateFields: Record<string, unknown> = { ...patch };
    if (patch.scheduledFor !== undefined) {
      updateFields.scheduledFor = patch.scheduledFor ? new Date(patch.scheduledFor) : null;
    }
    if (syncPublishedAt !== undefined) {
      const dt = syncPublishedAt ? new Date(syncPublishedAt) : null;
      updateFields.postedAt = dt;
      updateFields.publishedAt = dt;
    }
    if (syncUrl !== undefined) {
      updateFields.postedUrl = syncUrl;
      updateFields.linkedinUrl = syncUrl;
    }
    if (syncUrn !== undefined) {
      updateFields.linkedinPostUrn = syncUrn;
      updateFields.linkedinUrn = syncUrn;
    }
    if (syncError !== undefined) {
      updateFields.error = syncError;
      updateFields.lastError = syncError;
    }
    if (patch.approvedAt !== undefined) {
      updateFields.approvedAt = patch.approvedAt ? new Date(patch.approvedAt) : null;
    }
    if (patch.image !== undefined) {
      const existing = await LinkedinPostModel.findById(id).lean<LinkedinPostDocument | null>();
      const mergedImage = normalizePostImage({
        ...(existing?.image ?? {}),
        ...patch.image,
      });
      updateFields.image = mergedImage;
    }
    if (patch.results) {
      updateFields.impressions = patch.results.impressions;
      updateFields.reactions = patch.results.reactions;
      updateFields.comments = patch.results.comments;
    } else if (
      patch.impressions !== undefined ||
      patch.reactions !== undefined ||
      patch.comments !== undefined
    ) {
      const existing = await LinkedinPostModel.findById(id).lean<LinkedinPostDocument | null>();
      if (existing) {
        updateFields.results = {
          impressions: patch.impressions ?? existing.results?.impressions ?? existing.impressions ?? 0,
          reactions: patch.reactions ?? existing.results?.reactions ?? existing.reactions ?? 0,
          comments: patch.comments ?? existing.results?.comments ?? existing.comments ?? 0,
          reposts: existing.results?.reposts ?? 0,
        };
      }
    }

    const updated = await LinkedinPostModel.findByIdAndUpdate(
      id,
      { $set: updateFields },
      { new: true },
    ).lean<LinkedinPostDocument | null>();

    return updated ? mapPostDoc(updated) : null;
  },

  /**
   * Atomically transitions a post from `allowedPrevStatuses` (default `['scheduled']`) to `'publishing'`.
   * Guarantees that concurrent cron runs can never claim or publish the same post twice.
   */
  async claimPostForPublishing(
    id: string,
    allowedPrevStatuses: LinkedinPostStatus[] = ['scheduled'],
  ): Promise<LinkedinPostRecord | null> {
    if (!isDatabaseConfigured()) {
      const idx = memoryPosts.findIndex(
        (p) => p.id === id && allowedPrevStatuses.includes(p.status),
      );
      if (idx === -1) return null;
      memoryPosts[idx] = {
        ...memoryPosts[idx],
        status: 'publishing',
        updatedAt: new Date().toISOString(),
      };
      return structuredClone(memoryPosts[idx]);
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const claimed = await LinkedinPostModel.findOneAndUpdate(
      { _id: id, status: { $in: allowedPrevStatuses } },
      { $set: { status: 'publishing' } },
      { new: true },
    ).lean<LinkedinPostDocument | null>();

    return claimed ? mapPostDoc(claimed) : null;
  },

  async deletePost(id: string): Promise<boolean> {
    if (!isDatabaseConfigured()) {
      const before = memoryPosts.length;
      memoryPosts = memoryPosts.filter((p) => p.id !== id);
      return memoryPosts.length < before;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return false;
    await connectDB();
    const deleted = await LinkedinPostModel.findByIdAndDelete(id);
    return Boolean(deleted);
  },

  /**
   * Returns all `scheduled` posts whose `scheduledDate <= todayDateKey`, sorted oldest first.
   */
  async findDueScheduledPostsByDate(todayDateKey: string): Promise<LinkedinPostRecord[]> {
    if (!isDatabaseConfigured()) {
      return structuredClone(
        memoryPosts
          .filter(
            (post) =>
              post.status === 'scheduled' &&
              Boolean(post.scheduledDate) &&
              (post.scheduledDate as string) <= todayDateKey,
          )
          .sort(
            (a, b) =>
              (a.scheduledDate ?? '').localeCompare(b.scheduledDate ?? '') ||
              Date.parse(a.createdAt) - Date.parse(b.createdAt),
          ),
      );
    }

    await connectDB();
    const docs = await LinkedinPostModel.find({
      status: 'scheduled',
      scheduledDate: { $ne: null, $lte: todayDateKey },
    })
      .sort({ scheduledDate: 1, createdAt: 1 })
      .limit(50)
      .lean<LinkedinPostDocument[]>();
    return docs.map(mapPostDoc);
  },

  async findBlockedPosts(): Promise<LinkedinPostRecord[]> {
    if (!isDatabaseConfigured()) {
      return structuredClone(memoryPosts.filter((p) => p.status === 'blocked'));
    }
    await connectDB();
    const docs = await LinkedinPostModel.find({ status: 'blocked' })
      .sort({ scheduledDate: 1 })
      .limit(50)
      .lean<LinkedinPostDocument[]>();
    return docs.map(mapPostDoc);
  },

  async findPostedSince(since: Date): Promise<LinkedinPostRecord[]> {
    if (!isDatabaseConfigured()) {
      return structuredClone(
        memoryPosts
          .filter((p) => {
            if (p.status !== 'posted') return false;
            const ts = Date.parse(p.publishedAt ?? p.postedAt ?? '');
            return !Number.isNaN(ts) && ts >= since.getTime();
          })
          .sort(
            (a, b) =>
              Date.parse(b.publishedAt ?? b.postedAt ?? '') -
              Date.parse(a.publishedAt ?? a.postedAt ?? ''),
          ),
      );
    }

    await connectDB();
    const docs = await LinkedinPostModel.find({
      status: 'posted',
      $or: [{ publishedAt: { $gte: since } }, { postedAt: { $gte: since } }],
    })
      .sort({ publishedAt: -1, postedAt: -1 })
      .limit(100)
      .lean<LinkedinPostDocument[]>();
    return docs.map(mapPostDoc);
  },

  async findRecentPostsForDuplicateCheck(since: Date): Promise<LinkedinPostRecord[]> {
    if (!isDatabaseConfigured()) {
      return structuredClone(
        memoryPosts.filter((p) => {
          if (p.status === 'rejected' || p.status === 'skipped') return false;
          const ts = Date.parse(p.publishedAt ?? p.updatedAt ?? p.createdAt);
          return !Number.isNaN(ts) && ts >= since.getTime();
        }),
      );
    }

    await connectDB();
    const docs = await LinkedinPostModel.find({
      status: { $nin: ['rejected', 'skipped'] },
      updatedAt: { $gte: since },
    })
      .sort({ updatedAt: -1 })
      .limit(120)
      .lean<LinkedinPostDocument[]>();
    return docs.map(mapPostDoc);
  },

  async listReviewQueue(): Promise<LinkedinPostRecord[]> {
    if (!isDatabaseConfigured()) {
      return structuredClone(
        memoryPosts
          .filter((p) => p.status === 'auto_draft')
          .sort(
            (a, b) =>
              (a.scheduledDate ?? '9999-12-31').localeCompare(b.scheduledDate ?? '9999-12-31') ||
              Date.parse(b.createdAt) - Date.parse(a.createdAt),
          ),
      );
    }

    await connectDB();
    const docs = await LinkedinPostModel.find({ status: 'auto_draft' })
      .sort({ scheduledDate: 1, createdAt: -1 })
      .limit(100)
      .lean<LinkedinPostDocument[]>();
    return docs.map(mapPostDoc);
  },

  async countReviewQueue(): Promise<number> {
    if (!isDatabaseConfigured()) {
      return memoryPosts.filter((p) => p.status === 'auto_draft').length;
    }
    await connectDB();
    return LinkedinPostModel.countDocuments({ status: 'auto_draft' });
  },

  async markStaleAutoDraftsSkipped(cutoffDate: Date): Promise<number> {
    if (!isDatabaseConfigured()) {
      let count = 0;
      memoryPosts = memoryPosts.map((p) => {
        if (p.status === 'auto_draft' && Date.parse(p.createdAt) < cutoffDate.getTime()) {
          count += 1;
          return {
            ...p,
            status: 'skipped' as const,
            lastError: 'Stale auto-draft (>14 days unreviewed)',
            error: 'Stale auto-draft (>14 days unreviewed)',
            updatedAt: new Date().toISOString(),
          };
        }
        return p;
      });
      return count;
    }

    await connectDB();
    const res = await LinkedinPostModel.updateMany(
      { status: 'auto_draft', createdAt: { $lt: cutoffDate } },
      {
        $set: {
          status: 'skipped',
          lastError: 'Stale auto-draft (>14 days unreviewed)',
          error: 'Stale auto-draft (>14 days unreviewed)',
        },
      },
    );
    return res.modifiedCount ?? 0;
  },

  async findLastPostedPost(): Promise<LinkedinPostRecord | null> {
    if (!isDatabaseConfigured()) {
      const posted = memoryPosts
        .filter((p) => p.status === 'posted')
        .sort(
          (a, b) =>
            Date.parse(b.publishedAt ?? b.postedAt ?? b.updatedAt) -
            Date.parse(a.publishedAt ?? a.postedAt ?? a.updatedAt),
        );
      return posted[0] ? structuredClone(posted[0]) : null;
    }

    await connectDB();
    const doc = await LinkedinPostModel.findOne({ status: 'posted' })
      .sort({ publishedAt: -1, postedAt: -1 })
      .lean<LinkedinPostDocument | null>();
    return doc ? mapPostDoc(doc) : null;
  },

  async listArticles(): Promise<ArticleRecord[]> {
    if (!isDatabaseConfigured()) {
      return [...memoryArticles].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    }

    await connectDB();
    const docs = await ArticleModel.find({})
      .sort({ publishedAt: -1, updatedAt: -1 })
      .limit(100)
      .lean<ArticleDocument[]>();

    if (docs.length === 0) {
      const seeded = await ArticleModel.insertMany(
        (sampleArticlesJson as ArticleRecord[]).map((item) => ({
          title: item.title,
          slug: item.slug,
          excerpt: item.excerpt,
          content: item.content,
          tags: item.tags,
          coverImage: item.coverImage,
          status: item.status,
          publishedAt: item.publishedAt ? new Date(item.publishedAt) : null,
        })),
      );
      return seeded.map(mapArticleDoc);
    }

    return docs.map(mapArticleDoc);
  },

  async findArticleById(id: string): Promise<ArticleRecord | null> {
    if (!isDatabaseConfigured()) {
      return memoryArticles.find((a) => a.id === id) ?? null;
    }
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await ArticleModel.findById(id).lean<ArticleDocument | null>();
    return doc ? mapArticleDoc(doc) : null;
  },

  async createArticle(input: ArticleCreateInput): Promise<ArticleRecord> {
    const slug = slugifyTitle(input.title);
    const now = new Date();

    if (!isDatabaseConfigured()) {
      const created: ArticleRecord = {
        id: `art-${crypto.randomUUID().slice(0, 8)}`,
        title: input.title,
        slug,
        excerpt: input.excerpt,
        content: input.content,
        tags: input.tags,
        coverImage: input.coverImage,
        status: input.status,
        publishedAt: input.status === 'published' ? now.toISOString() : null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      memoryArticles = [created, ...memoryArticles];
      return created;
    }

    await connectDB();
    const doc = await ArticleModel.create({
      ...input,
      slug,
      publishedAt: input.status === 'published' ? now : null,
    });
    return mapArticleDoc(doc);
  },

  async updateArticle(id: string, patch: ArticleUpdateInput): Promise<ArticleRecord | null> {
    if (!isDatabaseConfigured()) {
      const idx = memoryArticles.findIndex((a) => a.id === id);
      if (idx === -1) return null;
      const current = memoryArticles[idx];
      const nextStatus = patch.status ?? current.status;
      const updated: ArticleRecord = {
        ...current,
        ...patch,
        publishedAt:
          nextStatus === 'published'
            ? current.publishedAt ?? new Date().toISOString()
            : patch.status === 'draft'
              ? null
              : current.publishedAt,
        updatedAt: new Date().toISOString(),
      };
      memoryArticles[idx] = updated;
      return updated;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const existing = await ArticleModel.findById(id).lean<ArticleDocument | null>();
    if (!existing) return null;

    const updateFields: Record<string, unknown> = { ...patch };
    if (patch.status === 'published' && !existing.publishedAt) {
      updateFields.publishedAt = new Date();
    } else if (patch.status === 'draft') {
      updateFields.publishedAt = null;
    }

    const updated = await ArticleModel.findByIdAndUpdate(
      id,
      { $set: updateFields },
      { new: true },
    ).lean<ArticleDocument | null>();

    return updated ? mapArticleDoc(updated) : null;
  },
};
