import { z } from 'zod';
import { getEnv, getPublicSiteUrl } from '@/config/env';
import { CACHE_KEYS } from '@/constants/cache';
import {
  CHAT_CRON_SUMMARY_BATCH_SIZE,
  CHAT_CRON_TIME_BUDGET_MS,
  CHAT_ESTIMATED_COST_PER_1K_TOKENS_USD,
  CHAT_INACTIVE_CLOSE_MINUTES,
  CHAT_LIVE_WINDOW_MINUTES,
  type ChatToolName,
} from '@/constants/chatbot';
import { ADMIN_ROUTES } from '@/constants/routes';
import { generate } from '@/lib/ai/router';
import { streamAiChat } from '@/lib/ai/stream';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { isMailerConfigured, sendMail } from '@/lib/mailer';
import { getRedis } from '@/lib/redis';
import { contactFormSchema } from '@/lib/validators/contact';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import {
  chatbotRepository,
  type StoredConversationRecord,
} from '@/repositories/chatbot.repository';
import {
  buildGroundedFallbackAnswer,
  buildSystemPrompt,
  CHAT_FUNCTION_DECLARATIONS,
  chatService,
  detectIntentTools,
  filterSensitiveOutput,
  TOOL_LABELS,
} from '@/services/chat.service';
import { chatKnowledgeService, invalidateChatKnowledgeCache } from '@/services/chatKnowledge.service';
import { contactService } from '@/services/contact.service';
import type {
  AdminChatBlockVisitorInput,
  AdminChatBulkInput,
  AdminChatConvertToQueryInput,
  AdminChatDetailResponse,
  AdminChatImprovementCreateInput,
  AdminChatInsightsResponse,
  AdminChatListItem,
  AdminChatListQuery,
  AdminChatListResponse,
  AdminChatMessageDetail,
  AdminChatPlaygroundInput,
  AdminChatPlaygroundResponse,
  AdminChatPrivacyActionInput,
  AdminChatUpdateInput,
  ChatCoverageResponse,
  ChatRichBlock,
  ChatSourceUsed,
  ChatToolCallRecord,
  ChatbotBlockedVisitorItem,
  ChatbotImprovementItem,
  ChatbotSettingsData,
} from '@/types/chatbot';

export interface AdminAuditActor {
  email: string;
  ipHash: string;
  userAgent: string;
}

const TOPIC_CLUSTERS_SCHEMA = z.object({
  topics: z
    .array(
      z.object({
        label: z.string().min(2).max(60),
        count: z.number().int().min(1),
      }),
    )
    .max(8),
});

const FAQ_DRAFT_SCHEMA = z.object({
  question: z.string().min(3).max(280),
  answer: z.string().min(5).max(2000),
  tags: z.array(z.string().min(1).max(40)).max(8),
});

/**
 * Masks email addresses and phone numbers in conversation list snippets so sensitive visitor PII
 * is never casually exposed in admin tables unless the admin explicitly opens the transcript.
 */
export function maskPiiInText(input: string): string {
  if (!input) return '';
  return input
    .replace(/\b([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g, '$1***@$2')
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, (match) => {
      const digits = match.replace(/\D/g, '');
      if (digits.length < 8) return match;
      return `***-***-${digits.slice(-2)}`;
    });
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) before writing CSV cells.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

function toVisitorLabel(visitorId: string): string {
  const suffix = visitorId.replace(/^vis_/, '').slice(-6) || visitorId.slice(0, 6);
  return `Visitor #${suffix}`;
}

function toListItem(rec: StoredConversationRecord): AdminChatListItem {
  const liveCutoffMs = Date.now() - CHAT_LIVE_WINDOW_MINUTES * 60 * 1000;
  return {
    id: rec.id,
    sessionId: rec.sessionId,
    visitorId: rec.visitorId,
    visitorLabel: toVisitorLabel(rec.visitorId),
    status: rec.status,
    isLive: rec.status === 'active' && Date.parse(rec.lastMessageAt) >= liveCutoffMs,
    startedAt: rec.startedAt,
    lastMessageAt: rec.lastMessageAt,
    messageCount: rec.messageCount,
    pageUrl: rec.pageUrl,
    device: rec.device,
    countryCode: rec.countryCode,
    ipHashPrefix: rec.ipHash.slice(0, 12),
    queryId: rec.queryId,
    rating: rec.rating,
    flags: rec.flags,
    flagged: rec.flagged,
    reviewed: rec.reviewed,
    summary: rec.summary,
    tags: rec.tags,
    firstQuestionSnippet: maskPiiInText(rec.firstQuestionSnippet),
  };
}

function getIsoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function fallbackTopicClusters(snippets: string[]): Array<{ label: string; count: number }> {
  const buckets: Array<{ label: string; regex: RegExp; count: number }> = [
    { label: 'Projects & Architecture', regex: /\b(project|built|case study|architecture|demo|app)\b/i, count: 0 },
    { label: 'Work Experience', regex: /\b(experience|company|role|career|worked|employer|years)\b/i, count: 0 },
    { label: 'Tech Stack & AI/LLM', regex: /\b(skill|stack|react|next|node|mongo|redis|ai|llm|typescript)\b/i, count: 0 },
    { label: 'Hiring & Availability', regex: /\b(hire|hiring|open to work|available|freelance|remote|notice|salary)\b/i, count: 0 },
    { label: 'Resume & Contact', regex: /\b(resume|cv|contact|email|message|reach)\b/i, count: 0 },
    { label: 'Articles & Education', regex: /\b(article|blog|degree|college|education|certification)\b/i, count: 0 },
  ];

  let other = 0;
  for (const snippet of snippets) {
    if (!snippet.trim()) continue;
    let matched = false;
    for (const bucket of buckets) {
      if (bucket.regex.test(snippet)) {
        bucket.count += 1;
        matched = true;
        break;
      }
    }
    if (!matched) other += 1;
  }

  const results = buckets
    .filter((b) => b.count > 0)
    .map((b) => ({ label: b.label, count: b.count }));
  if (other > 0) {
    results.push({ label: 'General Portfolio', count: other });
  }
  return results.sort((a, b) => b.count - a.count).slice(0, 6);
}

function buildDeterministicSummary(messages: AdminChatMessageDetail[]): string {
  const userMsgs = messages.filter((m) => m.role === 'user').map((m) => m.content.trim()).filter(Boolean);
  if (userMsgs.length === 0) return 'Visitor opened chat without sending a question.';
  const first = userMsgs[0].slice(0, 140);
  const tail = userMsgs.length > 1 ? ` Followed up with ${userMsgs.length - 1} more question(s).` : '';
  return `Visitor asked: "${first}"${tail}`;
}

export interface AdminChatServiceDeps {
  repository: typeof chatbotRepository;
  knowledge: typeof chatKnowledgeService;
  audit: typeof auditLogRepository;
  contactSvc: typeof contactService;
  redis: ReturnType<typeof getRedis>;
  now: () => Date;
  sendEmail: typeof sendMail;
  mailerReady: typeof isMailerConfigured;
  aiGenerate: typeof generate;
  streamLlm: typeof streamAiChat;
}

export class AdminChatService {
  private readonly deps: AdminChatServiceDeps;

  constructor(overrides?: Partial<AdminChatServiceDeps>) {
    this.deps = {
      repository: overrides?.repository ?? chatbotRepository,
      knowledge: overrides?.knowledge ?? chatKnowledgeService,
      audit: overrides?.audit ?? auditLogRepository,
      contactSvc: overrides?.contactSvc ?? contactService,
      redis: overrides?.redis ?? getRedis(),
      now: overrides?.now ?? (() => new Date()),
      sendEmail: overrides?.sendEmail ?? sendMail,
      mailerReady: overrides?.mailerReady ?? isMailerConfigured,
      aiGenerate: overrides?.aiGenerate ?? generate,
      streamLlm: overrides?.streamLlm ?? streamAiChat,
    };
  }

  async listConversations(query: AdminChatListQuery): Promise<AdminChatListResponse> {
    const res = await this.deps.repository.listConversationsAdmin(query);
    const totalPages = Math.max(1, Math.ceil(res.total / query.limit));

    return {
      items: res.records.map(toListItem),
      liveCount: res.liveCount,
      facets: {
        countries: res.countries,
        pages: res.pages,
      },
      pagination: {
        total: res.total,
        page: query.page,
        limit: query.limit,
        totalPages,
        hasNext: query.page < totalPages,
        hasPrev: query.page > 1,
      },
    };
  }

  async getConversationDetail(
    id: string,
    actor: AdminAuditActor,
  ): Promise<AdminChatDetailResponse> {
    const conv = await this.deps.repository.findConversationByIdAdmin(id);
    if (!conv) {
      throw AppError.notFound('Conversation not found.');
    }

    const [messages, isVisitorBlocked] = await Promise.all([
      this.deps.repository.listMessagesAdmin(conv.id, 300),
      this.deps.repository.isVisitorBlocked(conv.visitorId, conv.ipHash),
    ]);

    await this.deps.audit.record({
      action: 'chat.view',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'chat_conversation',
      entityId: conv.id,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Viewed transcript for ${toVisitorLabel(conv.visitorId)}`,
    });

    const listItem = toListItem(conv);
    return {
      conversation: {
        ...listItem,
        firstQuestionSnippet: conv.firstQuestionSnippet,
        ipHash: conv.ipHash,
        referrer: conv.referrer,
        consentAt: conv.consentAt,
        notes: conv.notes,
        expiresAt: conv.expiresAt,
        isVisitorBlocked,
      },
      messages,
    };
  }

  async updateConversation(
    id: string,
    input: AdminChatUpdateInput,
    actor: AdminAuditActor,
  ): Promise<AdminChatListItem> {
    const before = await this.deps.repository.findConversationByIdAdmin(id);
    if (!before) {
      throw AppError.notFound('Conversation not found.');
    }

    const updated = await this.deps.repository.updateConversation(id, {
      status: input.status,
      flagged: input.flagged,
      reviewed: input.reviewed,
      tags: input.tags,
      notes: input.notes,
    });
    if (!updated) {
      throw AppError.notFound('Conversation not found.');
    }

    await this.deps.audit.record({
      action: 'chat.update',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'chat_conversation',
      entityId: id,
      before: {
        status: before.status,
        flagged: before.flagged,
        reviewed: before.reviewed,
        tags: before.tags,
      },
      after: {
        status: updated.status,
        flagged: updated.flagged,
        reviewed: updated.reviewed,
        tags: updated.tags,
      },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: 'Updated chat conversation metadata',
    });

    return toListItem(updated);
  }

  async deleteConversation(
    id: string,
    actor: AdminAuditActor,
  ): Promise<{ deletedConversations: number; deletedMessages: number }> {
    const existing = await this.deps.repository.findConversationByIdAdmin(id);
    if (!existing) {
      throw AppError.notFound('Conversation not found.');
    }

    const result = await this.deps.repository.deleteConversationsAdmin([id]);
    await this.deps.audit.record({
      action: 'chat.delete',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'chat_conversation',
      entityId: id,
      before: {
        visitorId: existing.visitorId,
        messageCount: existing.messageCount,
      },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Deleted conversation and ${result.deletedMessages} message(s)`,
    });

    return result;
  }

  async bulkAction(
    input: AdminChatBulkInput,
    actor: AdminAuditActor,
  ): Promise<{ affected: number; deletedMessages?: number }> {
    if (input.action === 'delete') {
      const res = await this.deps.repository.deleteConversationsAdmin(input.ids);
      await this.deps.audit.record({
        action: 'chat.bulk',
        outcome: 'success',
        actorEmail: actor.email,
        entity: 'chat_conversation',
        entityId: `${input.ids.length} items`,
        after: { action: 'delete', deletedConversations: res.deletedConversations },
        ipHash: actor.ipHash,
        userAgent: actor.userAgent,
        reason: `Bulk deleted ${res.deletedConversations} conversation(s)`,
      });
      return { affected: res.deletedConversations, deletedMessages: res.deletedMessages };
    }

    const modified = await this.deps.repository.bulkUpdateConversationsAdmin(
      input.ids,
      input.action,
    );
    await this.deps.audit.record({
      action: 'chat.bulk',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'chat_conversation',
      entityId: `${input.ids.length} items`,
      after: { action: input.action, modified },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Bulk action ${input.action} on ${modified} conversation(s)`,
    });

    return { affected: modified };
  }

  async generateSummary(
    conversationId: string,
    actor?: AdminAuditActor,
  ): Promise<{ summary: string; provider: string | null }> {
    const conv = await this.deps.repository.findConversationByIdAdmin(conversationId);
    if (!conv) {
      throw AppError.notFound('Conversation not found.');
    }

    const messages = await this.deps.repository.listMessagesAdmin(conv.id, 60);
    const transcript = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => `${m.role === 'user' ? 'Visitor' : 'Assistant'}: ${m.content.slice(0, 300)}`)
      .join('\n');

    let summary = buildDeterministicSummary(messages);
    let provider: string | null = null;

    if (transcript.trim().length > 0) {
      try {
        const res = await this.deps.aiGenerate({
          task: 'chatbot',
          system:
            'Summarize this portfolio chatbot transcript in 1–2 concise sentences for the portfolio owner. Capture the visitor intent, key topics asked, and whether a follow-up is needed. Do not include raw PII.',
          prompt: transcript.slice(0, 4000),
          maxTokens: 160,
          temperature: 0.2,
        });
        const generatedText = res.text?.trim();
        if (generatedText) {
          summary = generatedText.slice(0, 500);
          provider = res.provider;
        }
      } catch (err) {
        logger.warn('AI summary generation fell back to deterministic summary', {
          conversationId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    await this.deps.repository.updateConversation(conv.id, { summary });

    if (actor) {
      await this.deps.audit.record({
        action: 'chat.update',
        outcome: 'success',
        actorEmail: actor.email,
        entity: 'chat_conversation',
        entityId: conv.id,
        after: { summary },
        ipHash: actor.ipHash,
        userAgent: actor.userAgent,
        reason: 'Generated AI conversation summary',
      });
    }

    return { summary, provider };
  }

  async convertToQuery(
    conversationId: string,
    input: AdminChatConvertToQueryInput,
    actor: AdminAuditActor,
  ): Promise<{ queryId: string; conversationId: string }> {
    const conv = await this.deps.repository.findConversationByIdAdmin(conversationId);
    if (!conv) {
      throw AppError.notFound('Conversation not found.');
    }

    const messages = await this.deps.repository.listMessagesAdmin(conv.id, 60);
    const transcript = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => `[${m.createdAt.slice(0, 16).replace('T', ' ')}] ${m.role}: ${m.content.slice(0, 350)}`)
      .join('\n');

    const contactInput = contactFormSchema.parse({
      name: input.name,
      email: input.email,
      phone: '',
      subject: input.subject,
      message: input.message,
      website: '',
      consent: true,
      source: 'chatbot',
      conversationId: conv.id,
      captchaToken: '',
    });

    const submitted = await this.deps.contactSvc.submitContactForm(contactInput, {
      clientIp: '127.0.0.1',
      userAgent: actor.userAgent || 'admin-convert',
      chatTranscript: transcript,
    });

    await this.deps.repository.updateConversation(conv.id, {
      queryId: submitted.result.id,
      addTags: ['query_sent'],
    });

    await this.deps.audit.record({
      action: 'chat.convert_query',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'chat_conversation',
      entityId: conv.id,
      after: { queryId: submitted.result.id },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Converted conversation to ContactQuery ${submitted.result.id}`,
    });

    return { queryId: submitted.result.id, conversationId: conv.id };
  }

  async exportConversations(
    query: AdminChatListQuery & { format: 'csv' | 'json' },
    actor: AdminAuditActor,
  ): Promise<{ contentType: string; filename: string; body: string; count: number }> {
    const { records } = await this.deps.repository.listConversationsAdmin({
      ...query,
      page: 1,
      limit: 500,
    });

    const safeRows = records.map((rec) => {
      const item = toListItem(rec);
      return {
        id: item.id,
        sessionId: item.sessionId,
        visitorLabel: item.visitorLabel,
        status: item.status,
        startedAt: item.startedAt,
        lastMessageAt: item.lastMessageAt,
        messageCount: item.messageCount,
        countryCode: item.countryCode,
        device: item.device,
        pageUrl: item.pageUrl,
        ipHashPrefix: item.ipHashPrefix,
        rating: item.rating,
        queryId: item.queryId,
        flagged: item.flagged,
        reviewed: item.reviewed,
        unanswered: item.flags.unanswered,
        offTopic: item.flags.offTopic,
        injectionAttempt: item.flags.injectionAttempt,
        tags: item.tags.join('; '),
        firstQuestionSnippet: item.firstQuestionSnippet,
        summary: item.summary ?? '',
      };
    });

    await this.deps.audit.record({
      action: 'chat.export',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'chat_conversation',
      entityId: `${safeRows.length} rows`,
      after: { format: query.format, count: safeRows.length },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Exported ${safeRows.length} chat conversation(s) as ${query.format.toUpperCase()}`,
    });

    const dateStamp = this.deps.now().toISOString().slice(0, 10);
    if (query.format === 'json') {
      return {
        contentType: 'application/json; charset=utf-8',
        filename: `chatbot-conversations-${dateStamp}.json`,
        body: JSON.stringify(
          {
            exportedAt: this.deps.now().toISOString(),
            count: safeRows.length,
            conversations: safeRows,
          },
          null,
          2,
        ),
        count: safeRows.length,
      };
    }

    const headers = [
      'ID',
      'Session ID',
      'Visitor',
      'Status',
      'Started At',
      'Last Activity',
      'Messages',
      'Country',
      'Device',
      'Page URL',
      'IP Hash Prefix',
      'Rating',
      'Query ID',
      'Flagged',
      'Reviewed',
      'Unanswered',
      'Off-Topic',
      'Injection Attempt',
      'Tags',
      'First Question (Masked)',
      'AI Summary',
    ];

    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...safeRows.map((r) =>
        [
          r.id,
          r.sessionId,
          r.visitorLabel,
          r.status,
          r.startedAt,
          r.lastMessageAt,
          r.messageCount,
          r.countryCode,
          r.device,
          r.pageUrl,
          r.ipHashPrefix,
          r.rating ?? '',
          r.queryId ?? '',
          r.flagged,
          r.reviewed,
          r.unanswered,
          r.offTopic,
          r.injectionAttempt,
          r.tags,
          r.firstQuestionSnippet,
          r.summary,
        ]
          .map(escapeCsvCell)
          .join(','),
      ),
    ];

    return {
      contentType: 'text/csv; charset=utf-8',
      filename: `chatbot-conversations-${dateStamp}.csv`,
      body: lines.join('\n'),
      count: safeRows.length,
    };
  }

  async getInsights(days = 30): Promise<AdminChatInsightsResponse> {
    const now = this.deps.now();
    const since = new Date(now.getTime() - days * 86_400_000);
    const { conversations, messages } =
      await this.deps.repository.listConversationsAndMessagesSince(since);

    const totalConversations = conversations.length;
    const totalMessages = messages.length;
    const avgMessagesPerChat =
      totalConversations > 0 ? Number((totalMessages / totalConversations).toFixed(1)) : 0;
    const queriesGenerated = conversations.filter((c) => Boolean(c.queryId)).length;
    const unansweredConversations = conversations.filter((c) => c.flags.unanswered).length;
    const unansweredRate =
      totalConversations > 0
        ? Math.round((unansweredConversations / totalConversations) * 100)
        : 0;
    const flaggedCount = conversations.filter(
      (c) => c.flagged || c.flags.injectionAttempt || c.flags.abusive,
    ).length;

    let thumbsUp = 0;
    let thumbsDown = 0;
    let latencySum = 0;
    let latencyCount = 0;
    let totalTokens = 0;

    const providerStats = new Map<
      string,
      { calls: number; fallbacks: number; latencySum: number; latencyCount: number }
    >();

    for (const msg of messages) {
      if (msg.feedback === 'up') thumbsUp += 1;
      if (msg.feedback === 'down') thumbsDown += 1;
      if (msg.role === 'assistant') {
        if (typeof msg.latencyMs === 'number' && msg.latencyMs > 0) {
          latencySum += msg.latencyMs;
          latencyCount += 1;
        }
        totalTokens += (msg.tokensIn ?? 0) + (msg.tokensOut ?? 0);
        const prov = msg.provider || 'grounded-fallback';
        const existing = providerStats.get(prov) ?? {
          calls: 0,
          fallbacks: 0,
          latencySum: 0,
          latencyCount: 0,
        };
        existing.calls += 1;
        if (prov === 'grounded-fallback' || prov !== 'gemini') {
          if (prov === 'grounded-fallback') existing.fallbacks += 1;
        }
        if (typeof msg.latencyMs === 'number' && msg.latencyMs > 0) {
          existing.latencySum += msg.latencyMs;
          existing.latencyCount += 1;
        }
        providerStats.set(prov, existing);
      }
    }

    const totalFeedback = thumbsUp + thumbsDown;
    const helpfulnessRate =
      totalFeedback > 0 ? Math.round((thumbsUp / totalFeedback) * 100) : null;
    const avgLatencyMs = latencyCount > 0 ? Math.round(latencySum / latencyCount) : 0;
    const estimatedCostUsd = Number(
      ((totalTokens / 1000) * CHAT_ESTIMATED_COST_PER_1K_TOKENS_USD).toFixed(4),
    );

    // Daily bucket map
    const dailyMap = new Map<string, { count: number; queries: number }>();
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 86_400_000).toISOString().slice(0, 10);
      dailyMap.set(d, { count: 0, queries: 0 });
    }
    const hourCounts = Array.from({ length: 24 }, (_, h) => ({
      hour: `${String(h).padStart(2, '0')}:00`,
      count: 0,
    }));
    const deviceMap = new Map<string, number>([
      ['desktop', 0],
      ['mobile', 0],
      ['tablet', 0],
    ]);

    for (const c of conversations) {
      const dayKey = c.startedAt.slice(0, 10);
      const bucket = dailyMap.get(dayKey);
      if (bucket) {
        bucket.count += 1;
        if (c.queryId) bucket.queries += 1;
      }
      const hr = new Date(c.startedAt).getUTCHours();
      if (hourCounts[hr]) hourCounts[hr].count += 1;
      deviceMap.set(c.device, (deviceMap.get(c.device) ?? 0) + 1);
    }

    // Collect top unanswered visitor questions
    const unansweredConvIds = new Set(
      conversations.filter((c) => c.flags.unanswered).map((c) => c.id),
    );
    const unansweredMap = new Map<string, { question: string; count: number; latestConversationId: string }>();
    for (const msg of messages) {
      if (msg.role !== 'user' || !unansweredConvIds.has(msg.conversationId)) continue;
      const cleanQ = maskPiiInText(msg.content.trim()).slice(0, 180);
      if (!cleanQ) continue;
      const key = cleanQ.toLowerCase();
      const prev = unansweredMap.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        unansweredMap.set(key, {
          question: cleanQ,
          count: 1,
          latestConversationId: msg.conversationId,
        });
      }
    }
    const topUnanswered = Array.from(unansweredMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    // Topic clustering: try AI clustering when there are >= 4 questions, else deterministic fallback
    const questionSnippets = conversations
      .map((c) => maskPiiInText(c.firstQuestionSnippet))
      .filter(Boolean)
      .slice(0, 60);
    let topTopics = fallbackTopicClusters(questionSnippets);

    if (questionSnippets.length >= 4) {
      try {
        const clustered = await this.deps.aiGenerate({
          task: 'chatbot',
          system:
            'Cluster these portfolio visitor questions into at most 6 clean topic labels with integer counts summing roughly to the list size. Return JSON matching { "topics": [{ "label": string, "count": number }] }.',
          prompt: questionSnippets.map((q, i) => `${i + 1}. ${q}`).join('\n'),
          json: TOPIC_CLUSTERS_SCHEMA,
          maxTokens: 260,
          temperature: 0.2,
        });
        if (clustered.data?.topics?.length) {
          topTopics = clustered.data.topics.sort((a, b) => b.count - a.count).slice(0, 6);
        }
      } catch {
        // Fallback already computed deterministically
      }
    }

    return {
      days,
      kpis: {
        conversations: totalConversations,
        messages: totalMessages,
        avgMessagesPerChat,
        queriesGenerated,
        helpfulnessRate,
        thumbsUp,
        thumbsDown,
        unansweredRate,
        avgLatencyMs,
        totalTokens,
        estimatedCostUsd,
        flaggedCount,
      },
      conversationsPerDay: Array.from(dailyMap.entries()).map(([date, val]) => ({
        date,
        count: val.count,
        queries: val.queries,
      })),
      topTopics,
      busiestHours: hourCounts,
      deviceSplit: Array.from(deviceMap.entries()).map(([device, count]) => ({
        device: device[0].toUpperCase() + device.slice(1),
        count,
      })),
      providerUsage: Array.from(providerStats.entries()).map(([provider, s]) => ({
        provider,
        calls: s.calls,
        fallbacks: s.fallbacks,
        avgLatencyMs: s.latencyCount > 0 ? Math.round(s.latencySum / s.latencyCount) : 0,
      })),
      topUnanswered,
    };
  }

  async draftFaqAnswer(question: string, wrongAnswer?: string): Promise<{
    question: string;
    answer: string;
    tags: string[];
  }> {
    const retrieved = await this.deps.knowledge.retrieveRelevantContext(question, undefined, 6);
    try {
      const res = await this.deps.aiGenerate({
        task: 'chatbot',
        system:
          'Draft a clean, accurate, concise FAQ entry for Abhishek Garg’s portfolio chatbot knowledge base. Use ONLY facts present in the portfolio context; mark anything missing with TODO-VERIFY so Abhishek can confirm before publishing.',
        prompt: [
          `Visitor Question: ${question}`,
          wrongAnswer ? `Previous Weak/Wrong Answer: ${wrongAnswer}` : '',
          `Portfolio Context:\n${retrieved.contextText}`,
          'Return JSON: { "question": string, "answer": string, "tags": string[] }',
        ]
          .filter(Boolean)
          .join('\n\n'),
        json: FAQ_DRAFT_SCHEMA,
        maxTokens: 360,
        temperature: 0.3,
      });
      if (res.data) {
        return res.data;
      }
    } catch (err) {
      logger.warn('AI FAQ draft fell back to template', {
        error: err instanceof Error ? err.message : String(err),
      });
    }

    const snippet = retrieved.records[0]?.text.slice(0, 260);
    return {
      question: question.trim().slice(0, 280),
      answer: snippet
        ? `${snippet} (TODO-VERIFY: refine details before saving.)`
        : 'TODO-VERIFY: Add Abhishek Garg’s verified answer for this visitor question.',
      tags: ['faq'],
    };
  }

  /**
   * Admin Playground: executes the exact retrieval + tool + LLM pipeline without persisting
   * a visitor conversation, supporting an `includeDrafts` toggle to preview unpublished items.
   */
  async runPlayground(input: AdminChatPlaygroundInput): Promise<AdminChatPlaygroundResponse> {
    const startedMs = Date.now();
    const settings = await this.deps.repository.getOrCreateSettings();
    const retrieved = await this.deps.knowledge.retrieveRelevantContext(
      input.question,
      settings,
      8,
      { includeDrafts: input.includeDrafts },
    );

    const blocks: ChatRichBlock[] = [];
    const toolCalls: ChatToolCallRecord[] = [];
    const sourcesUsed: ChatSourceUsed[] = [...retrieved.sourcesUsed];
    const executedTools = new Set<ChatToolName>();

    const intentTools = detectIntentTools(input.question);
    for (let i = 0; i < intentTools.length; i += 1) {
      const t = intentTools[i];
      const toolRes = await chatService.executeTool(t.name, t.args, {
        snapshot: retrieved.snapshot,
        settings,
        confirmedByButtonEvent: false,
      });
      executedTools.add(t.name);
      toolCalls.push({
        id: `pg_tool_${i + 1}`,
        name: t.name,
        args: t.args,
        ok: toolRes.ok,
      });
      blocks.push(...toolRes.blocks);
      for (const s of toolRes.sources) {
        if (!sourcesUsed.some((e) => e.section === s.section && e.id === s.id)) {
          sourcesUsed.push(s);
        }
      }
    }

    const systemPrompt = buildSystemPrompt(settings, retrieved, null);
    let answer = '';
    let provider: string | null = null;
    let model: string | null = null;
    let tokensIn: number | null = null;
    let tokensOut: number | null = null;
    let unanswered = false;

    try {
      const result = await this.deps.streamLlm({
        task: 'chatbot',
        system: systemPrompt,
        history: [],
        userMessage: input.question,
        providers: settings.modelRouting.providers,
        modelOverride: settings.modelRouting.modelOverride,
        maxTokens: 500,
        tools: CHAT_FUNCTION_DECLARATIONS,
        onToken: () => undefined,
        onToolCall: async (call) => {
          const name = call.name as ChatToolName;
          if (!(name in TOOL_LABELS) || executedTools.has(name)) {
            return { skipped: true };
          }
          const toolRes = await chatService.executeTool(name, call.args, {
            snapshot: retrieved.snapshot,
            settings,
            confirmedByButtonEvent: false,
          });
          executedTools.add(name);
          toolCalls.push({ id: call.id, name, args: call.args, ok: toolRes.ok });
          blocks.push(...toolRes.blocks);
          return toolRes.toolResult;
        },
      });
      const checked = filterSensitiveOutput(result.text);
      answer = checked.sanitized.trim();
      provider = result.provider;
      model = result.modelName;
      tokensIn = result.tokensIn;
      tokensOut = result.tokensOut;
      if (/\b(do not have|don't have|not listed|not in (his|the) portfolio|unable to confirm)\b/i.test(answer)) {
        unanswered = true;
      }
    } catch {
      const fallback = buildGroundedFallbackAnswer(input.question, retrieved, blocks, settings);
      answer = fallback.text;
      unanswered = fallback.unanswered;
      provider = 'grounded-fallback';
      model = 'deterministic';
    }

    return {
      answer: answer || settings.fallbackReply,
      includeDrafts: input.includeDrafts,
      sourcesUsed,
      toolCalls,
      blocks,
      provider,
      model,
      tokensIn,
      tokensOut,
      latencyMs: Math.max(1, Date.now() - startedMs),
      unanswered,
    };
  }

  async getKnowledgeCoverage(): Promise<ChatCoverageResponse> {
    return this.deps.knowledge.analyzeKnowledgeCoverage();
  }

  async getSettings(): Promise<ChatbotSettingsData> {
    return this.deps.repository.getOrCreateSettings();
  }

  async updateSettings(
    nextSettings: ChatbotSettingsData,
    actor: AdminAuditActor,
  ): Promise<ChatbotSettingsData> {
    const before = await this.deps.repository.getOrCreateSettings();
    const updated = await this.deps.repository.updateSettings(nextSettings);
    await invalidateChatKnowledgeCache();

    await this.deps.audit.record({
      action: 'chat.settings.update',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'chatbot_settings',
      entityId: 'chatbot',
      before: {
        enabled: before.enabled,
        killSwitch: before.killSwitch,
        retentionDays: before.retentionDays,
        dailyAiBudget: before.dailyAiBudget,
      },
      after: {
        enabled: updated.enabled,
        killSwitch: updated.killSwitch,
        retentionDays: updated.retentionDays,
        dailyAiBudget: updated.dailyAiBudget,
      },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: updated.killSwitch
        ? 'Updated chatbot settings (kill switch ENABLED)'
        : 'Updated chatbot settings',
    });

    return updated;
  }

  async runPrivacyAction(
    input: AdminChatPrivacyActionInput,
    actor: AdminAuditActor,
  ): Promise<Record<string, unknown>> {
    if (input.action === 'purge_older_than') {
      const res = await this.deps.repository.cleanupExpiredConversationsAndMessages(input.days);
      await this.deps.audit.record({
        action: 'chat.privacy',
        outcome: 'success',
        actorEmail: actor.email,
        entity: 'chat_privacy',
        entityId: `older_than_${input.days}d`,
        after: res,
        ipHash: actor.ipHash,
        userAgent: actor.userAgent,
        reason: `Purged chats older than ${input.days} day(s)`,
      });
      return { action: input.action, days: input.days, ...res };
    }

    if (input.action === 'delete_visitor') {
      const res = await this.deps.repository.deleteConversationsForVisitor(input.visitorId);
      await this.deps.audit.record({
        action: 'chat.privacy',
        outcome: 'success',
        actorEmail: actor.email,
        entity: 'chat_privacy',
        entityId: input.visitorId,
        after: res,
        ipHash: actor.ipHash,
        userAgent: actor.userAgent,
        reason: `Deleted all chats for visitor ${toVisitorLabel(input.visitorId)}`,
      });
      return { action: input.action, visitorId: input.visitorId, ...res };
    }

    const exported = await this.deps.repository.exportVisitorData(input.visitorId);
    await this.deps.audit.record({
      action: 'chat.privacy',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'chat_privacy',
      entityId: input.visitorId,
      after: { conversations: exported.conversations.length },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Exported visitor data for ${toVisitorLabel(input.visitorId)}`,
    });
    return { action: input.action, ...exported };
  }

  async listBlockedVisitors(): Promise<ChatbotBlockedVisitorItem[]> {
    return this.deps.repository.listBlockedVisitors();
  }

  async blockVisitor(
    input: AdminChatBlockVisitorInput,
    actor: AdminAuditActor,
  ): Promise<ChatbotBlockedVisitorItem> {
    const item = await this.deps.repository.blockVisitor({
      type: input.type,
      value: input.value,
      reason: input.reason,
      blockedBy: actor.email,
    });
    await this.deps.audit.record({
      action: 'chat.block',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'chatbot_blocked_visitor',
      entityId: item.id,
      after: { type: item.type, valuePrefix: item.value.slice(0, 12), reason: item.reason },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Blocked ${item.type}`,
    });
    return item;
  }

  async unblockVisitor(id: string, actor: AdminAuditActor): Promise<{ removed: boolean }> {
    const removed = await this.deps.repository.unblockVisitor(id);
    if (!removed) {
      throw AppError.notFound('Blocked visitor entry not found.');
    }
    await this.deps.audit.record({
      action: 'chat.unblock',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'chatbot_blocked_visitor',
      entityId: id,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: 'Unblocked visitor',
    });
    return { removed };
  }

  async listImprovements(status?: 'open' | 'resolved'): Promise<ChatbotImprovementItem[]> {
    return this.deps.repository.listImprovements(status);
  }

  async createImprovement(
    input: AdminChatImprovementCreateInput,
    actor: AdminAuditActor,
  ): Promise<ChatbotImprovementItem> {
    const item = await this.deps.repository.createImprovement({
      ...input,
      createdBy: actor.email,
    });
    await this.deps.audit.record({
      action: 'chat.improvement.create',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'chatbot_improvement',
      entityId: item.id,
      after: { conversationId: item.conversationId, messageId: item.messageId },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: 'Marked assistant answer wrong for improvement queue',
    });
    return item;
  }

  async resolveImprovement(
    id: string,
    status: 'open' | 'resolved',
    actor: AdminAuditActor,
  ): Promise<ChatbotImprovementItem> {
    const updated = await this.deps.repository.updateImprovementStatus(id, status);
    if (!updated) {
      throw AppError.notFound('Improvement item not found.');
    }
    await this.deps.audit.record({
      action: 'chat.improvement.resolve',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'chatbot_improvement',
      entityId: id,
      after: { status },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Marked improvement item ${status}`,
    });
    return updated;
  }

  /**
   * Daily cron maintenance task executed by `/api/cron/daily`:
   * 1. Deletes conversations & messages older than `retentionDays`
   * 2. Auto-closes active conversations inactive for > 30 minutes
   * 3. Generates AI summaries for recent unsummarized conversations in small batches within time budget
   * 4. Sends Monday weekly digest email (`chat-weekly-digest`), deduplicated per ISO week via Redis
   */
  async runDailyChatMaintenance(options?: {
    timeBudgetMs?: number;
    summaryBatchSize?: number;
    forceWeeklyDigest?: boolean;
  }): Promise<{
    retentionDays: number;
    deletedConversations: number;
    deletedMessages: number;
    autoClosedConversations: number;
    summarizedConversations: number;
    weeklyDigestSent: boolean;
    durationMs: number;
  }> {
    const startedMs = Date.now();
    const timeBudgetMs = options?.timeBudgetMs ?? CHAT_CRON_TIME_BUDGET_MS;
    const batchSize = options?.summaryBatchSize ?? CHAT_CRON_SUMMARY_BATCH_SIZE;

    const settings = await this.deps.repository.getOrCreateSettings();
    const cleaned = await this.deps.repository.cleanupExpiredConversationsAndMessages(
      settings.retentionDays,
    );
    const autoClosedConversations = await this.deps.repository.closeInactiveConversations(
      CHAT_INACTIVE_CLOSE_MINUTES,
    );

    let summarizedConversations = 0;
    const candidates = await this.deps.repository.listConversationsNeedingSummary(batchSize);
    for (const conv of candidates) {
      if (Date.now() - startedMs >= timeBudgetMs) break;
      try {
        await this.generateSummary(conv.id);
        summarizedConversations += 1;
      } catch (err) {
        logger.warn('Cron summary batch skipped conversation', {
          conversationId: conv.id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    let weeklyDigestSent = false;
    const now = this.deps.now();
    const isMondayUtc = now.getUTCDay() === 1;
    if ((isMondayUtc || options?.forceWeeklyDigest) && Date.now() - startedMs < timeBudgetMs) {
      const weekKey = getIsoWeekKey(now);
      const dedupeKey = CACHE_KEYS.chatWeeklyDigestSent(weekKey);
      const alreadySent = await this.deps.redis.get<string>(dedupeKey).catch(() => null);
      const adminEmail = getEnv().ADMIN_EMAIL;

      if (!alreadySent && adminEmail && this.deps.mailerReady()) {
        const insights = await this.getInsights(7);
        await this.deps.sendEmail({
          to: adminEmail,
          subject: `Weekly Chatbot Insights — ${weekKey}`,
          template: 'chat-weekly-digest',
          data: {
            weekLabel: weekKey,
            totalConversations: insights.kpis.conversations,
            totalMessages: insights.kpis.messages,
            avgMessagesPerChat: insights.kpis.avgMessagesPerChat,
            queriesGenerated: insights.kpis.queriesGenerated,
            helpfulnessRate: insights.kpis.helpfulnessRate,
            unansweredRate: insights.kpis.unansweredRate,
            avgLatencyMs: insights.kpis.avgLatencyMs,
            flaggedCount: insights.kpis.flaggedCount,
            topTopics: insights.topTopics,
            topUnanswered: insights.topUnanswered,
            adminChatsUrl: `${getPublicSiteUrl()}${ADMIN_ROUTES.CHATS}`,
          },
        });
        await this.deps.redis.set(dedupeKey, '1', { ex: 60 * 60 * 24 * 10 }).catch(() => undefined);
        weeklyDigestSent = true;
      }
    }

    return {
      retentionDays: settings.retentionDays,
      deletedConversations: cleaned.deletedConversations,
      deletedMessages: cleaned.deletedMessages,
      autoClosedConversations,
      summarizedConversations,
      weeklyDigestSent,
      durationMs: Math.max(1, Date.now() - startedMs),
    };
  }
}

export const adminChatService = new AdminChatService();
