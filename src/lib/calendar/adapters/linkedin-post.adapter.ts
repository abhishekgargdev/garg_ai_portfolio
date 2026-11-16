import { CALENDAR_ATTENTION_STATUSES, CALENDAR_EVENT_TYPE_META } from '@/constants/calendar';
import { ADMIN_ROUTES } from '@/constants/routes';
import { linkedinRepository } from '@/repositories/linkedin.repository';
import type { CalendarEventDto } from '@/types/calendar';
import type { LinkedinPostRecord } from '@/types/linkedin';
import {
  overlapsDateRange,
  toDateKeyInTz,
  type CalendarAdapterContext,
  type CalendarSourceAdapter,
} from './types';

function resolvePostDateKey(post: LinkedinPostRecord, timezone: string): string | null {
  if (post.status === 'posted') {
    return (
      toDateKeyInTz(post.publishedAt ?? post.postedAt, timezone) ??
      post.scheduledDate ??
      toDateKeyInTz(post.scheduledFor, timezone) ??
      toDateKeyInTz(post.updatedAt, timezone)
    );
  }
  return (
    post.scheduledDate ??
    toDateKeyInTz(post.scheduledFor, timezone) ??
    toDateKeyInTz(post.createdAt, timezone)
  );
}

/**
 * Maps a single LinkedInPost record to a normalized CalendarEventDto.
 */
export function mapLinkedinPostToCalendarEvent(
  post: LinkedinPostRecord,
  timezone: string,
  visibility: 'admin' | 'public',
): CalendarEventDto | null {
  const isPosted = post.status === 'posted';
  if (visibility === 'public' && !isPosted) {
    return null;
  }

  const dateKey = resolvePostDateKey(post, timezone);
  if (!dateKey) return null;

  const meta = CALENDAR_EVENT_TYPE_META.linkedin_post;
  const externalUrl = post.linkedinUrl || post.postedUrl || null;
  const subtitle =
    post.hook?.trim() ||
    post.body.replace(/\s+/g, ' ').trim().slice(0, 140) ||
    `${post.postType} post`;

  const imageStatus = post.image?.status ?? (post.mediaUrl ? 'attached' : 'none');
  const imageAttached = Boolean(post.image?.asset?.url || post.mediaUrl || post.media[0]?.url);
  const imageBadge =
    imageAttached || imageStatus === 'attached' || imageStatus === 'uploaded'
      ? 'Image attached'
      : imageStatus === 'prompt_ready'
        ? 'Prompt ready'
        : post.image?.required
          ? 'Needs image'
          : null;
  const baseTags = post.hashtags.map((h) => h.replace(/^#/, '')).slice(0, 7);
  const tags = visibility === 'admin' && imageBadge ? [imageBadge, ...baseTags] : baseTags;

  return {
    id: `linkedin_post:${post.id}`,
    type: 'linkedin_post',
    title: post.title,
    subtitle,
    description: post.body.slice(0, 600),
    date: dateKey,
    endDate: null,
    allDay: !post.preferredTime,
    timestamp: post.publishedAt ?? post.postedAt ?? post.scheduledFor ?? post.updatedAt,
    status: post.status,
    colorKey:
      post.status === 'blocked' || post.status === 'failed'
        ? 'rose'
        : post.status === 'auto_draft'
          ? 'amber'
          : post.status === 'posted'
            ? 'emerald'
            : meta.colorKey,
    iconKey: meta.iconKey,
    tags,
    url:
      visibility === 'public'
        ? externalUrl || '/activity'
        : `${ADMIN_ROUTES.LINKEDIN}?postId=${encodeURIComponent(post.id)}`,
    externalUrl,
    sourceModel: 'LinkedinPost',
    sourceId: post.id,
    isPublic: isPosted,
    editable: !isPosted && post.status !== 'publishing',
    needsAttention:
      CALENDAR_ATTENTION_STATUSES.has(post.status) ||
      (visibility === 'admin' && !isPosted && Boolean(post.image?.required) && !imageAttached),
    meta: {
      postType: post.postType,
      autopilot: post.autopilot,
      approved: post.approved,
      preferredTime: post.preferredTime,
      lastError: post.lastError ?? post.error ?? null,
      imageStatus,
      imageRequired: Boolean(post.image?.required),
      imageBadge,
      imageUrl: post.image?.asset?.url || post.mediaUrl || null,
    },
  };
}

export const linkedinPostCalendarAdapter: CalendarSourceAdapter = {
  id: 'linkedin-posts',
  eventType: 'linkedin_post',
  sourceModel: 'LinkedinPost',
  internalOnly: false,

  async fetchEvents(ctx: CalendarAdapterContext): Promise<CalendarEventDto[]> {
    const posts = await linkedinRepository.listPosts(
      ctx.visibility === 'public' ? 'posted' : undefined,
    );

    const mapped: CalendarEventDto[] = [];
    for (const post of posts) {
      const evt = mapLinkedinPostToCalendarEvent(post, ctx.timezone, ctx.visibility);
      if (!evt) continue;
      if (!overlapsDateRange(evt.date, evt.endDate, ctx.from, ctx.to)) continue;
      mapped.push(evt);
    }
    return mapped;
  },
};
