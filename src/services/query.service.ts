import crypto from 'node:crypto';
import type Mail from 'nodemailer/lib/mailer';
import { z } from 'zod';
import { getEnv } from '@/config/env';
import { DEFAULT_CONTACT_INFO, type AiReplyTone } from '@/constants/contact';
import { ERROR_CODES } from '@/constants/errors';
import { DEFAULT_PROFILE_DATA } from '@/constants/profile';
import { generate } from '@/lib/ai';
import { interpolateReplyVariables } from '@/lib/emails/render';
import { AppError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { isMailerConfigured, sendMail } from '@/lib/mailer';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { profileRepository } from '@/repositories/profile.repository';
import { queryRepository } from '@/repositories/query.repository';
import type {
  AiDraftReplyResult,
  QueriesListFilterInput,
  QueriesListResponseData,
  QueryAiDraftInput,
  QueryBulkActionInput,
  QueryBulkActionResult,
  QueryPatchInput,
  QueryRecord,
  QueryReplyInput,
  QueryReplyRecord,
  QueryReplyResponseData,
  ReplyTemplateInput,
  ReplyTemplateRecord,
  ReplyTemplateUpdateInput,
} from '@/types/queries';

export interface QueryActorContext {
  email: string;
  ipHash: string;
  userAgent: string;
}

const aiDraftOutputSchema = z.object({
  subject: z.string().min(2).max(180),
  body: z.string().min(10).max(5000),
  flags: z.array(z.string().max(180)).max(8).default([]),
});

/**
 * Escapes a single CSV cell per RFC-4180 and neutralizes spreadsheet formula injection
 * (=, +, -, @, tab, CR prefixes) so exported queries are safe to open in Excel/Sheets.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = formulaSafe.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Serializes query records into a downloadable RFC-4180 CSV document.
 */
export function buildQueriesCsv(records: QueryRecord[]): string {
  const headers = [
    'ID',
    'Created At',
    'Name',
    'Email',
    'Phone',
    'Subject',
    'Status',
    'Starred',
    'Blocked',
    'Tags',
    'Source',
    'Spam Score',
    'Replies Count',
    'Message',
    'Internal Notes',
  ];

  const rows = records.map((q) =>
    [
      q.id,
      q.createdAt,
      q.name,
      q.email,
      q.phone,
      q.subject,
      q.status,
      q.starred ? 'Yes' : 'No',
      q.blocked ? 'Yes' : 'No',
      q.tags.join('; '),
      q.source,
      q.spamScore,
      q.replies.length,
      q.message,
      q.notes,
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

const RATE_PATTERN =
  /\b(rate|rates|pricing|price|hourly|salary|compensation|ctc|budget|quote|cost|fee|retainer|\$\d+|₹\d+|€\d+|usd|inr)\b/i;
const DATE_PATTERN =
  /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|next week|deadline|start date|start by|available on|availability|calendar|slot|time|ist|pst|est|utc|january|february|march|april|may|june|july|august|september|october|november|december|\d{1,2}\s?(am|pm))\b/i;

/**
 * Scans the incoming message and draft reply for date/timeline/rate topics so the admin
 * is explicitly alerted to verify commitments before sending.
 */
export function detectReplyCommitmentFlags(
  originalMessage: string,
  draftBody: string,
): string[] {
  const flags: string[] = [];

  if (RATE_PATTERN.test(originalMessage)) {
    flags.push(
      'Sender asked about rates, pricing, or compensation — review and confirm manually before sharing figures.',
    );
  }
  if (DATE_PATTERN.test(originalMessage)) {
    flags.push(
      'Sender mentioned specific dates, call times, or start deadlines — verify your calendar before confirming a slot.',
    );
  }
  if (RATE_PATTERN.test(draftBody) && /\d/.test(draftBody)) {
    flags.push(
      'Draft contains numeric pricing/rate wording — double-check that no unapproved rate commitment is implied.',
    );
  }
  if (/\b(i am available on|let's meet on|i can start on|confirmed for)\b/i.test(draftBody)) {
    flags.push(
      'Draft appears to propose a concrete date/slot — confirm your real availability before sending.',
    );
  }

  return Array.from(new Set(flags));
}

function buildFallbackDraft(
  query: QueryRecord,
  tone: AiReplyTone,
  profileHeadline: string,
): { subject: string; body: string } {
  const subject = `Re: ${query.subject}`;

  if (tone === 'short') {
    return {
      subject,
      body: `Hi ${query.name},\n\nThanks for reaching out about ${query.subject}. I have reviewed your message and would be happy to discuss the details further.\n\nCould you share any additional context or scope notes? I will review them and follow up with next steps once I check my schedule.\n\nBest,\nAbhishek Garg`,
    };
  }

  if (tone === 'friendly') {
    return {
      subject,
      body: `Hi ${query.name},\n\nThanks so much for writing in! Really appreciate you taking the time to share the details around ${query.subject}.\n\nAs a ${profileHeadline}, this sounds genuinely interesting. Before I confirm availability or any engagement specifics, it would be great to hear a bit more about the goals, stack, and what success looks like for your team.\n\nFeel free to reply with whatever notes you have handy, and I will get back to you promptly.\n\nWarm regards,\nAbhishek Garg`,
    };
  }

  return {
    subject,
    body: `Hi ${query.name},\n\nThank you for reaching out regarding ${query.subject}. I have reviewed your message carefully.\n\nTo make sure I give you a thorough and accurate response—including any timeline or engagement details—could you please share any additional technical context, scope documentation, or key priorities?\n\nOnce I have reviewed those details against my current commitments, I will follow up directly with next steps.\n\nBest regards,\nAbhishek Garg`,
  };
}

export const queryService = {
  async listQueries(filters: QueriesListFilterInput): Promise<QueriesListResponseData> {
    const { items, total, counts } = await queryRepository.list(filters);
    const totalPages = Math.max(1, Math.ceil(total / filters.limit));
    return {
      items,
      counts,
      pagination: {
        page: filters.page,
        limit: filters.limit,
        total,
        totalPages,
      },
      activeBucket: filters.bucket,
    };
  },

  async getQueryById(id: string, markRead = true): Promise<QueryRecord> {
    const query = await queryRepository.findById(id);
    if (!query) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Query not found', 404);
    }

    if (markRead && (!query.readAt || query.status === 'new')) {
      const updated = await queryRepository.update(id, {
        status: query.status === 'new' ? 'open' : query.status,
        markRead: true,
      });
      if (updated) return updated;
    }

    return query;
  },

  async updateQuery(
    id: string,
    patch: QueryPatchInput,
    actor: QueryActorContext,
  ): Promise<QueryRecord> {
    const existing = await queryRepository.findById(id);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Query not found', 404);
    }

    if (patch.blocked === true && !existing.blocked) {
      await queryRepository.blockEmail(existing.email, actor.email);
    } else if (patch.blocked === false && existing.blocked) {
      await queryRepository.unblockEmail(existing.email);
    }

    const effectivePatch: QueryPatchInput =
      patch.blocked === true && patch.status === undefined
        ? { ...patch, status: 'spam' }
        : patch;

    const updated = await queryRepository.update(id, effectivePatch);
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Query not found', 404);
    }

    await auditLogRepository.record({
      action: patch.blocked !== undefined ? 'query.block' : 'query.update',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Updated query ${id} (${Object.keys(patch).join(', ')})`,
    });

    return updated;
  },

  async deleteQuery(id: string, actor: QueryActorContext): Promise<{ deleted: true; id: string }> {
    const deleted = await queryRepository.deleteById(id);
    if (!deleted) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Query not found', 404);
    }

    await auditLogRepository.record({
      action: 'query.delete',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Deleted query ${id}`,
    });

    return { deleted: true, id };
  },

  async replyToQuery(
    id: string,
    input: QueryReplyInput,
    actor: QueryActorContext,
  ): Promise<QueryReplyResponseData> {
    const query = await queryRepository.findById(id);
    if (!query) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Query not found', 404);
    }

    let retryTarget: QueryReplyRecord | undefined;
    if (input.retryReplyId) {
      retryTarget = query.replies.find((rep) => rep.id === input.retryReplyId);
      if (!retryTarget) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 'Reply to retry was not found', 404);
      }
    }

    const templateCtx = {
      name: query.name,
      subject: query.subject,
      email: query.email,
    };

    const resolvedSubject = interpolateReplyVariables(
      retryTarget ? retryTarget.subject : input.subject,
      templateCtx,
    ).trim();
    const resolvedBody = interpolateReplyVariables(
      retryTarget ? retryTarget.body : input.body,
      templateCtx,
    ).trim();
    const resolvedCc = retryTarget ? retryTarget.cc : input.cc;
    const resolvedBcc = retryTarget ? retryTarget.bcc : input.bcc;

    const scheduledTs = input.scheduledFor ? Date.parse(input.scheduledFor) : Number.NaN;
    const isScheduledFuture = !retryTarget && !Number.isNaN(scheduledTs) && scheduledTs > Date.now() + 30_000;

    const storedAttachments = retryTarget
      ? retryTarget.attachments
      : input.attachments.map((att) => ({
          filename: att.filename,
          mimeType: att.mimeType,
          sizeBytes: att.sizeBytes,
          mode: att.mode,
          url: att.url,
        }));

    if (isScheduledFuture) {
      const scheduledReply: QueryReplyRecord = {
        id: `rep-${crypto.randomUUID().slice(0, 10)}`,
        subject: resolvedSubject,
        body: resolvedBody,
        cc: resolvedCc,
        bcc: resolvedBcc,
        attachments: storedAttachments,
        scheduledFor: new Date(scheduledTs).toISOString(),
        sentAt: null,
        messageId: null,
        status: 'scheduled',
        error: null,
        createdAt: new Date().toISOString(),
      };

      const updatedQuery = await queryRepository.appendReply(id, scheduledReply);
      if (!updatedQuery) {
        throw new AppError(ERROR_CODES.DATABASE_ERROR, 'Failed to store scheduled reply', 500);
      }

      await auditLogRepository.record({
        action: 'query.reply',
        outcome: 'success',
        actorEmail: actor.email,
        ipHash: actor.ipHash,
        userAgent: actor.userAgent,
        reason: `Scheduled reply for query ${id} at ${scheduledReply.scheduledFor}`,
      });

      return {
        query: updatedQuery,
        reply: scheduledReply,
        sent: false,
        scheduled: true,
        messageId: null,
      };
    }

    const nodemailerAttachments: Mail.Attachment[] = [];
    const linkedAttachments: Array<{ filename: string; url: string }> = [];

    for (const att of input.attachments) {
      if (att.mode === 'direct' && att.contentBase64) {
        const cleanBase64 = att.contentBase64.replace(/^data:[^;]+;base64,/, '');
        nodemailerAttachments.push({
          filename: att.filename,
          content: Buffer.from(cleanBase64, 'base64'),
          contentType: att.mimeType,
        });
      } else if (att.mode === 'cloudinary' && att.url) {
        linkedAttachments.push({ filename: att.filename, url: att.url });
      }
    }

    const { ADMIN_EMAIL, SMTP_USER } = getEnv();
    const replyTo = ADMIN_EMAIL || SMTP_USER || DEFAULT_CONTACT_INFO.email;
    const profile = await profileRepository.getProfile().catch(() => null);
    const signatureName = profile?.fullName || DEFAULT_PROFILE_DATA.fullName;
    const signatureTitle = profile?.title || DEFAULT_PROFILE_DATA.title;
    const signatureEmail = profile?.email || DEFAULT_CONTACT_INFO.email;

    let sent = false;
    let messageId: string | null = null;
    let sendError: string | null = null;

    if (!isMailerConfigured()) {
      sendError = 'SMTP credentials are not configured in server environment variables.';
    } else {
      try {
        const result = await sendMail({
          to: query.email,
          cc: resolvedCc,
          bcc: resolvedBcc,
          subject: resolvedSubject,
          template: 'reply',
          data: {
            subject: resolvedSubject,
            replyBody: resolvedBody,
            senderName: query.name,
            originalMessage: query.message,
            originalReceivedAt: new Date(query.createdAt).toUTCString(),
            linkedAttachments,
            signatureName,
            signatureTitle,
            signatureEmail,
          },
          replyTo,
          attachments: nodemailerAttachments,
        });
        sent = true;
        messageId = result.messageId;
      } catch (err) {
        logger.error('Admin reply email delivery failed', { queryId: id, error: err });
        sendError = err instanceof Error ? err.message : 'SMTP delivery failed';
      }
    }

    const nowIso = new Date().toISOString();
    let replyRecord: QueryReplyRecord;
    let updatedQuery: QueryRecord | null;

    if (retryTarget) {
      replyRecord = {
        ...retryTarget,
        status: sent ? 'sent' : 'failed',
        sentAt: sent ? nowIso : null,
        messageId,
        error: sendError,
      };
      updatedQuery = await queryRepository.updateReply(
        id,
        retryTarget.id,
        {
          status: replyRecord.status,
          sentAt: replyRecord.sentAt,
          messageId: replyRecord.messageId,
          error: replyRecord.error,
        },
        sent ? 'replied' : undefined,
      );
    } else {
      replyRecord = {
        id: `rep-${crypto.randomUUID().slice(0, 10)}`,
        subject: resolvedSubject,
        body: resolvedBody,
        cc: resolvedCc,
        bcc: resolvedBcc,
        attachments: storedAttachments,
        scheduledFor: null,
        sentAt: sent ? nowIso : null,
        messageId,
        status: sent ? 'sent' : 'failed',
        error: sendError,
        createdAt: nowIso,
      };
      updatedQuery = await queryRepository.appendReply(
        id,
        replyRecord,
        sent ? 'replied' : undefined,
      );
    }

    if (!updatedQuery) {
      throw new AppError(ERROR_CODES.DATABASE_ERROR, 'Failed to save reply record', 500);
    }

    await auditLogRepository.record({
      action: 'query.reply',
      outcome: sent ? 'success' : 'failure',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: sent
        ? `Sent reply to query ${id} (messageId: ${messageId ?? 'n/a'})`
        : `Reply delivery failed for query ${id}: ${sendError ?? 'unknown'}`,
    });

    return {
      query: updatedQuery,
      reply: replyRecord,
      sent,
      scheduled: false,
      messageId,
    };
  },

  async generateAiDraft(
    id: string,
    input: QueryAiDraftInput,
  ): Promise<AiDraftReplyResult> {
    const query = await queryRepository.findById(id);
    if (!query) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Query not found', 404);
    }

    const profile = await profileRepository.getProfile().catch(() => null);
    const fullName = profile?.fullName || DEFAULT_PROFILE_DATA.fullName;
    const headline = profile?.title || DEFAULT_PROFILE_DATA.title;
    const location = profile?.location || DEFAULT_CONTACT_INFO.location;
    const availability = profile?.availability || DEFAULT_CONTACT_INFO.availability;

    const toneGuidance: Record<AiReplyTone, string> = {
      professional:
        'Polished, executive, clear, and concise (2–3 short paragraphs). Warm yet structured.',
      friendly:
        'Approachable, personable, and enthusiastic while remaining senior and credible (2–3 short paragraphs).',
      short:
        'Direct and crisp (under 90 words, 1–2 short paragraphs). Acknowledge, ask 1–2 focused clarifying questions, and sign off.',
    };

    const system = [
      `You draft email replies on behalf of ${fullName} (${headline}, based in ${location}).`,
      `Availability positioning: ${availability}.`,
      'STRICT GUARDRAILS:',
      '1. NEVER promise specific meeting dates, calendar slots, start dates, turnaround deadlines, or availability guarantees.',
      '2. NEVER quote or promise hourly rates, project pricing, retainers, or salary/compensation numbers.',
      '3. NEVER invent career facts, clients, or credentials not provided in the context.',
      '4. Whenever the sender asks about dates, schedules, start dates, pricing, rates, or compensation, explicitly list those items in the "flags" array so Abhishek can address them manually, and keep the email text non-committal on those items.',
      '5. Return strictly valid JSON matching { "subject": string, "body": string, "flags": string[] }.',
    ].join('\n');

    const prompt = [
      `Tone: ${input.tone} (${toneGuidance[input.tone]})`,
      input.customInstruction ? `Additional instruction: ${input.customInstruction}` : '',
      '--- INCOMING MESSAGE ---',
      `From: ${query.name} <${query.email}>`,
      `Subject Category: ${query.subject}`,
      `Message:\n${query.message}`,
      query.notes ? `Admin Internal Notes:\n${query.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const startedAt = Date.now();
    try {
      const result = await generate({
        task: 'email-reply',
        system,
        prompt,
        json: aiDraftOutputSchema,
        temperature: input.tone === 'friendly' ? 0.65 : 0.45,
      });

      const parsed = result.data;
      if (parsed) {
        const mergedFlags = Array.from(
          new Set([
            ...parsed.flags,
            ...detectReplyCommitmentFlags(query.message, parsed.body),
          ]),
        );

        return {
          tone: input.tone,
          subject: parsed.subject,
          body: parsed.body,
          flags: mergedFlags,
          provider: result.provider,
          modelName: result.modelName,
          latencyMs: result.latencyMs,
        };
      }
    } catch (err) {
      logger.warn('AI reply draft generation fell back to local template', {
        queryId: id,
        tone: input.tone,
        error: err,
      });
    }

    const fallback = buildFallbackDraft(query, input.tone, headline);
    return {
      tone: input.tone,
      subject: fallback.subject,
      body: fallback.body,
      flags: detectReplyCommitmentFlags(query.message, fallback.body),
      provider: 'fallback-template',
      modelName: 'deterministic-guardrail',
      latencyMs: Date.now() - startedAt,
    };
  },

  async bulkAction(
    input: QueryBulkActionInput,
    actor: QueryActorContext,
  ): Promise<QueryBulkActionResult> {
    const { affectedCount } = await queryRepository.bulkAction(
      input.ids,
      input.action,
      actor.email,
    );
    const counts = await queryRepository.getCounts();

    await auditLogRepository.record({
      action: 'query.bulk',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Bulk action "${input.action}" on ${affectedCount} queries`,
    });

    return {
      affectedCount,
      action: input.action,
      counts,
    };
  },

  async exportCsv(
    filters: Omit<QueriesListFilterInput, 'page' | 'limit'>,
  ): Promise<{ csv: string; filename: string; count: number }> {
    const records = await queryRepository.listForExport(filters);
    const csv = buildQueriesCsv(records);
    const dateStamp = new Date().toISOString().slice(0, 10);
    return {
      csv,
      filename: `abhishek-garg-queries-${dateStamp}.csv`,
      count: records.length,
    };
  },

  async listTemplates(): Promise<ReplyTemplateRecord[]> {
    return queryRepository.listTemplates();
  },

  async createTemplate(
    input: ReplyTemplateInput,
    actor: QueryActorContext,
  ): Promise<ReplyTemplateRecord> {
    const created = await queryRepository.createTemplate(input);
    await auditLogRepository.record({
      action: 'query.template',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Created reply template "${created.name}"`,
    });
    return created;
  },

  async updateTemplate(
    id: string,
    input: ReplyTemplateUpdateInput,
    actor: QueryActorContext,
  ): Promise<ReplyTemplateRecord> {
    const updated = await queryRepository.updateTemplate(id, input);
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Reply template not found', 404);
    }
    await auditLogRepository.record({
      action: 'query.template',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Updated reply template "${updated.name}"`,
    });
    return updated;
  },

  async deleteTemplate(
    id: string,
    actor: QueryActorContext,
  ): Promise<{ deleted: true; id: string }> {
    const deleted = await queryRepository.deleteTemplate(id);
    if (!deleted) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Reply template not found', 404);
    }
    await auditLogRepository.record({
      action: 'query.template',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Deleted reply template ${id}`,
    });
    return { deleted: true, id };
  },

  /**
   * Dispatches scheduled email replies whose `scheduledFor` timestamp is due,
   * bounded cleanly inside a batch time budget.
   */
  async processDueScheduledReplies(options?: {
    timeBudgetMs?: number;
    now?: Date;
  }): Promise<{ processed: number; sent: number; failed: number; remaining: number }> {
    const startedMs = Date.now();
    const budgetMs = options?.timeBudgetMs ?? 8_000;
    const now = options?.now ?? new Date();
    const dueQueries = await queryRepository.listQueriesWithDueScheduledReplies(now, 25);

    if (dueQueries.length === 0) {
      return { processed: 0, sent: 0, failed: 0, remaining: 0 };
    }

    if (!isMailerConfigured()) {
      return {
        processed: 0,
        sent: 0,
        failed: 0,
        remaining: dueQueries.length,
      };
    }

    const { ADMIN_EMAIL, SMTP_USER } = getEnv();
    const replyTo = ADMIN_EMAIL || SMTP_USER || DEFAULT_CONTACT_INFO.email;
    const profile = await profileRepository.getProfile().catch(() => null);
    const signatureName = profile?.fullName || DEFAULT_PROFILE_DATA.fullName;
    const signatureTitle = profile?.title || DEFAULT_PROFILE_DATA.title;
    const signatureEmail = profile?.email || DEFAULT_CONTACT_INFO.email;

    let processed = 0;
    let sent = 0;
    let failed = 0;

    for (const query of dueQueries) {
      if (Date.now() - startedMs >= budgetMs) break;

      const dueReplies = query.replies.filter(
        (rep) =>
          rep.status === 'scheduled' &&
          rep.scheduledFor !== null &&
          Date.parse(rep.scheduledFor) <= now.getTime(),
      );

      for (const rep of dueReplies) {
        if (Date.now() - startedMs >= budgetMs) break;
        processed += 1;

        const linkedAttachments = rep.attachments
          .filter((a) => a.mode === 'cloudinary' && Boolean(a.url))
          .map((a) => ({ filename: a.filename, url: a.url as string }));

        try {
          const mailRes = await sendMail({
            to: query.email,
            cc: rep.cc,
            bcc: rep.bcc,
            subject: rep.subject,
            template: 'reply',
            data: {
              subject: rep.subject,
              replyBody: rep.body,
              senderName: query.name,
              originalMessage: query.message,
              originalReceivedAt: new Date(query.createdAt).toUTCString(),
              linkedAttachments,
              signatureName,
              signatureTitle,
              signatureEmail,
            },
            replyTo,
          });

          await queryRepository.updateReply(
            query.id,
            rep.id,
            {
              status: 'sent',
              sentAt: new Date().toISOString(),
              messageId: mailRes.messageId,
              error: null,
            },
            'replied',
          );
          sent += 1;
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : 'Scheduled email dispatch failed';
          await queryRepository.updateReply(query.id, rep.id, {
            status: 'failed',
            error: errMsg,
          });
          failed += 1;
        }
      }
    }

    const stillDue = await queryRepository
      .listQueriesWithDueScheduledReplies(now, 25)
      .catch(() => []);

    return {
      processed,
      sent,
      failed,
      remaining: stillDue.length,
    };
  },
};
