import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  CHAT_LIVE_WINDOW_MINUTES,
  DEFAULT_CHATBOT_SETTINGS_SEED,
  type ChatAdminBulkAction,
  type ChatConversationStatus,
  type ChatFeedbackValue,
  type ChatMessageRole,
} from '@/constants/chatbot';
import sampleKnowledgeJson from '@/data/samples/chatbot-knowledge.sample.json';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { escapeRegex } from '@/lib/utils';
import {
  ChatConversationModel,
  type ChatConversationDocument,
  type ChatConversationFlagsSubdoc,
} from '@/models/chat-conversation.model';
import { ChatMessageModel, type ChatMessageDocument } from '@/models/chat-message.model';
import {
  ChatbotBlockedVisitorModel,
  type ChatbotBlockedVisitorDocument,
} from '@/models/chatbot-blocked-visitor.model';
import {
  ChatbotImprovementModel,
  type ChatbotImprovementDocument,
} from '@/models/chatbot-improvement.model';
import {
  ChatbotKnowledgeModel,
  type ChatbotKnowledgeDocument,
} from '@/models/chatbot-knowledge.model';
import {
  ChatbotSettingsModel,
  type ChatbotSettingsDocument,
} from '@/models/chatbot-settings.model';
import { SectionItemModel, type SectionItemDocument } from '@/models/section-item.model';
import type {
  AdminChatListQuery,
  AdminChatMessageDetail,
  ChatConversationDto,
  ChatConversationFlags,
  ChatMessageDto,
  ChatRichBlock,
  ChatSourceUsed,
  ChatToolCallRecord,
  ChatbotBlockedVisitorItem,
  ChatbotImprovementItem,
  ChatbotKnowledgeInput,
  ChatbotKnowledgeItem,
  ChatbotSettingsData,
} from '@/types/chatbot';

export interface StoredConversationRecord extends ChatConversationDto {
  visitorId: string;
  pageUrl: string;
  referrer: string;
  device: 'mobile' | 'tablet' | 'desktop';
  countryCode: string;
  ipHash: string;
  userAgentHash: string;
  flags: ChatConversationFlags;
  flagged: boolean;
  reviewed: boolean;
  notes: string;
  firstQuestionSnippet: string;
  summary: string | null;
  tags: string[];
  expiresAt: string;
}

export interface CreateConversationInput {
  visitorId: string;
  pageUrl: string;
  referrer: string;
  device: 'mobile' | 'tablet' | 'desktop';
  countryCode: string;
  ipHash: string;
  userAgentHash: string;
  consentAt: Date | null;
  retentionDays: number;
}

export interface CreateChatMessageInput {
  conversationId: string;
  role: ChatMessageRole;
  content: string;
  blocks?: ChatRichBlock[];
  toolCalls?: ChatToolCallRecord[];
  sourcesUsed?: ChatSourceUsed[];
  quickReplies?: string[];
  provider?: string | null;
  model?: string | null;
  tokensIn?: number | null;
  tokensOut?: number | null;
  latencyMs?: number | null;
  error?: string | null;
}

// Ephemeral in-memory fallback stores when MONGODB_URI is not configured (preview & unit tests)
let memorySettings: ChatbotSettingsData = structuredClone(DEFAULT_CHATBOT_SETTINGS_SEED);
const memoryKnowledge: ChatbotKnowledgeItem[] = (
  sampleKnowledgeJson as ChatbotKnowledgeInput[]
).map((item, idx) => ({
  id: `faq-seed-${idx + 1}`,
  question: item.question,
  answer: item.answer,
  tags: [...item.tags],
  active: item.active,
  visibility: 'public',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
}));
const memoryConversations = new Map<string, StoredConversationRecord>();
const memoryMessages = new Map<string, AdminChatMessageDetail[]>();
const memoryBlockedVisitors = new Map<string, ChatbotBlockedVisitorItem>();
const memoryImprovements = new Map<string, ChatbotImprovementItem>();

function toIso(value: Date | string | null | undefined): string {
  if (!value) return new Date().toISOString();
  return value instanceof Date ? value.toISOString() : String(value);
}

function toNullableIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapSettingsDoc(doc: ChatbotSettingsDocument | ChatbotSettingsData): ChatbotSettingsData {
  return {
    enabled: Boolean(doc.enabled),
    botName: doc.botName || DEFAULT_CHATBOT_SETTINGS_SEED.botName,
    avatar: doc.avatar ?? '',
    persona: doc.persona || DEFAULT_CHATBOT_SETTINGS_SEED.persona,
    tone: doc.tone || DEFAULT_CHATBOT_SETTINGS_SEED.tone,
    welcomeMessage: doc.welcomeMessage || DEFAULT_CHATBOT_SETTINGS_SEED.welcomeMessage,
    suggestedQuestions: Array.isArray(doc.suggestedQuestions)
      ? doc.suggestedQuestions
      : [...DEFAULT_CHATBOT_SETTINGS_SEED.suggestedQuestions],
    offTopicReply: doc.offTopicReply || DEFAULT_CHATBOT_SETTINGS_SEED.offTopicReply,
    fallbackReply: doc.fallbackReply || DEFAULT_CHATBOT_SETTINGS_SEED.fallbackReply,
    blockedTopics: Array.isArray(doc.blockedTopics)
      ? doc.blockedTopics
      : [...DEFAULT_CHATBOT_SETTINGS_SEED.blockedTopics],
    privateFields: Array.isArray(doc.privateFields)
      ? doc.privateFields
      : [...DEFAULT_CHATBOT_SETTINGS_SEED.privateFields],
    maxMessageChars:
      typeof doc.maxMessageChars === 'number'
        ? doc.maxMessageChars
        : DEFAULT_CHATBOT_SETTINGS_SEED.maxMessageChars,
    maxTurnsPerConversation:
      typeof doc.maxTurnsPerConversation === 'number'
        ? doc.maxTurnsPerConversation
        : DEFAULT_CHATBOT_SETTINGS_SEED.maxTurnsPerConversation,
    rateLimit: {
      perMinute:
        typeof doc.rateLimit?.perMinute === 'number'
          ? doc.rateLimit.perMinute
          : DEFAULT_CHATBOT_SETTINGS_SEED.rateLimit.perMinute,
      perHour:
        typeof doc.rateLimit?.perHour === 'number'
          ? doc.rateLimit.perHour
          : DEFAULT_CHATBOT_SETTINGS_SEED.rateLimit.perHour,
    },
    retentionDays:
      typeof doc.retentionDays === 'number'
        ? doc.retentionDays
        : DEFAULT_CHATBOT_SETTINGS_SEED.retentionDays,
    requireConsent: Boolean(doc.requireConsent),
    consentText: doc.consentText || DEFAULT_CHATBOT_SETTINGS_SEED.consentText,
    showOnPages:
      Array.isArray(doc.showOnPages) && doc.showOnPages.length > 0
        ? doc.showOnPages
        : [...DEFAULT_CHATBOT_SETTINGS_SEED.showOnPages],
    launcherDelaySeconds:
      typeof doc.launcherDelaySeconds === 'number'
        ? doc.launcherDelaySeconds
        : DEFAULT_CHATBOT_SETTINGS_SEED.launcherDelaySeconds,
    workingHoursNote: doc.workingHoursNote ?? DEFAULT_CHATBOT_SETTINGS_SEED.workingHoursNote,
    dailyAiBudget:
      typeof doc.dailyAiBudget === 'number'
        ? doc.dailyAiBudget
        : DEFAULT_CHATBOT_SETTINGS_SEED.dailyAiBudget,
    killSwitch: Boolean(doc.killSwitch),
    emailNotifications: {
      onQuery:
        typeof doc.emailNotifications?.onQuery === 'boolean'
          ? doc.emailNotifications.onQuery
          : DEFAULT_CHATBOT_SETTINGS_SEED.emailNotifications.onQuery,
      onFlagged:
        typeof doc.emailNotifications?.onFlagged === 'boolean'
          ? doc.emailNotifications.onFlagged
          : DEFAULT_CHATBOT_SETTINGS_SEED.emailNotifications.onFlagged,
      onBudgetWarning:
        typeof doc.emailNotifications?.onBudgetWarning === 'boolean'
          ? doc.emailNotifications.onBudgetWarning
          : DEFAULT_CHATBOT_SETTINGS_SEED.emailNotifications.onBudgetWarning,
    },
    modelRouting: {
      providers:
        Array.isArray(doc.modelRouting?.providers) && doc.modelRouting.providers.length > 0
          ? doc.modelRouting.providers
          : [...DEFAULT_CHATBOT_SETTINGS_SEED.modelRouting.providers],
      modelOverride:
        doc.modelRouting?.modelOverride ?? DEFAULT_CHATBOT_SETTINGS_SEED.modelRouting.modelOverride,
    },
  };
}

function mapConversationDoc(doc: ChatConversationDocument): StoredConversationRecord {
  const flags: ChatConversationFlagsSubdoc = doc.flags ?? {
    offTopic: false,
    injectionAttempt: false,
    unanswered: false,
    abusive: false,
  };
  return {
    id: String(doc._id),
    visitorId: doc.visitorId,
    sessionId: doc.sessionId,
    status: doc.status === 'closed' ? 'closed' : 'active',
    startedAt: toIso(doc.startedAt),
    lastMessageAt: toIso(doc.lastMessageAt),
    messageCount: typeof doc.messageCount === 'number' ? doc.messageCount : 0,
    pageUrl: doc.pageUrl || '/',
    referrer: doc.referrer || '',
    device: doc.device || 'desktop',
    countryCode: doc.countryCode || 'XX',
    ipHash: doc.ipHash,
    userAgentHash: doc.userAgentHash || '',
    consentAt: toNullableIso(doc.consentAt),
    queryId: doc.queryId ?? null,
    rating: typeof doc.rating === 'number' ? doc.rating : null,
    flags: {
      offTopic: Boolean(flags.offTopic),
      injectionAttempt: Boolean(flags.injectionAttempt),
      unanswered: Boolean(flags.unanswered),
      abusive: Boolean(flags.abusive),
    },
    flagged: Boolean(doc.flagged || flags.injectionAttempt || flags.abusive),
    reviewed: Boolean(doc.reviewed),
    notes: doc.notes ?? '',
    firstQuestionSnippet: doc.firstQuestionSnippet ?? '',
    summary: doc.summary ?? null,
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    expiresAt: toIso(doc.expiresAt),
  };
}

function mapMessageDoc(doc: ChatMessageDocument): ChatMessageDto {
  return {
    id: String(doc._id),
    conversationId: doc.conversationId,
    role: doc.role,
    content: doc.content ?? '',
    blocks: Array.isArray(doc.blocks) ? doc.blocks : [],
    toolCalls: Array.isArray(doc.toolCalls) ? doc.toolCalls : [],
    sourcesUsed: Array.isArray(doc.sourcesUsed) ? doc.sourcesUsed : [],
    quickReplies: Array.isArray(doc.quickReplies) ? doc.quickReplies : [],
    feedback: doc.feedback ?? null,
    error: doc.error ?? null,
    createdAt: toIso(doc.createdAt),
  };
}

function mapAdminMessageDoc(doc: ChatMessageDocument): AdminChatMessageDetail {
  return {
    ...mapMessageDoc(doc),
    provider: doc.provider ?? null,
    model: doc.model ?? null,
    tokensIn: typeof doc.tokensIn === 'number' ? doc.tokensIn : null,
    tokensOut: typeof doc.tokensOut === 'number' ? doc.tokensOut : null,
    latencyMs: typeof doc.latencyMs === 'number' ? doc.latencyMs : null,
  };
}

function stripAdminMessageFields(msg: AdminChatMessageDetail): ChatMessageDto {
  return {
    id: msg.id,
    conversationId: msg.conversationId,
    role: msg.role,
    content: msg.content,
    blocks: msg.blocks,
    toolCalls: msg.toolCalls,
    sourcesUsed: msg.sourcesUsed,
    quickReplies: msg.quickReplies,
    feedback: msg.feedback,
    error: msg.error,
    createdAt: msg.createdAt,
  };
}

function mapKnowledgeDoc(doc: ChatbotKnowledgeDocument): ChatbotKnowledgeItem {
  return {
    id: String(doc._id),
    question: doc.question,
    answer: doc.answer,
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    active: Boolean(doc.active),
    visibility: 'public',
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
  };
}

function mapSectionKnowledgeDoc(doc: SectionItemDocument): ChatbotKnowledgeItem | null {
  const payload = doc.payload ?? {};
  const question = typeof payload.question === 'string' ? payload.question.trim() : '';
  const answer = typeof payload.answer === 'string' ? payload.answer.trim() : '';
  if (!question || !answer) return null;
  const active = payload.active !== false;
  const tags = Array.isArray(payload.tags)
    ? payload.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    : [];
  return {
    id: `sec_${String(doc._id)}`,
    question,
    answer,
    tags,
    active,
    visibility: 'public',
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
  };
}

function mapBlockedDoc(doc: ChatbotBlockedVisitorDocument): ChatbotBlockedVisitorItem {
  return {
    id: String(doc._id),
    type: doc.type,
    value: doc.value,
    reason: doc.reason ?? '',
    blockedBy: doc.blockedBy ?? 'admin',
    createdAt: toIso(doc.createdAt),
  };
}

function mapImprovementDoc(doc: ChatbotImprovementDocument): ChatbotImprovementItem {
  return {
    id: String(doc._id),
    conversationId: doc.conversationId,
    messageId: doc.messageId,
    visitorQuestion: doc.visitorQuestion,
    wrongAnswer: doc.wrongAnswer,
    suggestedAnswer: doc.suggestedAnswer ?? '',
    notes: doc.notes ?? '',
    status: doc.status === 'resolved' ? 'resolved' : 'open',
    createdBy: doc.createdBy ?? 'admin',
    resolvedAt: toNullableIso(doc.resolvedAt),
    createdAt: toIso(doc.createdAt),
  };
}

export function toPublicConversationDto(record: StoredConversationRecord): ChatConversationDto {
  return {
    id: record.id,
    sessionId: record.sessionId,
    status: record.status,
    startedAt: record.startedAt,
    lastMessageAt: record.lastMessageAt,
    messageCount: record.messageCount,
    consentAt: record.consentAt,
    queryId: record.queryId,
    rating: record.rating,
  };
}

export const chatbotRepository = {
  async getOrCreateSettings(): Promise<ChatbotSettingsData> {
    if (!isDatabaseConfigured()) {
      return structuredClone(memorySettings);
    }

    await connectDB();
    let doc = await ChatbotSettingsModel.findOne({ singletonKey: 'chatbot' }).lean<ChatbotSettingsDocument>();
    if (!doc) {
      const created = await ChatbotSettingsModel.create({
        singletonKey: 'chatbot',
        ...DEFAULT_CHATBOT_SETTINGS_SEED,
      });
      doc = created.toObject() as ChatbotSettingsDocument;
    }
    return mapSettingsDoc(doc);
  },

  async updateSettings(patch: Partial<ChatbotSettingsData>): Promise<ChatbotSettingsData> {
    if (!isDatabaseConfigured()) {
      memorySettings = mapSettingsDoc({ ...memorySettings, ...patch });
      return structuredClone(memorySettings);
    }

    await connectDB();
    const updated = await ChatbotSettingsModel.findOneAndUpdate(
      { singletonKey: 'chatbot' },
      { $set: patch },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    ).lean<ChatbotSettingsDocument>();

    return mapSettingsDoc(updated ?? DEFAULT_CHATBOT_SETTINGS_SEED);
  },

  /**
   * Loads active public chatbot FAQ items from both the Section Engine (`chatbot-knowledge`)
   * and the legacy `ChatbotKnowledgeModel`, deduplicating by normalized question.
   * When `includeDrafts` is true (admin Playground), draft/inactive entries are included too.
   */
  async listActivePublicKnowledge(options?: { includeDrafts?: boolean }): Promise<ChatbotKnowledgeItem[]> {
    const includeDrafts = Boolean(options?.includeDrafts);
    if (!isDatabaseConfigured()) {
      return includeDrafts
        ? [...memoryKnowledge]
        : memoryKnowledge.filter((item) => item.active && item.visibility === 'public');
    }

    await connectDB();
    const sectionFilter: Record<string, unknown> = { sectionKey: 'chatbot-knowledge' };
    if (!includeDrafts) {
      sectionFilter.status = 'published';
      sectionFilter.visible = true;
    }

    const legacyFilter: Record<string, unknown> = includeDrafts
      ? {}
      : { active: true, visibility: 'public' };

    const [sectionDocs, legacyCount] = await Promise.all([
      SectionItemModel.find(sectionFilter).sort({ order: 1, createdAt: 1 }).lean<SectionItemDocument[]>(),
      ChatbotKnowledgeModel.countDocuments(),
    ]);

    if (legacyCount === 0 && sectionDocs.length === 0) {
      await ChatbotKnowledgeModel.insertMany(
        (sampleKnowledgeJson as ChatbotKnowledgeInput[]).map((item) => ({
          question: item.question,
          answer: item.answer,
          tags: item.tags,
          active: item.active,
          visibility: 'public',
        })),
      );
    }

    const legacyDocs = await ChatbotKnowledgeModel.find(legacyFilter)
      .sort({ createdAt: 1 })
      .lean<ChatbotKnowledgeDocument[]>();

    const seenQuestions = new Set<string>();
    const merged: ChatbotKnowledgeItem[] = [];

    for (const sDoc of sectionDocs) {
      const mapped = mapSectionKnowledgeDoc(sDoc);
      if (!mapped) continue;
      if (!includeDrafts && !mapped.active) continue;
      const norm = mapped.question.toLowerCase();
      if (!seenQuestions.has(norm)) {
        seenQuestions.add(norm);
        merged.push(mapped);
      }
    }

    for (const lDoc of legacyDocs) {
      const mapped = mapKnowledgeDoc(lDoc);
      const norm = mapped.question.toLowerCase();
      if (!seenQuestions.has(norm)) {
        seenQuestions.add(norm);
        merged.push(mapped);
      }
    }

    return merged;
  },

  /**
   * Saves a new FAQ knowledge entry into the Section Engine (`chatbot-knowledge`) so it
   * immediately appears in Admin → Chats → Knowledge and powers chatbot retrieval.
   */
  async createKnowledgeEntry(input: ChatbotKnowledgeInput): Promise<ChatbotKnowledgeItem> {
    const now = new Date();
    if (!isDatabaseConfigured()) {
      const created: ChatbotKnowledgeItem = {
        id: `faq_${crypto.randomBytes(6).toString('hex')}`,
        question: input.question,
        answer: input.answer,
        tags: [...input.tags],
        active: input.active,
        visibility: 'public',
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      memoryKnowledge.push(created);
      return created;
    }

    await connectDB();
    const last = await SectionItemModel.findOne({ sectionKey: 'chatbot-knowledge' })
      .sort({ order: -1 })
      .select('order')
      .lean<{ order?: number } | null>();
    const order = (last?.order ?? -1) + 1;

    const created = await SectionItemModel.create({
      sectionKey: 'chatbot-knowledge',
      payload: {
        question: input.question,
        answer: input.answer,
        tags: input.tags,
        active: input.active,
        visibility: 'public',
      },
      status: 'published',
      visible: true,
      order,
      version: 1,
      versions: [],
    });

    const mapped = mapSectionKnowledgeDoc(created.toObject() as SectionItemDocument);
    if (mapped) return mapped;

    return {
      id: `sec_${String(created._id)}`,
      question: input.question,
      answer: input.answer,
      tags: input.tags,
      active: input.active,
      visibility: 'public',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
  },

  /**
   * Uses the MongoDB text index on ChatbotKnowledge when DB is available to find top FAQ matches.
   */
  async searchKnowledgeTextIndex(query: string, limit = 6): Promise<ChatbotKnowledgeItem[]> {
    const clean = query.trim();
    if (!clean || !isDatabaseConfigured()) {
      return [];
    }

    try {
      await connectDB();
      const docs = await ChatbotKnowledgeModel.find(
        { active: true, visibility: 'public', $text: { $search: clean } },
        { score: { $meta: 'textScore' } },
      )
        .sort({ score: { $meta: 'textScore' } })
        .limit(limit)
        .lean<ChatbotKnowledgeDocument[]>();

      return docs.map(mapKnowledgeDoc);
    } catch {
      return [];
    }
  },

  async findLatestActiveConversation(visitorId: string): Promise<StoredConversationRecord | null> {
    if (!isDatabaseConfigured()) {
      const candidates = Array.from(memoryConversations.values())
        .filter((c) => c.visitorId === visitorId && c.status === 'active')
        .sort((a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt));
      return candidates[0] ?? null;
    }

    await connectDB();
    const doc = await ChatConversationModel.findOne({ visitorId, status: 'active' })
      .sort({ lastMessageAt: -1 })
      .lean<ChatConversationDocument | null>();

    return doc ? mapConversationDoc(doc) : null;
  },

  async findConversationByIdForVisitor(
    conversationId: string,
    visitorId: string,
  ): Promise<StoredConversationRecord | null> {
    if (!isDatabaseConfigured()) {
      const existing = memoryConversations.get(conversationId);
      if (!existing || existing.visitorId !== visitorId) return null;
      return existing;
    }

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return null;
    }

    await connectDB();
    const doc = await ChatConversationModel.findOne({
      _id: conversationId,
      visitorId,
    }).lean<ChatConversationDocument | null>();

    return doc ? mapConversationDoc(doc) : null;
  },

  async findConversationByIdAdmin(conversationId: string): Promise<StoredConversationRecord | null> {
    if (!isDatabaseConfigured()) {
      return memoryConversations.get(conversationId) ?? null;
    }

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return null;
    }

    await connectDB();
    const doc = await ChatConversationModel.findById(conversationId).lean<ChatConversationDocument | null>();
    return doc ? mapConversationDoc(doc) : null;
  },

  async createConversation(input: CreateConversationInput): Promise<StoredConversationRecord> {
    const now = new Date();
    const sessionId = `cs_${crypto.randomBytes(12).toString('hex')}`;
    const expiresAt = new Date(now.getTime() + input.retentionDays * 24 * 60 * 60 * 1000);

    if (!isDatabaseConfigured()) {
      const id = `conv_${crypto.randomBytes(8).toString('hex')}`;
      const record: StoredConversationRecord = {
        id,
        visitorId: input.visitorId,
        sessionId,
        status: 'active',
        startedAt: now.toISOString(),
        lastMessageAt: now.toISOString(),
        messageCount: 0,
        pageUrl: input.pageUrl,
        referrer: input.referrer,
        device: input.device,
        countryCode: input.countryCode,
        ipHash: input.ipHash,
        userAgentHash: input.userAgentHash,
        consentAt: input.consentAt ? input.consentAt.toISOString() : null,
        queryId: null,
        rating: null,
        flags: {
          offTopic: false,
          injectionAttempt: false,
          unanswered: false,
          abusive: false,
        },
        flagged: false,
        reviewed: false,
        notes: '',
        firstQuestionSnippet: '',
        summary: null,
        tags: [],
        expiresAt: expiresAt.toISOString(),
      };
      memoryConversations.set(id, record);
      memoryMessages.set(id, []);
      return record;
    }

    await connectDB();
    const created = await ChatConversationModel.create({
      visitorId: input.visitorId,
      sessionId,
      status: 'active',
      startedAt: now,
      lastMessageAt: now,
      messageCount: 0,
      pageUrl: input.pageUrl,
      referrer: input.referrer,
      device: input.device,
      countryCode: input.countryCode,
      ipHash: input.ipHash,
      userAgentHash: input.userAgentHash,
      consentAt: input.consentAt,
      flagged: false,
      reviewed: false,
      notes: '',
      firstQuestionSnippet: '',
      expiresAt,
    });

    return mapConversationDoc(created.toObject() as ChatConversationDocument);
  },

  async updateConversation(
    conversationId: string,
    patch: Partial<{
      status: ChatConversationStatus;
      lastMessageAt: Date;
      messageCountDelta: number;
      consentAt: Date;
      queryId: string | null;
      rating: number | null;
      flags: Partial<ChatConversationFlags>;
      flagged: boolean;
      reviewed: boolean;
      notes: string;
      firstQuestionSnippet: string;
      summary: string | null;
      tags: string[];
      addTags: string[];
      retentionDays: number;
    }>,
  ): Promise<StoredConversationRecord | null> {
    if (!isDatabaseConfigured()) {
      const existing = memoryConversations.get(conversationId);
      if (!existing) return null;
      if (patch.status) existing.status = patch.status;
      if (patch.lastMessageAt) existing.lastMessageAt = patch.lastMessageAt.toISOString();
      if (typeof patch.messageCountDelta === 'number') {
        existing.messageCount = Math.max(0, existing.messageCount + patch.messageCountDelta);
      }
      if (patch.consentAt) existing.consentAt = patch.consentAt.toISOString();
      if (patch.queryId !== undefined) existing.queryId = patch.queryId;
      if (patch.rating !== undefined) existing.rating = patch.rating;
      if (patch.flags) {
        existing.flags = { ...existing.flags, ...patch.flags };
      }
      if (typeof patch.flagged === 'boolean') existing.flagged = patch.flagged;
      if (typeof patch.reviewed === 'boolean') existing.reviewed = patch.reviewed;
      if (typeof patch.notes === 'string') existing.notes = patch.notes;
      if (typeof patch.firstQuestionSnippet === 'string') {
        existing.firstQuestionSnippet = patch.firstQuestionSnippet;
      }
      if (patch.summary !== undefined) existing.summary = patch.summary;
      if (Array.isArray(patch.tags)) {
        existing.tags = [...patch.tags];
      } else if (patch.addTags?.length) {
        existing.tags = Array.from(new Set([...existing.tags, ...patch.addTags]));
      }
      if (typeof patch.retentionDays === 'number') {
        existing.expiresAt = new Date(
          Date.now() + patch.retentionDays * 24 * 60 * 60 * 1000,
        ).toISOString();
      }
      memoryConversations.set(conversationId, existing);
      return existing;
    }

    if (!mongoose.Types.ObjectId.isValid(conversationId)) return null;
    await connectDB();

    const $set: Record<string, unknown> = {};
    const $inc: Record<string, number> = {};
    const $addToSet: Record<string, unknown> = {};

    if (patch.status) $set.status = patch.status;
    if (patch.lastMessageAt) $set.lastMessageAt = patch.lastMessageAt;
    if (patch.consentAt) $set.consentAt = patch.consentAt;
    if (patch.queryId !== undefined) $set.queryId = patch.queryId;
    if (patch.rating !== undefined) $set.rating = patch.rating;
    if (typeof patch.flagged === 'boolean') $set.flagged = patch.flagged;
    if (typeof patch.reviewed === 'boolean') $set.reviewed = patch.reviewed;
    if (typeof patch.notes === 'string') $set.notes = patch.notes;
    if (typeof patch.firstQuestionSnippet === 'string') {
      $set.firstQuestionSnippet = patch.firstQuestionSnippet;
    }
    if (patch.summary !== undefined) $set.summary = patch.summary;
    if (Array.isArray(patch.tags)) $set.tags = patch.tags;
    if (typeof patch.retentionDays === 'number') {
      $set.expiresAt = new Date(Date.now() + patch.retentionDays * 24 * 60 * 60 * 1000);
    }
    if (patch.flags) {
      for (const [key, val] of Object.entries(patch.flags)) {
        if (typeof val === 'boolean') {
          $set[`flags.${key}`] = val;
        }
      }
    }
    if (typeof patch.messageCountDelta === 'number' && patch.messageCountDelta !== 0) {
      $inc.messageCount = patch.messageCountDelta;
    }
    if (!Array.isArray(patch.tags) && patch.addTags?.length) {
      $addToSet.tags = { $each: patch.addTags };
    }

    const updateDoc: Record<string, unknown> = {};
    if (Object.keys($set).length > 0) updateDoc.$set = $set;
    if (Object.keys($inc).length > 0) updateDoc.$inc = $inc;
    if (Object.keys($addToSet).length > 0) updateDoc.$addToSet = $addToSet;

    const updated = await ChatConversationModel.findByIdAndUpdate(conversationId, updateDoc, {
      new: true,
    }).lean<ChatConversationDocument | null>();

    return updated ? mapConversationDoc(updated) : null;
  },

  async createMessage(input: CreateChatMessageInput): Promise<ChatMessageDto> {
    const now = new Date();
    if (!isDatabaseConfigured()) {
      const id = `msg_${crypto.randomBytes(8).toString('hex')}`;
      const detail: AdminChatMessageDetail = {
        id,
        conversationId: input.conversationId,
        role: input.role,
        content: input.content,
        blocks: input.blocks ?? [],
        toolCalls: input.toolCalls ?? [],
        sourcesUsed: input.sourcesUsed ?? [],
        quickReplies: input.quickReplies ?? [],
        feedback: null,
        error: input.error ?? null,
        provider: input.provider ?? null,
        model: input.model ?? null,
        tokensIn: input.tokensIn ?? null,
        tokensOut: input.tokensOut ?? null,
        latencyMs: input.latencyMs ?? null,
        createdAt: now.toISOString(),
      };
      const list = memoryMessages.get(input.conversationId) ?? [];
      list.push(detail);
      memoryMessages.set(input.conversationId, list);
      return stripAdminMessageFields(detail);
    }

    await connectDB();
    const created = await ChatMessageModel.create({
      conversationId: input.conversationId,
      role: input.role,
      content: input.content,
      blocks: input.blocks ?? [],
      toolCalls: input.toolCalls ?? [],
      sourcesUsed: input.sourcesUsed ?? [],
      quickReplies: input.quickReplies ?? [],
      provider: input.provider ?? null,
      model: input.model ?? null,
      tokensIn: input.tokensIn ?? null,
      tokensOut: input.tokensOut ?? null,
      latencyMs: input.latencyMs ?? null,
      error: input.error ?? null,
      createdAt: now,
    });

    return mapMessageDoc(created.toObject() as ChatMessageDocument);
  },

  async listMessages(conversationId: string, limit = 100): Promise<ChatMessageDto[]> {
    if (!isDatabaseConfigured()) {
      const list = memoryMessages.get(conversationId) ?? [];
      return list.slice(-limit).map(stripAdminMessageFields);
    }

    await connectDB();
    const docs = await ChatMessageModel.find({ conversationId })
      .sort({ createdAt: 1 })
      .limit(limit)
      .lean<ChatMessageDocument[]>();

    return docs.map(mapMessageDoc);
  },

  async listMessagesAdmin(
    conversationId: string,
    limit = 200,
  ): Promise<AdminChatMessageDetail[]> {
    if (!isDatabaseConfigured()) {
      const list = memoryMessages.get(conversationId) ?? [];
      return list.slice(-limit).map((m) => ({ ...m }));
    }

    await connectDB();
    const docs = await ChatMessageModel.find({ conversationId })
      .sort({ createdAt: 1 })
      .limit(limit)
      .lean<ChatMessageDocument[]>();

    return docs.map(mapAdminMessageDoc);
  },

  async updateMessageFeedbackForVisitor(
    messageId: string,
    visitorId: string,
    feedback: ChatFeedbackValue | null,
  ): Promise<ChatMessageDto | null> {
    if (!isDatabaseConfigured()) {
      for (const [convId, list] of memoryMessages.entries()) {
        const conv = memoryConversations.get(convId);
        if (!conv || conv.visitorId !== visitorId) continue;
        const idx = list.findIndex((m) => m.id === messageId);
        if (idx >= 0) {
          list[idx] = { ...list[idx], feedback };
          memoryMessages.set(convId, list);
          return stripAdminMessageFields(list[idx]);
        }
      }
      return null;
    }

    if (!mongoose.Types.ObjectId.isValid(messageId)) return null;
    await connectDB();

    const msg = await ChatMessageModel.findById(messageId).lean<ChatMessageDocument | null>();
    if (!msg) return null;

    const conv = await this.findConversationByIdForVisitor(msg.conversationId, visitorId);
    if (!conv) return null;

    const updated = await ChatMessageModel.findByIdAndUpdate(
      messageId,
      { $set: { feedback } },
      { new: true },
    ).lean<ChatMessageDocument | null>();

    return updated ? mapMessageDoc(updated) : null;
  },

  /**
   * Admin paginated conversation query supporting all filters, MongoDB text search across messages,
   * sorting, live count (active in last 5 min), and country/page facets.
   */
  async listConversationsAdmin(query: AdminChatListQuery): Promise<{
    records: StoredConversationRecord[];
    total: number;
    liveCount: number;
    countries: string[];
    pages: string[];
  }> {
    const liveCutoffMs = Date.now() - CHAT_LIVE_WINDOW_MINUTES * 60 * 1000;
    const skip = (query.page - 1) * query.limit;

    if (!isDatabaseConfigured()) {
      const all = Array.from(memoryConversations.values());
      const liveCount = all.filter(
        (c) => c.status === 'active' && Date.parse(c.lastMessageAt) >= liveCutoffMs,
      ).length;
      const countries = Array.from(new Set(all.map((c) => c.countryCode).filter(Boolean))).sort();
      const pages = Array.from(new Set(all.map((c) => c.pageUrl).filter(Boolean))).sort();

      const filtered = all.filter((c) => {
        if (query.status !== 'all' && c.status !== query.status) return false;
        if (query.device !== 'all' && c.device !== query.device) return false;
        if (query.country && c.countryCode.toLowerCase() !== query.country.toLowerCase()) {
          return false;
        }
        if (query.pageUrl && !c.pageUrl.toLowerCase().includes(query.pageUrl.toLowerCase())) {
          return false;
        }
        if (query.hasQuery === 'true' && !c.queryId) return false;
        if (query.hasQuery === 'false' && Boolean(c.queryId)) return false;
        if (query.unanswered === 'true' && !c.flags.unanswered) return false;
        if (query.unanswered === 'false' && c.flags.unanswered) return false;
        if (
          query.flagged === 'true' &&
          !(c.flagged || c.flags.injectionAttempt || c.flags.abusive)
        ) {
          return false;
        }
        if (
          query.flagged === 'false' &&
          (c.flagged || c.flags.injectionAttempt || c.flags.abusive)
        ) {
          return false;
        }
        if (typeof query.rating === 'number' && c.rating !== query.rating) return false;
        if (query.dateFrom && !Number.isNaN(Date.parse(query.dateFrom))) {
          if (Date.parse(c.startedAt) < Date.parse(query.dateFrom)) return false;
        }
        if (query.dateTo && !Number.isNaN(Date.parse(query.dateTo))) {
          if (Date.parse(c.startedAt) > Date.parse(query.dateTo) + 86_400_000) return false;
        }
        if (query.search && query.search.trim()) {
          const needle = query.search.trim().toLowerCase();
          const msgs = memoryMessages.get(c.id) ?? [];
          const hitMeta =
            c.visitorId.toLowerCase().includes(needle) ||
            c.firstQuestionSnippet.toLowerCase().includes(needle) ||
            (c.summary ?? '').toLowerCase().includes(needle) ||
            c.tags.some((t) => t.toLowerCase().includes(needle));
          const hitMsg = msgs.some((m) => m.content.toLowerCase().includes(needle));
          if (!hitMeta && !hitMsg) return false;
        }
        return true;
      });

      const dir = query.sortOrder === 'asc' ? 1 : -1;
      filtered.sort((a, b) => {
        if (query.sortBy === 'messageCount') return (a.messageCount - b.messageCount) * dir;
        if (query.sortBy === 'rating') return ((a.rating ?? 0) - (b.rating ?? 0)) * dir;
        if (query.sortBy === 'startedAt') {
          return (Date.parse(a.startedAt) - Date.parse(b.startedAt)) * dir;
        }
        return (Date.parse(a.lastMessageAt) - Date.parse(b.lastMessageAt)) * dir;
      });

      return {
        records: filtered.slice(skip, skip + query.limit),
        total: filtered.length,
        liveCount,
        countries,
        pages,
      };
    }

    await connectDB();
    const filter: Record<string, unknown> = {};

    if (query.status !== 'all') filter.status = query.status;
    if (query.device !== 'all') filter.device = query.device;
    if (query.country) filter.countryCode = query.country.toUpperCase();
    if (query.pageUrl) filter.pageUrl = new RegExp(escapeRegex(query.pageUrl), 'i');
    if (query.hasQuery === 'true') filter.queryId = { $ne: null };
    if (query.hasQuery === 'false') filter.queryId = null;
    if (query.unanswered === 'true') filter['flags.unanswered'] = true;
    if (query.unanswered === 'false') filter['flags.unanswered'] = false;
    if (query.flagged === 'true') {
      filter.$or = [
        { flagged: true },
        { 'flags.injectionAttempt': true },
        { 'flags.abusive': true },
      ];
    } else if (query.flagged === 'false') {
      filter.flagged = { $ne: true };
      filter['flags.injectionAttempt'] = { $ne: true };
      filter['flags.abusive'] = { $ne: true };
    }
    if (typeof query.rating === 'number') filter.rating = query.rating;

    if (query.dateFrom || query.dateTo) {
      const startedRange: Record<string, Date> = {};
      if (query.dateFrom && !Number.isNaN(Date.parse(query.dateFrom))) {
        startedRange.$gte = new Date(query.dateFrom);
      }
      if (query.dateTo && !Number.isNaN(Date.parse(query.dateTo))) {
        const end = new Date(query.dateTo);
        end.setUTCHours(23, 59, 59, 999);
        startedRange.$lte = end;
      }
      if (Object.keys(startedRange).length > 0) {
        filter.startedAt = startedRange;
      }
    }

    if (query.search && query.search.trim().length > 0) {
      const needle = query.search.trim();
      let matchedConvIds: string[] = [];
      try {
        const textMatches = await ChatMessageModel.find(
          { $text: { $search: needle } },
          { conversationId: 1 },
        )
          .limit(400)
          .lean<Array<{ conversationId: string }>>();
        matchedConvIds = Array.from(new Set(textMatches.map((m) => m.conversationId)));
      } catch {
        const regexMatches = await ChatMessageModel.find(
          { content: new RegExp(escapeRegex(needle), 'i') },
          { conversationId: 1 },
        )
          .limit(300)
          .lean<Array<{ conversationId: string }>>();
        matchedConvIds = Array.from(new Set(regexMatches.map((m) => m.conversationId)));
      }

      const validObjectIds = matchedConvIds
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
        .map((id) => new mongoose.Types.ObjectId(id));
      const regex = new RegExp(escapeRegex(needle), 'i');

      const searchClause: Record<string, unknown>[] = [
        { visitorId: regex },
        { firstQuestionSnippet: regex },
        { summary: regex },
        { tags: regex },
      ];
      if (validObjectIds.length > 0) {
        searchClause.push({ _id: { $in: validObjectIds } });
      }
      if (Array.isArray(filter.$or)) {
        filter.$and = [{ $or: filter.$or }, { $or: searchClause }];
        delete filter.$or;
      } else {
        filter.$or = searchClause;
      }
    }

    const sortDir = query.sortOrder === 'asc' ? 1 : -1;
    const sortSpec: Record<string, 1 | -1> = { [query.sortBy]: sortDir };

    const [docs, total, liveCount, countriesRaw, pagesRaw] = await Promise.all([
      ChatConversationModel.find(filter)
        .sort(sortSpec)
        .skip(skip)
        .limit(query.limit)
        .lean<ChatConversationDocument[]>(),
      ChatConversationModel.countDocuments(filter),
      ChatConversationModel.countDocuments({
        status: 'active',
        lastMessageAt: { $gte: new Date(liveCutoffMs) },
      }),
      ChatConversationModel.distinct('countryCode'),
      ChatConversationModel.distinct('pageUrl'),
    ]);

    return {
      records: docs.map(mapConversationDoc),
      total,
      liveCount,
      countries: (countriesRaw as string[]).filter(Boolean).sort(),
      pages: (pagesRaw as string[]).filter(Boolean).sort(),
    };
  },

  async deleteConversationsAdmin(
    ids: string[],
  ): Promise<{ deletedConversations: number; deletedMessages: number }> {
    if (ids.length === 0) return { deletedConversations: 0, deletedMessages: 0 };

    if (!isDatabaseConfigured()) {
      let deletedConversations = 0;
      let deletedMessages = 0;
      for (const id of ids) {
        if (memoryConversations.delete(id)) {
          deletedConversations += 1;
        }
        const msgs = memoryMessages.get(id) ?? [];
        deletedMessages += msgs.length;
        memoryMessages.delete(id);
      }
      return { deletedConversations, deletedMessages };
    }

    const validIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) return { deletedConversations: 0, deletedMessages: 0 };

    await connectDB();
    const [mRes, cRes] = await Promise.all([
      ChatMessageModel.deleteMany({ conversationId: { $in: validIds } }),
      ChatConversationModel.deleteMany({ _id: { $in: validIds } }),
    ]);

    return {
      deletedConversations: cRes.deletedCount ?? 0,
      deletedMessages: mRes.deletedCount ?? 0,
    };
  },

  async bulkUpdateConversationsAdmin(
    ids: string[],
    action: Exclude<ChatAdminBulkAction, 'delete'>,
  ): Promise<number> {
    if (ids.length === 0) return 0;

    if (!isDatabaseConfigured()) {
      let modified = 0;
      for (const id of ids) {
        const rec = memoryConversations.get(id);
        if (!rec) continue;
        if (action === 'flag') rec.flagged = true;
        if (action === 'unflag') rec.flagged = false;
        if (action === 'mark_reviewed') rec.reviewed = true;
        memoryConversations.set(id, rec);
        modified += 1;
      }
      return modified;
    }

    const validIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) return 0;

    await connectDB();
    const $set: Record<string, unknown> =
      action === 'flag'
        ? { flagged: true }
        : action === 'unflag'
          ? { flagged: false }
          : { reviewed: true };

    const res = await ChatConversationModel.updateMany({ _id: { $in: validIds } }, { $set });
    return res.modifiedCount ?? 0;
  },

  async deleteConversationsForVisitor(
    visitorId: string,
    conversationId?: string,
  ): Promise<{ deletedConversations: number; deletedMessages: number }> {
    if (!isDatabaseConfigured()) {
      let deletedConversations = 0;
      let deletedMessages = 0;
      for (const [id, conv] of Array.from(memoryConversations.entries())) {
        if (conv.visitorId !== visitorId) continue;
        if (conversationId && id !== conversationId) continue;
        memoryConversations.delete(id);
        deletedConversations += 1;
        const msgs = memoryMessages.get(id) ?? [];
        deletedMessages += msgs.length;
        memoryMessages.delete(id);
      }
      return { deletedConversations, deletedMessages };
    }

    await connectDB();
    const filter: Record<string, unknown> = { visitorId };
    if (conversationId) {
      if (!mongoose.Types.ObjectId.isValid(conversationId)) {
        return { deletedConversations: 0, deletedMessages: 0 };
      }
      filter._id = conversationId;
    }

    const targets = await ChatConversationModel.find(filter, { _id: 1 }).lean();
    if (targets.length === 0) {
      return { deletedConversations: 0, deletedMessages: 0 };
    }
    const ids = targets.map((t) => String(t._id));

    const [msgRes, convRes] = await Promise.all([
      ChatMessageModel.deleteMany({ conversationId: { $in: ids } }),
      ChatConversationModel.deleteMany({ _id: { $in: ids } }),
    ]);

    return {
      deletedConversations: convRes.deletedCount ?? 0,
      deletedMessages: msgRes.deletedCount ?? 0,
    };
  },

  async exportVisitorData(visitorId: string): Promise<{
    visitorId: string;
    conversations: Array<{
      conversation: StoredConversationRecord;
      messages: AdminChatMessageDetail[];
    }>;
  }> {
    if (!isDatabaseConfigured()) {
      const convs = Array.from(memoryConversations.values())
        .filter((c) => c.visitorId === visitorId)
        .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
      return {
        visitorId,
        conversations: convs.map((c) => ({
          conversation: c,
          messages: [...(memoryMessages.get(c.id) ?? [])],
        })),
      };
    }

    await connectDB();
    const docs = await ChatConversationModel.find({ visitorId })
      .sort({ startedAt: -1 })
      .lean<ChatConversationDocument[]>();
    const ids = docs.map((d) => String(d._id));
    const msgDocs =
      ids.length > 0
        ? await ChatMessageModel.find({ conversationId: { $in: ids } })
            .sort({ createdAt: 1 })
            .lean<ChatMessageDocument[]>()
        : [];
    const byConv = new Map<string, AdminChatMessageDetail[]>();
    for (const m of msgDocs) {
      const list = byConv.get(m.conversationId) ?? [];
      list.push(mapAdminMessageDoc(m));
      byConv.set(m.conversationId, list);
    }

    return {
      visitorId,
      conversations: docs.map((d) => {
        const mapped = mapConversationDoc(d);
        return {
          conversation: mapped,
          messages: byConv.get(mapped.id) ?? [],
        };
      }),
    };
  },

  /**
   * Auto-closes active conversations that have been inactive longer than `inactiveMinutes`.
   */
  async closeInactiveConversations(inactiveMinutes = 30): Promise<number> {
    const cutoff = new Date(Date.now() - inactiveMinutes * 60 * 1000);
    if (!isDatabaseConfigured()) {
      let closed = 0;
      for (const [id, conv] of memoryConversations.entries()) {
        if (conv.status === 'active' && Date.parse(conv.lastMessageAt) < cutoff.getTime()) {
          conv.status = 'closed';
          memoryConversations.set(id, conv);
          closed += 1;
        }
      }
      return closed;
    }

    await connectDB();
    const res = await ChatConversationModel.updateMany(
      { status: 'active', lastMessageAt: { $lt: cutoff } },
      { $set: { status: 'closed' } },
    );
    return res.modifiedCount ?? 0;
  },

  async listConversationsNeedingSummary(limit = 5): Promise<StoredConversationRecord[]> {
    if (!isDatabaseConfigured()) {
      return Array.from(memoryConversations.values())
        .filter((c) => !c.summary && c.messageCount >= 2)
        .sort((a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt))
        .slice(0, limit);
    }

    await connectDB();
    const docs = await ChatConversationModel.find({
      $or: [{ summary: null }, { summary: '' }],
      messageCount: { $gte: 2 },
    })
      .sort({ lastMessageAt: -1 })
      .limit(limit)
      .lean<ChatConversationDocument[]>();

    return docs.map(mapConversationDoc);
  },

  async listConversationsAndMessagesSince(since: Date): Promise<{
    conversations: StoredConversationRecord[];
    messages: AdminChatMessageDetail[];
  }> {
    if (!isDatabaseConfigured()) {
      const sinceMs = since.getTime();
      const conversations = Array.from(memoryConversations.values()).filter(
        (c) => Date.parse(c.startedAt) >= sinceMs,
      );
      const convIds = new Set(conversations.map((c) => c.id));
      const messages: AdminChatMessageDetail[] = [];
      for (const [cid, list] of memoryMessages.entries()) {
        if (convIds.has(cid)) {
          messages.push(...list);
        }
      }
      return { conversations, messages };
    }

    await connectDB();
    const convDocs = await ChatConversationModel.find({ startedAt: { $gte: since } })
      .sort({ startedAt: -1 })
      .limit(5000)
      .lean<ChatConversationDocument[]>();
    const conversations = convDocs.map(mapConversationDoc);
    const ids = conversations.map((c) => c.id);
    const msgDocs =
      ids.length > 0
        ? await ChatMessageModel.find({ conversationId: { $in: ids } })
            .sort({ createdAt: 1 })
            .limit(20000)
            .lean<ChatMessageDocument[]>()
        : [];

    return {
      conversations,
      messages: msgDocs.map(mapAdminMessageDoc),
    };
  },

  async listBlockedVisitors(): Promise<ChatbotBlockedVisitorItem[]> {
    if (!isDatabaseConfigured()) {
      return Array.from(memoryBlockedVisitors.values()).sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
      );
    }

    await connectDB();
    const docs = await ChatbotBlockedVisitorModel.find()
      .sort({ createdAt: -1 })
      .limit(500)
      .lean<ChatbotBlockedVisitorDocument[]>();
    return docs.map(mapBlockedDoc);
  },

  async isVisitorBlocked(visitorId: string, ipHash: string): Promise<boolean> {
    if (!isDatabaseConfigured()) {
      for (const item of memoryBlockedVisitors.values()) {
        if (item.type === 'visitorId' && item.value === visitorId) return true;
        if (item.type === 'ipHash' && item.value === ipHash) return true;
      }
      return false;
    }

    try {
      await connectDB();
      const hit = await ChatbotBlockedVisitorModel.findOne({
        $or: [
          { type: 'visitorId', value: visitorId },
          { type: 'ipHash', value: ipHash },
        ],
      })
        .select('_id')
        .lean();
      return Boolean(hit);
    } catch {
      return false;
    }
  },

  async blockVisitor(input: {
    type: 'visitorId' | 'ipHash';
    value: string;
    reason: string;
    blockedBy: string;
  }): Promise<ChatbotBlockedVisitorItem> {
    const now = new Date();
    if (!isDatabaseConfigured()) {
      for (const existing of memoryBlockedVisitors.values()) {
        if (existing.type === input.type && existing.value === input.value) {
          existing.reason = input.reason;
          return existing;
        }
      }
      const item: ChatbotBlockedVisitorItem = {
        id: `blk_${crypto.randomBytes(6).toString('hex')}`,
        type: input.type,
        value: input.value,
        reason: input.reason,
        blockedBy: input.blockedBy,
        createdAt: now.toISOString(),
      };
      memoryBlockedVisitors.set(item.id, item);
      return item;
    }

    await connectDB();
    const doc = await ChatbotBlockedVisitorModel.findOneAndUpdate(
      { type: input.type, value: input.value },
      { $set: { reason: input.reason, blockedBy: input.blockedBy } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    ).lean<ChatbotBlockedVisitorDocument>();

    return mapBlockedDoc(doc!);
  },

  async unblockVisitor(id: string): Promise<boolean> {
    if (!isDatabaseConfigured()) {
      return memoryBlockedVisitors.delete(id);
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return false;
    await connectDB();
    const res = await ChatbotBlockedVisitorModel.deleteOne({ _id: id });
    return (res.deletedCount ?? 0) > 0;
  },

  async listImprovements(status?: 'open' | 'resolved'): Promise<ChatbotImprovementItem[]> {
    if (!isDatabaseConfigured()) {
      return Array.from(memoryImprovements.values())
        .filter((i) => !status || i.status === status)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    }

    await connectDB();
    const filter: Record<string, unknown> = status ? { status } : {};
    const docs = await ChatbotImprovementModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .lean<ChatbotImprovementDocument[]>();
    return docs.map(mapImprovementDoc);
  },

  async createImprovement(input: {
    conversationId: string;
    messageId: string;
    visitorQuestion: string;
    wrongAnswer: string;
    suggestedAnswer: string;
    notes: string;
    createdBy: string;
  }): Promise<ChatbotImprovementItem> {
    const now = new Date();
    if (!isDatabaseConfigured()) {
      const item: ChatbotImprovementItem = {
        id: `imp_${crypto.randomBytes(6).toString('hex')}`,
        conversationId: input.conversationId,
        messageId: input.messageId,
        visitorQuestion: input.visitorQuestion,
        wrongAnswer: input.wrongAnswer,
        suggestedAnswer: input.suggestedAnswer,
        notes: input.notes,
        status: 'open',
        createdBy: input.createdBy,
        resolvedAt: null,
        createdAt: now.toISOString(),
      };
      memoryImprovements.set(item.id, item);
      return item;
    }

    await connectDB();
    const doc = await ChatbotImprovementModel.create({
      conversationId: input.conversationId,
      messageId: input.messageId,
      visitorQuestion: input.visitorQuestion,
      wrongAnswer: input.wrongAnswer,
      suggestedAnswer: input.suggestedAnswer,
      notes: input.notes,
      status: 'open',
      createdBy: input.createdBy,
    });
    return mapImprovementDoc(doc.toObject() as ChatbotImprovementDocument);
  },

  async updateImprovementStatus(
    id: string,
    status: 'open' | 'resolved',
  ): Promise<ChatbotImprovementItem | null> {
    const resolvedAt = status === 'resolved' ? new Date() : null;
    if (!isDatabaseConfigured()) {
      const existing = memoryImprovements.get(id);
      if (!existing) return null;
      existing.status = status;
      existing.resolvedAt = resolvedAt ? resolvedAt.toISOString() : null;
      memoryImprovements.set(id, existing);
      return existing;
    }

    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    await connectDB();
    const doc = await ChatbotImprovementModel.findByIdAndUpdate(
      id,
      { $set: { status, resolvedAt } },
      { new: true },
    ).lean<ChatbotImprovementDocument | null>();
    return doc ? mapImprovementDoc(doc) : null;
  },

  /**
   * Daily retention cleanup job: deletes expired conversations past retentionDays
   * and any orphaned messages whose parent conversation expired via MongoDB TTL.
   */
  async cleanupExpiredConversationsAndMessages(
    retentionDays = DEFAULT_CHATBOT_SETTINGS_SEED.retentionDays,
  ): Promise<{ deletedConversations: number; deletedMessages: number }> {
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    if (!isDatabaseConfigured()) {
      let deletedConversations = 0;
      let deletedMessages = 0;
      for (const [id, conv] of Array.from(memoryConversations.entries())) {
        if (Date.parse(conv.lastMessageAt) < cutoff.getTime()) {
          memoryConversations.delete(id);
          deletedConversations += 1;
          const msgs = memoryMessages.get(id) ?? [];
          deletedMessages += msgs.length;
          memoryMessages.delete(id);
        }
      }
      return { deletedConversations, deletedMessages };
    }

    await connectDB();
    const expiredDocs = await ChatConversationModel.find(
      { $or: [{ expiresAt: { $lte: new Date() } }, { lastMessageAt: { $lt: cutoff } }] },
      { _id: 1 },
    ).lean();
    const expiredIds = expiredDocs.map((d) => String(d._id));

    let deletedConversations = 0;
    let deletedMessages = 0;

    if (expiredIds.length > 0) {
      const [mRes, cRes] = await Promise.all([
        ChatMessageModel.deleteMany({ conversationId: { $in: expiredIds } }),
        ChatConversationModel.deleteMany({ _id: { $in: expiredIds } }),
      ]);
      deletedMessages += mRes.deletedCount ?? 0;
      deletedConversations += cRes.deletedCount ?? 0;
    }

    // Also sweep orphaned messages whose parent conversation was already removed by MongoDB's TTL monitor
    const activeConvDocs = await ChatConversationModel.find({}, { _id: 1 }).lean();
    const activeIds = activeConvDocs.map((d) => String(d._id));
    const orphanRes = await ChatMessageModel.deleteMany({
      conversationId: { $nin: activeIds },
      createdAt: { $lt: cutoff },
    });
    deletedMessages += orphanRes.deletedCount ?? 0;

    return { deletedConversations, deletedMessages };
  },
};
