import crypto from 'node:crypto';
import type { Model } from 'mongoose';
import { AI_TASKS, DEFAULT_AI_ROUTING, type AiTaskType } from '@/constants/ai';
import { DEFAULT_SECTION_ORDER, DEFAULT_SECTION_VISIBILITY } from '@/constants/sections';
import {
  DEFAULT_AI_SYSTEM_PROMPTS,
  DEFAULT_AI_TASK_CONFIGS,
  type BackupCollectionKey,
} from '@/constants/system';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import {
  AboutModel,
  AchievementItemModel,
  AiUsageModel,
  ArticleModel,
  BackupRecordModel,
  BeyondItemModel,
  CertificationItemModel,
  DEFAULT_BACKUP_SCHEDULE,
  DEFAULT_CRON_SWITCHES,
  DEFAULT_SEO_JSON_LD,
  DEFAULT_SEO_PAGES,
  DEFAULT_SEO_ROBOTS,
  DEFAULT_SEO_SETTINGS,
  DEFAULT_SOCIALS,
  EducationItemModel,
  ExperienceItemModel,
  JourneyItemModel,
  LearningTopicModel,
  MediaAssetModel,
  ProfileModel,
  ProjectModel,
  PromptTemplateModel,
  QueryModel,
  ResumeVersionModel,
  SettingsModel,
  SkillCategoryModel,
  TargetModel,
  TestimonialItemModel,
  TrackModel,
  type BackupRecordDocument,
  type MediaAssetDocument,
  type PromptTemplateDocument,
  type SettingsDocument,
  type TrackDocument,
} from '@/models';
import type {
  BackupSnapshotRecordDto,
  MediaAssetReference,
  PromptTemplateDto,
} from '@/types/system';

type PlainSettingsState = Omit<SettingsDocument, '_id' | 'createdAt' | 'updatedAt'> & {
  createdAt: Date;
  updatedAt: Date;
};

let inMemorySettings: PlainSettingsState = {
  singletonKey: 'global',
  siteName: 'Abhishek Garg',
  tagline: 'Senior AI & Full Stack Engineer · MERN, Next.js, TypeScript, Node.js & LLM Systems',
  contactEmail: 'abhishekgarg959@gmail.com',
  availability: 'Open to Staff / Senior AI & Full Stack roles and select advisory engagements',
  socials: DEFAULT_SOCIALS.map((s) => ({ ...s })),
  sectionOrder: [...DEFAULT_SECTION_ORDER],
  sectionVisibility: { ...DEFAULT_SECTION_VISIBILITY },
  seo: {
    ...DEFAULT_SEO_SETTINGS,
    canonicalBase: '',
    twitterCard: 'summary_large_image',
    twitterHandle: '',
  },
  seoPages: DEFAULT_SEO_PAGES.map((p) => ({ ...p })),
  seoJsonLd: { ...DEFAULT_SEO_JSON_LD },
  seoRobots: { ...DEFAULT_SEO_ROBOTS },
  themeDefault: 'dark',
  maintenanceMode: false,
  maintenanceMessage:
    'Scheduled portfolio upgrade in progress. Fresh case studies and architecture notes will be back online shortly.',
  twoFactorEnabled: false,
  twoFactorSecretEncrypted: undefined,
  sessionDurationDays: 7,
  sessionVersion: 1,
  cronSwitches: { ...DEFAULT_CRON_SWITCHES },
  backupSchedule: { ...DEFAULT_BACKUP_SCHEDULE },
  aiRouting: { ...DEFAULT_AI_ROUTING },
  aiTaskConfigs: { ...DEFAULT_AI_TASK_CONFIGS },
  aiCooldownMinutes: 5,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const inMemoryPrompts = new Map<AiTaskType, PromptTemplateDto>(
  AI_TASKS.map((task) => [
    task,
    {
      task,
      systemPrompt: DEFAULT_AI_SYSTEM_PROMPTS[task],
      currentVersion: 1,
      updatedAt: new Date().toISOString(),
      versions: [
        {
          version: 1,
          systemPrompt: DEFAULT_AI_SYSTEM_PROMPTS[task],
          note: 'Initial production baseline prompt',
          updatedBy: 'system',
          createdAt: new Date().toISOString(),
        },
      ],
    },
  ]),
);

const inMemoryMediaAssets: Array<
  Omit<MediaAssetDocument, '_id' | 'createdAt' | 'updatedAt'> & {
    id: string;
    createdAt: string;
    updatedAt: string;
  }
> = [
  {
    id: 'media-seed-1',
    publicId: 'portfolio/seo/og-banner-default',
    url: 'https://picsum.photos/seed/abhishek-og/1200/630',
    displayName: 'Portfolio OG Banner',
    folder: 'seo',
    resourceType: 'image',
    format: 'webp',
    bytes: 148200,
    width: 1200,
    height: 630,
    tags: ['og', 'brand', 'featured'],
    alt: 'Abhishek Garg Senior AI & Full Stack Engineer banner',
    createdAt: new Date(Date.now() - 86_400_000 * 6).toISOString(),
    updatedAt: new Date(Date.now() - 86_400_000 * 6).toISOString(),
  },
  {
    id: 'media-seed-2',
    publicId: 'portfolio/projects/llm-router-arch',
    url: 'https://picsum.photos/seed/llm-router/1280/720',
    displayName: 'Multi-Provider LLM Router Diagram',
    folder: 'projects',
    resourceType: 'image',
    format: 'png',
    bytes: 216400,
    width: 1280,
    height: 720,
    tags: ['architecture', 'ai', 'case-study'],
    alt: 'Multi-provider LLM routing diagram with Redis key pool',
    createdAt: new Date(Date.now() - 86_400_000 * 3).toISOString(),
    updatedAt: new Date(Date.now() - 86_400_000 * 3).toISOString(),
  },
  {
    id: 'media-seed-3',
    publicId: 'portfolio/profile/headshot-studio',
    url: 'https://picsum.photos/seed/abhishek-avatar/800/800',
    displayName: 'Studio Portrait',
    folder: 'profile',
    resourceType: 'image',
    format: 'jpg',
    bytes: 94100,
    width: 800,
    height: 800,
    tags: ['profile', 'avatar'],
    alt: 'Abhishek Garg portrait photo',
    createdAt: new Date(Date.now() - 86_400_000 * 12).toISOString(),
    updatedAt: new Date(Date.now() - 86_400_000 * 12).toISOString(),
  },
];

const inMemoryBackupHistory: BackupSnapshotRecordDto[] = [
  {
    id: 'backup-seed-1',
    schemaVersion: '1.0.0',
    trigger: 'cron',
    collections: ['settings', 'profile', 'projects', 'articles', 'skills', 'experience'],
    totalDocuments: 28,
    bytes: 46200,
    cloudinaryUrl: null,
    cloudinaryPublicId: null,
    createdBy: 'cron:backup-weekly',
    createdAt: new Date(Date.now() - 86_400_000 * 4).toISOString(),
  },
];

function buildSeedTracks(): Array<Omit<TrackDocument, '_id'> & { id: string }> {
  const rows: Array<Omit<TrackDocument, '_id'> & { id: string }> = [];
  const paths = ['/', '/projects', '/articles', '/projects/llm-router', '/contact'];
  const referrers: Array<string | null> = [
    'linkedin.com',
    'github.com',
    'google.com',
    null,
    'x.com',
  ];
  const countries = ['IN', 'US', 'GB', 'DE', 'SG', 'CA'];
  const devices: Array<'desktop' | 'mobile' | 'tablet'> = ['desktop', 'desktop', 'mobile', 'tablet'];
  const events: Array<'page_view' | 'resume_download' | 'project_open' | 'contact_submit'> = [
    'page_view',
    'page_view',
    'page_view',
    'project_open',
    'resume_download',
    'contact_submit',
  ];

  for (let i = 0; i < 42; i += 1) {
    const daysAgo = Math.floor((i * 28) / 42);
    rows.push({
      id: `track-seed-${i + 1}`,
      eventType: events[i % events.length],
      path: paths[i % paths.length],
      referrerHost: referrers[i % referrers.length],
      country: countries[i % countries.length],
      deviceType: devices[i % devices.length],
      ipHash: `hash_${(i % 19) + 1000}`,
      meta: {},
      createdAt: new Date(Date.now() - daysAgo * 86_400_000 - (i % 8) * 3600_000),
    });
  }
  return rows;
}

const inMemoryTracks = buildSeedTracks();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const COLLECTION_MODEL_MAP: Record<BackupCollectionKey, Model<any>> = {
  settings: SettingsModel,
  profile: ProfileModel,
  about: AboutModel,
  experience: ExperienceItemModel,
  education: EducationItemModel,
  skills: SkillCategoryModel,
  projects: ProjectModel,
  articles: ArticleModel,
  certifications: CertificationItemModel,
  achievements: AchievementItemModel,
  testimonials: TestimonialItemModel,
  journey: JourneyItemModel,
  beyond: BeyondItemModel,
  queries: QueryModel,
  targets: TargetModel,
  learningTopics: LearningTopicModel,
  resumeVersions: ResumeVersionModel,
  promptTemplates: PromptTemplateModel,
};

export const systemRepository = {
  getBackupModel(collection: BackupCollectionKey) {
    return COLLECTION_MODEL_MAP[collection];
  },

  async getSettings(): Promise<PlainSettingsState> {
    if (!isDatabaseConfigured()) {
      return { ...inMemorySettings };
    }
    await connectDB();
    let doc = await SettingsModel.findOne({ singletonKey: 'global' }).lean<SettingsDocument>();
    if (!doc) {
      const created = await SettingsModel.create({ singletonKey: 'global' });
      doc = created.toObject() as SettingsDocument;
    }
    return {
      ...inMemorySettings,
      ...doc,
      seo: {
        ...DEFAULT_SEO_SETTINGS,
        ...(doc.seo ?? {}),
      },
      seoPages:
        Array.isArray(doc.seoPages) && doc.seoPages.length > 0
          ? doc.seoPages
          : DEFAULT_SEO_PAGES.map((p) => ({ ...p })),
      seoJsonLd: {
        ...DEFAULT_SEO_JSON_LD,
        ...(doc.seoJsonLd ?? {}),
      },
      seoRobots: {
        ...DEFAULT_SEO_ROBOTS,
        ...(doc.seoRobots ?? {}),
      },
      cronSwitches: {
        ...DEFAULT_CRON_SWITCHES,
        ...(doc.cronSwitches ?? {}),
      },
      backupSchedule: {
        ...DEFAULT_BACKUP_SCHEDULE,
        ...(doc.backupSchedule ?? {}),
      },
      aiTaskConfigs: {
        ...DEFAULT_AI_TASK_CONFIGS,
        ...(doc.aiTaskConfigs ?? {}),
      },
      sectionOrder:
        Array.isArray(doc.sectionOrder) && doc.sectionOrder.length > 0
          ? doc.sectionOrder
          : [...DEFAULT_SECTION_ORDER],
      sectionVisibility: {
        ...DEFAULT_SECTION_VISIBILITY,
        ...(doc.sectionVisibility ?? {}),
      },
    };
  },

  async updateSettings(patch: Partial<SettingsDocument>): Promise<PlainSettingsState> {
    if (!isDatabaseConfigured()) {
      inMemorySettings = {
        ...inMemorySettings,
        ...patch,
        updatedAt: new Date(),
      };
      return { ...inMemorySettings };
    }
    await connectDB();
    await SettingsModel.findOneAndUpdate(
      { singletonKey: 'global' },
      { $set: patch },
      { new: true, upsert: true },
    );
    return this.getSettings();
  },

  async listPromptTemplates(): Promise<PromptTemplateDto[]> {
    if (!isDatabaseConfigured()) {
      return AI_TASKS.map((t) => inMemoryPrompts.get(t)!);
    }

    await connectDB();
    const docs = await PromptTemplateModel.find().lean<PromptTemplateDocument[]>();
    const map = new Map(docs.map((d) => [d.task, d]));

    return AI_TASKS.map((task) => {
      const existing = map.get(task);
      if (existing) {
        return {
          task,
          systemPrompt: existing.systemPrompt,
          currentVersion: existing.currentVersion,
          updatedAt:
            existing.updatedAt instanceof Date
              ? existing.updatedAt.toISOString()
              : String(existing.updatedAt),
          versions: (existing.versions ?? []).map((v) => ({
            version: v.version,
            systemPrompt: v.systemPrompt,
            note: v.note,
            updatedBy: v.updatedBy,
            createdAt: v.createdAt instanceof Date ? v.createdAt.toISOString() : String(v.createdAt),
          })),
        };
      }
      return {
        task,
        systemPrompt: DEFAULT_AI_SYSTEM_PROMPTS[task],
        currentVersion: 1,
        updatedAt: new Date().toISOString(),
        versions: [
          {
            version: 1,
            systemPrompt: DEFAULT_AI_SYSTEM_PROMPTS[task],
            note: 'Default baseline prompt',
            updatedBy: 'system',
            createdAt: new Date().toISOString(),
          },
        ],
      };
    });
  },

  async savePromptTemplate(input: {
    task: AiTaskType;
    systemPrompt: string;
    note: string;
    updatedBy: string;
  }): Promise<PromptTemplateDto> {
    if (!isDatabaseConfigured()) {
      const current = inMemoryPrompts.get(input.task)!;
      const nextVersion = current.currentVersion + 1;
      const nowIso = new Date().toISOString();
      const updated: PromptTemplateDto = {
        task: input.task,
        systemPrompt: input.systemPrompt,
        currentVersion: nextVersion,
        updatedAt: nowIso,
        versions: [
          {
            version: nextVersion,
            systemPrompt: input.systemPrompt,
            note: input.note,
            updatedBy: input.updatedBy,
            createdAt: nowIso,
          },
          ...current.versions,
        ].slice(0, 20),
      };
      inMemoryPrompts.set(input.task, updated);
      return updated;
    }

    await connectDB();
    const existing = await PromptTemplateModel.findOne({ task: input.task });
    if (!existing) {
      const created = await PromptTemplateModel.create({
        task: input.task,
        systemPrompt: input.systemPrompt,
        currentVersion: 1,
        versions: [
          {
            version: 1,
            systemPrompt: input.systemPrompt,
            note: input.note,
            updatedBy: input.updatedBy,
            createdAt: new Date(),
          },
        ],
      });
      return {
        task: created.task,
        systemPrompt: created.systemPrompt,
        currentVersion: created.currentVersion,
        updatedAt: created.updatedAt.toISOString(),
        versions: created.versions.map((v) => ({
          version: v.version,
          systemPrompt: v.systemPrompt,
          note: v.note,
          updatedBy: v.updatedBy,
          createdAt: v.createdAt.toISOString(),
        })),
      };
    }

    const nextVersion = (existing.currentVersion ?? 1) + 1;
    existing.systemPrompt = input.systemPrompt;
    existing.currentVersion = nextVersion;
    existing.versions.unshift({
      version: nextVersion,
      systemPrompt: input.systemPrompt,
      note: input.note,
      updatedBy: input.updatedBy,
      createdAt: new Date(),
    });
    if (existing.versions.length > 25) {
      existing.versions = existing.versions.slice(0, 25);
    }
    await existing.save();

    return {
      task: existing.task,
      systemPrompt: existing.systemPrompt,
      currentVersion: existing.currentVersion,
      updatedAt: existing.updatedAt.toISOString(),
      versions: existing.versions.map((v) => ({
        version: v.version,
        systemPrompt: v.systemPrompt,
        note: v.note,
        updatedBy: v.updatedBy,
        createdAt: v.createdAt instanceof Date ? v.createdAt.toISOString() : String(v.createdAt),
      })),
    };
  },

  async listAiUsageLogs(filters: {
    provider?: string;
    task?: string;
    status?: string;
    limit?: number;
  }) {
    const limit = Math.min(200, Math.max(10, filters.limit ?? 80));
    if (!isDatabaseConfigured()) {
      return [];
    }
    await connectDB();
    const query: Record<string, unknown> = {};
    if (filters.provider && filters.provider !== 'all') query.provider = filters.provider;
    if (filters.task && filters.task !== 'all') query.task = filters.task;
    if (filters.status === 'success') query.success = true;
    if (filters.status === 'failed') query.success = false;

    return AiUsageModel.find(query).sort({ createdAt: -1 }).limit(limit).lean();
  },

  async getAiTodayKeyStats() {
    if (!isDatabaseConfigured()) {
      return [] as Array<{
        provider: string;
        maskedKeyId: string;
        callsToday: number;
        successCalls: number;
        avgLatencyMs: number;
      }>;
    }
    await connectDB();
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

    return AiUsageModel.aggregate([
      { $match: { createdAt: { $gte: startOfDay } } },
      {
        $group: {
          _id: { provider: '$provider', maskedKeyId: '$maskedKeyId' },
          callsToday: { $sum: 1 },
          successCalls: { $sum: { $cond: ['$success', 1, 0] } },
          avgLatencyMs: { $avg: '$latencyMs' },
        },
      },
      {
        $project: {
          _id: 0,
          provider: '$_id.provider',
          maskedKeyId: '$_id.maskedKeyId',
          callsToday: 1,
          successCalls: 1,
          avgLatencyMs: { $round: ['$avgLatencyMs', 0] },
        },
      },
    ]);
  },

  async getAiDailyChart(days = 14) {
    if (!isDatabaseConfigured()) {
      return [] as Array<{
        date: string;
        calls: number;
        successRate: number;
        avgLatencyMs: number;
        tokens: number;
      }>;
    }
    await connectDB();
    const since = new Date(Date.now() - days * 86_400_000);
    const rows = await AiUsageModel.aggregate([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          calls: { $sum: 1 },
          successCalls: { $sum: { $cond: ['$success', 1, 0] } },
          avgLatencyMs: { $avg: '$latencyMs' },
          tokens: { $sum: { $ifNull: ['$tokens', 0] } },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    return rows.map((r) => ({
      date: String(r._id),
      calls: Number(r.calls ?? 0),
      successRate: r.calls > 0 ? Math.round((Number(r.successCalls) / Number(r.calls)) * 100) : 100,
      avgLatencyMs: Math.round(Number(r.avgLatencyMs ?? 0)),
      tokens: Number(r.tokens ?? 0),
    }));
  },

  // Media assets
  async listMediaAssets(filters: {
    folder?: string;
    tag?: string;
    resourceType?: string;
    q?: string;
  }) {
    if (!isDatabaseConfigured()) {
      return inMemoryMediaAssets.filter((item) => {
        if (filters.folder && filters.folder !== 'all' && item.folder !== filters.folder) {
          return false;
        }
        if (
          filters.resourceType &&
          filters.resourceType !== 'all' &&
          item.resourceType !== filters.resourceType
        ) {
          return false;
        }
        if (filters.tag && !item.tags.includes(filters.tag)) return false;
        if (filters.q) {
          const needle = filters.q.toLowerCase();
          const hay = `${item.displayName} ${item.publicId} ${item.folder} ${item.tags.join(' ')} ${item.alt}`.toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      });
    }

    await connectDB();
    const query: Record<string, unknown> = {};
    if (filters.folder && filters.folder !== 'all') query.folder = filters.folder;
    if (filters.resourceType && filters.resourceType !== 'all') {
      query.resourceType = filters.resourceType;
    }
    if (filters.tag) query.tags = filters.tag;
    if (filters.q) {
      const escaped = filters.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      query.$or = [
        { displayName: regex },
        { publicId: regex },
        { alt: regex },
        { tags: regex },
      ];
    }

    const docs = await MediaAssetModel.find(query)
      .sort({ createdAt: -1 })
      .limit(200)
      .lean<MediaAssetDocument[]>();

    return docs.map((d) => ({
      id: String(d._id),
      publicId: d.publicId,
      url: d.url,
      displayName: d.displayName,
      folder: d.folder,
      resourceType: d.resourceType,
      format: d.format,
      bytes: d.bytes,
      width: d.width,
      height: d.height,
      tags: d.tags ?? [],
      alt: d.alt ?? '',
      createdAt: d.createdAt instanceof Date ? d.createdAt.toISOString() : String(d.createdAt),
      updatedAt: d.updatedAt instanceof Date ? d.updatedAt.toISOString() : String(d.updatedAt),
    }));
  },

  async findMediaAssetById(id: string) {
    if (!isDatabaseConfigured()) {
      return inMemoryMediaAssets.find((item) => item.id === id) ?? null;
    }
    await connectDB();
    const d = await MediaAssetModel.findById(id).lean<MediaAssetDocument>();
    if (!d) return null;
    return {
      id: String(d._id),
      publicId: d.publicId,
      url: d.url,
      displayName: d.displayName,
      folder: d.folder,
      resourceType: d.resourceType,
      format: d.format,
      bytes: d.bytes,
      width: d.width,
      height: d.height,
      tags: d.tags ?? [],
      alt: d.alt ?? '',
      createdAt: d.createdAt instanceof Date ? d.createdAt.toISOString() : String(d.createdAt),
      updatedAt: d.updatedAt instanceof Date ? d.updatedAt.toISOString() : String(d.updatedAt),
    };
  },

  async createMediaAsset(input: {
    publicId: string;
    url: string;
    displayName: string;
    folder: string;
    resourceType: 'image' | 'video' | 'raw';
    format: string;
    bytes: number;
    width?: number;
    height?: number;
    tags: string[];
    alt?: string;
  }) {
    if (!isDatabaseConfigured()) {
      const now = new Date().toISOString();
      const record = {
        id: `media-${crypto.randomBytes(6).toString('hex')}`,
        ...input,
        alt: input.alt ?? '',
        createdAt: now,
        updatedAt: now,
      };
      inMemoryMediaAssets.unshift(record);
      return record;
    }
    await connectDB();
    const doc = await MediaAssetModel.create({
      ...input,
      alt: input.alt ?? '',
    });
    return {
      id: String(doc._id),
      publicId: doc.publicId,
      url: doc.url,
      displayName: doc.displayName,
      folder: doc.folder,
      resourceType: doc.resourceType,
      format: doc.format,
      bytes: doc.bytes,
      width: doc.width,
      height: doc.height,
      tags: doc.tags ?? [],
      alt: doc.alt ?? '',
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    };
  },

  async updateMediaAsset(
    id: string,
    patch: Partial<{
      displayName: string;
      folder: string;
      tags: string[];
      alt: string;
      url: string;
      bytes: number;
      width?: number;
      height?: number;
      format: string;
    }>,
  ) {
    if (!isDatabaseConfigured()) {
      const idx = inMemoryMediaAssets.findIndex((item) => item.id === id);
      if (idx === -1) return null;
      inMemoryMediaAssets[idx] = {
        ...inMemoryMediaAssets[idx],
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      return inMemoryMediaAssets[idx];
    }
    await connectDB();
    const doc = await MediaAssetModel.findByIdAndUpdate(
      id,
      { $set: patch },
      { new: true },
    ).lean<MediaAssetDocument>();
    if (!doc) return null;
    return {
      id: String(doc._id),
      publicId: doc.publicId,
      url: doc.url,
      displayName: doc.displayName,
      folder: doc.folder,
      resourceType: doc.resourceType,
      format: doc.format,
      bytes: doc.bytes,
      width: doc.width,
      height: doc.height,
      tags: doc.tags ?? [],
      alt: doc.alt ?? '',
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
      updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt),
    };
  },

  async deleteMediaAsset(id: string): Promise<boolean> {
    if (!isDatabaseConfigured()) {
      const idx = inMemoryMediaAssets.findIndex((item) => item.id === id);
      if (idx === -1) return false;
      inMemoryMediaAssets.splice(idx, 1);
      return true;
    }
    await connectDB();
    const res = await MediaAssetModel.findByIdAndDelete(id);
    return Boolean(res);
  },

  /**
   * Scans all portfolio collections for references to a media URL or publicId so in-use assets cannot be deleted.
   */
  async findMediaReferences(url: string, publicId: string): Promise<MediaAssetReference[]> {
    const refs: MediaAssetReference[] = [];
    const matchesNeedle = (val: unknown): boolean => {
      if (typeof val !== 'string' || !val) return false;
      return val === url || val.includes(publicId);
    };

    if (!isDatabaseConfigured()) {
      if (matchesNeedle(inMemorySettings.seo.ogImage)) {
        refs.push({
          collection: 'Settings',
          recordId: 'global',
          label: 'Global SEO OpenGraph Image',
          field: 'seo.ogImage',
        });
      }
      for (const page of inMemorySettings.seoPages ?? []) {
        if (matchesNeedle(page.ogImage)) {
          refs.push({
            collection: 'Settings',
            recordId: page.pageKey,
            label: `SEO Page (${page.pageKey})`,
            field: 'seoPages.ogImage',
          });
        }
      }
      if (publicId === 'portfolio/seo/og-banner-default') {
        refs.push({
          collection: 'Settings',
          recordId: 'global',
          label: 'Global SEO OpenGraph Image',
          field: 'seo.ogImage',
        });
      }
      return refs;
    }

    await connectDB();
    const escapedUrl = url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedPid = publicId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`${escapedUrl}|${escapedPid}`, 'i');

    const [profiles, projects, articles, certs, testimonials, settings] = await Promise.all([
      ProfileModel.find({ $or: [{ avatarUrl: pattern }, { coverImageUrl: pattern }] })
        .select('fullName avatarUrl coverImageUrl')
        .lean(),
      ProjectModel.find({ $or: [{ coverImage: pattern }, { gallery: pattern }] })
        .select('title coverImage gallery')
        .lean(),
      ArticleModel.find({ coverImage: pattern }).select('title coverImage').lean(),
      CertificationItemModel.find({ badgeUrl: pattern }).select('name badgeUrl').lean(),
      TestimonialItemModel.find({ avatarUrl: pattern }).select('authorName avatarUrl').lean(),
      SettingsModel.findOne({ singletonKey: 'global' }).lean<SettingsDocument>(),
    ]);

    for (const p of profiles) {
      refs.push({
        collection: 'Profile',
        recordId: String(p._id),
        label: String((p as { fullName?: string }).fullName ?? 'Admin Profile'),
        field: 'avatarUrl',
      });
    }
    for (const p of projects) {
      refs.push({
        collection: 'Projects',
        recordId: String(p._id),
        label: String((p as { title?: string }).title ?? 'Project'),
        field: 'coverImage / gallery',
      });
    }
    for (const a of articles) {
      refs.push({
        collection: 'Articles',
        recordId: String(a._id),
        label: String((a as { title?: string }).title ?? 'Article'),
        field: 'coverImage',
      });
    }
    for (const c of certs) {
      refs.push({
        collection: 'Certifications',
        recordId: String(c._id),
        label: String((c as { name?: string }).name ?? 'Certification'),
        field: 'badgeUrl',
      });
    }
    for (const t of testimonials) {
      refs.push({
        collection: 'Testimonials',
        recordId: String(t._id),
        label: String((t as { authorName?: string }).authorName ?? 'Testimonial'),
        field: 'avatarUrl',
      });
    }
    if (settings) {
      if (matchesNeedle(settings.seo?.ogImage)) {
        refs.push({
          collection: 'Settings',
          recordId: 'global',
          label: 'Global SEO OpenGraph Image',
          field: 'seo.ogImage',
        });
      }
      for (const page of settings.seoPages ?? []) {
        if (matchesNeedle(page.ogImage)) {
          refs.push({
            collection: 'Settings',
            recordId: page.pageKey,
            label: `SEO Page (${page.pageKey})`,
            field: 'seoPages.ogImage',
          });
        }
      }
    }

    return refs;
  },

  // Tracks for Analytics
  async listTracksInRange(from: Date, to: Date, eventType?: string) {
    if (!isDatabaseConfigured()) {
      return inMemoryTracks.filter((row) => {
        if (row.createdAt < from || row.createdAt > to) return false;
        if (eventType && eventType !== 'all' && row.eventType !== eventType) return false;
        return true;
      });
    }
    await connectDB();
    const filter: Record<string, unknown> = {
      createdAt: { $gte: from, $lte: to },
    };
    if (eventType && eventType !== 'all') {
      filter.eventType = eventType;
    }
    const docs = await TrackModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(10_000)
      .lean<TrackDocument[]>();

    return docs.map((d) => ({
      id: String(d._id),
      eventType: d.eventType,
      path: d.path,
      referrerHost: d.referrerHost,
      country: d.country || 'Unknown',
      deviceType: d.deviceType,
      ipHash: d.ipHash,
      meta: d.meta ?? {},
      createdAt: d.createdAt instanceof Date ? d.createdAt : new Date(d.createdAt),
    }));
  },

  async purgeAllTracks(): Promise<number> {
    if (!isDatabaseConfigured()) {
      const count = inMemoryTracks.length;
      inMemoryTracks.splice(0, inMemoryTracks.length);
      return count;
    }
    await connectDB();
    const res = await TrackModel.deleteMany({});
    return res.deletedCount ?? 0;
  },

  // Backup history
  async listBackupHistory(): Promise<BackupSnapshotRecordDto[]> {
    if (!isDatabaseConfigured()) {
      return [...inMemoryBackupHistory];
    }
    await connectDB();
    const docs = await BackupRecordModel.find()
      .sort({ createdAt: -1 })
      .limit(30)
      .lean<BackupRecordDocument[]>();
    return docs.map((d) => ({
      id: String(d._id),
      schemaVersion: d.schemaVersion,
      trigger: d.trigger,
      collections: d.collections,
      totalDocuments: d.totalDocuments,
      bytes: d.bytes,
      cloudinaryUrl: d.cloudinaryUrl,
      cloudinaryPublicId: d.cloudinaryPublicId,
      createdBy: d.createdBy,
      createdAt: d.createdAt instanceof Date ? d.createdAt.toISOString() : String(d.createdAt),
    }));
  },

  async recordBackupSnapshot(
    input: Omit<BackupSnapshotRecordDto, 'id' | 'createdAt'>,
  ): Promise<BackupSnapshotRecordDto> {
    if (!isDatabaseConfigured()) {
      const rec: BackupSnapshotRecordDto = {
        id: `backup-${crypto.randomBytes(6).toString('hex')}`,
        ...input,
        createdAt: new Date().toISOString(),
      };
      inMemoryBackupHistory.unshift(rec);
      return rec;
    }
    await connectDB();
    const doc = await BackupRecordModel.create(input);
    return {
      id: String(doc._id),
      schemaVersion: doc.schemaVersion,
      trigger: doc.trigger,
      collections: doc.collections,
      totalDocuments: doc.totalDocuments,
      bytes: doc.bytes,
      cloudinaryUrl: doc.cloudinaryUrl,
      cloudinaryPublicId: doc.cloudinaryPublicId,
      createdBy: doc.createdBy,
      createdAt: doc.createdAt.toISOString(),
    };
  },
};
