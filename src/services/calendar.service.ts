import crypto from 'node:crypto';
import { z } from 'zod';
import { getPublicSiteUrl } from '@/config/env';
import { CACHE_KEYS } from '@/constants/cache';
import {
  CALENDAR_DEFAULTS,
  PUBLIC_SAFE_CALENDAR_TYPES,
  type CalendarEventType,
  type CalendarFilterVisibility,
  type CalendarVisibility,
  type PublicSafeCalendarEventType,
} from '@/constants/calendar';
import { ERROR_CODES } from '@/constants/errors';
import { LINKEDIN_MAX_HASHTAGS } from '@/constants/linkedin';
import { generate } from '@/lib/ai';
import {
  CALENDAR_SOURCE_ADAPTERS,
  buildUtcRangeForDateKeys,
  type CalendarSourceAdapter,
} from '@/lib/calendar/adapters';
import { invalidateCalendarCache } from '@/lib/calendar/cache';
import { buildCalendarCsv, buildIcsFeed } from '@/lib/calendar/ics';
import { sha256Hex } from '@/lib/crypto';
import { AppError } from '@/lib/errors';
import {
  addDaysToDateKey,
  diffDateKeys,
  getTodayInTimezone,
  resolveValidTimezone,
} from '@/lib/linkedin/timezone';
import { logger } from '@/lib/logger';
import { getRedis } from '@/lib/redis';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { calendarRepository } from '@/repositories/calendar.repository';
import { linkedinSchedulerRepository } from '@/repositories/linkedin-scheduler.repository';
import { linkedinRepository } from '@/repositories/linkedin.repository';
import { newsRepository } from '@/repositories/news.repository';
import { linkedinSchedulerService } from '@/services/linkedinScheduler.service';
import type {
  CalendarAttentionStrip,
  CalendarDaySummary,
  CalendarEventCreateInput,
  CalendarEventDto,
  CalendarEventsResponse,
  CalendarEventUpdateInput,
  CalendarPresetCreateInput,
  CalendarPresetRecord,
  CalendarRescheduleInput,
  CalendarRescheduleResult,
  CalendarSettingsPatchInput,
  CalendarSettingsRecord,
  CalendarSummaryResponse,
  CustomCalendarEventRecord,
} from '@/types/calendar';
import type { LinkedinPostRecord } from '@/types/linkedin';

export interface CalendarActor {
  email: string;
  ipHash: string;
  userAgent: string;
}

export interface GetCalendarEventsParams {
  from: string;
  to: string;
  types?: CalendarEventType[];
  statuses?: string[];
  sources?: string[];
  tags?: string[];
  q?: string;
  visibility: CalendarVisibility;
  visibilityFilter?: CalendarFilterVisibility;
  onlyAttention?: boolean;
}

const PUBLIC_SAFE_SET = new Set<string>(PUBLIC_SAFE_CALENDAR_TYPES);

const aiDayPostSchema = z.object({
  title: z.string().min(4).max(160),
  hook: z.string().min(4).max(400),
  body: z.string().min(40).max(2900),
  hashtags: z.array(z.string()).max(8).default([]),
  imageIdea: z.string().max(500).default(''),
});

export interface CalendarServiceDeps {
  adapters: readonly CalendarSourceAdapter[];
  calendarRepo: typeof calendarRepository;
  schedulerRepo: typeof linkedinSchedulerRepository;
  schedulerService: typeof linkedinSchedulerService;
  linkedinRepo: typeof linkedinRepository;
  newsRepo: typeof newsRepository;
  auditRepo: typeof auditLogRepository;
  redis: ReturnType<typeof getRedis>;
  now: () => Date;
  siteUrl: () => string;
}

function buildCacheHash(payload: Record<string, unknown>): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex')
    .slice(0, 24);
}

function matchesTextQuery(event: CalendarEventDto, qLower: string): boolean {
  if (!qLower) return true;
  const hay = [
    event.title,
    event.subtitle,
    event.description ?? '',
    event.tags.join(' '),
    event.type,
    event.status,
    event.sourceModel,
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(qLower);
}

export { invalidateCalendarCache };

export class CalendarService {
  private readonly deps: CalendarServiceDeps;

  constructor(overrides?: Partial<CalendarServiceDeps>) {
    this.deps = {
      adapters: overrides?.adapters ?? CALENDAR_SOURCE_ADAPTERS,
      calendarRepo: overrides?.calendarRepo ?? calendarRepository,
      schedulerRepo: overrides?.schedulerRepo ?? linkedinSchedulerRepository,
      schedulerService: overrides?.schedulerService ?? linkedinSchedulerService,
      linkedinRepo: overrides?.linkedinRepo ?? linkedinRepository,
      newsRepo: overrides?.newsRepo ?? newsRepository,
      auditRepo: overrides?.auditRepo ?? auditLogRepository,
      redis: overrides?.redis ?? getRedis(),
      now: overrides?.now ?? (() => new Date()),
      siteUrl: overrides?.siteUrl ?? getPublicSiteUrl,
    };
  }

  private async getCacheVersion(): Promise<string> {
    try {
      const val = await this.deps.redis.get<string | number>(CACHE_KEYS.calendarVersion());
      return val !== null && val !== undefined ? String(val) : '1';
    } catch {
      return '1';
    }
  }

  private validateRange(from: string, to: string): void {
    if (from > to) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Start date (from) must be on or before end date (to).',
        400,
      );
    }
    const span = diffDateKeys(to, from);
    if (span > CALENDAR_DEFAULTS.MAX_RANGE_DAYS) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        `Requested date range (${span} days) exceeds maximum of ${CALENDAR_DEFAULTS.MAX_RANGE_DAYS} days.`,
        400,
      );
    }
  }

  private async resolveEffectiveTimezone(): Promise<{
    timezone: string;
    publicEnabled: boolean;
    publicTypes: PublicSafeCalendarEventType[];
    quietDates: string[];
    savedPresets: CalendarPresetRecord[];
  }> {
    const [calSettings, schedulerSettings] = await Promise.all([
      this.deps.calendarRepo.getSettings(),
      this.deps.schedulerRepo.getSettings().catch(() => null),
    ]);
    const timezone = resolveValidTimezone(
      calSettings.timezone || schedulerSettings?.timezone || CALENDAR_DEFAULTS.TIMEZONE,
    );
    return {
      timezone,
      publicEnabled: calSettings.publicEnabled,
      publicTypes: calSettings.publicTypes,
      quietDates: schedulerSettings?.quietDates ?? [],
      savedPresets: calSettings.savedPresets,
    };
  }

  /**
   * Fetches aggregated, normalized calendar events across all registered source adapters.
   * Strictly enforces public-safe server filtering when visibility === 'public'.
   */
  async getEvents(params: GetCalendarEventsParams): Promise<CalendarEventsResponse> {
    this.validateRange(params.from, params.to);
    const config = await this.resolveEffectiveTimezone();

    if (params.visibility === 'public' && !config.publicEnabled) {
      return {
        from: params.from,
        to: params.to,
        timezone: config.timezone,
        visibility: 'public',
        publicEnabled: false,
        events: [],
        countsByType: {},
        availableTags: [],
        availableSources: [],
        quietDates: [],
      };
    }

    // Server-enforced allowlist for public visibility: NEVER allow internal types
    const allowedPublicTypes = new Set<string>(
      config.publicTypes.filter((t) => PUBLIC_SAFE_SET.has(t)),
    );

    const normalizedTypes = (params.types ?? [])
      .filter((t) => (params.visibility === 'public' ? allowedPublicTypes.has(t) : true))
      .sort();
    const normalizedStatuses = (params.statuses ?? []).map((s) => s.toLowerCase()).sort();
    const normalizedSources = (params.sources ?? []).sort();
    const normalizedTags = (params.tags ?? []).map((t) => t.toLowerCase()).sort();
    const qLower = (params.q ?? '').trim().toLowerCase();
    const visibilityFilter =
      params.visibility === 'public' ? 'public' : (params.visibilityFilter ?? 'all');
    const onlyAttention = params.visibility === 'public' ? false : Boolean(params.onlyAttention);

    const version = await this.getCacheVersion();
    const cacheHash = buildCacheHash({
      from: params.from,
      to: params.to,
      visibility: params.visibility,
      timezone: config.timezone,
      publicTypes: params.visibility === 'public' ? Array.from(allowedPublicTypes).sort() : [],
      types: normalizedTypes,
      statuses: normalizedStatuses,
      sources: normalizedSources,
      tags: normalizedTags,
      q: qLower,
      visibilityFilter,
      onlyAttention,
    });
    const cacheKey = CACHE_KEYS.calendarEvents(version, cacheHash);

    try {
      const cached = await this.deps.redis.get<CalendarEventsResponse>(cacheKey);
      if (cached && Array.isArray(cached.events)) {
        return cached;
      }
    } catch {
      // Cache miss fallback
    }

    const { fromUtc, toUtc } = buildUtcRangeForDateKeys(params.from, params.to);
    const selectedAdapters = this.deps.adapters.filter((adapter) => {
      if (params.visibility === 'public') {
        if (adapter.internalOnly) return false;
        if (!allowedPublicTypes.has(adapter.eventType) && adapter.eventType !== 'custom') {
          return false;
        }
      }
      if (normalizedTypes.length > 0 && adapter.eventType !== 'custom') {
        if (!normalizedTypes.includes(adapter.eventType)) return false;
      }
      return true;
    });

    const adapterCtx = {
      from: params.from,
      to: params.to,
      timezone: config.timezone,
      visibility: params.visibility,
      fromUtc,
      toUtc,
    };

    const rawBatches = await Promise.all(
      selectedAdapters.map(async (adapter) => {
        try {
          return await adapter.fetchEvents(adapterCtx);
        } catch (err) {
          logger.warn('Calendar source adapter failed', {
            adapter: adapter.id,
            error: err instanceof Error ? err.message : String(err),
          });
          return [] as CalendarEventDto[];
        }
      }),
    );

    // Flatten and enforce strict public-safety invariant on every event
    const allEvents = rawBatches.flat().filter((evt) => {
      if (params.visibility === 'public') {
        if (!evt.isPublic) return false;
        if (!PUBLIC_SAFE_SET.has(evt.type)) return false;
        if (!allowedPublicTypes.has(evt.type)) return false;
      }
      return true;
    });

    // Legend counts & filter facets computed across the date-range before narrow type/status filtering
    const countsByType: Partial<Record<CalendarEventType, number>> = {};
    const tagSet = new Set<string>();
    const sourceSet = new Set<string>();
    for (const evt of allEvents) {
      countsByType[evt.type] = (countsByType[evt.type] ?? 0) + 1;
      for (const tag of evt.tags) tagSet.add(tag);
      sourceSet.add(evt.sourceModel);
    }

    const filtered = allEvents
      .filter((evt) => {
        if (normalizedTypes.length > 0 && !normalizedTypes.includes(evt.type)) return false;
        if (
          normalizedStatuses.length > 0 &&
          !normalizedStatuses.includes(evt.status.toLowerCase())
        ) {
          return false;
        }
        if (normalizedSources.length > 0 && !normalizedSources.includes(evt.sourceModel)) {
          return false;
        }
        if (visibilityFilter === 'public' && !evt.isPublic) return false;
        if (visibilityFilter === 'private' && evt.isPublic) return false;
        if (onlyAttention && !evt.needsAttention) return false;
        if (normalizedTags.length > 0) {
          const evtTagsLower = new Set(evt.tags.map((t) => t.toLowerCase()));
          const hasMatch = normalizedTags.some((t) => evtTagsLower.has(t));
          if (!hasMatch) return false;
        }
        if (qLower && !matchesTextQuery(evt, qLower)) return false;
        return true;
      })
      .sort((a, b) => {
        const cmp = a.date.localeCompare(b.date);
        if (cmp !== 0) return cmp;
        return a.title.localeCompare(b.title);
      });

    let attentionStrip: CalendarAttentionStrip | undefined;
    if (params.visibility === 'admin') {
      attentionStrip = await this.buildAttentionStrip(config.timezone);
    }

    const response: CalendarEventsResponse = {
      from: params.from,
      to: params.to,
      timezone: config.timezone,
      visibility: params.visibility,
      publicEnabled: config.publicEnabled,
      events: filtered,
      countsByType,
      availableTags: Array.from(tagSet).sort(),
      availableSources: Array.from(sourceSet).sort(),
      quietDates: params.visibility === 'admin' ? config.quietDates : [],
      ...(attentionStrip ? { attentionStrip } : {}),
      ...(params.visibility === 'admin' ? { presets: config.savedPresets } : {}),
    };

    await this.deps.redis
      .set(cacheKey, response, { ex: CALENDAR_DEFAULTS.CACHE_TTL_SECONDS })
      .catch(() => undefined);

    return response;
  }

  private async buildAttentionStrip(timezone: string): Promise<CalendarAttentionStrip> {
    const today = getTodayInTimezone(this.deps.now(), timezone);
    const horizon = addDaysToDateKey(today, 30);
    const { fromUtc, toUtc } = buildUtcRangeForDateKeys(addDaysToDateKey(today, -30), horizon);

    const linkedinAdapter = this.deps.adapters.find((a) => a.eventType === 'linkedin_post');
    if (!linkedinAdapter) {
      return { upcomingScheduled: [], blockedItems: [], reviewWaiting: [] };
    }

    const recentAndUpcoming = await linkedinAdapter
      .fetchEvents({
        from: addDaysToDateKey(today, -30),
        to: horizon,
        timezone,
        visibility: 'admin',
        fromUtc,
        toUtc,
      })
      .catch(() => [] as CalendarEventDto[]);

    const upcomingScheduled = recentAndUpcoming
      .filter((e) => (e.status === 'scheduled' || e.status === 'approved') && e.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);

    const blockedItems = recentAndUpcoming
      .filter((e) => e.status === 'blocked' || e.status === 'failed')
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);

    const reviewWaiting = recentAndUpcoming
      .filter((e) => e.status === 'auto_draft')
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);

    return { upcomingScheduled, blockedItems, reviewWaiting };
  }

  /**
   * Computes daily activity counts for the year heatmap (contribution-style grid).
   */
  async getSummary(params: {
    from?: string;
    to?: string;
    year?: number;
    types?: CalendarEventType[];
    visibility: CalendarVisibility;
  }): Promise<CalendarSummaryResponse> {
    const config = await this.resolveEffectiveTimezone();
    const year = params.year ?? Number(getTodayInTimezone(this.deps.now(), config.timezone).slice(0, 4));
    const from = params.from ?? `${year}-01-01`;
    const to = params.to ?? `${year}-12-31`;
    this.validateRange(from, to);

    const version = await this.getCacheVersion();
    const cacheHash = buildCacheHash({
      from,
      to,
      visibility: params.visibility,
      types: (params.types ?? []).slice().sort(),
      timezone: config.timezone,
    });
    const cacheKey = CACHE_KEYS.calendarSummary(version, cacheHash);

    try {
      const cached = await this.deps.redis.get<CalendarSummaryResponse>(cacheKey);
      if (cached && Array.isArray(cached.days)) {
        return cached;
      }
    } catch {
      // Fallback
    }

    const result = await this.getEvents({
      from,
      to,
      types: params.types,
      visibility: params.visibility,
    });

    const dayMap = new Map<string, CalendarDaySummary>();
    for (const evt of result.events) {
      const start = evt.date < from ? from : evt.date;
      const end = evt.endDate && evt.endDate >= evt.date ? (evt.endDate > to ? to : evt.endDate) : start;
      // Cap multi-day expansion to 14 days for summary heatmaps to keep long ranges meaningful
      const span = Math.min(14, Math.max(0, diffDateKeys(end, start)));
      for (let i = 0; i <= span; i += 1) {
        const dk = addDaysToDateKey(start, i);
        const existing = dayMap.get(dk) ?? { date: dk, count: 0, byType: {} };
        existing.count += 1;
        existing.byType[evt.type] = (existing.byType[evt.type] ?? 0) + 1;
        dayMap.set(dk, existing);
      }
    }

    const days = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    const maxPerDay = days.reduce((m, d) => Math.max(m, d.count), 0);

    const summary: CalendarSummaryResponse = {
      from,
      to,
      timezone: config.timezone,
      totalEvents: result.events.length,
      maxPerDay,
      activeDays: days.length,
      days,
    };

    await this.deps.redis
      .set(cacheKey, summary, { ex: CALENDAR_DEFAULTS.CACHE_TTL_SECONDS })
      .catch(() => undefined);

    return summary;
  }

  async createCustomEvent(
    input: CalendarEventCreateInput,
    actor: CalendarActor,
  ): Promise<CustomCalendarEventRecord> {
    const created = await this.deps.calendarRepo.createEvent(input);
    await invalidateCalendarCache();
    await this.deps.auditRepo.record({
      action: 'calendar.event.create',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'CalendarEvent',
      entityId: created.id,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Created calendar event "${created.title}" on ${created.date}`,
    });
    return created;
  }

  async updateCustomEvent(
    id: string,
    patch: CalendarEventUpdateInput,
    actor: CalendarActor,
  ): Promise<CustomCalendarEventRecord> {
    const existing = await this.deps.calendarRepo.findEventById(id);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Calendar event not found.', 404);
    }
    const nextDate = patch.date ?? existing.date;
    const nextEnd = patch.endDate !== undefined ? patch.endDate : existing.endDate;
    if (nextEnd && nextEnd < nextDate) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'End date must be on or after start date.',
        400,
      );
    }

    const updated = await this.deps.calendarRepo.updateEvent(id, patch);
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Calendar event not found.', 404);
    }
    await invalidateCalendarCache();
    await this.deps.auditRepo.record({
      action: 'calendar.event.update',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'CalendarEvent',
      entityId: updated.id,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Updated calendar event "${updated.title}"`,
    });
    return updated;
  }

  async deleteCustomEvent(id: string, actor: CalendarActor): Promise<void> {
    const existing = await this.deps.calendarRepo.findEventById(id);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Calendar event not found.', 404);
    }
    const deleted = await this.deps.calendarRepo.deleteEvent(id);
    if (!deleted) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Calendar event not found.', 404);
    }
    await invalidateCalendarCache();
    await this.deps.auditRepo.record({
      action: 'calendar.event.delete',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'CalendarEvent',
      entityId: id,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Deleted calendar event "${existing.title}"`,
    });
  }

  /**
   * Handles drag-and-drop rescheduling on the Admin Calendar.
   * - For LinkedinPost: enforces scheduler caps, quiet dates, and past-date rules via LinkedinSchedulerService.
   * - For CalendarEvent: preserves multi-day duration when shifting to targetDate.
   */
  async rescheduleEvent(
    input: CalendarRescheduleInput,
    actor: CalendarActor,
  ): Promise<CalendarRescheduleResult> {
    const config = await this.resolveEffectiveTimezone();

    if (input.sourceModel === 'LinkedinPost') {
      const existing = await this.deps.linkedinRepo.findPostById(input.sourceId);
      if (!existing) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 'LinkedIn post not found.', 404);
      }
      const previousDate =
        existing.scheduledDate || getTodayInTimezone(this.deps.now(), config.timezone);

      const { post, warnings } = await this.deps.schedulerService.reschedulePost(
        input.sourceId,
        {
          scheduledDate: input.targetDate,
          preferredTime: existing.preferredTime,
          autopilot: existing.autopilot,
          approve: existing.approved,
          allowDuplicateOverride: false,
        },
        actor,
      );

      await invalidateCalendarCache();
      const adapter = this.deps.adapters.find((a) => a.eventType === 'linkedin_post');
      const refreshed = adapter
        ? (
            await adapter.fetchEvents({
              from: input.targetDate,
              to: input.targetDate,
              timezone: config.timezone,
              visibility: 'admin',
              ...buildUtcRangeForDateKeys(input.targetDate, input.targetDate),
            })
          ).find((e) => e.sourceId === post.id)
        : undefined;

      const fallbackDto: CalendarEventDto = refreshed ?? {
        id: `linkedin_post:${post.id}`,
        type: 'linkedin_post',
        title: post.title,
        subtitle: post.hook || post.body.slice(0, 120),
        date: post.scheduledDate || input.targetDate,
        endDate: null,
        allDay: !post.preferredTime,
        status: post.status,
        colorKey: 'sky',
        iconKey: 'linkedin',
        tags: post.hashtags.map((h) => h.replace(/^#/, '')),
        url: `/admin/linkedin?postId=${encodeURIComponent(post.id)}`,
        sourceModel: 'LinkedinPost',
        sourceId: post.id,
        isPublic: false,
        editable: true,
        needsAttention: false,
      };

      await this.deps.auditRepo.record({
        action: 'calendar.event.reschedule',
        outcome: 'success',
        actorEmail: actor.email,
        entity: 'LinkedinPost',
        entityId: post.id,
        ipHash: actor.ipHash,
        userAgent: actor.userAgent,
        reason: `Dragged LinkedIn post "${post.title}" from ${previousDate} to ${input.targetDate}`,
      });

      return {
        event: fallbackDto,
        previousDate,
        targetDate: input.targetDate,
        warnings,
      };
    }

    // Custom CalendarEvent reschedule
    const existing = await this.deps.calendarRepo.findEventById(input.sourceId);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Calendar event not found.', 404);
    }
    const previousDate = existing.date;
    const durationDays =
      existing.endDate && existing.endDate >= existing.date
        ? Math.max(0, diffDateKeys(existing.endDate, existing.date))
        : 0;
    const nextEndDate =
      durationDays > 0 ? addDaysToDateKey(input.targetDate, durationDays) : existing.endDate ? input.targetDate : null;

    const updated = await this.deps.calendarRepo.updateEvent(input.sourceId, {
      date: input.targetDate,
      endDate: nextEndDate,
    });
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Calendar event not found.', 404);
    }

    await invalidateCalendarCache();
    await this.deps.auditRepo.record({
      action: 'calendar.event.reschedule',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'CalendarEvent',
      entityId: updated.id,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Moved calendar event "${updated.title}" from ${previousDate} to ${input.targetDate}`,
    });

    return {
      event: {
        id: `custom:${updated.id}`,
        type: updated.type,
        title: updated.title,
        subtitle: updated.description.slice(0, 140),
        description: updated.description,
        date: updated.date,
        endDate: updated.endDate,
        allDay: updated.allDay,
        status: updated.isPublic ? 'published' : 'info',
        colorKey: updated.color,
        iconKey: 'calendar',
        tags: updated.tags,
        url: updated.link || `/admin/calendar?eventId=${encodeURIComponent(`custom:${updated.id}`)}`,
        sourceModel: 'CalendarEvent',
        sourceId: updated.id,
        isPublic: updated.isPublic,
        editable: true,
        needsAttention: false,
      },
      previousDate,
      targetDate: input.targetDate,
      warnings: [],
    };
  }

  /**
   * Generates a grounded LinkedIn draft based on a specific day's achievements, milestones, and verified news.
   */
  async generatePostForDay(
    dateKey: string,
    extraContext: string,
    actor: CalendarActor,
  ): Promise<LinkedinPostRecord> {
    const [dayEventsRes, newsRes] = await Promise.all([
      this.getEvents({ from: dateKey, to: dateKey, visibility: 'admin' }),
      this.deps.newsRepo
        .listNewsItems({
          search: '',
          category: 'all',
          verifiedOnly: true,
          includeDismissed: false,
          limit: 5,
        })
        .catch(() => ({ items: [] })),
    ]);

    const achievementsAndMilestones = dayEventsRes.events.filter((e) =>
      ['achievement', 'project', 'article', 'certification', 'custom', 'experience'].includes(
        e.type,
      ),
    );
    const verifiedNews = newsRes.items.slice(0, 3);

    const contextLines: string[] = [
      `Target calendar date: ${dateKey}`,
      extraContext ? `Owner note: ${extraContext}` : '',
      '',
      'Day milestones & achievements:',
      ...(achievementsAndMilestones.length > 0
        ? achievementsAndMilestones.map((e) => `- [${e.type}] ${e.title}: ${e.subtitle}`)
        : ['- No specific milestones logged on this date; synthesize an engineering takeaway from verified news below.']),
      '',
      'Verified industry news context:',
      ...(verifiedNews.length > 0
        ? verifiedNews.map(
            (n) => `- ${n.title} (${n.sourceName} — ${n.finalUrl || n.sourceUrl}): ${n.summary}`,
          )
        : ['- None fetched yet; focus strictly on verified engineering milestones above.']),
    ];

    const ai = await generate({
      task: 'linkedin-post',
      system:
        'You draft grounded, technical LinkedIn posts for Abhishek Garg (Senior AI & Full Stack Engineer). Never invent metrics or career facts; never auto-tag people with @mentions; keep body concise and insightful.',
      prompt: `${contextLines.filter((l) => l !== undefined).join('\n')}\n\nReturn JSON: { "title", "hook", "body", "hashtags", "imageIdea" }.`,
      json: aiDayPostSchema,
    });

    if (!ai.data) {
      throw new AppError(
        ERROR_CODES.AI_ERROR,
        'AI could not generate a LinkedIn draft for this day.',
        502,
      );
    }

    const hashtags = ai.data.hashtags
      .map((t) => {
        const clean = t.replace(/^#+/, '').replace(/[^a-zA-Z0-9_]/g, '').trim();
        return clean ? `#${clean}` : '';
      })
      .filter(Boolean)
      .slice(0, LINKEDIN_MAX_HASHTAGS);

    const created = await this.deps.linkedinRepo.createPost({
      title: ai.data.title.slice(0, 160),
      hook: ai.data.hook.slice(0, 320),
      body: ai.data.body.slice(0, 2900),
      hashtags,
      imageIdea: ai.data.imageIdea.slice(0, 400),
      postType: achievementsAndMilestones.length > 0 ? 'achievement' : 'news',
      tone: 'professional',
      length: 'medium',
      language: 'English',
      ctaStyle: 'question',
      status: 'auto_draft',
      approved: false,
      autopilot: false,
      verifiedSources: verifiedNews.length > 0 || achievementsAndMilestones.length > 0,
      scheduledDate: dateKey,
      preferredTime: '09:00',
      scheduledFor: null,
      graceDays: 3,
      mediaUrl: '',
      mediaAlt: '',
      media: [],
      linkUrl: verifiedNews[0]?.finalUrl || verifiedNews[0]?.sourceUrl || '',
      linkTitle: verifiedNews[0]?.title || '',
      linkDescription: verifiedNews[0]?.summary?.slice(0, 240) || '',
      source: { kind: 'ai', refId: dateKey },
      sourceIdeaId: verifiedNews[0]?.id ?? null,
      targetCompanyId: null,
      articleId: null,
      planRuleId: null,
      createdReason: `Generated from Activity Calendar day panel (${dateKey})`,
      notes: extraContext,
      suggestedMentions: [],
      impressions: 0,
      reactions: 0,
      comments: 0,
    });

    await invalidateCalendarCache();
    await this.deps.auditRepo.record({
      action: 'linkedin.post.create',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'LinkedinPost',
      entityId: created.id,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Generated day-panel LinkedIn draft for ${dateKey}`,
    });
    return created;
  }

  async getSettings(): Promise<CalendarSettingsRecord> {
    return this.deps.calendarRepo.getSettings();
  }

  async updateSettings(
    patch: CalendarSettingsPatchInput,
    actor: CalendarActor,
  ): Promise<CalendarSettingsRecord> {
    if (patch.timezone) {
      const resolved = resolveValidTimezone(patch.timezone);
      if (resolved !== patch.timezone) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          `Invalid IANA timezone "${patch.timezone}".`,
          400,
        );
      }
    }

    const updated = await this.deps.calendarRepo.updateSettings(patch);
    await invalidateCalendarCache();
    await this.deps.auditRepo.record({
      action: 'calendar.settings.update',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'CalendarSettings',
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Updated calendar settings (publicEnabled=${updated.publicEnabled}, publicTypes=${updated.publicTypes.length}, tz=${updated.timezone})`,
    });
    return updated;
  }

  async savePreset(input: CalendarPresetCreateInput): Promise<CalendarPresetRecord[]> {
    const presets = await this.deps.calendarRepo.savePreset(input);
    await invalidateCalendarCache();
    return presets;
  }

  async deletePreset(id: string): Promise<CalendarPresetRecord[]> {
    const presets = await this.deps.calendarRepo.deletePreset(id);
    await invalidateCalendarCache();
    return presets;
  }

  /**
   * Generates a fresh 256-bit private iCal subscription token, stores ONLY its SHA-256 hash,
   * and returns the raw token ONCE for copy into Google Calendar / Apple Calendar.
   */
  async rotateIcsToken(
    actor: CalendarActor,
  ): Promise<{ token: string; feedUrl: string; settings: CalendarSettingsRecord }> {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = sha256Hex(rawToken);
    const tokenPrefix = `${rawToken.slice(0, 6)}…${rawToken.slice(-4)}`;
    const settings = await this.deps.calendarRepo.saveIcsTokenHash(tokenHash, tokenPrefix);

    await this.deps.auditRepo.record({
      action: 'calendar.ics.rotate',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'CalendarIcsToken',
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: 'Rotated private iCal subscription feed token',
    });

    const baseUrl = this.deps.siteUrl().replace(/\/+$/, '');
    return {
      token: rawToken,
      feedUrl: `${baseUrl}/api/admin/calendar/ics?token=${encodeURIComponent(rawToken)}`,
      settings,
    };
  }

  /**
   * Validates the provided iCal feed token using constant-time SHA-256 comparison
   * and returns an RFC 5545 iCalendar feed of posts and key events (no raw PII or internal secrets).
   */
  async getIcsFeedByToken(rawToken: string): Promise<string> {
    if (!rawToken || rawToken.length < 16 || rawToken.length > 128) {
      throw new AppError(ERROR_CODES.UNAUTHORIZED, 'Invalid or missing iCal token.', 401);
    }

    const stored = await this.deps.calendarRepo.getStoredSettings();
    if (!stored.icalTokenHash) {
      throw new AppError(
        ERROR_CODES.UNAUTHORIZED,
        'Private iCal feed token has not been generated yet.',
        401,
      );
    }

    const incomingHash = sha256Hex(rawToken);
    const a = Buffer.from(incomingHash, 'utf8');
    const b = Buffer.from(stored.icalTokenHash, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new AppError(ERROR_CODES.UNAUTHORIZED, 'Invalid iCal subscription token.', 401);
    }

    const tz = resolveValidTimezone(stored.timezone);
    const today = getTodayInTimezone(this.deps.now(), tz);
    const from = addDaysToDateKey(today, -90);
    const to = addDaysToDateKey(today, 180);

    const { events } = await this.getEvents({
      from,
      to,
      types: ['linkedin_post', 'custom', 'project', 'article', 'achievement', 'certification', 'token'],
      visibility: 'admin',
    });

    return buildIcsFeed(events, {
      timezone: tz,
      siteUrl: this.deps.siteUrl(),
      now: this.deps.now(),
    });
  }

  async exportFilteredCsv(params: GetCalendarEventsParams): Promise<{
    csv: string;
    count: number;
    filename: string;
  }> {
    const res = await this.getEvents({ ...params, visibility: 'admin' });
    return {
      csv: buildCalendarCsv(res.events),
      count: res.events.length,
      filename: `abhishek-calendar-${params.from}-to-${params.to}.csv`,
    };
  }
}

export const calendarService = new CalendarService();
