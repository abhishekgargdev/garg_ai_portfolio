import ejs from 'ejs';
import { getPublicSiteUrl } from '@/config/env';
import { ERROR_CODES } from '@/constants/errors';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { renderEmailBundle } from '@/lib/emails/render';
import {
  EMAIL_TEMPLATES,
  EMAIL_TEXT_TEMPLATES,
  type EmailTemplateName,
} from '@/lib/emails/templates';
import { AppError } from '@/lib/errors';
import type {
  EmailTemplateCategory,
  EmailTemplateCreateInput,
  EmailTemplatePreviewInput,
  EmailTemplateUpdateInput,
} from '@/lib/validators/emails';
import { EmailTemplateModel, type EmailTemplateDocument } from '@/models/email-template.model';
import { auditLogRepository } from '@/repositories/audit-log.repository';

export interface EmailTemplateDto {
  key: string;
  label: string;
  description: string;
  category: EmailTemplateCategory;
  subjectTemplate: string;
  htmlTemplate: string;
  textTemplate: string;
  sampleDataJson: string;
  isSystem: boolean;
  customized: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface EmailTemplatePreviewResult {
  subject: string;
  html: string;
  text: string;
  renderError: string | null;
}

interface SystemTemplateMeta {
  label: string;
  description: string;
  category: EmailTemplateCategory;
  subjectTemplate: string;
  sampleData: Record<string, unknown>;
}

const SAMPLE_TIMESTAMP = 'Dec 07, 2026, 08:30 PM IST';

const SYSTEM_TEMPLATE_META: Record<EmailTemplateName, SystemTemplateMeta> = {
  'contact-ack': {
    label: 'Contact Auto-Acknowledgement',
    description: 'Auto-acknowledgement dispatched to visitors after submitting the contact form.',
    category: 'contact',
    subjectTemplate: 'Thanks for reaching out — <%= subject || "General Inquiry" %>',
    sampleData: {
      name: 'Priya Sharma',
      subject: 'Senior AI Architecture Consulting',
      receivedAt: SAMPLE_TIMESTAMP,
      referenceId: 'QRY-2026-0412',
      messagePreview: 'Hi Abhishek, we are scaling a Next.js + Python LLM support assistant and would love to connect.',
    },
  },
  'new-query-notification': {
    label: 'New Query Notification (Admin)',
    description: 'Instant admin notification with sender details, spam score, and /admin/queries/[id] deep link.',
    category: 'contact',
    subjectTemplate: '[Portfolio Query] <%= subject || "New message" %> — <%= name %>',
    sampleData: {
      name: 'Priya Sharma',
      email: 'priya@example.com',
      subject: 'Senior AI Architecture Consulting',
      company: 'Acme Cloud AI',
      phone: '+91 98765 43210',
      spamScore: 4,
      receivedAt: SAMPLE_TIMESTAMP,
      message: 'Hi Abhishek,\nWe are evaluating multi-model routing for our enterprise support workflows.',
      adminQueryUrl: 'http://localhost:3000/admin/queries/sample-id',
      attachments: [
        { filename: 'project-brief.pdf', url: 'https://example.com/brief.pdf', sizeBytes: 245760 },
      ],
    },
  },
  reply: {
    label: 'Admin Query Reply',
    description: 'Branded admin reply email with reply body, attachment links, quoted thread, and signature.',
    category: 'contact',
    subjectTemplate: 'Re: <%= subject || "Your Inquiry" %>',
    sampleData: {
      senderName: 'Priya Sharma',
      replyBody: 'Thanks for reaching out, Priya! I would be glad to share architectural notes and walk through our latency benchmarks this week.',
      originalReceivedAt: SAMPLE_TIMESTAMP,
      originalMessage: 'Could you advise on hybrid Redis + MongoDB caching for streaming LLM responses?',
      attachments: [],
      signatureEmail: 'abhishekgarg959@gmail.com',
      signaturePhone: '',
    },
  },
  'contact-confirmation': {
    label: 'Contact Confirmation (Alias)',
    description: 'Visitor confirmation email rendered for verified contact submissions.',
    category: 'contact',
    subjectTemplate: 'Message received — Abhishek Garg',
    sampleData: {
      name: 'Rohan Mehta',
      subject: 'Full Stack Leadership Role',
      receivedAt: SAMPLE_TIMESTAMP,
      referenceId: 'QRY-2026-0418',
      messagePreview: 'Hello Abhishek, reaching out regarding an AI platform engineering opportunity.',
    },
  },
  'contact-notification': {
    label: 'Contact Notification (Alias)',
    description: 'Admin alert dispatched when the legacy contact notification alias is triggered.',
    category: 'contact',
    subjectTemplate: 'New Contact Message from <%= name %>',
    sampleData: {
      name: 'Rohan Mehta',
      email: 'rohan@example.com',
      subject: 'Full Stack Leadership Role',
      company: 'Horizon Systems',
      phone: '',
      spamScore: 2,
      receivedAt: SAMPLE_TIMESTAMP,
      message: 'Let us know your availability for a quick intro call.',
      adminQueryUrl: 'http://localhost:3000/admin/queries',
      attachments: [],
    },
  },
  'admin-login-alert': {
    label: 'Admin Login Security Alert',
    description: 'Security notification sent whenever a new admin session signs in.',
    category: 'security',
    subjectTemplate: 'Security Notice: New Admin Sign-In (<%= email %>)',
    sampleData: {
      email: 'abhishekgarg959@gmail.com',
      timestamp: SAMPLE_TIMESTAMP,
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0',
    },
  },
  'generic-reply': {
    label: 'Generic Branded Reply',
    description: 'Flexible branded email template with custom heading, message body, and optional CTA button.',
    category: 'contact',
    subjectTemplate: '<%= heading %>',
    sampleData: {
      heading: 'Follow-up from Abhishek Garg',
      body: 'Sharing the architecture diagram and benchmark metrics we discussed.',
      ctaUrl: 'https://abhishekgarg.dev/projects',
      ctaLabel: 'View Case Studies',
    },
  },
  'cleanup-report': {
    label: 'Mailbox Auto-Cleanup Report',
    description: 'Scheduled summary of Gmail cleanup rules, matched counts, trashed emails, and errors.',
    category: 'automation',
    subjectTemplate: 'Mailbox Cleanup Summary (<%= runDate %>)',
    sampleData: {
      runDate: '2026-12-07',
      totalAccounts: 3,
      totalRules: 5,
      totalMatched: 42,
      totalTrashed: 38,
      totalDeleted: 0,
      totalDryRun: 4,
      totalErrors: 0,
      runs: [
        {
          ruleName: 'Old Promotions > 30d',
          accountEmail: 'abhishekgarg959@gmail.com',
          dryRun: false,
          matched: 38,
          trashed: 38,
          deleted: 0,
          durationMs: 620,
          errors: [],
        },
      ],
      adminMailboxesUrl: 'http://localhost:3000/admin/mailboxes',
    },
  },
  'learning-weekly-digest': {
    label: 'Weekly Learning Digest',
    description: 'Weekly recap from Personal Learning Coach covering streak, completed topics, and spaced reviews.',
    category: 'automation',
    subjectTemplate: 'Weekly Learning Digest — <%= weekLabel %>',
    sampleData: {
      weekLabel: 'Dec 01 – Dec 07',
      streakDays: 12,
      completedThisWeek: 4,
      weeklyGoal: 5,
      averageQuizScore: 92,
      dueForReviewCount: 2,
      completedTopics: [{ title: 'Speculative Decoding', domain: 'LLM Systems', quizScore: 95 }],
      weakTopics: [{ title: 'Raft Consensus Edge Cases', domain: 'Distributed Systems', quizScore: 76 }],
      adminLearningUrl: 'http://localhost:3000/admin/learning',
    },
  },
  'token-expiring': {
    label: 'OAuth Token Expiry Alert',
    description: 'Alert dispatched when a Google or LinkedIn OAuth token is expiring or requires reconnection.',
    category: 'security',
    subjectTemplate: '<%= heading %> — <%= providerLabel %>',
    sampleData: {
      heading: 'LinkedIn OAuth Token Expiring Soon',
      message: 'Your LinkedIn publishing connection needs re-authorization in the next 5 days.',
      providerLabel: 'LinkedIn',
      accountLabel: 'Abhishek Garg',
      statusLabel: 'Expiring',
      expiresAtLabel: 'Dec 12, 2026',
      daysRemaining: 5,
      reason: 'Scheduled 14-day pre-expiry reminder',
      reconnectUrl: 'http://localhost:3000/admin/connections',
    },
  },
  'chat-query-notification': {
    label: 'Chatbot Inquiry Notification',
    description: 'Instant alert when a visitor escalates or submits an inquiry from the AI Chatbot.',
    category: 'contact',
    subjectTemplate: 'New Chatbot Inquiry from <%= name %>',
    sampleData: {
      name: 'Vikram Nair',
      email: 'vikram@example.com',
      subject: 'Speaking / Advisory Inquiry',
      pageUrl: '/projects',
      receivedAt: SAMPLE_TIMESTAMP,
      message: 'Would you be interested in a tech talk on multi-provider LLM fallbacks?',
      chatTranscript: 'Visitor: What stack did Abhishek use for the LLM Router?\nAssistant: Next.js, TypeScript, Redis key pool...',
      adminQueryUrl: 'http://localhost:3000/admin/queries',
      adminChatUrl: 'http://localhost:3000/admin/chats',
    },
  },
  'chat-weekly-digest': {
    label: 'Weekly Chatbot Insights Digest',
    description: 'Weekly digest of visitor chat volume, helpfulness, top topics, and unanswered questions.',
    category: 'automation',
    subjectTemplate: 'Weekly Chatbot Insights — <%= weekLabel %>',
    sampleData: {
      weekLabel: 'Dec 01 – Dec 07',
      totalConversations: 48,
      totalMessages: 214,
      avgMessagesPerChat: '4.5',
      queriesGenerated: 6,
      helpfulnessRate: 94,
      unansweredRate: 6,
      avgLatencyMs: 680,
      flaggedCount: 0,
      topTopics: [{ label: 'AI Architecture & LLMs', count: 19 }],
      topUnanswered: [{ question: 'Do you offer weekend architecture workshops?', count: 2 }],
      adminChatsUrl: 'http://localhost:3000/admin/chats',
    },
  },
  'linkedin-daily-report': {
    label: 'LinkedIn Daily Scheduler Report',
    description: 'Daily automation summary of published, blocked, failed, and skipped LinkedIn posts.',
    category: 'automation',
    subjectTemplate: 'LinkedIn Daily Report — <%= todayDate %>',
    sampleData: {
      todayDate: '2026-12-07',
      timezone: 'Asia/Kolkata',
      posted: [
        { title: 'Designing Zero-Downtime LLM Fallbacks', autopilot: true, linkedinUrl: 'https://linkedin.com' },
      ],
      blocked: [],
      failed: [],
      skipped: [],
      rolledOver: [],
      downgradedToReview: [],
      celebrationSummary: '',
      missingImagesSummary: '',
      adminLinkedinUrl: 'http://localhost:3000/admin/linkedin',
      studioUrl: 'http://localhost:3000/admin/linkedin',
    },
  },
  'post-blocked': {
    label: 'Scheduled Post Blocked Alert',
    description: 'Immediate alert when a scheduled LinkedIn post is blocked (missing token or image).',
    category: 'security',
    subjectTemplate: 'Scheduled LinkedIn post blocked: <%= postTitle %>',
    sampleData: {
      postTitle: 'Production Redis Caching Checklist',
      scheduledDate: '2026-12-07',
      reason: 'LinkedIn OAuth access token expired and needs reconnect.',
      reconnectUrl: 'http://localhost:3000/admin/connections',
      adminLinkedinUrl: 'http://localhost:3000/admin/linkedin',
    },
  },
};

export const BUILTIN_EMAIL_TEMPLATE_KEYS = Object.keys(EMAIL_TEMPLATES) as EmailTemplateName[];

// Ephemeral in-memory overrides when MONGODB_URI is unset
const memoryOverrides = new Map<string, EmailTemplateDto>();

function buildSystemDefaultDto(key: EmailTemplateName): EmailTemplateDto {
  const meta = SYSTEM_TEMPLATE_META[key];
  return {
    key,
    label: meta.label,
    description: meta.description,
    category: meta.category,
    subjectTemplate: meta.subjectTemplate,
    htmlTemplate: EMAIL_TEMPLATES[key],
    textTemplate: EMAIL_TEXT_TEMPLATES[key],
    sampleDataJson: JSON.stringify(meta.sampleData, null, 2),
    isSystem: true,
    customized: false,
    updatedBy: 'system',
    updatedAt: new Date(0).toISOString(),
  };
}

function mapDocToDto(doc: EmailTemplateDocument): EmailTemplateDto {
  return {
    key: doc.key,
    label: doc.label,
    description: doc.description ?? '',
    category: doc.category ?? 'custom',
    subjectTemplate: doc.subjectTemplate,
    htmlTemplate: doc.htmlTemplate,
    textTemplate: doc.textTemplate ?? '',
    sampleDataJson: doc.sampleDataJson ?? '{}',
    isSystem: Boolean(doc.isSystem),
    customized: true,
    updatedBy: doc.updatedBy ?? 'admin',
    updatedAt:
      doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : new Date().toISOString(),
  };
}

function parseSampleData(rawJson: string): Record<string, unknown> {
  if (!rawJson.trim()) return {};
  const parsed: unknown = JSON.parse(rawJson);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Sample Data must be a JSON object ({ ... }).');
  }
  return parsed as Record<string, unknown>;
}

export const emailTemplateService = {
  async listTemplates(): Promise<EmailTemplateDto[]> {
    const map = new Map<string, EmailTemplateDto>();
    for (const key of BUILTIN_EMAIL_TEMPLATE_KEYS) {
      map.set(key, buildSystemDefaultDto(key));
    }

    if (!isDatabaseConfigured()) {
      for (const [k, item] of memoryOverrides.entries()) {
        map.set(k, item);
      }
      return Array.from(map.values());
    }

    await connectDB();
    const docs = await EmailTemplateModel.find({}).lean<EmailTemplateDocument[]>();
    for (const doc of docs) {
      map.set(doc.key, mapDocToDto(doc));
    }
    return Array.from(map.values());
  },

  async createTemplate(
    input: EmailTemplateCreateInput,
    actorEmail: string,
  ): Promise<EmailTemplateDto> {
    const key = input.key.trim().toLowerCase();
    const existing = (await this.listTemplates()).find((t) => t.key === key);
    if (existing) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        `An email template with key "${key}" already exists.`,
        409,
      );
    }

    const dto: EmailTemplateDto = {
      key,
      label: input.label,
      description: input.description,
      category: input.category,
      subjectTemplate: input.subjectTemplate,
      htmlTemplate: input.htmlTemplate,
      textTemplate: input.textTemplate,
      sampleDataJson: input.sampleDataJson,
      isSystem: false,
      customized: true,
      updatedBy: actorEmail,
      updatedAt: new Date().toISOString(),
    };

    if (!isDatabaseConfigured()) {
      memoryOverrides.set(key, dto);
    } else {
      await connectDB();
      const created = await EmailTemplateModel.create({
        ...input,
        key,
        isSystem: false,
        updatedBy: actorEmail,
      });
      dto.updatedAt = created.updatedAt.toISOString();
    }

    await auditLogRepository.record({
      action: 'settings.update',
      outcome: 'success',
      actorEmail,
      entity: 'email_template',
      entityId: key,
      ipHash: 'system',
      userAgent: 'email-template-studio',
      reason: `Created email template "${input.label}" (${key})`,
    });

    return dto;
  },

  async updateTemplate(
    key: string,
    patch: EmailTemplateUpdateInput,
    actorEmail: string,
  ): Promise<EmailTemplateDto> {
    const normalizedKey = key.trim().toLowerCase();
    const isSystem = (BUILTIN_EMAIL_TEMPLATE_KEYS as readonly string[]).includes(normalizedKey);
    const current = (await this.listTemplates()).find((t) => t.key === normalizedKey);
    if (!current) {
      throw new AppError(ERROR_CODES.NOT_FOUND, `Email template "${normalizedKey}" not found.`, 404);
    }

    const merged: EmailTemplateDto = {
      ...current,
      ...patch,
      isSystem,
      customized: true,
      updatedBy: actorEmail,
      updatedAt: new Date().toISOString(),
    };

    if (!isDatabaseConfigured()) {
      memoryOverrides.set(normalizedKey, merged);
    } else {
      await connectDB();
      const updated = await EmailTemplateModel.findOneAndUpdate(
        { key: normalizedKey },
        {
          $set: {
            key: normalizedKey,
            label: merged.label,
            description: merged.description,
            category: merged.category,
            subjectTemplate: merged.subjectTemplate,
            htmlTemplate: merged.htmlTemplate,
            textTemplate: merged.textTemplate,
            sampleDataJson: merged.sampleDataJson,
            isSystem,
            updatedBy: actorEmail,
          },
        },
        { new: true, upsert: true },
      ).lean<EmailTemplateDocument | null>();
      if (updated) {
        merged.updatedAt = updated.updatedAt.toISOString();
      }
    }

    await auditLogRepository.record({
      action: 'settings.update',
      outcome: 'success',
      actorEmail,
      entity: 'email_template',
      entityId: normalizedKey,
      ipHash: 'system',
      userAgent: 'email-template-studio',
      reason: `Updated email template "${merged.label}" (${normalizedKey})`,
    });

    return merged;
  },

  async deleteOrResetTemplate(
    key: string,
    actorEmail: string,
  ): Promise<{ resetToDefault: boolean; template: EmailTemplateDto | null }> {
    const normalizedKey = key.trim().toLowerCase();
    const isSystem = (BUILTIN_EMAIL_TEMPLATE_KEYS as readonly string[]).includes(normalizedKey);

    if (!isDatabaseConfigured()) {
      const existed = memoryOverrides.delete(normalizedKey);
      if (!isSystem && !existed) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 'Email template not found.', 404);
      }
    } else {
      await connectDB();
      const deleted = await EmailTemplateModel.findOneAndDelete({ key: normalizedKey });
      if (!isSystem && !deleted) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 'Email template not found.', 404);
      }
    }

    await auditLogRepository.record({
      action: 'settings.update',
      outcome: 'success',
      actorEmail,
      entity: 'email_template',
      entityId: normalizedKey,
      ipHash: 'system',
      userAgent: 'email-template-studio',
      reason: isSystem
        ? `Reset system email template "${normalizedKey}" to bundled default`
        : `Deleted custom email template "${normalizedKey}"`,
    });

    return {
      resetToDefault: isSystem,
      template: isSystem ? buildSystemDefaultDto(normalizedKey as EmailTemplateName) : null,
    };
  },

  previewDraft(input: EmailTemplatePreviewInput): EmailTemplatePreviewResult {
    try {
      const data = {
        siteUrl: getPublicSiteUrl(),
        ...parseSampleData(input.sampleDataJson),
      };
      const subject = input.subjectTemplate
        ? ejs.render(input.subjectTemplate, data).trim()
        : '';
      const html = ejs.render(input.htmlTemplate, data, { escape: ejs.escapeXML });
      const text = input.textTemplate
        ? ejs.render(input.textTemplate, data).replace(/\n{3,}/g, '\n\n').trim()
        : '';
      return { subject, html, text, renderError: null };
    } catch (err) {
      return {
        subject: input.subjectTemplate,
        html: '',
        text: '',
        renderError: err instanceof Error ? err.message : 'Unable to compile EJS template.',
      };
    }
  },

  /**
   * Resolves HTML & plain-text email content, honoring saved DB overrides when present
   * and falling back safely to bundled templates.
   */
  async resolveEmailBundleAsync(
    template: EmailTemplateName,
    data: Record<string, unknown>,
  ): Promise<{ html: string; text: string; subject?: string }> {
    try {
      let override: EmailTemplateDto | undefined = memoryOverrides.get(template);
      if (isDatabaseConfigured()) {
        await connectDB();
        const doc = await EmailTemplateModel.findOne({ key: template }).lean<EmailTemplateDocument | null>();
        if (doc) override = mapDocToDto(doc);
      }
      if (override) {
        const context = { siteUrl: getPublicSiteUrl(), ...data };
        const html = ejs.render(override.htmlTemplate, context, { escape: ejs.escapeXML });
        const text = override.textTemplate
          ? ejs.render(override.textTemplate, context).replace(/\n{3,}/g, '\n\n').trim()
          : renderEmailBundle(template, data).text;
        const defaultSubject = SYSTEM_TEMPLATE_META[template]?.subjectTemplate;
        const subject =
          override.subjectTemplate && override.subjectTemplate !== defaultSubject
            ? ejs.render(override.subjectTemplate, context).trim()
            : undefined;
        return { html, text, subject };
      }
    } catch {
      // Fall back to verified bundled templates if override fails to compile
    }
    return renderEmailBundle(template, data);
  },
};
