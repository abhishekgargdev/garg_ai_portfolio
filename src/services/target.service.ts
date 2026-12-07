import { z } from 'zod';
import { ERROR_CODES } from '@/constants/errors';
import { LINKEDIN_CONNECTION_NOTE_MAX_CHARS } from '@/constants/linkedin';
import { generate } from '@/lib/ai';
import { AppError } from '@/lib/errors';
import { computeIdeaUrlHash, deduplicateContentIdeas } from '@/lib/linkedin/sources';
import { fetchTargetCompanyNewsIdeas } from '@/lib/linkedin/sources/news-engine';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { linkedinRepository } from '@/repositories/linkedin.repository';
import { targetRepository } from '@/repositories/target.repository';
import { targetCreateSchema } from '@/lib/validators/linkedin';
import type { ServiceActor } from '@/services/linkedin.service';
import type {
  ContentIdeaRecord,
  TargetBulkImportResult,
  TargetBulkImportRowError,
  TargetCreateInput,
  TargetOutreachInput,
  TargetOutreachResult,
  TargetRecord,
  TargetUpdateInput,
} from '@/types/linkedin';

const outreachAiSchema = z.object({
  connectionNote: z.string().trim().min(20).max(500),
  followUpMessage: z.string().trim().min(40).max(1600),
});

const companyPostIdeaAiSchema = z.object({
  title: z.string().trim().min(8).max(200),
  summary: z.string().trim().min(25).max(800),
});

/**
 * Guarantees LinkedIn connection notes remain strictly under the 300-character limit
 * without clipping awkwardly mid-word.
 */
export function enforceConnectionNoteLimit(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const maxAllowed = LINKEDIN_CONNECTION_NOTE_MAX_CHARS - 1; // strictly < 300 chars
  if (clean.length <= maxAllowed) return clean;

  const sliced = clean.slice(0, maxAllowed - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace > 180 ? sliced.slice(0, lastSpace) : sliced;
  return `${trimmed.replace(/[,;:\-–]+$/, '').trim()}…`;
}

export const targetService = {
  async listTargets(): Promise<TargetRecord[]> {
    return targetRepository.listTargets();
  },

  async getTargetDetail(id: string): Promise<{ target: TargetRecord; news: ContentIdeaRecord[] }> {
    const target = await targetRepository.findTargetById(id);
    if (!target) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Target company not found.', 404);
    }
    const news = await linkedinRepository.listIdeasByCompany(target.id, 12);
    return { target, news };
  },

  async createTarget(input: TargetCreateInput, actor: ServiceActor): Promise<TargetRecord> {
    const created = await targetRepository.createTarget(input);
    await auditLogRepository.record({
      action: 'target.update',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Added target company "${created.company}"`,
    });
    return created;
  },

  async updateTarget(
    id: string,
    patch: TargetUpdateInput,
    actor: ServiceActor,
  ): Promise<TargetRecord> {
    const updated = await targetRepository.updateTarget(id, patch);
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Target company not found.', 404);
    }
    await auditLogRepository.record({
      action: 'target.update',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Updated target company "${updated.company}" (status: ${updated.status})`,
    });
    return updated;
  },

  async deleteTarget(id: string, actor: ServiceActor): Promise<void> {
    const existing = await targetRepository.findTargetById(id);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Target company not found.', 404);
    }
    await targetRepository.deleteTarget(id);
    await auditLogRepository.record({
      action: 'target.update',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Deleted target company "${existing.company}"`,
    });
  },

  async refreshCompanyNews(
    id: string,
  ): Promise<{ target: TargetRecord; news: ContentIdeaRecord[]; inserted: number }> {
    const target = await targetRepository.findTargetById(id);
    if (!target) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Target company not found.', 404);
    }

    const rawIdeas = await fetchTargetCompanyNewsIdeas(target);
    const deduped = deduplicateContentIdeas(rawIdeas);
    const upsertResult = await linkedinRepository.upsertIdeas(deduped);
    await targetRepository.touchNewsFetchedAt(target.id);

    const [updatedTarget, news] = await Promise.all([
      targetRepository.findTargetById(target.id),
      linkedinRepository.listIdeasByCompany(target.id, 12),
    ]);

    return {
      target: updatedTarget ?? target,
      news,
      inserted: upsertResult.inserted,
    };
  },

  async generateOutreachMessage(
    id: string,
    input: TargetOutreachInput,
  ): Promise<TargetOutreachResult> {
    const { target, news } = await this.getTargetDetail(id);
    const recentHeadlines = news
      .slice(0, 3)
      .map((item) => `- ${item.title} (${item.url})`)
      .join('\n');

    const prompt = [
      `Target Company: ${target.company}`,
      target.website ? `Website: ${target.website}` : '',
      target.techStack.length > 0 ? `Company Tech Stack: ${target.techStack.join(', ')}` : '',
      target.rolesOfInterest.length > 0
        ? `Roles of Interest: ${target.rolesOfInterest.join(', ')}`
        : '',
      input.targetRole ? `Specific Role Focus: ${input.targetRole}` : '',
      input.contactName ? `Recipient Name: ${input.contactName}` : '',
      input.contactRole ? `Recipient Role: ${input.contactRole}` : '',
      input.angle ? `Personalization Angle: ${input.angle}` : '',
      target.notes ? `Internal Notes: ${target.notes}` : '',
      recentHeadlines ? `Recent Company News:\n${recentHeadlines}` : '',
      '',
      'SENDER: Abhishek Garg — Senior AI Engineer at Bajaj Finserv (Python conversational AI microservices, OpenAI/Claude orchestration, Azure DevOps) & Senior Full Stack Engineer (Next.js, React, TypeScript, Node.js, MongoDB, PostgreSQL, Redis).',
      '',
      'Generate TWO messages:',
      '1. connectionNote: LinkedIn connection request note. MUST be strictly under 290 characters (hard platform cap is 300). Warm, specific, peer-level, zero desperation.',
      '2. followUpMessage: Short follow-up DM after they accept (90-140 words). Value-first, referencing a relevant engineering topic or stack overlap, with a low-friction closing question.',
      '',
      'Return ONLY JSON: { "connectionNote": string, "followUpMessage": string }',
    ]
      .filter(Boolean)
      .join('\n');

    const result = await generate({
      task: 'linkedin-post',
      system:
        'You write concise, authentic senior-engineer LinkedIn outreach messages. Never sound transactional, never fabricate shared history, and strictly respect LinkedIn character limits.',
      prompt,
      json: outreachAiSchema,
    });

    const note = enforceConnectionNoteLimit(result.data?.connectionNote ?? '');
    const followUp = (result.data?.followUpMessage ?? '').trim();

    return {
      connectionNote: note,
      connectionNoteChars: note.length,
      followUpMessage: followUp,
      provider: result.provider,
    };
  },

  async generateCompanyPostIdea(
    id: string,
  ): Promise<{ idea: ContentIdeaRecord; target: TargetRecord }> {
    const { target, news } = await this.getTargetDetail(id);
    const latestNews = news[0];

    const prompt = [
      `Create ONE high-signal LinkedIn post angle inspired by ${target.company}'s engineering or product direction.`,
      `Company stack: ${target.techStack.join(', ') || 'Modern full-stack & AI'}`,
      `Company notes: ${target.notes || 'High-growth engineering organization'}`,
      latestNews ? `Latest company news: ${latestNews.title} — ${latestNews.summary}` : '',
      'Author: Abhishek Garg (Senior AI & Full Stack Engineer: Next.js, TypeScript, Node.js, Python, Production LLMs).',
      'RULE: Value-first engineering/product insight — NOT asking for a job or pitching yourself for hiring.',
      'Return ONLY JSON: { "title": string, "summary": string }',
    ]
      .filter(Boolean)
      .join('\n');

    const result = await generate({
      task: 'linkedin-post',
      system: 'You propose concise, insightful LinkedIn post angles for senior engineers.',
      prompt,
      json: companyPostIdeaAiSchema,
    });

    const title = result.data?.title || `Engineering lessons from ${target.company}’s stack`;
    const summary =
      result.data?.summary ||
      `Analyzing how ${target.company} scales ${target.techStack.slice(0, 3).join(', ')} and what translates to production AI/full-stack systems.`;
    const sourceUrl =
      latestNews?.url ||
      target.website ||
      `https://targets.abhishekgarg.dev/${encodeURIComponent(target.id)}/${Date.now()}`;

    const uniqueUrl = `${sourceUrl}${sourceUrl.includes('?') ? '&' : '?'}angle=${Date.now()}`;
    const urlHash = computeIdeaUrlHash(uniqueUrl);

    await linkedinRepository.upsertIdeas([
      {
        urlHash,
        sourceType: 'target-company',
        sourceLabel: `${target.company} · AI Angle`,
        title,
        url: latestNews?.url || target.website || 'https://www.linkedin.com',
        summary,
        publishedAt: new Date().toISOString(),
        score: 94,
        companyId: target.id,
        companyName: target.company,
      },
    ]);

    const companyIdeas = await linkedinRepository.listIdeasByCompany(target.id, 10);
    const saved =
      companyIdeas.find((item) => item.urlHash === urlHash) ??
      companyIdeas[0] ?? {
        id: `idea-${Date.now()}`,
        urlHash,
        sourceType: 'target-company',
        sourceLabel: `${target.company} · AI Angle`,
        title,
        url: latestNews?.url || target.website || 'https://www.linkedin.com',
        summary,
        publishedAt: new Date().toISOString(),
        score: 94,
        used: false,
        companyId: target.id,
        companyName: target.company,
        createdAt: new Date().toISOString(),
      };

    return { idea: saved, target };
  },

  /**
   * Validates and optionally bulk-inserts multiple target companies from JSON.
   */
  async importTargets(
    input: { items: unknown[]; skipDuplicates?: boolean; dryRun?: boolean },
    actor: ServiceActor,
  ): Promise<TargetBulkImportResult> {
    const skipDuplicates = input.skipDuplicates !== false;
    const dryRun = Boolean(input.dryRun);
    const existing = await targetRepository.listTargets();
    const seenCompanies = new Set(existing.map((t) => t.company.trim().toLowerCase()));

    const errors: TargetBulkImportRowError[] = [];
    const validToInsert: TargetCreateInput[] = [];
    const duplicateCompanies: string[] = [];

    input.items.forEach((rawItem, idx) => {
      const parsed = targetCreateSchema.safeParse(rawItem);
      const rawCompany =
        rawItem && typeof rawItem === 'object' && 'company' in rawItem
          ? String((rawItem as { company?: unknown }).company ?? '').trim()
          : '';

      if (!parsed.success) {
        errors.push({
          rowIndex: idx + 1,
          company: rawCompany || `Row #${idx + 1}`,
          issues: parsed.error.issues.map(
            (issue) => `${issue.path.length > 0 ? `${issue.path.join('.')}: ` : ''}${issue.message}`,
          ),
        });
        return;
      }

      const normalizedName = parsed.data.company.trim().toLowerCase();
      if (skipDuplicates && seenCompanies.has(normalizedName)) {
        duplicateCompanies.push(parsed.data.company);
        return;
      }

      seenCompanies.add(normalizedName);
      validToInsert.push(parsed.data);
    });

    if (dryRun || errors.length > 0) {
      return {
        total: input.items.length,
        validCount: validToInsert.length,
        invalidCount: errors.length,
        skippedDuplicates: duplicateCompanies.length,
        duplicateCompanies,
        createdCount: 0,
        committed: false,
        created: [],
        errors,
      };
    }

    const created: TargetRecord[] = [];
    for (const item of validToInsert) {
      created.push(await targetRepository.createTarget(item));
    }

    if (created.length > 0) {
      await auditLogRepository.record({
        action: 'target.update',
        outcome: 'success',
        actorEmail: actor.email,
        ipHash: actor.ipHash,
        userAgent: actor.userAgent,
        reason: `Imported ${created.length} target company record(s) via JSON (${duplicateCompanies.length} duplicate(s) skipped)`,
      });
    }

    return {
      total: input.items.length,
      validCount: validToInsert.length,
      invalidCount: 0,
      skippedDuplicates: duplicateCompanies.length,
      duplicateCompanies,
      createdCount: created.length,
      committed: true,
      created,
      errors: [],
    };
  },
};
