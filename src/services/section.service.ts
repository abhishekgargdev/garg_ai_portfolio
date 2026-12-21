import { revalidatePath } from 'next/cache';
import { CACHE_KEYS, CACHE_TTL } from '@/constants/cache';
import { AppError } from '@/lib/errors';
import { getOrSet, invalidate } from '@/lib/cache';
import { generate } from '@/lib/ai';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { sectionRepository } from '@/repositories/section.repository';
import { getSectionConfig } from '@/sections/registry';
import type { AuditLogAction } from '@/types/auth';
import type {
  AiSuggestMode,
  AiSuggestResponse,
  ContentStatus,
  ImportMode,
  ImportResult,
  ImportRowError,
  SectionConfig,
  SectionDocumentBase,
} from '@/types/section';
import type { PaginationParams } from '@/types/api';

function requireSectionConfig(sectionKey: string): SectionConfig {
  const config = getSectionConfig(sectionKey);
  if (!config) {
    throw AppError.notFound(`Unknown section "${sectionKey}"`);
  }
  return config;
}

function splitMetaAndPayload(raw: Record<string, unknown>): {
  id?: string;
  meta: { status?: ContentStatus; visible?: boolean; order?: number };
  payloadInput: Record<string, unknown>;
} {
  const payloadInput = { ...raw };
  const meta: { status?: ContentStatus; visible?: boolean; order?: number } = {};
  const id = typeof payloadInput._id === 'string' && payloadInput._id.trim() ? payloadInput._id : undefined;

  if (payloadInput.status === 'draft' || payloadInput.status === 'published') {
    meta.status = payloadInput.status;
  }
  if (typeof payloadInput.visible === 'boolean') {
    meta.visible = payloadInput.visible;
  }
  if (typeof payloadInput.order === 'number' && Number.isInteger(payloadInput.order)) {
    meta.order = payloadInput.order;
  }

  delete payloadInput.status;
  delete payloadInput.visible;
  delete payloadInput.order;
  delete payloadInput._id;
  delete payloadInput.sectionKey;
  delete payloadInput.version;
  delete payloadInput.versions;
  delete payloadInput.createdAt;
  delete payloadInput.updatedAt;

  return { id, meta, payloadInput };
}

/**
 * Invalidates both generic section caches and dedicated public portfolio cache keys.
 */
export async function invalidateSectionPublicCaches(sectionKey: string): Promise<void> {
  const normalized = sectionKey.toLowerCase();
  const keys = new Set<string>([
    CACHE_KEYS.publicSectionPrefix(normalized),
    CACHE_KEYS.publicSettings(),
    CACHE_KEYS.publicHome(),
    CACHE_KEYS.chatKnowledgeSnapshot(),
  ]);

  switch (normalized) {
    case 'profile':
      keys.add(CACHE_KEYS.publicProfile());
      keys.add(CACHE_KEYS.publicAbout());
      keys.add(CACHE_KEYS.publicCareerClock());
      break;
    case 'journey':
      keys.add('cache:public:journey');
      break;
    case 'beyond':
    case 'beyond-the-code':
      keys.add('cache:public:beyond');
      keys.add(CACHE_KEYS.publicSectionPrefix('beyond-the-code'));
      break;
    case 'experience':
      keys.add(CACHE_KEYS.publicExperience());
      break;
    case 'education':
      keys.add(CACHE_KEYS.publicEducation());
      break;
    case 'certifications':
      keys.add('cache:public:certifications');
      break;
    case 'achievements':
      keys.add('cache:public:achievements');
      break;
    case 'testimonials':
      keys.add('cache:public:testimonials');
      break;
    case 'skills':
      keys.add('cache:public:skills');
      break;
    case 'projects':
      keys.add('cache:public:projects');
      keys.add('cache:public:project:');
      break;
    case 'articles':
      keys.add('cache:public:articles');
      keys.add('cache:public:article:');
      break;
    default:
      break;
  }

  await Promise.all(Array.from(keys).map((key) => invalidate(key)));

  try {
    revalidatePath('/');
    revalidatePath('/projects');
    revalidatePath('/articles');
  } catch {
    // Non-Next execution contexts (e.g. CLI scripts or unit tests) have no request store
  }
}

async function recordSectionAudit(
  action: AuditLogAction,
  sectionKey: string,
  actorEmail: string | undefined,
  reason: string,
): Promise<void> {
  await auditLogRepository.record({
    action,
    outcome: 'success',
    actorEmail: actorEmail ?? 'admin',
    ipHash: 'admin-session',
    userAgent: 'section-manager',
    reason: `[${sectionKey}] ${reason}`.slice(0, 200),
  });
}

const STRICT_TRUTHFULNESS_GUARDRAIL = [
  'CRITICAL TRUTHFULNESS RULES:',
  '- NEVER invent career facts, dates, companies, metrics, percentages, user counts, or credentials.',
  '- If a numeric metric or fact is missing or unknown from the user notes/draft, set that numeric value to null (or keep the current value) and add an entry in a top-level "_notes" object explaining "needs your input".',
  '- Keep tone sharp, senior-engineer level, concise, and concrete.',
].join('\n');

export const sectionService = {
  getConfig(sectionKey: string): SectionConfig {
    return requireSectionConfig(sectionKey);
  },

  async listAdmin(
    sectionKey: string,
    opts: { search?: string; status?: 'all' | ContentStatus; pagination: PaginationParams },
  ) {
    requireSectionConfig(sectionKey);
    return sectionRepository.listAdmin({
      sectionKey,
      search: opts.search,
      status: opts.status,
      skip: opts.pagination.skip,
      limit: opts.pagination.limit,
    });
  },

  async listPublicCached(sectionKey: string): Promise<{
    items: SectionDocumentBase[];
    cached: boolean;
  }> {
    requireSectionConfig(sectionKey);
    const cacheKey = CACHE_KEYS.publicSection(sectionKey);
    const result = await getOrSet<SectionDocumentBase[]>(
      cacheKey,
      CACHE_TTL.PUBLIC_SECTION_SECONDS,
      () => sectionRepository.listPublic(sectionKey),
      [CACHE_KEYS.publicSectionPrefix(sectionKey)],
    );
    return { items: result.value, cached: result.cached };
  },

  async getById(sectionKey: string, id: string): Promise<SectionDocumentBase> {
    requireSectionConfig(sectionKey);
    const item = await sectionRepository.findById(sectionKey, id);
    if (!item) {
      throw AppError.notFound('Item not found');
    }
    return item;
  },

  async checkSlug(
    sectionKey: string,
    slug: string,
    excludeId?: string,
  ): Promise<{ slug: string; available: boolean }> {
    requireSectionConfig(sectionKey);
    const normalized = slug.trim().toLowerCase();
    if (!normalized) {
      return { slug: normalized, available: false };
    }
    const available = await sectionRepository.isSlugAvailable(sectionKey, normalized, excludeId);
    return { slug: normalized, available };
  },

  async create(
    sectionKey: string,
    rawBody: Record<string, unknown>,
    actorEmail?: string,
  ): Promise<SectionDocumentBase> {
    const config = requireSectionConfig(sectionKey);
    const { meta, payloadInput } = splitMetaAndPayload(rawBody);
    const parsedPayload = config.zodSchema.parse(payloadInput) as Record<string, unknown>;
    const created = await sectionRepository.create(sectionKey, parsedPayload, meta);
    await invalidateSectionPublicCaches(sectionKey);
    await recordSectionAudit(
      meta.status === 'published' ? 'section.publish' : 'section.create',
      sectionKey,
      actorEmail,
      `Created item ${created._id}`,
    );
    return created;
  },

  async update(
    sectionKey: string,
    id: string,
    rawBody: Record<string, unknown>,
    actorEmail?: string,
  ): Promise<SectionDocumentBase> {
    const config = requireSectionConfig(sectionKey);
    const { meta, payloadInput } = splitMetaAndPayload(rawBody);
    const parsedPayload = config.zodSchema.parse(payloadInput) as Record<string, unknown>;
    const updated = await sectionRepository.update(sectionKey, id, parsedPayload, meta);
    await invalidateSectionPublicCaches(sectionKey);
    await recordSectionAudit(
      meta.status === 'published' ? 'section.publish' : 'section.update',
      sectionKey,
      actorEmail,
      `Updated item ${id} to v${updated.version}`,
    );
    return updated;
  },

  async duplicate(
    sectionKey: string,
    id: string,
    actorEmail?: string,
  ): Promise<SectionDocumentBase> {
    requireSectionConfig(sectionKey);
    const created = await sectionRepository.duplicate(sectionKey, id);
    await invalidateSectionPublicCaches(sectionKey);
    await recordSectionAudit(
      'section.duplicate',
      sectionKey,
      actorEmail,
      `Duplicated item ${id} -> ${created._id}`,
    );
    return created;
  },

  async publishAction(
    sectionKey: string,
    id: string,
    input: {
      action: 'publish' | 'unpublish' | 'toggle-visibility' | 'revert';
      version?: number;
      visible?: boolean;
    },
    actorEmail?: string,
  ): Promise<SectionDocumentBase> {
    requireSectionConfig(sectionKey);
    const existing = await sectionRepository.findById(sectionKey, id);
    if (!existing) {
      throw AppError.notFound('Item not found');
    }

    let updated: SectionDocumentBase;
    let auditAction: AuditLogAction = 'section.update';
    let detail = `Updated ${id}`;

    if (input.action === 'revert') {
      if (!input.version) {
        throw AppError.validation('version is required for revert action');
      }
      updated = await sectionRepository.revertToVersion(sectionKey, id, input.version);
      auditAction = 'section.revert';
      detail = `Reverted ${id} to v${input.version}`;
    } else {
      const { payloadInput } = splitMetaAndPayload(existing);
      const nextStatus: ContentStatus =
        input.action === 'publish'
          ? 'published'
          : input.action === 'unpublish'
            ? 'draft'
            : existing.status;
      const nextVisible =
        input.action === 'toggle-visibility'
          ? (input.visible ?? !existing.visible)
          : existing.visible;

      updated = await sectionRepository.update(sectionKey, id, payloadInput, {
        status: nextStatus,
        visible: nextVisible,
        order: existing.order,
      });

      if (input.action === 'publish') {
        auditAction = 'section.publish';
        detail = `Published ${id}`;
      } else if (input.action === 'unpublish') {
        auditAction = 'section.unpublish';
        detail = `Unpublished ${id}`;
      } else {
        detail = `Visibility set to ${nextVisible} on ${id}`;
      }
    }

    await invalidateSectionPublicCaches(sectionKey);
    await recordSectionAudit(auditAction, sectionKey, actorEmail, detail);
    return updated;
  },

  async delete(sectionKey: string, id: string, actorEmail?: string): Promise<void> {
    requireSectionConfig(sectionKey);
    await sectionRepository.delete(sectionKey, id);
    await invalidateSectionPublicCaches(sectionKey);
    await recordSectionAudit('section.delete', sectionKey, actorEmail, `Deleted ${id}`);
  },

  async bulkAction(
    sectionKey: string,
    ids: string[],
    action: 'publish' | 'draft' | 'show' | 'hide' | 'delete',
    actorEmail?: string,
  ): Promise<{ affected: number }> {
    requireSectionConfig(sectionKey);
    const affected = await sectionRepository.bulkUpdate(sectionKey, ids, action);
    await invalidateSectionPublicCaches(sectionKey);
    await recordSectionAudit(
      'section.bulk',
      sectionKey,
      actorEmail,
      `Bulk ${action} on ${affected} item(s)`,
    );
    return { affected };
  },

  async reorder(sectionKey: string, orderedIds: string[], actorEmail?: string): Promise<void> {
    requireSectionConfig(sectionKey);
    await sectionRepository.reorder(sectionKey, orderedIds);
    await invalidateSectionPublicCaches(sectionKey);
    await recordSectionAudit(
      'section.update',
      sectionKey,
      actorEmail,
      `Reordered ${orderedIds.length} item(s)`,
    );
  },

  async exportJson(sectionKey: string): Promise<SectionDocumentBase[]> {
    requireSectionConfig(sectionKey);
    return sectionRepository.exportAll(sectionKey);
  },

  getSampleJson(sectionKey: string): Record<string, unknown>[] {
    const config = requireSectionConfig(sectionKey);
    return config.sampleJson;
  },

  async importJson(
    sectionKey: string,
    items: Record<string, unknown>[],
    commit: boolean,
    mode: ImportMode = 'merge',
    actorEmail?: string,
  ): Promise<ImportResult> {
    const config = requireSectionConfig(sectionKey);
    const errors: ImportRowError[] = [];
    const validRows: Array<{
      id?: string;
      slug?: string;
      meta: { status?: ContentStatus; visible?: boolean; order?: number };
      payload: Record<string, unknown>;
    }> = [];

    items.forEach((rawRow, idx) => {
      const { id, meta, payloadInput } = splitMetaAndPayload(rawRow);
      const parsed = config.zodSchema.safeParse(payloadInput);
      if (!parsed.success) {
        errors.push({
          row: idx + 1,
          errors: parsed.error.issues.map(
            (issue) => `${issue.path.join('.') || 'field'}: ${issue.message}`,
          ),
        });
      } else {
        const data = parsed.data as Record<string, unknown>;
        const slug = typeof data.slug === 'string' && data.slug.trim() ? data.slug.trim() : undefined;
        validRows.push({ id, slug, meta, payload: data });
      }
    });

    if (!commit || errors.length > 0) {
      return {
        committed: false,
        mode,
        validCount: validRows.length,
        errorCount: errors.length,
        errors,
      };
    }

    let replacedCount = 0;
    const createdIds: string[] = [];
    const updatedIds: string[] = [];

    if (mode === 'replace') {
      replacedCount = await sectionRepository.deleteAll(sectionKey);
      for (let i = 0; i < validRows.length; i += 1) {
        const row = validRows[i];
        const created = await sectionRepository.create(sectionKey, row.payload, {
          ...row.meta,
          order: row.meta.order ?? i,
        });
        createdIds.push(created._id);
      }
    } else {
      for (const row of validRows) {
        let existing: SectionDocumentBase | null = null;
        if (row.id) {
          try {
            existing = await sectionRepository.findById(sectionKey, row.id);
          } catch {
            existing = null;
          }
        }
        if (!existing && row.slug) {
          existing = await sectionRepository.findBySlug(sectionKey, row.slug);
        }

        if (existing) {
          const updated = await sectionRepository.update(
            sectionKey,
            existing._id,
            row.payload,
            row.meta,
          );
          updatedIds.push(updated._id);
        } else {
          const created = await sectionRepository.create(sectionKey, row.payload, row.meta);
          createdIds.push(created._id);
        }
      }
    }

    await invalidateSectionPublicCaches(sectionKey);
    await recordSectionAudit(
      'section.import',
      sectionKey,
      actorEmail,
      `Imported ${validRows.length} row(s) via ${mode} (${createdIds.length} created, ${updatedIds.length} updated)`,
    );

    return {
      committed: true,
      mode,
      validCount: validRows.length,
      errorCount: 0,
      errors: [],
      createdIds,
      updatedIds,
      replacedCount,
    };
  },

  async aiSuggest(
    sectionKey: string,
    input: {
      mode?: AiSuggestMode;
      rawText?: string;
      targetRole?: string;
      currentDraft?: Record<string, unknown>;
      tweak?: string;
    },
  ): Promise<AiSuggestResponse> {
    const config = requireSectionConfig(sectionKey);
    const mode: AiSuggestMode = input.mode ?? 'generate';
    const rawText = (input.rawText ?? '').trim();

    if (mode === 'generate' && rawText.length < 5) {
      throw AppError.validation('Please provide at least 5 characters of source notes.');
    }
    if (mode === 'job-target' && (!input.targetRole || input.targetRole.trim().length < 2)) {
      throw AppError.validation('Please provide a target role (e.g., Staff AI Engineer).');
    }

    const modeDirective =
      mode === 'improve'
        ? 'MODE: IMPROVE EXISTING. Strengthen wording with sharp senior-engineering action verbs, clarify architectural ownership, and quantify impact strictly where numbers already exist in the current draft or notes. Never fabricate metrics; set unknown metrics to null with note "needs your input".'
        : mode === 'job-target'
          ? `MODE: GENERATE FOR JOB TARGET. Tailor emphasis, phrasing, and highlights specifically for the target role: "${input.targetRole?.trim()}". Highlight directly relevant skills and truthful outcomes without inventing unverified facts.`
          : 'MODE: GENERATE FROM NOTES. Extract structured portfolio content grounded strictly in the provided notes. Leave unknown metrics as null with note "needs your input".';

    const promptParts = [
      `Section: ${config.label} (${config.singularLabel})`,
      modeDirective,
    ];

    if (rawText) {
      promptParts.push(`Source notes / context:\n${rawText}`);
    }
    if (input.currentDraft && Object.keys(input.currentDraft).length > 0) {
      promptParts.push(`Current draft JSON:\n${JSON.stringify(input.currentDraft, null, 2)}`);
    }
    if (input.tweak) {
      promptParts.push(`Additional refinement instruction: ${input.tweak}`);
    }

    const result = await generate({
      task: 'content-suggest',
      system: `${config.aiPromptTemplate}\n\n${STRICT_TRUTHFULNESS_GUARDRAIL}`,
      prompt: promptParts.join('\n\n'),
      json: config.zodSchema,
      temperature: 0.25,
    });

    const rawSuggestion = (result.data ?? {}) as Record<string, unknown>;
    const notes: Record<string, string> = {};
    if (rawSuggestion._notes && typeof rawSuggestion._notes === 'object') {
      for (const [key, val] of Object.entries(rawSuggestion._notes as Record<string, unknown>)) {
        if (typeof val === 'string') notes[key] = val;
      }
      delete rawSuggestion._notes;
    }

    // Detect null fields automatically so UI clearly highlights "needs your input"
    for (const [key, val] of Object.entries(rawSuggestion)) {
      if (val === null && !notes[key]) {
        notes[key] = 'needs your input';
      }
    }

    return {
      suggestion: rawSuggestion,
      notes,
      provider: result.provider,
      keyIndex: result.keyIndex ?? `${result.provider}:#1`,
      latencyMs: result.latencyMs,
      tokens: result.tokens,
      mode,
    };
  },
};
